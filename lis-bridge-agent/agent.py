#!/usr/bin/env python3
"""
LabOS Production LIS Edge Bridge Agent
--------------------------------------
Runs locally on a pathology lab PC (Windows or Linux) to connect clinical analyzers
(Mindray, Erba, Sysmex, Cobas, Maglumi, etc.) over LAN TCP or RS-232 Serial COM ports
to the cloud LabOS backend via HTTPS + per-analyzer X-Analyzer-Key authentication.

Supported transports & protocols:
  1. TCP HL7 v2.x MLLP (0x0B ... 0x1C 0x0D) — ORU^R01 results + MSA|AA ACK + QRY/QBP host-query
  2. TCP ASTM E1381/E1394 — ENQ/ACK/STX/ETX/ETB checksum framing + Q| bidirectional host-query
  3. RS-232 Serial ASTM E1381/E1394 (requires `pyserial`)

Resilience:
  - SQLite local store-and-forward spool (`spool.db`) ensures zero lost readings if internet drops.
  - Automatic background flusher with retry backoff.
  - Periodic 60s heartbeat (`POST /api/lis/heartbeat`) so the web dashboard displays live Online status.
"""

from __future__ import annotations

import argparse
import json
import logging
from logging.handlers import RotatingFileHandler
import os
import socket
import sqlite3
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Optional

# ASTM E1381 control bytes
ENQ = b"\x05"
ACK = b"\x06"
NAK = b"\x15"
STX = b"\x02"
ETX = b"\x03"
ETB = b"\x17"
EOT = b"\x04"
CR = b"\x0d"
LF = b"\x0a"

# HL7 MLLP framing bytes
MLLP_START = b"\x0b"
MLLP_END = b"\x1c\x0d"

# A device that never sends its terminator (MLLP end sequence / ASTM EOT) would otherwise grow
# these buffers without bound — a local DoS against the bridge PC itself. Real messages are at
# most a few KB; these caps are generous multiples of that.
MAX_SESSION_BUFFER_BYTES = 2 * 1024 * 1024
MAX_FRAME_BUFFER_BYTES = 64 * 1024


def setup_logging(log_file: str) -> logging.Logger:
    logger = logging.getLogger("labos-lis-bridge")
    logger.setLevel(logging.INFO)
    fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(threadName)s: %(message)s")

    ch = logging.StreamHandler(sys.stdout)
    ch.setFormatter(fmt)
    logger.addHandler(ch)

    if log_file:
        fh = RotatingFileHandler(log_file, maxBytes=5 * 1024 * 1024, backupCount=5, encoding="utf-8")
        fh.setFormatter(fmt)
        logger.addHandler(fh)
    return logger


