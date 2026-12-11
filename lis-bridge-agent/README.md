# LabOS Local LIS Edge Bridge Agent

Connects clinical laboratory analyzers inside a hospital/clinic LAN (TCP HL7 MLLP, TCP ASTM E1381/E1394, or RS-232 Serial COM ports) to your cloud **LabOS** instance with offline store-and-forward resilience and bidirectional host-query support.

## Quick Start (Windows / Linux)

1. In **LabOS**, open **Pathology Suite → Analyzer Bridge (LIS)**, click **Configure / Bridge Setup** on your analyzer, and click **Download `config.json`**.
2. Place `config.json` in this folder alongside `agent.py`.
3. Install `pyserial` only if using RS-232 Serial (`COM1`/`COM3`):
   ```bash
   pip install -r requirements.txt
   ```
4. Run the agent:
   ```bash
   python agent.py --config config.json
   ```

## Packaging as a Windows `.exe` Service

To deploy on a reception/analyzer Windows PC without requiring Python:

```powershell
pip install pyinstaller pyserial
pyinstaller --onefile --name LabOS-LIS-Bridge agent.py
```

Then register `dist\LabOS-LIS-Bridge.exe --config C:\LabOS-LIS\config.json` as an auto-starting Windows Service using [NSSM](https://nssm.cc/) (`nssm install LabOS-LIS-Bridge`).

## Securing the LAN listeners (`TCP_HL7` / `TCP_ASTM`)

By default these ports accept a connection from **any** device that can reach the bridge PC on
the network, not just the real analyzer — anything that connects can push frames that get relayed
to the cloud under that analyzer's live API key. Set `allowedIps` on an analyzer entry in
`config.json` to the analyzer's real LAN IP(s) to reject everything else before it can send a
byte:
```json
{ "code": "BC-5300", "transport": "TCP_ASTM", "listenPort": 5000, "allowedIps": ["192.168.1.50"] }
```
Leaving it empty only logs a warning per connection — it does not block anything.

## Supported Analyzer Protocols
- **`TCP_HL7`**: HL7 v2.x MLLP (`0x0B ... 0x1C 0x0D`) with automatic `MSA|AA` ACK and `QRY`/`QBP` bidirectional host-query (`ORM^O01`). Tested for Mindray BC/BS series, Erba XL, Maglumi, Cobas.
- **`TCP_ASTM`**: ASTM E1381/E1394 (`ENQ/ACK/STX/ETX/ETB` checksum verification + `Q|` bidirectional host-query).
- **`SERIAL_ASTM`**: RS-232 COM port ASTM E1381/E1394 (`9600 8N1`).
- **Offline Queue**: Every message is persisted to `spool.db` (SQLite) before replying `ACK` to the analyzer and automatically flushed over HTTPS once internet connectivity is available.
