import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import { useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownLeft,
  Barcode,
  Building2,
  CheckCircle2,
  ClipboardList,
  Download,
  ExternalLink,
  Eye,
  FileText,
  FlaskConical,
  Lock,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Truck,
  Upload,
  X,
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
import { PrintPortal } from '@/components/ui/PrintPortal';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import { reportsApi } from '@/features/reports/api';
import { ReportDocument } from '@/features/reports/ReportDocument';
import type { ReportDetail } from '@/features/reports/types';
import {
  B2bCourierManifestPrintDocument,
  B2bStatementPrintDocument,
  B2bTubeLabelsPrintDocument,
} from '@/features/pathologyOps/B2bPrintDocuments';
import type {
  B2bStatementResponse,
  LabOutsourceOrder,
  PartnerCatalogItem,
  PartnerOrderRecord,
  PartnerPortalAccessInfo,
  PartnerPortalSummary,
  PartnerReportLink,
} from '@/features/pathologyOps/types';

type PortalTab = 'sent' | 'received' | 'catalog' | 'ledger';
type PrintMode =
  | { kind: 'none' }
  | { kind: 'labels'; samples: LabOutsourceOrder[] }
  | { kind: 'manifest'; samples: LabOutsourceOrder[] }
  | { kind: 'statement'; statement: B2bStatementResponse }
  | { kind: 'report'; report: ReportDetail };

function statusTone(status: string): 'success' | 'info' | 'warning' | 'danger' | 'neutral' {
  switch (status) {
    case 'REPORTED':
      return 'success';
    case 'PARTIAL_REPORTED':
    case 'RECEIVED_AT_LAB':
    case 'RECEIVED':
    case 'COLLECTED':
    case 'PROCESSING':
      return 'info';
    case 'BOOKED':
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
    case 'BOOKED':
      return 'Booked at Lab';
    case 'COLLECTED':
      return 'Sample Collected';
    case 'SUBMITTED':
      return 'Booked / Ready';
    case 'PENDING':
      return 'Pending Dispatch';
    case 'DISPATCHED':
      return 'In Transit';
    case 'RECEIVED_AT_LAB':
    case 'RECEIVED':
      return 'Received at Lab';
    case 'PROCESSING':
      return 'Testing / LIS';
    case 'PARTIAL_REPORTED':
      return 'Partial Report';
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

const IN_PROGRESS_STATUSES = new Set([
  'SUBMITTED',
  'PENDING',
  'DISPATCHED',
  'BOOKED',
  'COLLECTED',
  'RECEIVED_AT_LAB',
  'RECEIVED',
  'PROCESSING',
  'PARTIAL_REPORTED',
]);

function formatHostLabSubline(hostLab: PartnerPortalSummary['hostLab']): string {
  const addr = hostLab.addressLine?.trim() || '';
  const city = hostLab.city?.trim() || '';
  const phone = hostLab.phone?.trim() || '';
  const parts: string[] = [];
  if (addr) parts.push(addr);
  if (city && !addr.toLowerCase().includes(city.toLowerCase())) {
    parts.push(city);
  }
  if (phone) parts.push(phone);
  return parts.join(' · ') || 'Hospital-to-Hospital Sample Exchange';
}

function fmtTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

function firstOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function PartnerPortalPage() {
  const { token } = useParams<{ token: string }>();
  const toast = useToast();

  // PIN gate state
  const pinStorageKey = token ? `b2b_portal_pin_${token}` : '';
  const staffStorageKey = token ? `b2b_portal_staff_${token}` : '';
  const [accessInfo, setAccessInfo] = useState<PartnerPortalAccessInfo | null>(null);
  const [pin, setPin] = useState<string>(() => (pinStorageKey ? sessionStorage.getItem(pinStorageKey) ?? '' : ''));
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [pinLocked, setPinLocked] = useState(false);

  // Staff identity remembered per browser for audit trail
  const letterheadStorageKey = token ? `b2b_portal_letterhead_${token}` : '';
  const [staffName, setStaffName] = useState<string>(() =>
    staffStorageKey ? localStorage.getItem(staffStorageKey) ?? '' : '',
  );
  const [withLetterhead, setWithLetterhead] = useState<boolean>(() => {
    if (!letterheadStorageKey) return true;
    const saved = localStorage.getItem(letterheadStorageKey);
    return saved === 'false' ? false : true;
  });

  const persistLetterhead = (val: boolean) => {
    setWithLetterhead(val);
    if (letterheadStorageKey) localStorage.setItem(letterheadStorageKey, String(val));
  };

  const [data, setData] = useState<PartnerPortalSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<PortalTab>('sent');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [catalogSearch, setCatalogSearch] = useState('');

  // Multi-select for tube barcode stickers & courier handover manifest
  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [printMode, setPrintMode] = useState<PrintMode>({ kind: 'none' });

  // Monthly Statement range
  const [stmtFrom, setStmtFrom] = useState(firstOfMonthIso());
  const [stmtTo, setStmtTo] = useState(todayIso());
  const [loadingStmt, setLoadingStmt] = useState(false);

  // Send Sample Modal (Multi-Test Patient Referral)
  const [showSendModal, setShowSendModal] = useState(false);
  const [selectedTests, setSelectedTests] = useState<PartnerCatalogItem[]>([]);
  const [testPickerVal, setTestPickerVal] = useState('');
  const [sCustomTestName, setSCustomTestName] = useState('');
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

  // Dispatch Modal
  const [dispatchTarget, setDispatchTarget] = useState<LabOutsourceOrder | null>(null);
  const [dCourier, setDCourier] = useState('');
  const [dTracking, setDTracking] = useState('');

  // Submit Report Modal (for OUTBOUND sample received by Reference Lab)
  const [reportTarget, setReportTarget] = useState<LabOutsourceOrder | null>(null);
  const [rRef, setRRef] = useState('');
  const [rUrl, setRUrl] = useState('');
  const [rSummary, setRSummary] = useState('');
  const [rFileName, setRFileName] = useState('');
  const [rFileDataUri, setRFileDataUri] = useState('');
  const [submittingReport, setSubmittingReport] = useState(false);

  // View Report Modal (legacy outsource transfer report)
  const [viewReport, setViewReport] = useState<LabOutsourceOrder | null>(null);

  // Live Core LIS Report Viewer & Direct Print / PDF Modal (supports multiple reports per order + letterhead toggle)
  const [previewReportLink, setPreviewReportLink] = useState<PartnerReportLink | null>(null);
  const [previewOrderLabel, setPreviewOrderLabel] = useState<string>('');
  const [previewDocument, setPreviewDocument] = useState<ReportDetail | null>(null);
  const [loadingPreviewDoc, setLoadingPreviewDoc] = useState(false);
  const [downloadingReportKey, setDownloadingReportKey] = useState<string | null>(null);
  const [printingReportKey, setPrintingReportKey] = useState<string | null>(null);

  const reportDocCache = useMemo(() => new Map<string, ReportDetail>(), []);

  const fetchReportDoc = useCallback(
    async (verificationToken: string): Promise<ReportDetail> => {
      const cached = reportDocCache.get(verificationToken);
      if (cached) return cached;
      const doc = await reportsApi.getDocumentByToken(verificationToken);
      reportDocCache.set(verificationToken, doc);
      return doc;
    },
    [reportDocCache],
  );

  const openReportPreview = async (link: PartnerReportLink, orderLabel: string) => {
    setPreviewReportLink(link);
    setPreviewOrderLabel(orderLabel);
    setPreviewDocument(null);
    setLoadingPreviewDoc(true);
    try {
      const doc = await fetchReportDoc(link.verificationToken);
      setPreviewDocument(doc);
    } catch {
      toast.error('Unable to load diagnostic report document.');
      setPreviewReportLink(null);
    } finally {
      setLoadingPreviewDoc(false);
    }
  };

  const handlePrintReleasedReport = async (link: PartnerReportLink, useLh: boolean) => {
    const busyKey = `${link.verificationToken}-${useLh}`;
    setPrintingReportKey(busyKey);
    try {
      const doc = await fetchReportDoc(link.verificationToken);
      const effective: ReportDetail = {
        ...doc,
        laboratory: { ...doc.laboratory, printLetterhead: useLh },
      };
      triggerPrint({ kind: 'report', report: effective });
    } catch {
      toast.error('Unable to prepare report for printing.');
    } finally {
      setPrintingReportKey(null);
    }
  };

  const handleDownloadReleasedPdf = async (link: PartnerReportLink, useLh: boolean) => {
    const busyKey = `${link.verificationToken}-${useLh}`;
    setDownloadingReportKey(busyKey);
    try {
      await reportsApi.downloadPdfByToken(link.verificationToken, link.reportNumber, 'CONTINUOUS', useLh);
    } catch {
      toast.error('Unable to generate PDF. Try printing the report instead.');
    } finally {
      setDownloadingReportKey(null);
    }
  };

  const persistStaffName = (val: string) => {
    setStaffName(val);
    if (staffStorageKey) localStorage.setItem(staffStorageKey, val);
  };

  const triggerPrint = (mode: PrintMode) => {
    setPrintMode(mode);
    setTimeout(() => {
      window.print();
    }, 180);
  };

  const load = useCallback(
    async (overridePin?: string) => {
      if (!token) return;
      setLoading(true);
      setError(null);
      setPinError(null);
      const activePin = overridePin !== undefined ? overridePin : pin;
      try {
        const info = await pathologyOpsApi.partnerPortalAccess(token);
        setAccessInfo(info);
        if (info.pinRequired && !activePin) {
          setPinLocked(true);
          setData(null);
          return;
        }
        const res = await pathologyOpsApi.partnerPortalSummary(token, activePin || undefined);
        setData(res);
        setPinLocked(false);
        if (info.pinRequired && activePin && pinStorageKey) {
          sessionStorage.setItem(pinStorageKey, activePin);
        }
        if (
          res.partner.partnerType === 'REFERENCE_LAB' &&
          res.inboundTransfers.length === 0 &&
          res.outboundTransfers.length > 0
        ) {
          setTab('received');
        }
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          setPinLocked(true);
          setData(null);
          if (pinStorageKey) sessionStorage.removeItem(pinStorageKey);
          setPin('');
          setPinError(err.message.replace(/^(PIN_REQUIRED|INVALID_PIN):\s*/i, ''));
        } else {
          setError(
            err instanceof ApiError
              ? err.message
              : 'Unable to load partner portal. Check your link or contact the laboratory.',
          );
        }
      } finally {
        setLoading(false);
      }
    },
    [token, pin, pinStorageKey],
  );

  useEffect(() => {
    void load();
  }, [load]);

  const handlePinSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!pinInput.trim()) {
      setPinError('Please enter your Partner Portal PIN');
      return;
    }
    setPin(pinInput.trim());
    await load(pinInput.trim());
  };

  const handleLockPortal = () => {
    if (pinStorageKey) sessionStorage.removeItem(pinStorageKey);
    setPin('');
    setPinInput('');
    setData(null);
    setPinLocked(true);
  };

  const catalogOptions = useMemo(
    () =>
      (data?.catalog ?? []).map((t) => {
        const contract = t.contractPrice ?? t.retailPrice;
        const disc = t.discountAmount ?? Math.max(0, contract - t.partnerPrice);
        return {
          value: String(t.id),
          label: `${t.name} (${t.code})`,
          description:
            disc > 0
              ? `${t.departmentName} · Net ${formatMoney(t.partnerPrice)} (Contract ${formatMoney(contract)}, −${formatMoney(disc)})`
              : `${t.departmentName} · ${formatMoney(t.partnerPrice)}${t.customRate ? ' [Contract Rate]' : ''}`,
          badge: t.code,
        };
      }),
    [data?.catalog],
  );

  const selectedTotals = useMemo(() => {
    const retail = selectedTests.reduce((sum, t) => sum + Number(t.retailPrice || 0), 0);
    const contract = selectedTests.reduce((sum, t) => sum + Number(t.contractPrice ?? t.retailPrice ?? 0), 0);
    const net = selectedTests.reduce((sum, t) => sum + Number(t.partnerPrice || 0), 0);
    return { retail, contract, net };
  }, [selectedTests]);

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
          item.testName.toLowerCase().includes(q) ||
          (item.linkedOrderNumber ?? '').toLowerCase().includes(q)
        );
      });
    },
    [searchQuery, statusFilter],
  );

  const clientOrders = useMemo<PartnerOrderRecord[]>(() => {
    if (data?.clientOrders) return data.clientOrders;
    // Graceful fallback if older backend payload lacks clientOrders
    return (data?.inboundTransfers ?? []).map((o) => ({
      key: `OUT-${o.id}`,
      source: 'PORTAL',
      orderId: o.linkedOrderId,
      orderNumber: o.linkedOrderNumber,
      outsourceId: o.id,
      outsourceNumber: o.outsourceNumber,
      sampleBarcode: o.sampleBarcode,
      patientName: o.patientName,
      patientMrn: null,
      patientAgeSex: o.patientAgeSex,
      patientPhone: o.patientPhone,
      testNames: o.testName ? o.testName.split(',').map((s) => s.trim()).filter(Boolean) : [],
      specimenType: o.specimenType,
      priority: o.priority,
      totalTests: 1,
      approvedTests: o.status === 'REPORTED' ? 1 : 0,
      reportedTests: o.status === 'REPORTED' ? 1 : 0,
      contractTotal: o.patientPrice,
      netB2bFee: o.sendOutCost,
      status: o.status,
      courierName: o.courierName,
      courierTracking: o.courierTracking,
      submittedByName: o.submittedByName,
      notes: o.notes,
      orderedAt: o.createdAt,
      reports: [],
    }));
  }, [data?.clientOrders, data?.inboundTransfers]);

  const inboundById = useMemo(() => {
    const map = new Map<number, LabOutsourceOrder>();
    for (const item of data?.inboundTransfers ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [data?.inboundTransfers]);

  const filteredClientOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return clientOrders.filter((item) => {
      if (statusFilter === 'IN_PROGRESS') {
        if (!IN_PROGRESS_STATUSES.has(item.status)) return false;
      } else if (statusFilter === 'HAS_REPORT') {
        if (item.reports.length === 0 && item.status !== 'REPORTED') return false;
      } else if (statusFilter !== 'ALL' && item.status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        (item.orderNumber ?? '').toLowerCase().includes(q) ||
        (item.outsourceNumber ?? '').toLowerCase().includes(q) ||
        (item.sampleBarcode ?? '').toLowerCase().includes(q) ||
        item.patientName.toLowerCase().includes(q) ||
        (item.patientMrn ?? '').toLowerCase().includes(q) ||
        item.testNames.some((t) => t.toLowerCase().includes(q)) ||
        item.reports.some((r) => r.reportNumber.toLowerCase().includes(q))
      );
    });
  }, [clientOrders, searchQuery, statusFilter]);

  const filteredOutbound = useMemo(() => filterList(data?.outboundTransfers ?? []), [data?.outboundTransfers, filterList]);
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return data?.catalog ?? [];
    return (data?.catalog ?? []).filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
        c.departmentName.toLowerCase().includes(q),
    );
  }, [data?.catalog, catalogSearch]);

  const openSendModal = (presetTest?: PartnerCatalogItem) => {
    setSBarcode('');
    setSPatient('');
    setSAgeSex('');
    setSPhone('');
    setSCourier('');
    setSTracking('');
    setSNotes('');
    setSPriority('ROUTINE');
    setSMarkDispatched(true);
    setTestPickerVal('');
    setSCustomTestName('');
    if (presetTest) {
      setSelectedTests([presetTest]);
      setSSpecimen(presetTest.specimenType || 'BLOOD_SERUM');
    } else {
      setSelectedTests([]);
      setSSpecimen('BLOOD_SERUM');
    }
    setShowSendModal(true);
  };

  const addCatalogTest = (val: string) => {
    setTestPickerVal('');
    const match = data?.catalog.find((c) => String(c.id) === val);
    if (!match) return;
    if (selectedTests.some((t) => t.id === match.id)) {
      toast.info(`${match.name} is already added`);
      return;
    }
    const next = [...selectedTests, match];
    setSelectedTests(next);
    if (next.length === 1 && match.specimenType) {
      setSSpecimen(match.specimenType);
    }
  };

  const handleSendSample = async () => {
    if (!token || !sPatient.trim()) {
      toast.error('Patient name is required');
      return;
    }
    if (selectedTests.length === 0 && !sCustomTestName.trim()) {
      toast.error('Add at least one test from the catalog or enter a custom test name');
      return;
    }
    setSubmittingSend(true);
    try {
      const created = await pathologyOpsApi.partnerPortalSendSample(
        token,
        {
          sampleBarcode: sBarcode.trim() || undefined,
          patientName: sPatient.trim(),
          patientAgeSex: sAgeSex.trim() || undefined,
          patientPhone: sPhone.trim() || undefined,
          testIds: selectedTests.length > 0 ? selectedTests.map((t) => t.id) : undefined,
          testName:
            selectedTests.length > 0
              ? selectedTests.map((t) => t.name).join(' + ')
              : sCustomTestName.trim(),
          specimenType: sSpecimen,
          priority: sPriority,
          courierName: sCourier.trim() || undefined,
          courierTracking: sTracking.trim() || undefined,
          markDispatched: sMarkDispatched,
          submittedByName: staffName.trim() || undefined,
          notes: sNotes.trim() || undefined,
        },
        pin || undefined,
      );
      toast.success(`Referral ${created.outsourceNumber} submitted (${selectedTests.length || 1} test(s))`);
      setShowSendModal(false);
      setTab('sent');
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to submit sample referral');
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
      await pathologyOpsApi.partnerPortalUpdateTransfer(
        token,
        reportTarget.id,
        {
          status: 'REPORTED',
          externalReportRef: rRef.trim() || undefined,
          reportUrl: rUrl.trim() || undefined,
          reportFileName: rFileName || undefined,
          reportFileDataUri: rFileDataUri || undefined,
          reportSummary: rSummary.trim() || undefined,
          submittedByName: staffName.trim() || undefined,
        },
        pin || undefined,
      );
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
      await pathologyOpsApi.partnerPortalUpdateTransfer(
        token,
        item.id,
        { status, notes, submittedByName: staffName.trim() || undefined },
        pin || undefined,
      );
      toast.success(`Updated ${item.outsourceNumber} → ${statusLabel(status)}`);
      await load();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  };

  const handlePrintStatement = async () => {
    if (!token) return;
    setLoadingStmt(true);
    try {
      const statement = await pathologyOpsApi.partnerPortalStatement(
        token,
        pin || undefined,
        stmtFrom || undefined,
        stmtTo || undefined,
      );
      triggerPrint({ kind: 'statement', statement });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load monthly statement');
    } finally {
      setLoadingStmt(false);
    }
  };

  const toggleSelect = (id: number) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const getSamplesForBatchAction = (): LabOutsourceOrder[] => {
    const allIn = data?.inboundTransfers ?? [];
    if (selectedIds.length > 0) {
      return allIn.filter((s) => selectedIds.includes(s.id));
    }
    const ready = allIn.filter((s) => s.status === 'SUBMITTED' || s.status === 'DISPATCHED');
    return ready.length > 0 ? ready : allIn.slice(0, 10);
  };

  // --- PIN UNLOCK SCREEN ---
  if (pinLocked && accessInfo) {
    return (
      <div className="min-h-screen bg-surface-muted/70 flex items-center justify-center p-4">
        <Card className="w-full max-w-md shadow-lg">
          <CardBody className="p-6 space-y-5">
            <div className="flex flex-col items-center text-center space-y-2">
              {accessInfo.hostLabLogoDataUri ? (
                <img
                  src={accessInfo.hostLabLogoDataUri}
                  alt={accessInfo.hostLabName}
                  className="h-14 w-14 rounded-xl object-contain border border-border bg-white p-1.5"
                />
              ) : (
                <div className="flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Lock className="h-7 w-7" />
                </div>
              )}
              <h1 className="text-lg font-bold text-foreground">{accessInfo.hostLabName}</h1>
              <div className="flex items-center gap-1.5 text-xs text-muted">
                <Building2 className="h-3.5 w-3.5 text-primary" />
                <span className="font-semibold text-foreground">{accessInfo.partnerName}</span>
                <span className="font-mono">({accessInfo.partnerCode})</span>
              </div>
              <Badge tone="info">PIN-Protected B2B Partner Portal</Badge>
            </div>

            <form onSubmit={handlePinSubmit} className="space-y-4">
              <Input
                label="Enter Partner Portal PIN"
                type="password"
                autoFocus
                placeholder="4–20 digit access PIN"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
              />
              {pinError && (
                <div className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2 text-xs text-danger">
                  {pinError}
                </div>
              )}
              <Button type="submit" className="w-full" loading={loading}>
                <ShieldCheck className="h-4 w-4" /> Unlock Partner Portal
              </Button>
            </form>
          </CardBody>
        </Card>
      </div>
    );
  }

  if (loading && !data) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
        <LoadingState label="Loading Enterprise B2B Client & Hospital Portal…" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="min-h-screen bg-surface-muted flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <ErrorState message={error || 'Invalid partner portal link'} onRetry={() => void load()} />
        </div>
      </div>
    );
  }

  const { hostLab, partner, inboundTransfers, outboundTransfers, ledgerEntries } = data;
  const allowBlankLetterhead = partner.allowBlankLetterhead !== false;
  const effectiveLetterhead = allowBlankLetterhead ? withLetterhead : true;
  const showReceivedSection = partner.partnerType === 'REFERENCE_LAB' || outboundTransfers.length > 0;

  const inProgressCount =
    clientOrders.filter((o) => IN_PROGRESS_STATUSES.has(o.status)).length +
    outboundTransfers.filter((t) => IN_PROGRESS_STATUSES.has(t.status)).length;
  const reportedCount = clientOrders.filter((o) => o.reports.length > 0 || o.status === 'REPORTED').length;
  const creditUtilPct =
    partner.creditLimit > 0 ? Math.min(100, Math.round((partner.currentBalance / partner.creditLimit) * 100)) : 0;
  const wouldExceedCredit =
    partner.enforceCreditLimit &&
    partner.creditLimit > 0 &&
    partner.currentBalance + selectedTotals.net > partner.creditLimit;

  const portalOrderOutsourceIds = filteredClientOrders
    .map((o) => o.outsourceId)
    .filter((id): id is number => id != null);

  return (
    <div className="min-h-screen bg-surface-muted/60 print:hidden">
      {/* Branded Masthead */}
      <header className="border-b border-border bg-surface shadow-sm">
        <div className="h-1.5 bg-[hsl(var(--brand-600))]" />
        <div className="mx-auto max-w-6xl px-4 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {hostLab.logoDataUri ? (
              <img
                src={hostLab.logoDataUri}
                alt={hostLab.name}
                className="h-11 w-11 rounded-lg object-contain border border-border bg-white p-1"
              />
            ) : (
              <div className="flex h-11 w-11 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FlaskConical className="h-6 w-6" />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg font-bold text-foreground">{hostLab.name}</h1>
                <Badge tone="info">Enterprise B2B Portal</Badge>
                {partner.pinProtected && (
                  <Badge tone="success">
                    <ShieldCheck className="mr-1 inline h-3 w-3" /> PIN Verified
                  </Badge>
                )}
              </div>
              <p className="text-xs text-muted">{formatHostLabSubline(hostLab)}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2.5 rounded-lg border border-border bg-surface-muted/40 px-3 py-1.5 text-xs">
              <Building2 className="h-4 w-4 text-primary shrink-0" />
              <div>
                <div className="font-bold text-foreground">
                  {partner.name} <span className="font-mono text-muted">({partner.code})</span>
                </div>
                <div className="text-[11px] text-muted">
                  Due: <strong className="text-foreground">{formatMoney(partner.currentBalance)}</strong> /{' '}
                  {formatMoney(partner.creditLimit)}
                  {partner.discountPercent > 0 ? ` · Disc ${partner.discountPercent}%` : ''}
                </div>
              </div>
              {partner.pinProtected && (
                <button
                  type="button"
                  title="Lock Portal"
                  onClick={handleLockPortal}
                  className="ml-1 rounded p-1 text-muted hover:bg-surface hover:text-foreground"
                >
                  <Lock className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 space-y-5">
        {/* KPI Strip */}
        <div className={`grid grid-cols-2 gap-3 ${showReceivedSection ? 'sm:grid-cols-5' : 'sm:grid-cols-4'}`}>
          <KpiTile
            label="Patient Orders"
            value={String(clientOrders.length)}
            sub="Desk + Portal Referrals"
            active={tab === 'sent' && statusFilter === 'ALL'}
            onClick={() => {
              setTab('sent');
              setStatusFilter('ALL');
            }}
          />
          {showReceivedSection && (
            <KpiTile
              label="Samples Received"
              value={String(outboundTransfers.length)}
              sub="Lab → Your Facility"
              active={tab === 'received'}
              onClick={() => setTab('received')}
            />
          )}
          <KpiTile
            label="In Progress / LIS"
            value={String(inProgressCount)}
            sub="Booked, Transit or Testing"
            active={tab === 'sent' && statusFilter === 'IN_PROGRESS'}
            onClick={() => {
              setTab('sent');
              setStatusFilter('IN_PROGRESS');
            }}
          />
          <KpiTile
            label="Reports Ready"
            value={String(reportedCount)}
            sub="View, Print or PDF"
            accent
            active={tab === 'sent' && statusFilter === 'HAS_REPORT'}
            onClick={() => {
              setTab('sent');
              setStatusFilter('HAS_REPORT');
            }}
          />
          <KpiTile
            label="Account Balance"
            value={formatMoney(partner.currentBalance)}
            sub={
              partner.creditLimit > 0
                ? `${creditUtilPct}% of ${formatMoney(partner.creditLimit)} limit`
                : 'Open B2B Account'
            }
            warn={creditUtilPct >= 85}
            active={tab === 'ledger'}
            onClick={() => setTab('ledger')}
          />
        </div>

        {/* Navigation Tabs + Primary CTA */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-2.5">
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'sent', icon: ClipboardList, label: `Orders & Reports (${clientOrders.length})`, show: true },
                {
                  key: 'received',
                  icon: ArrowDownLeft,
                  label: `Received from Lab (${outboundTransfers.length})`,
                  show: showReceivedSection,
                },
                { key: 'catalog', icon: FlaskConical, label: `Rate Card (${data.catalog.length})`, show: true },
                { key: 'ledger', icon: Receipt, label: `Account & Statement (${ledgerEntries.length})`, show: true },
              ] as const
            )
              .filter((item) => item.show)
              .map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setTab(t.key)}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                      tab === t.key
                        ? 'bg-primary text-primary-foreground shadow-sm'
                        : 'text-muted hover:bg-surface hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {t.label}
                  </button>
                );
              })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="ghost" onClick={() => void load()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => openSendModal()}>
              <Plus className="h-4 w-4" /> Send Sample (Multi-Test)
            </Button>
          </div>
        </div>

        {/* Shared Filter Bar for Orders & Transfers */}
        {(tab === 'sent' || tab === 'received') && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[220px] max-w-md">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search order #, report #, barcode, patient, or test…"
                  className="h-9 w-full rounded-lg border border-input bg-surface pl-9 pr-3 text-sm focus:border-primary focus:outline-none"
                />
              </div>
              <div className="w-48">
                <Select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  options={
                    tab === 'sent'
                      ? [
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'IN_PROGRESS', label: 'In Progress / LIS' },
                          { value: 'HAS_REPORT', label: 'Reports Ready' },
                          { value: 'BOOKED', label: 'Booked at Lab' },
                          { value: 'SUBMITTED', label: 'Portal Booked' },
                          { value: 'DISPATCHED', label: 'In Transit' },
                          { value: 'RECEIVED_AT_LAB', label: 'Received at Lab' },
                          { value: 'PROCESSING', label: 'Testing / LIS' },
                          { value: 'PARTIAL_REPORTED', label: 'Partial Report' },
                          { value: 'REPORTED', label: 'Report Ready' },
                          { value: 'CANCELLED', label: 'Cancelled' },
                        ]
                      : [
                          { value: 'ALL', label: 'All Statuses' },
                          { value: 'DISPATCHED', label: 'In Transit' },
                          { value: 'RECEIVED_AT_LAB', label: 'Received at Lab' },
                          { value: 'PROCESSING', label: 'Testing / LIS' },
                          { value: 'REPORTED', label: 'Report Ready' },
                          { value: 'REJECTED', label: 'Rejected' },
                        ]
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {tab === 'sent' && allowBlankLetterhead && (
                <div
                  className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 text-xs shadow-xs"
                  title="Choose whether printed and downloaded PDF reports include the laboratory letterhead or leave space for your pre-printed stationery"
                >
                  <button
                    type="button"
                    onClick={() => persistLetterhead(true)}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                      effectiveLetterhead
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    With Letterhead
                  </button>
                  <button
                    type="button"
                    onClick={() => persistLetterhead(false)}
                    className={`rounded-md px-2.5 py-1.5 font-medium transition-colors ${
                      !effectiveLetterhead
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    Without Letterhead
                  </button>
                </div>
              )}

              {tab === 'sent' && inboundTransfers.length > 0 && (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const batch = getSamplesForBatchAction();
                      if (batch.length === 0) {
                        toast.info('No portal referrals available to print labels');
                        return;
                      }
                      triggerPrint({ kind: 'labels', samples: batch });
                    }}
                  >
                    <Barcode className="h-3.5 w-3.5" />
                    Tube Labels {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const batch = getSamplesForBatchAction();
                      if (batch.length === 0) {
                        toast.info('No portal referrals available for courier manifest');
                        return;
                      }
                      triggerPrint({ kind: 'manifest', samples: batch });
                    }}
                  >
                    <ClipboardList className="h-3.5 w-3.5" />
                    Manifest {selectedIds.length > 0 ? `(${selectedIds.length})` : ''}
                  </Button>
                </>
              )}
            </div>
          </div>
        )}

        {/* TAB 1: UNIFIED ORDERS & REPORTS (BOTH PHYSICAL DESK ORDERS + PORTAL REFERRALS) */}
        {tab === 'sent' && (
          <Card>
            <CardHeader
              title="Patient Orders & Diagnostic Reports"
              description="Live status of every sample sent physically to the laboratory desk or submitted through this portal. Released reports appear here immediately for viewing, printing, or PDF download — with or without letterhead."
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/60 uppercase text-muted">
                  <tr>
                    {inboundTransfers.length > 0 && (
                      <th className="px-2.5 py-2.5 text-center w-8">
                        <input
                          type="checkbox"
                          aria-label="Select portal referrals"
                          checked={
                            portalOrderOutsourceIds.length > 0 &&
                            portalOrderOutsourceIds.every((id) => selectedIds.includes(id))
                          }
                          onChange={(e) => {
                            if (e.target.checked) setSelectedIds(portalOrderOutsourceIds);
                            else setSelectedIds([]);
                          }}
                        />
                      </th>
                    )}
                    <th className="px-3 py-2.5 text-left">Order / Ref #</th>
                    <th className="px-3 py-2.5 text-left">Patient</th>
                    <th className="px-3 py-2.5 text-left">Tests &amp; Progress</th>
                    <th className="px-3 py-2.5 text-left">Date / Tracking</th>
                    <th className="px-3 py-2.5 text-right">B2B Fee</th>
                    <th className="px-3 py-2.5 text-center">Status</th>
                    <th className="px-3 py-2.5 text-right">Reports &amp; Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredClientOrders.length === 0 ? (
                    <tr>
                      <td colSpan={inboundTransfers.length > 0 ? 8 : 7} className="px-4 py-10 text-center text-muted">
                        {clientOrders.length === 0 ? (
                          <>
                            No orders or referrals yet. Samples billed to <strong>{partner.name}</strong> at{' '}
                            {hostLab.name} or submitted via <strong>Send Sample (Multi-Test)</strong> will appear here
                            automatically.
                          </>
                        ) : (
                          'No orders match your current search or status filter.'
                        )}
                      </td>
                    </tr>
                  ) : (
                    filteredClientOrders.map((o) => {
                      const portalObj = o.outsourceId != null ? inboundById.get(o.outsourceId) : undefined;
                      const orderLabel = o.orderNumber || o.outsourceNumber || o.key;
                      const isSelected = o.outsourceId != null && selectedIds.includes(o.outsourceId);

                      return (
                        <tr key={o.key} className={isSelected ? 'bg-primary/5' : ''}>
                          {inboundTransfers.length > 0 && (
                            <td className="px-2.5 py-2.5 text-center">
                              {o.outsourceId != null ? (
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleSelect(o.outsourceId!)}
                                />
                              ) : null}
                            </td>
                          )}
                          <td className="px-3 py-2.5 align-top">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-mono font-semibold text-primary">
                                {o.orderNumber || o.outsourceNumber}
                              </span>
                              <span
                                className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                  o.source === 'DESK'
                                    ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'
                                    : 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                                }`}
                              >
                                {o.source === 'DESK' ? 'Lab Desk' : 'Portal'}
                              </span>
                            </div>
                            {o.outsourceNumber && o.orderNumber && (
                              <div className="font-mono text-[11px] text-muted">{o.outsourceNumber}</div>
                            )}
                            {o.sampleBarcode && (
                              <div className="font-mono text-[11px] text-muted">{o.sampleBarcode}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top">
                            <div className="font-medium text-foreground">{o.patientName}</div>
                            <div className="text-[11px] text-muted">
                              {[o.patientMrn, o.patientAgeSex, o.patientPhone].filter(Boolean).join(' · ') || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top max-w-xs">
                            <div className="flex flex-wrap gap-1">
                              {o.testNames.slice(0, 4).map((name, idx) => (
                                <span
                                  key={`${o.key}-t-${idx}`}
                                  className="inline-block rounded bg-surface-muted px-1.5 py-0.5 text-[11px] font-medium text-foreground"
                                >
                                  {name}
                                </span>
                              ))}
                              {o.testNames.length > 4 && (
                                <span
                                  title={o.testNames.slice(4).join(', ')}
                                  className="inline-block rounded bg-surface-muted px-1.5 py-0.5 text-[11px] text-muted"
                                >
                                  +{o.testNames.length - 4} more
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                              {o.totalTests > 0 && o.status !== 'CANCELLED' && (
                                <span
                                  className={
                                    o.reportedTests >= o.totalTests
                                      ? 'font-semibold text-emerald-700 dark:text-emerald-400'
                                      : o.approvedTests > 0
                                        ? 'font-medium text-primary'
                                        : ''
                                  }
                                >
                                  {o.reportedTests > 0
                                    ? `${o.reportedTests}/${o.totalTests} reported`
                                    : `${o.approvedTests}/${o.totalTests} approved`}
                                </span>
                              )}
                              {o.specimenType && <span>· {o.specimenType.replace(/_/g, ' ')}</span>}
                              {o.priority && o.priority !== 'ROUTINE' && (
                                <span className={o.priority === 'STAT' ? 'font-bold text-danger' : 'font-semibold text-amber-600'}>
                                  · {o.priority}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 align-top text-[11px] text-muted">
                            <div>{fmtTime(o.orderedAt)}</div>
                            {(o.courierName || o.courierTracking) && (
                              <div>
                                {o.courierName || 'Courier'}
                                {o.courierTracking ? ` (${o.courierTracking})` : ''}
                              </div>
                            )}
                            {o.submittedByName && (
                              <div className="text-[10px] text-muted/80">By: {o.submittedByName}</div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top text-right font-mono tabular-nums">
                            <div className="font-semibold text-foreground">{formatMoney(o.netB2bFee)}</div>
                            {o.contractTotal > o.netB2bFee + 0.005 && (
                              <div className="text-[10px] text-muted" title="Patient-facing contract price">
                                Bill: {formatMoney(o.contractTotal)}
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 align-top text-center">
                            <Badge tone={statusTone(o.status)}>{statusLabel(o.status)}</Badge>
                          </td>
                          <td className="px-3 py-2.5 align-top text-right">
                            <div className="flex flex-col items-end gap-1.5">
                              {/* Released Core LIS Reports (supports multiple selective & combined reports per order) */}
                              {o.reports.map((rep) => {
                                const dlKey = `${rep.verificationToken}-${effectiveLetterhead}`;
                                const prKey = `${rep.verificationToken}-${effectiveLetterhead}`;
                                return (
                                  <div
                                    key={rep.id}
                                    className="inline-flex flex-wrap items-center justify-end gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-2 py-1"
                                  >
                                    <div className="mr-1 text-left">
                                      <div className="flex items-center gap-1">
                                        <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                                          {rep.reportNumber}
                                        </span>
                                        {rep.reportType === 'PRELIMINARY' && (
                                          <span className="rounded bg-amber-100 px-1 text-[9px] font-bold text-amber-800">
                                            PRELIM
                                          </span>
                                        )}
                                      </div>
                                      {o.reports.length > 1 && rep.testNames.length > 0 && (
                                        <div
                                          className="max-w-[160px] truncate text-[10px] text-muted"
                                          title={rep.testNames.join(', ')}
                                        >
                                          {rep.testNames.join(', ')}
                                        </div>
                                      )}
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="ghost"
                                      title="Preview report & switch letterhead"
                                      onClick={() => void openReportPreview(rep, orderLabel)}
                                    >
                                      <Eye className="h-3.5 w-3.5" /> View
                                    </Button>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      loading={printingReportKey === prKey}
                                      title={
                                        effectiveLetterhead
                                          ? 'Print report with letterhead'
                                          : 'Print report without letterhead (blank paper)'
                                      }
                                      onClick={() => void handlePrintReleasedReport(rep, effectiveLetterhead)}
                                    >
                                      <Printer className="h-3.5 w-3.5" /> Print
                                    </Button>
                                    <Button
                                      size="sm"
                                      loading={downloadingReportKey === dlKey}
                                      title={
                                        effectiveLetterhead
                                          ? 'Download PDF with letterhead'
                                          : 'Download PDF without letterhead (blank paper)'
                                      }
                                      onClick={() => void handleDownloadReleasedPdf(rep, effectiveLetterhead)}
                                    >
                                      <Download className="h-3.5 w-3.5" /> PDF
                                    </Button>
                                  </div>
                                );
                              })}

                              {/* Portal-specific actions (Tube barcode / Dispatch / Legacy attached report) */}
                              {portalObj && (
                                <div className="flex items-center gap-1">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    title="Print 50×30mm Tube Barcode Sticker"
                                    onClick={() => triggerPrint({ kind: 'labels', samples: [portalObj] })}
                                  >
                                    <Barcode className="h-3.5 w-3.5" />
                                  </Button>
                                  {portalObj.status === 'SUBMITTED' && (
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => {
                                        setDispatchTarget(portalObj);
                                        setDCourier(portalObj.courierName ?? '');
                                        setDTracking(portalObj.courierTracking ?? '');
                                      }}
                                    >
                                      <Truck className="h-3.5 w-3.5" /> Dispatch
                                    </Button>
                                  )}
                                  {o.reports.length === 0 &&
                                    (portalObj.reportUrl || portalObj.reportFileDataUri || portalObj.reportSummary) && (
                                      <Button size="sm" onClick={() => setViewReport(portalObj)}>
                                        <FileText className="h-3.5 w-3.5" /> View Report
                                      </Button>
                                    )}
                                </div>
                              )}

                              {o.reports.length === 0 && !portalObj && (
                                <span className="text-[11px] text-muted">
                                  {o.status === 'CANCELLED' ? 'Cancelled' : 'Awaiting release'}
                                </span>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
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
                          <div className="text-[11px] text-muted">
                            {o.specimenType?.replace(/_/g, ' ') || 'Specimen'} · {o.priority}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-[11px] text-muted max-w-xs">
                          <div>
                            {o.courierName || o.courierTracking
                              ? `${o.courierName || ''} ${o.courierTracking || ''}`
                              : '—'}
                          </div>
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
                                  const reason = window.prompt(
                                    'Rejection reason (e.g. hemolyzed, leaked, unlabeled):',
                                  );
                                  if (reason?.trim()) void quickUpdateStatus(o, 'REJECTED', reason.trim());
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5 text-danger" />
                              </Button>
                            </>
                          )}
                          {(o.status === 'RECEIVED_AT_LAB' || o.status === 'RECEIVED') && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => void quickUpdateStatus(o, 'PROCESSING')}
                            >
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

        {/* TAB 3: B2B CONTRACT RATE CARD */}
        {tab === 'catalog' && (
          <Card>
            <CardHeader
              title="Negotiated B2B Test Catalog & Contract Rate Card"
              description={`Standard partner discount: ${partner.discountPercent}%. Tests marked Contract Rate carry your custom negotiated fixed pricing.`}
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
                    <th className="px-3 py-2 text-right">Contract (Patient)</th>
                    <th className="px-3 py-2 text-right">B2B Discount</th>
                    <th className="px-3 py-2 text-right">Your Net Rate</th>
                    <th className="px-3 py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredCatalog.map((c) => {
                    const contract = c.contractPrice ?? c.retailPrice;
                    const disc = c.discountAmount ?? Math.max(0, contract - c.partnerPrice);
                    return (
                      <tr key={c.id}>
                        <td className="px-3 py-2 font-mono font-semibold text-primary">{c.code}</td>
                        <td className="px-3 py-2 font-medium text-foreground">{c.name}</td>
                        <td className="px-3 py-2 text-muted">
                          {c.departmentName} · {c.specimenType.replace(/_/g, ' ')}
                        </td>
                        <td className="px-3 py-2 text-center text-muted">
                          {c.turnaroundHours ? `${c.turnaroundHours}h` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-foreground">
                          <div>{formatMoney(contract)}</div>
                          {c.customRate && contract !== c.retailPrice && (
                            <div className="text-[10px] text-muted line-through">{formatMoney(c.retailPrice)}</div>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right font-mono text-amber-700">
                          {disc > 0 ? `−${formatMoney(disc)}` : '—'}
                        </td>
                        <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                          <div>{formatMoney(c.partnerPrice)}</div>
                          {c.customRate && (
                            <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[9.5px] font-semibold text-emerald-800">
                              Contract Rate
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" variant="secondary" onClick={() => openSendModal(c)}>
                            <Send className="h-3.5 w-3.5" /> Refer Test
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardBody>
          </Card>
        )}

        {/* TAB 4: B2B ACCOUNT LEDGER & MONTHLY CONSOLIDATED STATEMENT */}
        {tab === 'ledger' && (
          <Card>
            <CardHeader
              title="B2B Credit Account & Monthly Statement"
              description="Live running statement of billed referrals and settled payments. Print your consolidated monthly statement anytime."
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="date"
                    value={stmtFrom}
                    onChange={(e) => setStmtFrom(e.target.value)}
                    className="h-8 rounded border border-input bg-surface px-2 text-xs"
                  />
                  <span className="text-xs text-muted">to</span>
                  <input
                    type="date"
                    value={stmtTo}
                    onChange={(e) => setStmtTo(e.target.value)}
                    className="h-8 rounded border border-input bg-surface px-2 text-xs"
                  />
                  <Button size="sm" loading={loadingStmt} onClick={handlePrintStatement}>
                    <Printer className="h-3.5 w-3.5" /> Print Monthly Statement
                  </Button>
                </div>
              }
            />
            <CardBody className="space-y-4">
              {/* Credit utilization bar */}
              {partner.creditLimit > 0 && (
                <div className="rounded-lg border border-border bg-surface-muted/30 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">
                      Credit Limit Utilization {partner.enforceCreditLimit ? '(Strict Limit Active)' : ''}
                    </span>
                    <span className="font-mono font-bold">
                      {formatMoney(partner.currentBalance)} / {formatMoney(partner.creditLimit)} ({creditUtilPct}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        creditUtilPct >= 90 ? 'bg-danger' : creditUtilPct >= 70 ? 'bg-amber-500' : 'bg-emerald-600'
                      }`}
                      style={{ width: `${creditUtilPct}%` }}
                    />
                  </div>
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/60 uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Date</th>
                      <th className="px-3 py-2 text-left">Type</th>
                      <th className="px-3 py-2 text-left">Reference #</th>
                      <th className="px-3 py-2 text-left">Particulars</th>
                      <th className="px-3 py-2 text-right">Charge (Dr)</th>
                      <th className="px-3 py-2 text-right">Paid (Cr)</th>
                      <th className="px-3 py-2 text-right">Running Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ledgerEntries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-8 text-center text-muted">
                          No ledger entries posted yet. Charges appear automatically once referrals are accessioned or reported.
                        </td>
                      </tr>
                    ) : (
                      ledgerEntries.map((e) => {
                        const isCharge = e.entryType === 'CHARGE' || (e.entryType === 'ADJUSTMENT' && e.amount > 0);
                        return (
                          <tr key={e.id}>
                            <td className="px-3 py-2 whitespace-nowrap font-mono">{e.entryDate}</td>
                            <td className="px-3 py-2">
                              <Badge tone={isCharge ? 'warning' : 'success'}>{e.entryType}</Badge>
                            </td>
                            <td className="px-3 py-2 font-mono text-muted">{e.referenceNo || '—'}</td>
                            <td className="px-3 py-2">
                              {e.description}
                              {e.paymentMethod && (
                                <span className="ml-1 text-muted">({e.paymentMethod})</span>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right font-mono">
                              {isCharge ? formatMoney(e.amount) : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-emerald-600 font-semibold">
                              {!isCharge ? formatMoney(e.amount) : '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold">
                              {formatMoney(e.runningBalance)}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </CardBody>
          </Card>
        )}
      </main>

      {/* MODAL 1: MULTI-TEST PATIENT SAMPLE REFERRAL */}
      <Modal
        open={showSendModal}
        onClose={() => setShowSendModal(false)}
        title={`Send Sample Referral to ${hostLab.name}`}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowSendModal(false)}>Cancel</Button>
            <Button loading={submittingSend} disabled={wouldExceedCredit} onClick={handleSendSample}>
              <Send className="h-4 w-4" /> Submit Referral ({selectedTests.length || 1} Test
              {(selectedTests.length || 1) === 1 ? '' : 's'})
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          {/* Multi-Test Picker */}
          <div className="rounded-lg border border-border bg-surface-muted/30 p-3 space-y-2.5">
            <Combobox
              label="Add Investigations from Lab Catalog (Searchable — Select Multiple)"
              value={testPickerVal}
              onChange={addCatalogTest}
              placeholder="Search by test name or code to add…"
              options={catalogOptions}
            />

            {selectedTests.length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {selectedTests.map((t) => (
                    <span
                      key={t.id}
                      className="inline-flex items-center gap-1.5 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-1 text-xs font-medium text-foreground"
                    >
                      <span className="font-mono font-semibold text-primary">{t.code}</span>
                      <span>{t.name}</span>
                      <span className="font-mono text-[11px] text-emerald-700">
                        {formatMoney(t.partnerPrice)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTests((prev) => prev.filter((x) => x.id !== t.id))}
                        className="rounded-full p-0.5 text-muted hover:bg-surface hover:text-danger"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex flex-wrap items-center justify-between text-xs border-t border-border pt-2">
                  <span className="text-muted">
                    {selectedTests.length} test(s) selected · Contract Total:{' '}
                    <span className="font-mono font-medium text-foreground">
                      {formatMoney(selectedTotals.contract)}
                    </span>
                  </span>
                  <span className="font-bold text-primary text-sm">
                    Total B2B Net Fee: {formatMoney(selectedTotals.net)}
                  </span>
                </div>
              </div>
            )}

            {selectedTests.length === 0 && (
              <Input
                label="Or Type Custom / Unlisted Test Name"
                placeholder="e.g. Custom Biopsy Panel"
                value={sCustomTestName}
                onChange={(e) => setSCustomTestName(e.target.value)}
              />
            )}
          </div>

          {wouldExceedCredit && (
            <div className="flex items-start gap-2 rounded-lg border border-danger/40 bg-danger/10 p-3 text-xs text-danger">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div>
                <strong>Credit Limit Exceeded:</strong> Current balance ({formatMoney(partner.currentBalance)}) + this
                referral ({formatMoney(selectedTotals.net)}) exceeds your credit limit ({formatMoney(partner.creditLimit)}
                ). Please settle dues with {hostLab.name} before submitting.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Patient Name *" value={sPatient} onChange={(e) => setSPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="38Y / M" value={sAgeSex} onChange={(e) => setSAgeSex(e.target.value)} />
            <Input label="Patient Phone" placeholder="98XXXXXXXX" value={sPhone} onChange={(e) => setSPhone(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Select
              label="Primary Specimen Type"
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
            <Input
              label="Submitted By (Your Name)"
              placeholder="e.g. Nurse Sita"
              value={staffName}
              onChange={(e) => persistStaffName(e.target.value)}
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
                await pathologyOpsApi.partnerPortalUpdateTransfer(
                  token,
                  dispatchTarget.id,
                  {
                    status: 'DISPATCHED',
                    courierName: dCourier.trim() || undefined,
                    courierTracking: dTracking.trim() || undefined,
                    submittedByName: staffName.trim() || undefined,
                  },
                  pin || undefined,
                );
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
              {viewReport.linkedOrderNumber && (
                <div className="col-span-2 text-emerald-700 font-medium">
                  Core LIS Order: <span className="font-mono font-bold">{viewReport.linkedOrderNumber}</span> (Auto-Published on Pathologist Release)
                </div>
              )}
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
              {/* Work this laboratory performed: the signed report exists here as a real PDF, so
                  offer the file. Previously a client could only be handed a link to a web page and
                  had to print it themselves — no use to a clinic that files or forwards results. */}
              {verifiedReportToken(viewReport.reportUrl) && (
                <VerifiedReportPdfButton
                  token={verifiedReportToken(viewReport.reportUrl)!}
                  fileName={viewReport.outsourceNumber ?? 'report'}
                  letterhead={effectiveLetterhead}
                />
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

      {/* MODAL 5: LIVE DIAGNOSTIC REPORT VIEWER & PRINT/PDF WITH OR WITHOUT LETTERHEAD */}
      <Modal
        open={Boolean(previewReportLink)}
        onClose={() => {
          setPreviewReportLink(null);
          setPreviewDocument(null);
        }}
        title={
          previewReportLink
            ? `Diagnostic Report ${previewReportLink.reportNumber} — ${previewOrderLabel}`
            : 'Diagnostic Report'
        }
        size="xl"
        footer={
          previewReportLink ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              {allowBlankLetterhead ? (
                <div className="inline-flex items-center rounded-lg border border-border bg-surface p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => persistLetterhead(true)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      effectiveLetterhead
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    With Letterhead
                  </button>
                  <button
                    type="button"
                    onClick={() => persistLetterhead(false)}
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                      !effectiveLetterhead
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted hover:text-foreground'
                    }`}
                  >
                    Without Letterhead (Blank)
                  </button>
                </div>
              ) : (
                <div />
              )}

              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`/verify/${previewReportLink.verificationToken}?letterhead=${effectiveLetterhead}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-medium text-foreground hover:bg-surface-muted"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Verification Link
                </a>
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={!previewDocument}
                  onClick={() => {
                    if (!previewDocument) return;
                    triggerPrint({
                      kind: 'report',
                      report: {
                        ...previewDocument,
                        laboratory: {
                          ...previewDocument.laboratory,
                          printLetterhead: effectiveLetterhead,
                        },
                      },
                    });
                  }}
                >
                  <Printer className="h-3.5 w-3.5" /> Print{' '}
                  {effectiveLetterhead ? '(With Letterhead)' : '(No Letterhead)'}
                </Button>
                <Button
                  size="sm"
                  loading={
                    downloadingReportKey ===
                    `${previewReportLink.verificationToken}-${effectiveLetterhead}`
                  }
                  onClick={() => void handleDownloadReleasedPdf(previewReportLink, effectiveLetterhead)}
                >
                  <Download className="h-3.5 w-3.5" /> PDF{' '}
                  {effectiveLetterhead ? '(With Letterhead)' : '(No Letterhead)'}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setPreviewReportLink(null);
                    setPreviewDocument(null);
                  }}
                >
                  Close
                </Button>
              </div>
            </div>
          ) : null
        }
      >
        {loadingPreviewDoc ? (
          <div className="py-12">
            <LoadingState label="Loading diagnostic report…" />
          </div>
        ) : previewDocument ? (
          <div className="max-h-[70vh] overflow-y-auto rounded-lg border border-border bg-surface-muted/30 p-3 sm:p-5">
            {previewReportLink?.pendingTestsNote && (
              <div className="mb-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                <strong>Partial Order Report:</strong> {previewReportLink.pendingTestsNote}
              </div>
            )}
            <ReportDocument
              report={{
                ...previewDocument,
                laboratory: {
                  ...previewDocument.laboratory,
                  printLetterhead: effectiveLetterhead,
                },
              }}
              isPreview
            />
          </div>
        ) : null}
      </Modal>

      {/* PRINT PORTAL FOR BARCODE STICKERS, COURIER MANIFEST, MONTHLY STATEMENT & DIAGNOSTIC REPORTS */}
      {printMode.kind !== 'none' && (
        <PrintPortal>
          {printMode.kind === 'labels' && (
            <B2bTubeLabelsPrintDocument
              samples={printMode.samples}
              partner={partner}
              hostLabName={hostLab.name}
            />
          )}
          {printMode.kind === 'manifest' && (
            <B2bCourierManifestPrintDocument
              samples={printMode.samples}
              partner={partner}
              hostLab={hostLab}
              staffName={staffName || undefined}
            />
          )}
          {printMode.kind === 'statement' && (
            <B2bStatementPrintDocument statement={printMode.statement} />
          )}
          {printMode.kind === 'report' && <ReportDocument report={printMode.report} />}
        </PrintPortal>
      )}
    </div>
  );
}

function KpiTile({
  label,
  value,
  sub,
  accent,
  warn,
  active,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  accent?: boolean;
  warn?: boolean;
  active?: boolean;
  onClick?: () => void;
}) {
  const interactive = Boolean(onClick);
  const Tag = interactive ? 'button' : 'div';
  return (
    <Tag
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={`rounded-xl border bg-surface p-3.5 text-left shadow-sm transition-all ${
        active ? 'border-primary ring-2 ring-primary/20' : 'border-border'
      } ${interactive ? 'cursor-pointer hover:border-primary/50 hover:shadow-md' : ''}`}
    >
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div
        className={`mt-1 text-xl font-bold tabular-nums ${
          warn ? 'text-danger' : accent ? 'text-emerald-600' : 'text-foreground'
        }`}
      >
        {value}
      </div>
      <div className="text-[11px] text-muted">{sub}</div>
    </Tag>
  );
}

/**
 * The verification token out of a `/verify/<token>` link, or null when the transfer carries no
 * report this laboratory produced (outbound work, where the file comes from the reference lab).
 */
function verifiedReportToken(reportUrl: string | null | undefined): string | null {
  if (!reportUrl) return null;
  const [, token] = reportUrl.split('/verify/');
  return token && token.trim() !== '' ? token.trim() : null;
}

/** Downloads this laboratory's own signed PDF for a released report, by public token. */
function VerifiedReportPdfButton({
  token,
  fileName,
  letterhead,
}: {
  token: string;
  fileName: string;
  letterhead?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const download = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await reportsApi.downloadPdfByToken(token, fileName, 'CONTINUOUS', letterhead);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void download()}
        disabled={busy}
        className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground hover:bg-surface-muted disabled:opacity-60"
      >
        <Download className="h-4 w-4" />{' '}
        {busy
          ? 'Preparing PDF…'
          : letterhead === false
            ? 'Download PDF (No Letterhead)'
            : 'Download Report PDF'}
      </button>
      {failed && (
        <span className="text-[11px] text-destructive">
          The PDF could not be produced. Open the verified online report instead.
        </span>
      )}
    </div>
  );
}