class OfflineSpool:
    """SQLite-backed store-and-forward queue so readings survive internet outages or server restarts."""

    def __init__(self, db_path: str):
        self.db_path = db_path
        self._lock = threading.Lock()
        with self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS pending_messages (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    analyzer_code TEXT NOT NULL,
                    api_key TEXT NOT NULL,
                    fmt TEXT NOT NULL,
                    raw_payload TEXT NOT NULL,
                    created_at TEXT NOT NULL,
                    attempts INTEGER NOT NULL DEFAULT 0,
                    last_error TEXT
                )
                """
            )

    def _connect(self) -> sqlite3.Connection:
        return sqlite3.connect(self.db_path, timeout=15)

    def enqueue(self, analyzer_code: str, api_key: str, fmt: str, raw_payload: str) -> int:
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "INSERT INTO pending_messages (analyzer_code, api_key, fmt, raw_payload, created_at) VALUES (?, ?, ?, ?, ?)",
                (analyzer_code, api_key, fmt, raw_payload, datetime.now(timezone.utc).isoformat()),
            )
            return int(cur.lastrowid)

    def next_batch(self, limit: int = 20):
        with self._lock, self._connect() as conn:
            rows = conn.execute(
                "SELECT id, analyzer_code, api_key, fmt, raw_payload, attempts FROM pending_messages ORDER BY id ASC LIMIT ?",
                (limit,),
            ).fetchall()
            return rows

    def mark_sent(self, row_id: int) -> None:
        with self._lock, self._connect() as conn:
            conn.execute("DELETE FROM pending_messages WHERE id = ?", (row_id,))

    def mark_failed(self, row_id: int, error: str) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                "UPDATE pending_messages SET attempts = attempts + 1, last_error = ? WHERE id = ?",
                (error[:500], row_id),
            )


class CloudClient:
    """HTTPS client speaking to /api/lis/** authenticated strictly by X-Analyzer-Key."""

    def __init__(self, server_url: str, logger: logging.Logger, timeout: int = 20):
        self.base = server_url.rstrip("/")
        self.logger = logger
        self.timeout = timeout

    def heartbeat(self, api_key: str) -> dict:
        req = urllib.request.Request(
            f"{self.base}/api/lis/heartbeat",
            data=b"{}",
            headers={"Content-Type": "application/json", "X-Analyzer-Key": api_key},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def ingest(self, api_key: str, fmt: str, raw_payload: str) -> list:
        body = json.dumps({"format": fmt, "rawPayload": raw_payload}).encode("utf-8")
        req = urllib.request.Request(
            f"{self.base}/api/lis/ingest",
            data=body,
            headers={"Content-Type": "application/json", "X-Analyzer-Key": api_key},
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def query_worklist(self, api_key: str, barcode: str) -> dict:
        encoded = urllib.parse.quote(barcode.strip(), safe="")
        req = urllib.request.Request(
            f"{self.base}/api/lis/worklist/{encoded}",
            headers={"Accept": "application/json", "X-Analyzer-Key": api_key},
            method="GET",
        )
        with urllib.request.urlopen(req, timeout=self.timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))


# ---------------- Protocol Helpers ----------------

def astm_checksum(frame_body: bytes) -> bytes:
    """Computes ASTM E1381 2-char uppercase hex checksum over bytes after STX through ETX/ETB inclusive."""
    total = sum(frame_body) & 0xFF
    return f"{total:02X}".encode("ascii")


def build_astm_frames(records_text: str) -> list[bytes]:
    """Frames ASTM E1394 records (CR-separated) into E1381 frames with frame numbers 1..7,0 and checksums."""
    frames: list[bytes] = []
    fn = 1
    for rec in records_text.replace("\r\n", "\r").replace("\n", "\r").split("\r"):
        rec = rec.strip()
        if not rec:
            continue
        body = f"{fn}{rec}\r".encode("ascii", errors="replace") + ETX
        cs = astm_checksum(body)
        frames.append(STX + body + cs + CR + LF)
        fn = (fn + 1) % 8
    return frames


def verify_astm_frame(frame: bytes) -> tuple[bool, bytes]:
    """Validates <STX><FN><DATA><ETX|ETB><CS1><CS2><CR><LF>. Returns (valid, payload_without_fn)."""
    try:
        stx_idx = frame.index(STX)
    except ValueError:
        return False, b""
    end_idx = frame.find(ETX, stx_idx + 1)
    if end_idx < 0:
        end_idx = frame.find(ETB, stx_idx + 1)
    if end_idx < 0 or end_idx + 3 > len(frame):
        return False, b""
    body = frame[stx_idx + 1 : end_idx + 1]
    supplied_cs = frame[end_idx + 1 : end_idx + 3].upper()
    expected_cs = astm_checksum(body)
    if supplied_cs != expected_cs:
        return False, b""
    # Strip leading frame digit (1 byte) and trailing ETX/ETB (1 byte)
    data = body[1:-1]
    return True, data


def extract_astm_query_barcode(session_text: str) -> Optional[str]:
    """Extracts queried sample barcode from an ASTM Q| record (e.g. Q|1|^ACC-2083-0001||ALL)."""
    for line in session_text.replace("\r\n", "\r").replace("\n", "\r").split("\r"):
        line = line.strip()
        if line.startswith("Q|"):
            parts = line.split("|")
            if len(parts) > 2 and parts[2]:
                for comp in parts[2].split("^"):
                    c = comp.strip()
                    if c and c.upper() != "ALL":
                        return c
    return None


def build_hl7_ack(raw_hl7: str) -> bytes:
    """Builds a minimal HL7 v2.x ACK (MSA|AA) for the received MSH segment."""
    msg_id = "1"
    sending_app = "ANALYZER"
    for line in raw_hl7.replace("\r\n", "\r").split("\r"):
        if line.startswith("MSH|"):
            fields = line.split("|")
            if len(fields) > 2:
                sending_app = fields[2]
            if len(fields) > 9 and fields[9]:
                msg_id = fields[9]
            break
    now = datetime.now(timezone.utc).strftime("%Y%m%d%H%M%S")
    ack = f"MSH|^~\\&|LabOS|LAB|{sending_app}|LAB|{now}||ACK^R01|{msg_id}|P|2.3.1\rMSA|AA|{msg_id}\r"
    return MLLP_START + ack.encode("utf-8") + MLLP_END


def extract_hl7_query_barcode(raw_hl7: str) -> Optional[str]:
    """Detects HL7 QRY^A19 / QBP^Q11 host-query and returns the queried sample barcode."""
    is_query = False
    for line in raw_hl7.replace("\r\n", "\r").split("\r"):
        if line.startswith("MSH|") and ("QRY" in line or "QBP" in line):
            is_query = True
        elif is_query and (line.startswith("QRD|") or line.startswith("QPD|")):
            parts = line.split("|")
            # QRD-8 (Who Subject Filter) or QPD-3 (Query Tag / Barcode)
            idx = 8 if line.startswith("QRD|") else 3
            if len(parts) > idx and parts[idx]:
                return parts[idx].split("^")[0].strip()
    return None


# ---------------- Listeners ----------------

def _connection_allowed(analyzer: dict, addr, logger: logging.Logger) -> bool:
    """Checks the connecting IP against the analyzer's configured allowlist.

    The TCP listeners below otherwise accept a connection from anything that can reach this
    bridge PC on the LAN and feed it arbitrary HL7/ASTM frames, which get relayed to the cloud
    under this analyzer's real, legitimate API key — there is no other check standing between a
    rogue device on the network and a fabricated lab result. An empty/missing `allowedIps` is
    treated as "not yet locked down" (warn, don't break an existing deployment) rather than
    silently open; set it to the analyzer's real IP (or a short list) to close this off.
    """
    allowed = analyzer.get("allowedIps") or []
    peer_ip = addr[0] if isinstance(addr, tuple) else str(addr)
    if not allowed:
        logger.warning(
            "[%s] No allowedIps configured — accepting connection from %s with no IP check. "
            "Add \"allowedIps\": [\"%s\"] to config.json to restrict this.",
            analyzer["code"], peer_ip, peer_ip,
        )
        return True
    if "*" in allowed or peer_ip in allowed:
        return True
    logger.error("[%s] Rejected connection from %s — not in allowedIps %s", analyzer["code"], peer_ip, allowed)
    return False


def start_hl7_mllp_server(analyzer: dict, spool: OfflineSpool, cloud: CloudClient, logger: logging.Logger):
    host = analyzer.get("listenHost", "0.0.0.0")
    port = int(analyzer.get("listenPort", 5001))
    code = analyzer["code"]
    api_key = analyzer["apiKey"]

    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind((host, port))
    srv.listen(8)
    logger.info("[%s] HL7 MLLP server listening on %s:%d", code, host, port)

    def handle_conn(conn: socket.socket, addr):
        logger.info("[%s] HL7 analyzer connected from %s", code, addr)
        buf = b""
        try:
            while True:
                chunk = conn.recv(8192)
                if not chunk:
                    break
                buf += chunk
                if len(buf) > MAX_SESSION_BUFFER_BYTES:
                    logger.error(
                        "[%s] HL7 buffer exceeded %d bytes with no MLLP terminator — dropping connection",
                        code, MAX_SESSION_BUFFER_BYTES,
                    )
                    break
                while MLLP_END in buf:
                    end_pos = buf.index(MLLP_END)
                    frame = buf[:end_pos]
                    buf = buf[end_pos + len(MLLP_END) :]
                    if MLLP_START in frame:
                        frame = frame[frame.index(MLLP_START) + 1 :]
                    text = frame.decode("utf-8", errors="replace").strip()
                    if not text:
                        continue

                    query_bc = extract_hl7_query_barcode(text)
                    if query_bc:
                        logger.info("[%s] HL7 Host-Query for barcode %s", code, query_bc)
                        try:
                            wl = cloud.query_worklist(api_key, query_bc)
                            if wl.get("found") and wl.get("hl7OrmSnippet"):
                                conn.sendall(MLLP_START + wl["hl7OrmSnippet"].encode("utf-8") + MLLP_END)
                                logger.info("[%s] Sent HL7 ORM^O01 order for %s", code, query_bc)
                            else:
                                conn.sendall(build_hl7_ack(text))
                        except Exception as ex:
                            logger.error("[%s] Host-query failed for %s: %s", code, query_bc, ex)
                            conn.sendall(build_hl7_ack(text))
                    else:
                        row_id = spool.enqueue(code, api_key, "HL7", text)
                        logger.info("[%s] Queued HL7 result message (spool #%d, %d bytes)", code, row_id, len(text))
                        conn.sendall(build_hl7_ack(text))
        except Exception as ex:
            logger.error("[%s] HL7 connection error: %s", code, ex)
        finally:
            conn.close()

    while True:
        conn, addr = srv.accept()
        if not _connection_allowed(analyzer, addr, logger):
            conn.close()
            continue
        threading.Thread(target=handle_conn, args=(conn, addr), name=f"{code}-hl7", daemon=True).start()


def run_astm_stream(read_fn, write_fn, analyzer: dict, spool: OfflineSpool, cloud: CloudClient, logger: logging.Logger):
    """Generic ASTM E1381 state machine over either TCP socket or RS-232 serial port."""
    code = analyzer["code"]
    api_key = analyzer["apiKey"]
    session_chunks: list[bytes] = []
    session_bytes = 0
    frame_buf = b""
    in_session = False

    while True:
        b = read_fn(1)
        if not b:
            break
        if b == ENQ:
            in_session = True
            session_chunks = []
            session_bytes = 0
            frame_buf = b""
            write_fn(ACK)
        elif in_session and (session_bytes > MAX_SESSION_BUFFER_BYTES or len(frame_buf) > MAX_FRAME_BUFFER_BYTES):
            logger.error("[%s] ASTM session/frame buffer exceeded its cap with no EOT/terminator — aborting session", code)
            in_session = False
            session_chunks = []
            session_bytes = 0
            frame_buf = b""
        elif b == EOT:
            if in_session and session_chunks:
                full_text = b"".join(session_chunks).decode("ascii", errors="replace")
                query_bc = extract_astm_query_barcode(full_text)
                if query_bc:
                    logger.info("[%s] ASTM Host-Query for barcode %s", code, query_bc)
                    try:
                        wl = cloud.query_worklist(api_key, query_bc)
                        if wl.get("found") and wl.get("astmOrderSnippet"):
                            # Send ENQ -> wait ACK -> transmit ASTM frames -> EOT
                            write_fn(ENQ)
                            resp = read_fn(1)
                            if resp == ACK:
                                for frm in build_astm_frames(wl["astmOrderSnippet"]):
                                    write_fn(frm)
                                    read_fn(1)  # wait ACK per frame
                                write_fn(EOT)
                                logger.info("[%s] Sent ASTM order worklist for %s", code, query_bc)
                    except Exception as ex:
                        logger.error("[%s] ASTM Host-query failed: %s", code, ex)
                else:
                    row_id = spool.enqueue(code, api_key, "ASTM", full_text)
                    logger.info("[%s] Queued ASTM session (spool #%d, %d bytes)", code, row_id, len(full_text))
            in_session = False
            session_chunks = []
            session_bytes = 0
            frame_buf = b""
        elif in_session:
            frame_buf += b
            if frame_buf.endswith(CR + LF):
                valid, payload = verify_astm_frame(frame_buf)
                if valid:
                    session_chunks.append(payload)
                    session_bytes += len(payload)
                    write_fn(ACK)
                else:
                    logger.warning("[%s] ASTM checksum mismatch — requesting retransmit (NAK)", code)
                    write_fn(NAK)
                frame_buf = b""


def start_astm_tcp_server(analyzer: dict, spool: OfflineSpool, cloud: CloudClient, logger: logging.Logger):
    host = analyzer.get("listenHost", "0.0.0.0")
    port = int(analyzer.get("listenPort", 5000))
    code = analyzer["code"]

    srv = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
    srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
    srv.bind((host, port))
    srv.listen(8)
    logger.info("[%s] ASTM TCP server listening on %s:%d", code, host, port)

    def handle_conn(conn: socket.socket, addr):
        logger.info("[%s] ASTM analyzer connected from %s", code, addr)
        try:
            run_astm_stream(conn.recv, conn.sendall, analyzer, spool, cloud, logger)
        except Exception as ex:
            logger.error("[%s] ASTM TCP error: %s", code, ex)
        finally:
            conn.close()

    while True:
        conn, addr = srv.accept()
        if not _connection_allowed(analyzer, addr, logger):
            conn.close()
            continue
        threading.Thread(target=handle_conn, args=(conn, addr), name=f"{code}-astm", daemon=True).start()


def start_astm_serial_listener(analyzer: dict, spool: OfflineSpool, cloud: CloudClient, logger: logging.Logger):
    try:
        import serial  # type: ignore
    except ImportError:
        logger.error("[%s] pyserial is not installed! Run `pip install pyserial` for COM/RS-232 ports.", analyzer["code"])
        return

    port_name = analyzer.get("serialPort", "COM1")
    baud = int(analyzer.get("baudRate", 9600))
    code = analyzer["code"]

    while True:
        try:
            with serial.Serial(port_name, baudrate=baud, bytesize=8, parity="N", stopbits=1, timeout=1) as ser:
                logger.info("[%s] ASTM RS-232 serial open on %s @ %d baud", code, port_name, baud)
                run_astm_stream(ser.read, ser.write, analyzer, spool, cloud, logger)
        except Exception as ex:
            logger.error("[%s] Serial port %s error: %s — retrying in 5s", code, port_name, ex)
            time.sleep(5)


def spool_flusher_loop(spool: OfflineSpool, cloud: CloudClient, logger: logging.Logger):
    while True:
        rows = spool.next_batch(20)
        if not rows:
            time.sleep(2)
            continue
        any_failed = False
        for row_id, code, api_key, fmt, raw_payload, attempts in rows:
            try:
                res = cloud.ingest(api_key, fmt, raw_payload)
                spool.mark_sent(row_id)
                statuses = ", ".join(f"{r.get('sampleBarcode')}:{r.get('status')}" for r in res)
                logger.info("[%s] Delivered spool #%d -> %s", code, row_id, statuses)
            except urllib.error.HTTPError as e:
                err_body = e.read().decode("utf-8", errors="replace")
                logger.error("[%s] Cloud HTTP %d for spool #%d: %s", code, e.code, row_id, err_body)
                spool.mark_failed(row_id, f"HTTP {e.code}: {err_body}")
                any_failed = True
            except Exception as ex:
                logger.warning("[%s] Cloud unreachable for spool #%d (queued safely): %s", code, row_id, ex)
                spool.mark_failed(row_id, str(ex))
                any_failed = True
        time.sleep(10 if any_failed else 1)


def heartbeat_loop(analyzers: list[dict], cloud: CloudClient, logger: logging.Logger):
    while True:
        for a in analyzers:
            try:
                hb = cloud.heartbeat(a["apiKey"])
                logger.info("[%s] Heartbeat OK (autoApply=%s)", a["code"], hb.get("autoApply"))
            except Exception as ex:
                logger.warning("[%s] Heartbeat failed: %s", a["code"], ex)
        time.sleep(60)


def main():
    parser = argparse.ArgumentParser(description="LabOS Local LIS Edge Bridge Agent")
    parser.add_argument("--config", default="config.json", help="Path to config.json downloaded from LabOS")
    args = parser.parse_args()

    if not os.path.exists(args.config):
        print(f"Config file not found: {args.config}. Download it from LabOS -> Analyzer Bridge -> Bridge Setup.")
        sys.exit(1)

    with open(args.config, "r", encoding="utf-8") as f:
        cfg = json.load(f)

    logger = setup_logging(cfg.get("logFile", "lis-bridge.log"))
    spool = OfflineSpool(cfg.get("spoolDb", "spool.db"))
    cloud = CloudClient(cfg["serverUrl"], logger)
    analyzers = cfg.get("analyzers", [])

    if not analyzers:
        logger.error("No analyzers configured in %s", args.config)
        sys.exit(1)

    threading.Thread(target=spool_flusher_loop, args=(spool, cloud, logger), name="spool-flusher", daemon=True).start()
    threading.Thread(target=heartbeat_loop, args=(analyzers, cloud, logger), name="heartbeat", daemon=True).start()

    for a in analyzers:
        transport = a.get("transport", "TCP_HL7").upper()
        if transport == "TCP_HL7":
            target = start_hl7_mllp_server
        elif transport == "TCP_ASTM":
            target = start_astm_tcp_server
        elif transport == "SERIAL_ASTM":
            target = start_astm_serial_listener
        else:
            logger.error("[%s] Unsupported transport: %s", a["code"], transport)
            continue
        threading.Thread(target=target, args=(a, spool, cloud, logger), name=f"{a['code']}-listener", daemon=True).start()

    logger.info("LabOS LIS Edge Bridge running for %d analyzer(s). Press Ctrl+C to stop.", len(analyzers))
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        logger.info("Shutting down LIS Edge Bridge.")


if __name__ == "__main__":
    main()
