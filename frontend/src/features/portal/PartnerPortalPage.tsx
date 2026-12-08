import { useCallback, useEffect, useMemo, useState, type ChangeEvent } from 'react';
import { useParams } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  Plus,
  RefreshCw,
  Search,
  Send,
  Truck,
  Upload,
  XCircle,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Modal } from '@/components/ui/Modal';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import type { LabOutsourceOrder, PartnerPortalSummary } from '@/features/pathologyOps/types';

type PortalTab = 'sent' | 'received' | 'catalog';

function statusTone(status: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'REPORTED':
      return 'success';
    case 'RECEIVED_AT_LAB':
    case 'RECEIVED':
    case 'PROCESSING':
      return 'info';
    case 'DISPATCHED':
    case 'SUBMITTED':
    case 'PENDING':
      return 'warning';
    case 'REJECTED':
    case 'CANCELLED':
      return 'danger';
    default:
      return 'neutral';
  }
}

function statusLabel(status: string): string {
  switch (status) {
    case 'SUBMITTED':
      return 'Booked / Ready to Send';
    case 'PENDING':
      return 'Pending Dispatch';
    case 'DISPATCHED':
      return 'In Transit (Dispatched)';
    case 'RECEIVED_AT_LAB':
    case 'RECEIVED':
      return 'Received at Lab';
    case 'PROCESSING':
      return 'Processing / Testing';
    case 'REPORTED':
      return 'Report Ready';
    case 'REJECTED':
      return 'Sample Rejected';
    case 'CANCELLED':
      return 'Cancelled';
    default:
      return status;
  }
}

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export function PartnerPortalPage() {
  const { token } = useParams<{ token: string }>();
  const toast = useToast();

  const [data, setData] = useState<PartnerPortalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<PortalTab>('sent');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Send Sample Modal (Client -> Host Lab)
  const [showSendModal, setShowSendModal] = useState(false);
  const [sTestId, setSTestId] = useState('');
  const [sTestName, setSTestName] = useState('');
  const [sSpecimen, setSSpecimen] = useState('BLOOD_SERUM');
  const [sPriority, setSPriority] = useState('ROUTINE');
  const [sBarcode, setSBarcode] = useState('');
  const [sPatient, setSPatient] = useState('');
  const [sAgeSex, setSAgeSex] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sCourier, setSCourier] = useState('');
  const [sTracking, setSTracking] = useState('');
  const [sNotes, setSNotes] = useState('');
  const [sMarkDispatched, setSMarkDispatched] = useState(true);
  const [submittingSend, setSubmittingSend] = useState(false);

  // Dispatch Modal (for SUBMITTED inbound sample)
  const [dispatchTarget, setDispatchTarget] = useState<LabOutsourceOrder | null>(null);
  const [dCourier, setDCourier] = useState('');
  const [dTracking, setDTracking] = useState('');

  // Submit Report Modal (for OUTBOUND sample received by Reference Lab / Partner Hospital)
  const [reportTarget, setReportTarget] = useState<LabOutsourceOrder | null>(null);
  const [rRef, setRRef] = useState('');
  const [rUrl, setRUrl] = useState('');
  const [rSummary, setRSummary] = useState('');
  const [rFileName, setRFileName] = useState('');
  const [rFileDataUri, setRFileDataUri] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // View Report Modal
  const [viewReport, setViewReport] = useState<LabOutsourceOrder | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    setError(null);
    try {
      const res = await pathologyOpsApi.partnerPortalSummary(token);
      setData(res);
      // If this partner is strictly a reference lab with outbound transfers and no inbound yet, default to received tab
      if (res.partner.partnerType === 'REFERENCE_LAB' && res.inboundTransfers.length === 0 && res.outboundTransfers.length > 0) {
        setTab('received');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load partner portal. Check your link or contact the lab.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void load();
  }, [load]);

  const catalogOptions = useMemo(
    () =>
      (data?.catalog ?? []).map((t) => ({
        value: String(t.id),
        label: `${t.name} (${t.code})`,
        description: `${t.departmentName} · B2B Rate: ${formatMoney(t.partnerPrice)} (Retail ${formatMoney(t.retailPrice)})`,
        badge: t.code,
      })),
    [data?.catalog],
  );

  const selectedCatalogTest = useMemo(
    () => (data?.catalog ?? []).find((c) => String(c.id) === sTestId) ?? null,
    [data?.catalog, sTestId],
  );

  const filterList = useCallback(
    (list: LabOutsourceOrder[]) => {
      const q = searchQuery.trim().toLowerCase();
      return list.filter((item) => {
        if (statusFilter !== 'ALL' && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.outsourceNumber.toLowerCase().includes(q) ||
          item.sampleBarcode.toLowerCase().includes(q) ||
          item.patientName.toLowerCase().includes(q) ||
          item.testName.toLowerCase().includes(q)
        );
      });
    },
    [searchQuery, statusFilter],
  );

  const filteredInbound = useMemo(() => filterList(data?.inboundTransfers ?? []), [data?.inboundTransfers, filterList]);
  const filteredOutbound = useMemo(() => filterList(data?.outboundTransfers ?? []), [data?.outboundTransfers, filterList]);
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return data?.catalog ?? [];
    return (data?.catalog ?? []).filter(
      (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q) || c.departmentName.toLowerCase().includes(q),
    );
  }, [data?.catalog, catalogSearch]);

  const openSendModal = (presetTestId?: string) => {
    setSBarcode('');
    setSPatient('');
    setSAgeSex('');
    setSPhone('');
    setSCourier('');
    setSTracking('');
    setSNotes('');
    setSPriority('ROUTINE');
    setSMarkDispatched(true);
    if (presetTestId) {
      const match = data?.catalog.find((c) => String(c.id) === presetTestId);
      setSTestId(presetTestId);
      setSTestName(match ? `${match.name} (${match.code})` : '');
      setSSpecimen(match?.specimenType ?? 'BLOOD_SERUM');
    } else {
      setSTestId('');
      setSTestName('');
      setSSpecimen('BLOOD_SERUM');
    }
    setShowSendModal(true);
  };

  const handleSendSample = async () => {
    if (!token || !sPatient.trim() || !sTestName.trim()) {
      toast.error('Patient name and test name are required');
      return;
    }
    setSubmittingSend(true);
    try {
      await pathologyOpsApi.partnerPortalSendSample(token, {
        sampleBarcode: sBarcode.trim() || undefined,
        patientName: sPatient.trim(),
        patientAgeSex: sAgeSex.trim() || undefined,
        patientPhone: sPhone.trim() || undefined,
        testId: sTestId ? Number(sTestId) : undefined,
        testName: sTestName.trim(),
        specimenType: sSpecimen,
        priority: sPriority,
        courierName: sCourier.trim() || undefined,
        courierTracking: sTracking.trim() || undefined,
        markDispatched: sMarkDispatched,
        notes: sNotes.trim() || undefined,
      });
      toast.success('Sample transfer submitted to laboratory');
      setShowSendModal(false);
      setTab('sent');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to submit sample transfer');
    } finally {
      setSubmittingSend(false);
    }
  };

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_000_000) {
      toast.error('Report file must be under 3 MB');
      return;
    }
    setRFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setRFileDataUri(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleSubmitPartnerReport = async () => {
    if (!token || !reportTarget) return;
    if (!rRef.trim() && !rFileDataUri && !rSummary.trim() && !rUrl.trim()) {
      toast.error('Attach a PDF/image report, report link, reference #, or findings summary');
      return;
    }
    setSubmittingReport(true);
    try {
      await pathologyOpsApi.partnerPortalUpdateTransfer(token, reportTarget.id, {
        status: 'REPORTED',
        externalReportRef: rRef.trim() || undefined,
        reportUrl: rUrl.trim() || undefined,
        reportFileName: rFileName || undefined,
        reportFileDataUri: rFileDataUri || undefined,
        reportSummary: rSummary.trim() || undefined,
      });
      toast.success('Report submitted back to sending hospital');
      setReportTarget(null);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to submit report');
    } finally {
      setSubmittingReport(false);
    }
  };

  const quickUpdateStatus = async (item: LabOutsourceOrder, status: string, notes?: string) => {
    if (!token) return;
    try {
      await pathologyOpsApi.partnerPortalUpdateTransfer(token, item.id, { status, notes });
      toast.success(`Updated ${item.outsourceNumber} → ${statusLabel(status)}`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  };

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
        <LoadingState label="Loading B2B Client & Hospital Portal…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <ErrorState message={error || 'Invalid partner portal link'} onRetry={load} />
        </div>
      </div>
    );
  }

  const { hostLab, partner, inboundTransfers, outboundTransfers } = data;
  const allTransfers = [...inboundTransfers, ...outboundTransfers];
  const inProgressCount = allTransfers.filter((t) =>
    ['SUBMITTED', 'PENDING', 'DISPATCHED', 'RECEIVED_AT_LAB', 'RECEIVED', 'PROCESSING'].includes(t.status),
  ).length;
  const reportedCount = allTransfers.filter((t) => t.status === 'REPORTED').length;

  return (
    <div className="min-h-screen bg-surface-muted/60">
      {/* Branded Masthead */}
      <header className="border-b border-border bg-surface shadow-sm">
        <div className="h-1.5 bg-[hsl(var(--brand-600))]" />
        <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {hostLab.logoDataUri ? (
              <img src={hostLab.logoDataUri} alt={hostLab.name} className="h-11 w-11 rounded-lg object-contain border border-border bg-white p-1" />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FlaskConical className="h-6 w-6" />
              </div>
            )}
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-foreground">{hostLab.name}</h1>
                <Badge tone="info">B2B Client &amp; Hospital Portal</Badge>
              </div>
              <p className="text-xs text-muted">
                {[hostLab.addressLine, hostLab.city, hostLab.phone].filter(Boolean).join(' · ') || 'Hospital-to-Hospital Sample Exchange'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface-muted/40 px-3.5 py-2 text-xs">
            <Building2 className="h-4 w-4 text-primary shrink-0" />
            <div>
              <div className="font-bold text-foreground">
                {partner.name} <span className="font-mono text-muted">({partner.code})</span>
              </div>
              <div className="text-[11px] text-muted">
                {partner.partnerType.replace(/_/g, ' ')} · Discount {partner.discountPercent}% · Credit {formatMoney(partner.creditLimit)}
              </div>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 space-y-5">
        {/* KPI Strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <KpiTile label="Samples Sent to Lab" value={String(inboundTransfers.length)} sub="Client → Host Lab" />
          <KpiTile label="Samples Received" value={String(outboundTransfers.length)} sub="Host Lab → Partner" />
          <KpiTile label="Active / In-Progress" value={String(inProgressCount)} sub="Transit or Testing" />
          <KpiTile label="Reports Ready" value={String(reportedCount)} sub="Available to View / Download" accent />
        </div>

        {/* Navigation Tabs + Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setTab('sent')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === 'sent' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted hover:bg-surface hover:text-foreground'
              }`}
            >
              <ArrowUpRight className="h-4 w-4" />
              Sent to {hostLab.name} ({inboundTransfers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('received')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === 'received' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted hover:bg-surface hover:text-foreground'
              }`}
            >
              <ArrowDownLeft className="h-4 w-4" />
              Received from Lab ({outboundTransfers.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                tab === 'catalog' ? 'bg-primary text-primary-foreground shadow-sm' : 'text-muted hover:bg-surface hover:text-foreground'
              }`}
            >
              <FlaskConical className="h-4 w-4" />
              B2B Rate Card ({data.catalog.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => openSendModal()}>
              <Plus className="h-4 w-4" /> Send Sample to Lab
            </Button>
          </div>
        </div>

        {/* Shared Filter Bar for Transfers */}
        {tab !== 'catalog' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by ref #, barcode, patient name, or test…"
                className="h-9 w-full rounded-lg border border-input bg-surface pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
              />
            </div>
            <div className="w-48">
              <Select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                options={[
                  { value: 'ALL', label: 'All Statuses' },
                  { value: 'SUBMITTED', label: 'Booked / Ready' },
                  { value: 'DISPATCHED', label: 'In Transit' },
                  { value: 'RECEIVED_AT_LAB', label: 'Received at Lab' },
                  { value: 'PROCESSING', label: 'Processing' },
                  { value: 'REPORTED', label: 'Report Ready' },
                  { value: 'REJECTED', label: 'Rejected' },
                ]}
              />
            </div>
          </div>
        )}

        {/* TAB 1: SENT TO HOST LAB (INBOUND) */}
        {tab === 'sent' && (
          <Card>
            <CardHeader
              title="Samples Sent to Laboratory"
              description="Send samples from your clinic/hospital, track live reception & processing status, and download verified reports."
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/60 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Ref # &amp; Barcode</th>
                    <th className="px-3 py-2.5 text-left">Patient</th>
                    <th className="px-3 py-2.5 text-left">Test &amp; Specimen</th>
                    <th className="px-3 py-2.5 text-left">Courier / Timeline</th>
                    <th className="px-3 py-2.5 text-right">B2B Rate</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredInbound.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-10 text-center text-muted">
                        No samples sent yet. Click <strong>Send Sample to Lab</strong> above to submit a referral.
                      </td>
                    </tr>
                  ) : (
                    filteredInbound.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-semibold text-primary">{o.outsourceNumber}</div>
                          <div className="font-mono text-[11px] text-muted">{o.sampleBarcode}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-foreground">{o.patientName}</div>
                          <div className="text-[11px] text-muted">
                            {[o.patientAgeSex, o.patientPhone].filter(Boolean).join(' · ') || '—'}
                          </div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-foreground">{o.testName}</div>
                          <div className="text-[11px] text-muted">
                            {o.specimenType?.replace(/_/g, ' ') || 'Specimen'} ·{' '}
                            <span className={o.priority === 'STAT' ? 'font-bold text-danger' : ''}>{o.priority}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-muted">
                          <div>{o.courierName || o.courierTracking ? `${o.courierName || 'Courier'} ${o.courierTracking ? `(${o.courierTracking})` : ''}` : 'Not dispatched'}</div>
                          <div>
                            {o.reportedAt
                              ? `Reported: ${fmtTime(o.reportedAt)}`
                              : o.receivedAt
                                ? `Received: ${fmtTime(o.receivedAt)}`
                                : o.dispatchedAt
                                  ? `Sent: ${fmtTime(o.dispatchedAt)}`
                                  : `Booked: ${fmtTime(o.createdAt)}`}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono tabular-nums">
                          {formatMoney(o.sendOutCost)}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                          {o.status === 'SUBMITTED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setDispatchTarget(o);
                                setDCourier(o.courierName ?? '');
                                setDTracking(o.courierTracking ?? '');
                              }}
                            >
                              <Truck className="h-3.5 w-3.5" /> Dispatch
                            </Button>
                          )}
                          {(o.status === 'REPORTED' || o.reportUrl || o.reportFileDataUri || o.reportSummary) && (
                            <Button size="sm" onClick={() => setViewReport(o)}>
                              <FileText className="h-3.5 w-3.5" /> View Report
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}

        {/* TAB 2: RECEIVED FROM HOST LAB (OUTBOUND TO THIS PARTNER / REFERENCE LAB) */}
        {tab === 'received' && (
          <Card>
            <CardHeader
              title="Samples Sent to You by Laboratory"
              description="Confirm incoming sample receipt, update testing progress, and upload or submit completed reports."
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/60 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Ref # &amp; Barcode</th>
                    <th className="px-3 py-2.5 text-left">Patient</th>
                    <th className="px-3 py-2.5 text-left">Requested Test</th>
                    <th className="px-3 py-2.5 text-left">Courier / Notes</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredOutbound.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-10 text-center text-muted">
                        No samples have been sent to your laboratory yet.
                      </td>
                    </tr>
                  ) : (
                    filteredOutbound.map((o) => (
                      <tr key={o.id}>
                        <td className="px-3 py-2.5">
                          <div className="font-mono font-semibold text-primary">{o.outsourceNumber}</div>
                          <div className="font-mono text-[11px] text-muted">{o.sampleBarcode}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-foreground">{o.patientName}</div>
                          <div className="text-[11px] text-muted">{o.patientAgeSex || '—'}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="font-medium text-foreground">{o.testName}</div>
                          <div className="text-[11px] text-muted">{o.specimenType?.replace(/_/g, ' ') || 'Specimen'} · {o.priority}</div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-muted max-w-xs">
                          <div>{o.courierName || o.courierTracking ? `${o.courierName || ''} ${o.courierTracking || ''}` : '—'}</div>
                          {o.notes && <div className="truncate italic">{o.notes}</div>}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap space-x-1">
                          {(o.status === 'PENDING' || o.status === 'DISPATCHED') && (
                            <>
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => void quickUpdateStatus(o, 'RECEIVED_AT_LAB')}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Receipt
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  const reason = window.prompt('Rejection reason (e.g. hemolyzed, leaked, unlabeled):');
                                  if (reason?.trim()) void quickUpdateStatus(o, 'REJECTED', reason.trim());
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5 text-danger" />
                              </Button>
                            </>
                          )}
                          {(o.status === 'RECEIVED_AT_LAB' || o.status === 'RECEIVED') && (
                            <Button size="sm" variant="secondary" onClick={() => void quickUpdateStatus(o, 'PROCESSING')}>
                              Processing
                            </Button>
                          )}
                          {o.status !== 'REPORTED' && o.status !== 'REJECTED' && (
                            <Button
                              size="sm"
                              onClick={() => {
                                setReportTarget(o);
                                setRRef(o.externalReportRef ?? '');
                                setRUrl(o.reportUrl ?? '');
                                setRSummary(o.reportSummary ?? '');
                                setRFileName(o.reportFileName ?? '');
                                setRFileDataUri(o.reportFileDataUri ?? '');
                              }}
                            >
                              <Upload className="h-3.5 w-3.5" /> Upload Report
                            </Button>
                          )}
                          {o.status === 'REPORTED' && (
                            <Button size="sm" variant="secondary" onClick={() => setViewReport(o)}>
                              <FileText className="h-3.5 w-3.5" /> View Submitted
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}

        {/* TAB 3: B2B NEGOTIATED RATE CARD */}
        {tab === 'catalog' && (
          <Card>
            <CardHeader
              title="Negotiated B2B Test Catalog & Rate Card"
              description={`Prices automatically reflect your ${partner.discountPercent}% partner discount.`}
              action={
                <div className="w-60">
                  <Input
                    placeholder="Search test code or name…"
                    value={catalogSearch}
                    onChange={(e) => setCatalogSearch(e.target.value)}
                  />
                </div>
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/60 uppercase text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left">Code</th>
                    <th className="px-3 py-2 text-left">Investigation</th>
                    <th className="px-3 py-2 text-left">Department &amp; Specimen</th>
                    <th className="px-3 py-2 text-center">TAT</th>
                    <th className="px-3 py-2 text-right">Retail (NPR)</th>
                    <th className="px-3 py-2 text-right">Your B2B Rate</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredCatalog.map((c) => (
                    <tr key={c.id}>
                      <td className="px-3 py-2 font-mono font-semibold text-primary">{c.code}</td>
                      <td className="px-3 py-2 font-medium text-foreground">{c.name}</td>
                      <td className="px-3 py-2 text-muted">
                        {c.departmentName} · {c.specimenType.replace(/_/g, ' ')}
                      </td>
                      <td className="px-3 py-2 text-center text-muted">{c.turnaroundHours ? `${c.turnaroundHours}h` : '—'}</td>
                      <td className="px-3 py-2 text-right font-mono text-muted line-through">{formatMoney(c.retailPrice)}</td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-foreground">{formatMoney(c.partnerPrice)}</td>
                      <td className="px-3 py-2 text-right">
                        <Button size="sm" variant="secondary" onClick={() => openSendModal(String(c.id))}>
                          <Send className="h-3.5 w-3.5" /> Send Sample
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}
      </main>

      {/* MODAL 1: SEND NEW SAMPLE TO HOST LAB */}
      <Modal
        open={showSendModal}
        onClose={() => setShowSendModal(false)}
        title={`Send Sample to ${hostLab.name}`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowSendModal(false)}>Cancel</Button>
            <Button loading={submittingSend} onClick={handleSendSample}>
              <Send className="h-4 w-4" /> Submit Sample Referral
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3 space-y-2">
            <Combobox
              label="Select Investigation from Lab Catalog (Searchable)"
              value={sTestId}
              onChange={(val) => {
                setSTestId(val);
                const match = data.catalog.find((c) => String(c.id) === val);
                if (match) {
                  setSTestName(`${match.name} (${match.code})`);
                  setSSpecimen(match.specimenType);
                }
              }}
              placeholder="Search test code or name…"
              options={catalogOptions}
            />
            {selectedCatalogTest && (
              <div className="flex items-center justify-between text-xs text-muted">
                <span>Specimen: <strong>{selectedCatalogTest.specimenType.replace(/_/g, ' ')}</strong> · TAT: {selectedCatalogTest.turnaroundHours ? `${selectedCatalogTest.turnaroundHours} hrs` : 'Standard'}</span>
                <span className="font-semibold text-primary">
                  Your B2B Rate: {formatMoney(selectedCatalogTest.partnerPrice)} ({partner.discountPercent}% off)
                </span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Patient Name *" value={sPatient} onChange={(e) => setSPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="38Y / M" value={sAgeSex} onChange={(e) => setSAgeSex(e.target.value)} />
            <Input label="Patient Phone" placeholder="98XXXXXXXX" value={sPhone} onChange={(e) => setSPhone(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Test / Panel Name *"
              placeholder="Or type custom panel"
              value={sTestName}
              onChange={(e) => setSTestName(e.target.value)}
            />
            <Select
              label="Specimen Type"
              value={sSpecimen}
              onChange={(e) => setSSpecimen(e.target.value)}
              options={[
                { value: 'BLOOD_SERUM', label: 'Blood — Serum (Gel/Red)' },
                { value: 'BLOOD_EDTA', label: 'Blood — EDTA (Lavender)' },
                { value: 'BLOOD_CITRATE', label: 'Blood — Citrate (Blue)' },
                { value: 'BLOOD_FLUORIDE', label: 'Blood — Fluoride (Grey)' },
                { value: 'URINE', label: 'Urine' },
                { value: 'STOOL', label: 'Stool' },
                { value: 'SWAB', label: 'Swab' },
                { value: 'TISSUE', label: 'Biopsy / Tissue (Formalin)' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Select
              label="Priority"
              value={sPriority}
              onChange={(e) => setSPriority(e.target.value)}
              options={[
                { value: 'ROUTINE', label: 'Routine' },
                { value: 'URGENT', label: 'Urgent' },
                { value: 'STAT', label: 'STAT (Emergency)' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input
              label="Tube Barcode / Clinic Ref #"
              placeholder="Auto-generated if blank"
              value={sBarcode}
              onChange={(e) => setSBarcode(e.target.value)}
            />
            <Input label="Courier / Rider Name" placeholder="e.g. Hari Runner" value={sCourier} onChange={(e) => setSCourier(e.target.value)} />
            <Input label="Tracking / Dispatch #" placeholder="Optional" value={sTracking} onChange={(e) => setSTracking(e.target.value)} />
          </div>

          <Textarea label="Clinical History / Handling Notes" rows={2} value={sNotes} onChange={(e) => setSNotes(e.target.value)} />

          <Checkbox
            label="Sample is already handed over to courier / rider (mark status as In Transit immediately)"
            checked={sMarkDispatched}
            onChange={(e) => setSMarkDispatched(e.target.checked)}
          />
        </div>
      </Modal>

      {/* MODAL 2: MARK DISPATCHED */}
      <Modal
        open={Boolean(dispatchTarget)}
        onClose={() => setDispatchTarget(null)}
        title={dispatchTarget ? `Dispatch Sample — ${dispatchTarget.outsourceNumber}` : 'Dispatch'}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDispatchTarget(null)}>Cancel</Button>
            <Button
              onClick={async () => {
                if (!token || !dispatchTarget) return;
                await pathologyOpsApi.partnerPortalUpdateTransfer(token, dispatchTarget.id, {
                  status: 'DISPATCHED',
                  courierName: dCourier.trim() || undefined,
                  courierTracking: dTracking.trim() || undefined,
                });
                toast.success('Sample marked as Dispatched');
                setDispatchTarget(null);
                await load();
              }}
            >
              Confirm Dispatch
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Input label="Courier / Rider Name" value={dCourier} onChange={(e) => setDCourier(e.target.value)} />
          <Input label="Tracking / Slip Number" value={dTracking} onChange={(e) => setDTracking(e.target.value)} />
        </div>
      </Modal>

      {/* MODAL 3: UPLOAD / SUBMIT REPORT (FOR RECEIVED OUTBOUND SAMPLES) */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={reportTarget ? `Upload Report — ${reportTarget.outsourceNumber}` : 'Upload Report'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button loading={submittingReport} onClick={handleSubmitPartnerReport}>
              <Upload className="h-4 w-4" /> Submit Final Report
            </Button>
          </>
        }
      >
        {reportTarget && (
          <div className="space-y-3">
            <div className="rounded border border-border bg-surface-muted/30 p-3 text-xs">
              <strong>{reportTarget.patientName}</strong> · {reportTarget.testName} · Barcode:{' '}
              <span className="font-mono">{reportTarget.sampleBarcode}</span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Your Lab Report Ref #" placeholder="e.g. REF-RPT-8812" value={rRef} onChange={(e) => setRRef(e.target.value)} />
              <Input label="Online Report URL (optional)" placeholder="https://..." value={rUrl} onChange={(e) => setRUrl(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3 py-2 text-xs font-medium hover:bg-surface-muted/40">
                <Upload className="h-4 w-4 text-primary" />
                {rFileName ? `Attached: ${rFileName} (click to replace)` : 'Attach PDF / Image Report (max 3 MB)'}
                <input type="file" accept="application/pdf,image/*" onChange={handleFileChange} className="hidden" />
              </label>
            </div>
            <Textarea
              label="Result Summary / Impression / Remarks"
              rows={4}
              placeholder="Enter key diagnostic findings or interpretation notes…"
              value={rSummary}
              onChange={(e) => setRSummary(e.target.value)}
            />
          </div>
        )}
      </Modal>

      {/* MODAL 4: VIEW / DOWNLOAD REPORT */}
      <Modal
        open={Boolean(viewReport)}
        onClose={() => setViewReport(null)}
        title={viewReport ? `Diagnostic Report — ${viewReport.outsourceNumber}` : 'Report'}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setViewReport(null)}>Close</Button>}
      >
        {viewReport && (
          <div className="space-y-4 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {viewReport.patientName}</div>
              <div><strong>Barcode:</strong> <span className="font-mono">{viewReport.sampleBarcode}</span></div>
              <div><strong>Investigation:</strong> {viewReport.testName}</div>
              <div><strong>Report Ref:</strong> <span className="font-mono">{viewReport.externalReportRef || '—'}</span></div>
              <div><strong>Status:</strong> <Badge tone={statusTone(viewReport.status)}>{statusLabel(viewReport.status)}</Badge></div>
              <div><strong>Reported At:</strong> {fmtTime(viewReport.reportedAt)}</div>
            </div>

            {viewReport.reportSummary && (
              <div className="rounded-lg border border-border bg-surface p-3">
                <div className="text-xs font-bold uppercase text-muted mb-1">Findings / Summary</div>
                <p className="whitespace-pre-wrap text-sm">{viewReport.reportSummary}</p>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {viewReport.reportUrl && (
                <a
                  href={viewReport.reportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:opacity-90"
                >
                  <ExternalLink className="h-4 w-4" /> Open Verified Online Report
                </a>
              )}
              {viewReport.reportFileDataUri && (
                <a
                  href={viewReport.reportFileDataUri}
                  download={viewReport.reportFileName || `${viewReport.outsourceNumber}-report`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted"
                >
                  <Download className="h-4 w-4" /> Download {viewReport.reportFileName || 'Attached Report'}
                </a>
              )}
            </div>

            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:image/') && (
              <div className="rounded border border-border bg-white p-2">
                <img src={viewReport.reportFileDataUri} alt="Report preview" className="max-h-[420px] w-full object-contain" />
              </div>
            )}
            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:application/pdf') && (
              <iframe
                src={viewReport.reportFileDataUri}
                title="PDF Report Preview"
                className="h-[460px] w-full rounded border border-border"
              />
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}

function KpiTile({ label, value, sub, accent }: { label: string; value: string; sub: string; accent?: boolean }) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3.5 shadow-sm">
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className={`mt-1 text-2xl font-bold tabular-nums ${accent ? 'text-emerald-600' : 'text-foreground'}`}>{value}</div>
      <div className="text-[11px] text-muted">{sub}</div>
    </div>
  );
}
