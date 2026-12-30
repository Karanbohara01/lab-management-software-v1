import { useMemo, useState } from 'react';
import {
  Activity,
  Copy,
  Download,
  Eye,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  Trash2,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { Card, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Modal, ModalSection, ModalToggleCard, useModalRequestClose } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { SampleListItem } from '@/features/samples/types';
import type { ParameterMaster } from '@/features/catalog/parameterMaster/types';
import { useListParams } from '@/hooks/useListParams';
import { useFormDirty } from '@/hooks/useFormDirty';
import { pathologyOpsApi } from './api';
import type { LabAnalyzer, LabAnalyzerMessage, WorklistResponse } from './types';

/**
 * Cancel has to ask too when the form is dirty.
 *
 * <p>`confirmClose` guards the backdrop, Escape and the X — but not a modal's own Cancel, which is
 * the button an operator actually reaches for. Modal documents this and exposes `requestClose`;
 * this keeps the footer's layout classes while routing through it. Separate component because the
 * hook needs to run inside Modal's provider, and the footer is built outside it.
 */
function AnalyzerCancelButton() {
  const requestClose = useModalRequestClose();
  return (
    <Button variant="secondary" className="w-full sm:w-auto" onClick={requestClose}>
      Cancel
    </Button>
  );
}

interface MappingRow {
  machineCode: string;
  targetCode: string;
  multiplier: string;
  decimalPlaces: string;
}

function parseMappingRows(json: string | null | undefined): MappingRow[] {
  if (!json) return [];
  try {
    const obj = JSON.parse(json) as Record<string, unknown>;
    return Object.entries(obj).map(([machineCode, val]) => {
      if (typeof val === 'string') {
        return { machineCode, targetCode: val, multiplier: '', decimalPlaces: '' };
      }
      if (typeof val === 'object' && val !== null) {
        const v = val as Record<string, unknown>;
        return {
          machineCode,
          targetCode: String(v.targetCode ?? ''),
          multiplier: v.multiplier != null ? String(v.multiplier) : '',
          decimalPlaces: v.decimalPlaces != null ? String(v.decimalPlaces) : '',
        };
      }
      return { machineCode, targetCode: '', multiplier: '', decimalPlaces: '' };
    });
  } catch {
    return [];
  }
}

function serializeMappingRows(rows: MappingRow[]): string | undefined {
  const valid = rows.filter((r) => r.machineCode.trim() && r.targetCode.trim());
  if (valid.length === 0) return undefined;
  const out: Record<string, unknown> = {};
  for (const r of valid) {
    const key = r.machineCode.trim();
    const target = r.targetCode.trim();
    const mult = r.multiplier.trim() ? Number(r.multiplier.trim()) : null;
    const dec = r.decimalPlaces.trim() ? Number(r.decimalPlaces.trim()) : null;
    if ((mult != null && !Number.isNaN(mult) && mult !== 1) || (dec != null && !Number.isNaN(dec))) {
      out[key] = {
        targetCode: target,
        ...(mult != null && !Number.isNaN(mult) ? { multiplier: mult } : {}),
        ...(dec != null && !Number.isNaN(dec) ? { decimalPlaces: dec } : {}),
      };
    } else {
      out[key] = target;
    }
  }
  return JSON.stringify(out);
}

function connectionStatus(lastSeenAt: string | null): { label: string; tone: 'success' | 'warning' | 'neutral'; online: boolean } {
  if (!lastSeenAt) return { label: 'Never Connected', tone: 'neutral', online: false };
  const ageMs = Date.now() - new Date(lastSeenAt).getTime();
  if (ageMs <= 3 * 60 * 1000) return { label: 'Online', tone: 'success', online: true };
  if (ageMs <= 60 * 60 * 1000) return { label: 'Idle', tone: 'warning', online: false };
  return { label: 'Offline', tone: 'neutral', online: false };
}

function messageStatusTone(status: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
  switch (status) {
    case 'APPLIED':
      return 'success';
    case 'PARTIAL':
    case 'RECEIVED':
      return 'warning';
    case 'CONFLICT':
    case 'UNMATCHED':
    case 'FAILED':
      return 'danger';
    case 'QC_LOGGED':
      return 'info';
    default:
      return 'neutral';
  }
}

function extractPort(connectionInfo: string | null | undefined, fallback: number): number {
  if (!connectionInfo) return fallback;
  const m = /:(\d{2,5})/.exec(connectionInfo);
  return m?.[1] ? Number(m[1]) : fallback;
}

/** Lives in the URL so the message-log filter survives opening a sample and coming back. */
const LIS_PARAMS = { msgStatus: 'ALL' };

export interface LisAnalyzerPanelProps {
  analyzers: LabAnalyzer[];
  messages: LabAnalyzerMessage[];
  samples: SampleListItem[];
  parameterOptions: ParameterMaster[];
  onRefresh: () => Promise<void>;
}

export function LisAnalyzerPanel({
  analyzers,
  messages,
  samples,
  parameterOptions,
  onRefresh,
}: LisAnalyzerPanelProps) {
  const toast = useToast();

  // Add / Configure Analyzer Modal
  const [showAnalyzerModal, setShowAnalyzerModal] = useState(false);
  const [rotateKeyOpen, setRotateKeyOpen] = useState(false);
  const [editingAnalyzer, setEditingAnalyzer] = useState<LabAnalyzer | null>(null);
  const [anCode, setAnCode] = useState('');
  const [anName, setAnName] = useState('');
  const [anMfg, setAnMfg] = useState('Mindray');
  const [anProto, setAnProto] = useState('ASTM');
  const [anConn, setAnConn] = useState('TCP 192.168.1.50:5000');
  const [anAutoApply, setAnAutoApply] = useState(false);
  const [anBidirectional, setAnBidirectional] = useState(true);
  const [anQcPrefix, setAnQcPrefix] = useState('QC');
  const [mappingRows, setMappingRows] = useState<MappingRow[]>([]);
  const [savingAnalyzer, setSavingAnalyzer] = useState(false);

  // So a stray click on the backdrop stops silently throwing away a half-written configuration.
  const analyzerFormDirty = useFormDirty(
    showAnalyzerModal,
    JSON.stringify([anCode, anName, anMfg, anProto, anConn, anQcPrefix, mappingRows]),
  );

  // Test Ingest Modal (supports JSON, raw HL7 v2.x, raw ASTM E1394)
  const [showIngestModal, setShowIngestModal] = useState(false);
  const [ingAnalyzerId, setIngAnalyzerId] = useState('');
  const [ingFormat, setIngFormat] = useState<'JSON' | 'HL7' | 'ASTM'>('JSON');
  const [ingBarcode, setIngBarcode] = useState('');
  const [ingJson, setIngJson] = useState('{"HB":"13.8","WBC":"7.4","PLT":"245"}');
  const [ingRaw, setIngRaw] = useState('');
  const [ingesting, setIngesting] = useState(false);

  // Bidirectional Host-Query Tester Modal
  const [showWorklistModal, setShowWorklistModal] = useState(false);
  const [wlAnalyzerId, setWlAnalyzerId] = useState('');
  const [wlBarcode, setWlBarcode] = useState('');
  const [wlResult, setWlResult] = useState<WorklistResponse | null>(null);
  const [wlLoading, setWlLoading] = useState(false);

  // Inspect Message Modal
  const [inspectMsg, setInspectMsg] = useState<LabAnalyzerMessage | null>(null);
  const [applyingId, setApplyingId] = useState<number | null>(null);
  // In the URL, like every other list in the app: filtering the message log and opening a sample
  // used to lose the filter on the way back, and a filtered view could not be sent to a colleague.
  const { params, set } = useListParams(LIS_PARAMS);
  const msgStatusFilter = params.msgStatus;

  /**
   * Rotating the key stops the running bridge authenticating until it is re-provisioned with the
   * new one — results stop arriving from the instrument in the meantime. It used to fire on a
   * single click, and a failure was invisible: no `try/catch`, so the operator saw nothing at all.
   */
  const rotateAnalyzerKey = async () => {
    if (!editingAnalyzer) return;
    try {
      const rotated = await pathologyOpsApi.rotateAnalyzerKey(editingAnalyzer.id);
      setEditingAnalyzer(rotated);
      toast.success('Rotated X-Analyzer-Key — download the updated Bridge Config now');
      await onRefresh();
    } catch (err) {
      // Rethrown so ConfirmDialog stays open instead of closing as though it had worked.
      toast.error(err instanceof ApiError ? err.message : 'Unable to rotate the analyzer key');
      throw err;
    }
  };

  const sampleComboboxOptions = useMemo(
    () =>
      samples.map((s) => ({
        value: s.accessionNumber,
        label: `${s.accessionNumber} — ${s.patientName}`,
        description: `${s.patientMrn} · ${s.specimenType.replace(/_/g, ' ')} · ${s.orderNumber}`,
        badge: s.status,
      })),
    [samples],
  );

  const paramComboboxOptions = useMemo(() => {
    const seen = new Set<string>();
    const list: Array<{ value: string; label: string; description?: string; badge?: string }> = [];
    for (const p of parameterOptions) {
      const code = (p.code || p.name).trim();
      if (!code || seen.has(code.toUpperCase())) continue;
      seen.add(code.toUpperCase());
      list.push({
        value: code,
        label: p.code ? `${p.code} — ${p.name}` : p.name,
        description: p.unit ? `Unit: ${p.unit}` : undefined,
        badge: p.dataType,
      });
    }
    return list;
  }, [parameterOptions]);

  const filteredMessages = useMemo(
    () => (msgStatusFilter === 'ALL' ? messages : messages.filter((m) => m.status === msgStatusFilter)),
    [messages, msgStatusFilter],
  );

  const openNewAnalyzer = () => {
    setEditingAnalyzer(null);
    setAnCode('');
    setAnName('');
    setAnMfg('Mindray');
    setAnProto('ASTM');
    setAnConn('TCP 192.168.1.50:5000');
    setAnAutoApply(false);
    setAnBidirectional(true);
    setAnQcPrefix('QC');
    setMappingRows([
      { machineCode: 'HGB', targetCode: 'HB', multiplier: '0.1', decimalPlaces: '1' },
      { machineCode: 'ALT', targetCode: 'SGPT', multiplier: '', decimalPlaces: '' },
    ]);
    setShowAnalyzerModal(true);
  };

  const openEditAnalyzer = (a: LabAnalyzer) => {
    setEditingAnalyzer(a);
    setAnCode(a.code);
    setAnName(a.name);
    setAnMfg(a.manufacturer ?? '');
    setAnProto(a.protocol);
    setAnConn(a.connectionInfo ?? '');
    setAnAutoApply(a.autoApply);
    setAnBidirectional(a.bidirectionalEnabled);
    setAnQcPrefix(a.qcBarcodePrefix ?? 'QC');
    setMappingRows(parseMappingRows(a.parameterMapJson));
    setShowAnalyzerModal(true);
  };

  const saveAnalyzer = async () => {
    if (!anCode.trim() || !anName.trim()) {
      toast.error('Analyzer code and name are required');
      return;
    }
    setSavingAnalyzer(true);
    try {
      const payload = {
        code: anCode.trim(),
        name: anName.trim(),
        manufacturer: anMfg.trim() || undefined,
        protocol: anProto,
        connectionInfo: anConn.trim() || undefined,
        parameterMapJson: serializeMappingRows(mappingRows),
        autoApply: anAutoApply,
        bidirectionalEnabled: anBidirectional,
        qcBarcodePrefix: anQcPrefix.trim() || 'QC',
        active: true,
      };
      if (editingAnalyzer) {
        await pathologyOpsApi.updateAnalyzer(editingAnalyzer.id, payload);
        toast.success('Analyzer configuration & parameter mapping saved');
      } else {
        await pathologyOpsApi.createAnalyzer(payload);
        toast.success('Analyzer registered');
      }
      setShowAnalyzerModal(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save analyzer');
    } finally {
      setSavingAnalyzer(false);
    }
  };

  const downloadBridgeConfig = (a: LabAnalyzer) => {
    const serverUrl = typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com';
    const transport =
      a.protocol === 'HL7'
        ? 'TCP_HL7'
        : /COM\d+|\/dev\/tty/i.test(a.connectionInfo ?? '')
          ? 'SERIAL_ASTM'
          : 'TCP_ASTM';
    const serialMatch = /(COM\d+|\/dev\/tty\S+)/i.exec(a.connectionInfo ?? '');
    const configObj = {
      serverUrl,
      spoolDb: 'spool.db',
      logFile: 'lis-bridge.log',
      analyzers: [
        transport === 'SERIAL_ASTM'
          ? {
              code: a.code,
              apiKey: a.apiKey,
              transport: 'SERIAL_ASTM',
              serialPort: serialMatch?.[1] ?? 'COM1',
              baudRate: 9600,
            }
          : {
              code: a.code,
              apiKey: a.apiKey,
              transport,
              listenHost: '0.0.0.0',
              listenPort: extractPort(a.connectionInfo, transport === 'TCP_HL7' ? 5001 : 5000),
            },
      ],
    };
    const blob = new Blob([JSON.stringify(configObj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lis-bridge-${a.code.toLowerCase()}.config.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Downloaded edge bridge config for ${a.code}`);
  };

  const loadSampleTemplate = (fmt: 'HL7' | 'ASTM') => {
    const bc = ingBarcode || samples[0]?.accessionNumber || 'ACC-2083-0001';
    setIngFormat(fmt);
    if (fmt === 'HL7') {
      setIngRaw(
        [
          `MSH|^~\\&|Mindray|BC-5300|LabOS|LAB|20261208103000||ORU^R01|MSG1001|P|2.3.1`,
          `PID|1||MRN000001||Demo^Patient`,
          `OBR|1||${bc}|CBC^Complete Blood Count`,
          `OBX|1|NM|WBC^White Blood Cells||7.4|10^9/L|4.0-11.0|N|||F`,
          `OBX|2|NM|HGB^Hemoglobin||138|g/L|120-160|N|||F`,
          `OBX|3|NM|PLT^Platelets||248|10^9/L|150-450|N|||F`,
        ].join('\n'),
      );
    } else {
      setIngRaw(
        [
          `H|\\^&|||Erba^XL-200|||||||P|1`,
          `P|1|MRN000001|||Demo^Patient`,
          `O|1|${bc}^R1^01||^^^ALT\\^^^AST|R`,
          `R|1|^^^ALT^1|32|U/L||N||F`,
          `R|2|^^^AST^1|26|U/L||N||F`,
          `L|1|N`,
        ].join('\n'),
      );
    }
  };

  const submitIngest = async () => {
    if (!ingAnalyzerId) {
      toast.error('Please select an analyzer');
      return;
    }
    setIngesting(true);
    try {
      if (ingFormat === 'JSON') {
        const parsed = JSON.parse(ingJson) as Record<string, string>;
        const res = await pathologyOpsApi.ingestAnalyzerPayload({
          analyzerId: Number(ingAnalyzerId),
          sampleBarcode: ingBarcode.trim(),
          format: 'JSON',
          results: parsed,
        });
        toast.success(`Ingested ${res.length} specimen batch(es) — status: ${res.map((r) => r.status).join(', ')}`);
      } else {
        if (!ingRaw.trim()) {
          toast.error(`Paste a valid ${ingFormat} payload`);
          setIngesting(false);
          return;
        }
        const res = await pathologyOpsApi.ingestAnalyzerPayload({
          analyzerId: Number(ingAnalyzerId),
          sampleBarcode: ingBarcode.trim() || undefined,
          format: ingFormat,
          rawPayload: ingRaw,
        });
        toast.success(`Parsed & queued ${res.length} specimen batch(es) (${res.map((r) => r.status).join(', ')})`);
      }
      setShowIngestModal(false);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Invalid payload — verify format & JSON syntax');
    } finally {
      setIngesting(false);
    }
  };

  const runApplyMessage = async (m: LabAnalyzerMessage) => {
    setApplyingId(m.id);
    try {
      const updated = await pathologyOpsApi.markMessageApplied(m.id);
      if (updated.status === 'APPLIED') {
        toast.success(updated.statusNote || 'Applied readings to lab results');
      } else if (updated.status === 'PARTIAL') {
        toast.success(updated.statusNote || 'Partially applied — map remaining codes and reprocess');
      } else {
        toast.error(updated.statusNote || `Status: ${updated.status}`);
      }
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to apply readings');
    } finally {
      setApplyingId(null);
    }
  };

  const runWorklistLookup = async () => {
    if (!wlAnalyzerId || !wlBarcode.trim()) {
      toast.error('Select an analyzer and sample barcode');
      return;
    }
    setWlLoading(true);
    try {
      const res = await pathologyOpsApi.queryWorklist(Number(wlAnalyzerId), wlBarcode.trim());
      setWlResult(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Worklist query failed');
    } finally {
      setWlLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 2xl:grid-cols-12">
        {/* Connected Analyzers */}
        <Card className="min-w-0 2xl:col-span-4">
          <div className="border-b border-border/80 px-4 py-3.5 space-y-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">Connected Lab Analyzers</h3>
              <p className="mt-0.5 text-xs text-muted break-words">
                Push: <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[11px]">POST /api/lis/ingest</code> · Worklist:{' '}
                <code className="rounded bg-surface-muted px-1 py-0.5 font-mono text-[11px]">GET /api/lis/worklist/{'{barcode}'}</code>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (analyzers[0] && !wlAnalyzerId) setWlAnalyzerId(String(analyzers[0].id));
                  setWlResult(null);
                  setShowWorklistModal(true);
                }}
              >
                <Search className="h-3.5 w-3.5" /> Host-Query
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  if (analyzers[0] && !ingAnalyzerId) setIngAnalyzerId(String(analyzers[0].id));
                  setShowIngestModal(true);
                }}
              >
                <Zap className="h-3.5 w-3.5" /> Test Ingest
              </Button>
              <Button size="sm" onClick={openNewAnalyzer}>
                <Plus className="h-3.5 w-3.5" /> Add Machine
              </Button>
            </div>
          </div>
          <CardBody className="grid grid-cols-1 gap-2.5 md:grid-cols-2 2xl:grid-cols-1">
            {analyzers.length === 0 ? (
              <div className="col-span-full py-8 text-center text-xs text-muted">No analyzers registered yet.</div>
            ) : (
              analyzers.map((a) => {
                const st = connectionStatus(a.lastSeenAt);
                const mapCount = parseMappingRows(a.parameterMapJson).length;
                return (
                  <div key={a.id} className="min-w-0 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-sm text-foreground">{a.name}</span>
                          <span className="font-mono text-[11px] text-muted">({a.code})</span>
                        </div>
                        <div className="text-muted">
                          {a.manufacturer || 'Generic'} · {a.connectionInfo || 'REST Bridge'}
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge tone={st.tone}>
                          {st.online ? <Wifi className="mr-1 inline h-3 w-3" /> : <WifiOff className="mr-1 inline h-3 w-3" />}
                          {st.label}
                        </Badge>
                        <Badge tone="info">{a.protocol}</Badge>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                      {a.autoApply && <Badge tone="success">Auto-Apply ON</Badge>}
                      {a.bidirectionalEnabled && <Badge tone="neutral">Bidirectional Worklist</Badge>}
                      <Badge tone="neutral">{mapCount} Code Map{mapCount === 1 ? '' : 's'}</Badge>
                      {a.qcBarcodePrefix && <Badge tone="neutral">QC: {a.qcBarcodePrefix}*</Badge>}
                    </div>

                    <div className="flex items-center justify-between gap-2 rounded bg-surface px-2 py-1 border border-border/60">
                      <span className="font-mono text-[11px] text-primary truncate" title={a.apiKey}>
                        X-Analyzer-Key: {a.apiKey}
                      </span>
                      <button
                        type="button"
                        className="shrink-0 text-muted hover:text-foreground"
                        title="Copy API Key"
                        onClick={() => {
                          void navigator.clipboard.writeText(a.apiKey);
                          toast.success('Analyzer API key copied');
                        }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-1.5 pt-0.5">
                      <Button size="sm" variant="ghost" onClick={() => downloadBridgeConfig(a)}>
                        <Download className="h-3.5 w-3.5" /> Bridge Config
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => openEditAnalyzer(a)}>
                        <Settings2 className="h-3.5 w-3.5" /> Configure &amp; Map
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardBody>
        </Card>

        {/* Incoming LIS Result Queue */}
        <Card className="min-w-0 2xl:col-span-8">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/80 px-4 py-3.5">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground">Incoming LIS Result Queue</h3>
              <p className="mt-0.5 text-xs text-muted">
                Auto-matched to lab samples &amp; results with safety checks against approved reports
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="w-40">
                <Select
                  value={msgStatusFilter}
                  onChange={(e) => set({ msgStatus: e.target.value })}
                  options={[
                    { value: 'ALL', label: 'All Statuses' },
                    { value: 'RECEIVED', label: 'Pending Review' },
                    { value: 'APPLIED', label: 'Applied' },
                    { value: 'PARTIAL', label: 'Partial Match' },
                    { value: 'UNMATCHED', label: 'Unmatched' },
                    { value: 'CONFLICT', label: 'Conflict (Locked)' },
                    { value: 'QC_LOGGED', label: 'QC Runs' },
                  ]}
                />
              </div>
              <Button size="sm" variant="ghost" onClick={() => void onRefresh()} title="Refresh LIS queue">
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full table-fixed text-xs">
              <thead className="border-b border-border/70 bg-surface-muted/40 text-[11px] uppercase tracking-wider text-muted">
                <tr>
                  <th className="w-[18%] px-3 py-2.5 text-left">Barcode &amp; Patient</th>
                  <th className="w-[20%] px-3 py-2.5 text-left">Analyzer</th>
                  <th className="w-[30%] px-3 py-2.5 text-left">Readings / Unmapped</th>
                  <th className="w-[14%] px-3 py-2.5 text-center">Status</th>
                  <th className="w-[18%] px-3 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/70">
                {filteredMessages.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted">
                      No LIS messages match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredMessages.map((m) => (
                    <tr key={m.id} className="hover:bg-surface-muted/35">
                      <td className="px-3 py-2.5 align-top">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-semibold text-foreground">{m.sampleBarcode}</span>
                          <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted-foreground">
                            {m.messageFormat || 'JSON'}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-muted" title={m.matchedPatientName || 'Not matched to sample yet'}>
                          {m.qc
                            ? 'Quality Control Sample'
                            : m.matchedPatientName
                              ? `${m.matchedPatientName}${m.matchedCount > 0 ? ` · ${m.matchedCount} matched` : ''}`
                              : 'Not matched to sample yet'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-medium text-foreground truncate" title={m.analyzerName}>
                          {m.analyzerName}
                        </div>
                        <div className="mt-0.5 text-[11px] text-muted tabular-nums">
                          {new Date(m.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 align-top">
                        <div className="font-mono text-[11px] text-foreground truncate" title={m.parsedResultsJson}>
                          {m.parsedResultsJson}
                        </div>
                        {m.unmatchedCodes && (
                          <div className="mt-0.5 text-[11px] font-medium text-amber-600 dark:text-amber-400 truncate" title={m.unmatchedCodes}>
                            Unmapped: {m.unmatchedCodes}
                          </div>
                        )}
                        {m.statusNote && !m.unmatchedCodes && (
                          <div className="mt-0.5 text-[11px] text-muted truncate" title={m.statusNote}>
                            {m.statusNote}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 align-top text-center">
                        <Badge tone={messageStatusTone(m.status)}>{m.status}</Badge>
                      </td>
                      <td className="px-3 py-2.5 align-top text-right">
                        <div className="inline-flex items-center justify-end gap-1">
                          <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setInspectMsg(m)} title="Inspect raw payload & match log">
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {!m.qc && m.status !== 'APPLIED' && (
                            <Button
                              size="sm"
                              className="h-7 px-2.5 text-[11px]"
                              variant={m.status === 'RECEIVED' ? 'primary' : 'secondary'}
                              loading={applyingId === m.id}
                              onClick={() => void runApplyMessage(m)}
                            >
                              {m.status === 'RECEIVED' ? 'Apply' : 'Reprocess'}
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      </div>

      {/* Modal 1: Add / Configure Analyzer & Parameter Mapping */}
      <Modal
        open={showAnalyzerModal}
        confirmClose={analyzerFormDirty}
        onClose={() => setShowAnalyzerModal(false)}
        title={editingAnalyzer ? `Configure Analyzer — ${editingAnalyzer.code}` : 'Register Lab Analyzer'}
        description="Configure instrument protocol, network endpoint, auto-apply rules, and catalog parameter code mappings."
        icon={<Settings2 className="h-4 w-4" />}
        badge={
          editingAnalyzer ? (
            <Badge tone="info">{editingAnalyzer.protocol}</Badge>
          ) : (
            <Badge tone="neutral">NEW INSTRUMENT</Badge>
          )
        }
        size="xl"
        footer={
          <div className="flex w-full flex-col-reverse gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              {editingAnalyzer && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => setRotateKeyOpen(true)}
                >
                  <KeyRound className="h-3.5 w-3.5" /> Rotate API Key
                </Button>
              )}
            </div>
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
              <AnalyzerCancelButton />
              <Button className="w-full sm:w-auto" loading={savingAnalyzer} onClick={saveAnalyzer}>
                {editingAnalyzer ? 'Save Configuration' : 'Register Analyzer'}
              </Button>
            </div>
          </div>
        }
      >
        <div className="space-y-4">
          <ModalSection
            title="Instrument Identity & Connection"
            description="Machine metadata and ASTM / HL7 / REST transport settings."
            icon={<Wifi className="h-3.5 w-3.5" />}
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
              <div className="lg:col-span-3">
                <Input
                  label="Analyzer Code *"
                  placeholder="BC-5300"
                  disabled={Boolean(editingAnalyzer)}
                  value={anCode}
                  onChange={(e) => setAnCode(e.target.value)}
                />
              </div>
              <div className="lg:col-span-6">
                <Input
                  label="Analyzer Name *"
                  placeholder="Mindray BC-5300 Hematology"
                  value={anName}
                  onChange={(e) => setAnName(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <Input label="Manufacturer" placeholder="Mindray / Erba" value={anMfg} onChange={(e) => setAnMfg(e.target.value)} />
              </div>

              <div className="lg:col-span-4">
                <Select
                  label="Protocol"
                  value={anProto}
                  onChange={(e) => setAnProto(e.target.value)}
                  options={[
                    { value: 'ASTM', label: 'ASTM E1381 / E1394' },
                    { value: 'HL7', label: 'HL7 v2.x (MLLP)' },
                    { value: 'REST_JSON', label: 'REST JSON Push' },
                  ]}
                />
              </div>
              <div className="lg:col-span-5">
                <Input
                  label="LAN IP:Port or COM Port"
                  placeholder="TCP 192.168.1.50:5000 or COM1"
                  value={anConn}
                  onChange={(e) => setAnConn(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-3">
                <Input
                  label="QC Barcode Prefix"
                  placeholder="QC"
                  value={anQcPrefix}
                  onChange={(e) => setAnQcPrefix(e.target.value)}
                />
              </div>
            </div>
          </ModalSection>

          <ModalSection
            title="Automation & Bidirectional Policies"
            description="Control direct result application and live worklist queries."
            icon={<Zap className="h-3.5 w-3.5" />}
          >
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <ModalToggleCard
                checked={anAutoApply}
                onChange={setAnAutoApply}
                title="Auto-Apply Matched Readings"
                description="Writes matched machine values directly into Lab Results (verified & approved reports remain locked)."
              />
              <ModalToggleCard
                checked={anBidirectional}
                onChange={setAnBidirectional}
                title="Bidirectional Host-Query Worklist"
                description="Allows analyzer to pull ordered tests via GET /api/lis/worklist/{barcode}."
              />
            </div>
          </ModalSection>

          <ModalSection
            title="Machine Parameter Code Mapping & Unit Conversion"
            description={
              <>
                Map analyzer codes (e.g. <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">HGB</code>,{' '}
                <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">ALT</code>) to catalog parameters with optional unit multiplier (e.g.{' '}
                <code className="rounded bg-surface px-1 py-0.5 font-mono text-[11px]">0.1</code> for g/L → g/dL).
              </>
            }
            icon={<Activity className="h-3.5 w-3.5" />}
            action={
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() =>
                  setMappingRows((prev) => [...prev, { machineCode: '', targetCode: '', multiplier: '', decimalPlaces: '' }])
                }
              >
                <Plus className="h-3.5 w-3.5" /> Add Mapping
              </Button>
            }
          >
            {mappingRows.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border bg-surface/70 px-4 py-5 text-center text-xs text-muted">
                No custom mappings — analyzer codes will match catalog parameter codes directly (case-insensitive).
              </div>
            ) : (
              <div className="space-y-2">
                {/* Desktop Column Header */}
                <div className="hidden md:grid md:grid-cols-[minmax(120px,1.1fr)_minmax(220px,2.5fr)_110px_90px_40px] items-center gap-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-muted">
                  <span>Machine Code</span>
                  <span>Lab Parameter (Searchable)</span>
                  <span>Multiplier</span>
                  <span className="text-center">Decimals</span>
                  <span className="sr-only">Actions</span>
                </div>

                <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
                  {mappingRows.map((row, idx) => (
                    <div
                      key={idx}
                      className="grid grid-cols-1 gap-2.5 rounded-xl border border-border/80 bg-surface p-3 shadow-[0_1px_2px_rgba(15,23,42,0.03)] md:grid-cols-[minmax(120px,1.1fr)_minmax(220px,2.5fr)_110px_90px_40px] md:items-center md:p-2.5"
                    >
                      <div>
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted md:hidden">
                          Machine Code
                        </span>
                        <Input
                          inputSize="sm"
                          placeholder="HGB"
                          className="font-mono"
                          value={row.machineCode}
                          onChange={(e) =>
                            setMappingRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, machineCode: e.target.value } : r)),
                            )
                          }
                        />
                      </div>

                      <div>
                        <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted md:hidden">
                          Lab Parameter (Searchable)
                        </span>
                        <Combobox
                          size="sm"
                          value={row.targetCode}
                          onChange={(val) =>
                            setMappingRows((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, targetCode: val } : r)),
                            )
                          }
                          placeholder="Pick lab parameter…"
                          options={
                            row.targetCode && !paramComboboxOptions.some((o) => o.value === row.targetCode)
                              ? [{ value: row.targetCode, label: row.targetCode }, ...paramComboboxOptions]
                              : paramComboboxOptions
                          }
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 md:contents">
                        <div>
                          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted md:hidden">
                            Multiplier
                          </span>
                          <Input
                            inputSize="sm"
                            placeholder="1.0"
                            type="number"
                            step="any"
                            className="tabular-nums"
                            value={row.multiplier}
                            onChange={(e) =>
                              setMappingRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, multiplier: e.target.value } : r)),
                              )
                            }
                          />
                        </div>

                        <div>
                          <span className="mb-1 block text-[11px] font-semibold uppercase tracking-wide text-muted md:hidden">
                            Decimals
                          </span>
                          <Input
                            inputSize="sm"
                            placeholder="1"
                            type="number"
                            min={0}
                            max={6}
                            className="text-center tabular-nums"
                            value={row.decimalPlaces}
                            onChange={(e) =>
                              setMappingRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, decimalPlaces: e.target.value } : r)),
                              )
                            }
                          />
                        </div>
                      </div>

                      <div className="flex justify-end md:justify-center">
                        <button
                          type="button"
                          onClick={() => setMappingRows((prev) => prev.filter((_, i) => i !== idx))}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-muted transition-colors hover:border-danger/25 hover:bg-danger/10 hover:text-danger"
                          aria-label="Remove mapping"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </ModalSection>
        </div>
      </Modal>

      {/* Modal 2: Test LIS Ingest (JSON / Raw HL7 v2.x / Raw ASTM E1394) */}
      <Modal
        open={showIngestModal}
        onClose={() => setShowIngestModal(false)}
        title="Test LIS Analyzer Ingest"
        description="Simulate an incoming Structured JSON, HL7 v2.x ORU^R01, or ASTM E1394 result frame from a lab analyzer."
        icon={<Zap className="h-4 w-4" />}
        badge={<Badge tone="info">{ingFormat}</Badge>}
        size="lg"
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowIngestModal(false)}>Cancel</Button>
            <Button loading={ingesting} onClick={submitIngest}>
              Ingest &amp; Parse Payload
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Combobox
              label="Analyzer *"
              value={ingAnalyzerId}
              onChange={setIngAnalyzerId}
              placeholder="Select analyzer…"
              options={analyzers.map((a) => ({
                value: String(a.id),
                label: a.name,
                description: `${a.protocol} · ${a.autoApply ? 'Auto-Apply ON' : 'Manual Review'}`,
                badge: a.code,
              }))}
            />
            <Combobox
              label="Pick Registered Sample Barcode"
              value={ingBarcode}
              onChange={setIngBarcode}
              placeholder="Search sample by accession or patient…"
              options={sampleComboboxOptions}
            />
          </div>

          <Input
            label="Or Type / Override Barcode (optional for HL7/ASTM if inside OBR/O segment)"
            placeholder="ACC-2083-0001 or QC-LEVEL1"
            value={ingBarcode}
            onChange={(e) => setIngBarcode(e.target.value)}
          />

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
            <div className="flex gap-1.5">
              {(['JSON', 'HL7', 'ASTM'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setIngFormat(fmt)}
                  className={`rounded-md px-3 py-1 text-xs font-semibold ${
                    ingFormat === fmt ? 'bg-primary text-primary-foreground' : 'bg-surface-muted text-muted hover:text-foreground'
                  }`}
                >
                  {fmt === 'JSON' ? 'Structured JSON' : fmt === 'HL7' ? 'Raw HL7 v2.x (ORU^R01)' : 'Raw ASTM E1394'}
                </button>
              ))}
            </div>
            {ingFormat !== 'JSON' && (
              <Button size="sm" variant="ghost" onClick={() => loadSampleTemplate(ingFormat)}>
                Load Sample {ingFormat} Frame
              </Button>
            )}
          </div>

          {ingFormat === 'JSON' ? (
            <Textarea
              label="Parsed Readings (JSON) *"
              value={ingJson}
              onChange={(e) => setIngJson(e.target.value)}
              rows={4}
            />
          ) : (
            <Textarea
              label={`Raw ${ingFormat} Analyzer Frame *`}
              value={ingRaw}
              onChange={(e) => setIngRaw(e.target.value)}
              rows={7}
              placeholder={
                ingFormat === 'HL7'
                  ? 'MSH|^~\\&|Mindray|BC-5300|LabOS|LAB|...\nOBR|1||ACC-2083-0001|CBC\nOBX|1|NM|WBC||7.4|...'
                  : 'H|\\^&|||Erba^XL-200|||||||P|1\nO|1|ACC-2083-0001||^^^ALT|R\nR|1|^^^ALT^1|32|U/L||N||F\nL|1|N'
              }
            />
          )}
        </div>
      </Modal>

      {/* Modal 3: Bidirectional Host-Query Worklist Tester */}
      <Modal
        open={showWorklistModal}
        onClose={() => setShowWorklistModal(false)}
        title="Bidirectional Host-Query Worklist Lookup"
        description="Simulates an analyzer scanning a tube barcode and querying ordered tests & reverse-mapped machine codes."
        icon={<Search className="h-4 w-4" />}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setShowWorklistModal(false)}>Close</Button>}
      >
        <div className="space-y-3">
          <p className="text-xs text-muted">
            Simulates an analyzer scanning a sample tube barcode and querying <code>GET /api/lis/worklist/&#123;barcode&#125;</code> for ordered tests &amp; reverse-mapped machine codes.
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Combobox
              label="Analyzer *"
              value={wlAnalyzerId}
              onChange={setWlAnalyzerId}
              placeholder="Select analyzer…"
              options={analyzers.map((a) => ({ value: String(a.id), label: a.name, badge: a.code }))}
            />
            <Combobox
              label="Sample Barcode *"
              value={wlBarcode}
              onChange={setWlBarcode}
              placeholder="Search collected/received sample…"
              options={sampleComboboxOptions}
            />
          </div>
          <Button loading={wlLoading} onClick={runWorklistLookup}>
            <Activity className="h-4 w-4" /> Query Worklist
          </Button>

          {wlResult && (
            <div className="space-y-3 rounded-lg border border-border bg-surface-muted/20 p-3 text-xs">
              {!wlResult.found ? (
                <div className="font-medium text-danger">No sample found for barcode: {wlResult.sampleBarcode}</div>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2">
                    <div><strong>Patient:</strong> {wlResult.patientName} ({wlResult.patientMrn})</div>
                    <div><strong>Sample:</strong> {wlResult.sampleBarcode} ({wlResult.sampleStatus})</div>
                    <div><strong>Order:</strong> {wlResult.orderNumber}</div>
                    <div><strong>Specimen:</strong> {wlResult.specimenType?.replace(/_/g, ' ')}</div>
                  </div>
                  <div>
                    <div className="font-semibold uppercase text-muted mb-1">Ordered Tests &amp; Machine Codes</div>
                    <div className="space-y-1">
                      {wlResult.tests.map((t, i) => (
                        <div key={i} className="rounded border border-border bg-surface px-2.5 py-1.5">
                          <span className="font-semibold">{t.testName}</span>{' '}
                          <span className="font-mono text-muted">({t.testCode})</span>
                          <div className="mt-0.5 font-mono text-[11px] text-primary">
                            Machine Codes: {t.machineCodes.join(', ') || '—'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                  {wlResult.astmOrderSnippet && (
                    <div>
                      <div className="font-semibold uppercase text-muted mb-1">ASTM Host-Query Response Frame</div>
                      <pre className="overflow-x-auto rounded bg-gray-900 p-2 font-mono text-[11px] text-emerald-300">
                        {wlResult.astmOrderSnippet}
                      </pre>
                    </div>
                  )}
                  {wlResult.hl7OrmSnippet && (
                    <div>
                      <div className="font-semibold uppercase text-muted mb-1">HL7 ORM^O01 Order Frame</div>
                      <pre className="overflow-x-auto rounded bg-gray-900 p-2 font-mono text-[11px] text-sky-300">
                        {wlResult.hl7OrmSnippet}
                      </pre>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </Modal>

      {/* Modal 4: Inspect Raw LIS Message */}
      <Modal
        open={Boolean(inspectMsg)}
        onClose={() => setInspectMsg(null)}
        title={inspectMsg ? `LIS Message #${inspectMsg.id} — ${inspectMsg.sampleBarcode}` : 'Inspect Message'}
        description="Inspect parsed readings, mapping diagnostics, and raw instrument wire frame."
        icon={<Eye className="h-4 w-4" />}
        badge={inspectMsg ? <Badge tone="info">{inspectMsg.messageFormat}</Badge> : undefined}
        size="lg"
        footer={<Button variant="secondary" onClick={() => setInspectMsg(null)}>Close</Button>}
      >
        {inspectMsg && (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded border border-border bg-surface-muted/30 p-3">
              <div><strong>Analyzer:</strong> {inspectMsg.analyzerName}</div>
              <div><strong>Format:</strong> {inspectMsg.messageFormat}</div>
              <div><strong>Matched Patient:</strong> {inspectMsg.matchedPatientName || '—'}</div>
              <div><strong>Matched Readings:</strong> {inspectMsg.matchedCount}</div>
              <div className="col-span-2"><strong>Status Note:</strong> {inspectMsg.statusNote || '—'}</div>
              {inspectMsg.unmatchedCodes && (
                <div className="col-span-2 text-amber-700">
                  <strong>Unmapped Codes:</strong> {inspectMsg.unmatchedCodes}
                </div>
              )}
            </div>
            <div>
              <div className="mb-1 font-semibold uppercase text-muted">Parsed Readings JSON</div>
              <pre className="overflow-x-auto rounded border border-border bg-surface-muted/40 p-2.5 font-mono text-[11px]">
                {inspectMsg.parsedResultsJson}
              </pre>
            </div>
            {inspectMsg.rawPayload && (
              <div>
                <div className="mb-1 font-semibold uppercase text-muted">Raw Wire Frame</div>
                <pre className="max-h-60 overflow-auto rounded bg-gray-900 p-2.5 font-mono text-[11px] text-gray-100 whitespace-pre-wrap">
                  {inspectMsg.rawPayload}
                </pre>
              </div>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={rotateKeyOpen}
        onClose={() => setRotateKeyOpen(false)}
        onConfirm={rotateAnalyzerKey}
        title="Rotate this analyzer's API key?"
        message={`The bridge for ${editingAnalyzer?.name ?? 'this analyzer'} stops authenticating the moment the key changes, and no results arrive until you download the new Bridge Config and restart it.`}
        confirmLabel="Rotate key"
        tone="danger"
      />
    </div>
  );
}
