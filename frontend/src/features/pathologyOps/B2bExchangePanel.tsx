import { useMemo, useState, type ChangeEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FlaskConical,
  KeyRound,
  Lock,
  Pencil,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Trash2,
  Truck,
  Upload,
  Wallet,
  XCircle,
} from 'lucide-react';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ClientReceivablesCard } from './ClientReceivablesCard';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Textarea } from '@/components/ui/Textarea';
import { Checkbox } from '@/components/ui/Checkbox';
import { Modal, ModalCancelButton } from '@/components/ui/Modal';
import { PrintPortal } from '@/components/ui/PrintPortal';
import { useToast } from '@/components/ui/toast';
import { formatMoney } from '@/lib/money';
import { printThenClear } from '@/lib/print';
import { ApiError } from '@/types/api';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { doctorsApi } from '@/features/doctors/api';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useFormDirty } from '@/hooks/useFormDirty';
import { TableRowsSkeleton } from '@/components/ui/PageState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import type { PatientListItem } from '@/features/patients/types';
import type { SampleListItem } from '@/features/samples/types';
import type { TestListItem } from '@/features/catalog/types';
import type { ReportListItem } from '@/features/reports/types';
import { pathologyOpsApi } from './api';
import { B2bStatementPrintDocument } from './B2bPrintDocuments';
import type {
  B2bStatementResponse,
  LabB2bPartner,
  LabOutsourceOrder,
  PartnerRateItem,
} from './types';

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

function firstOfMonthIso(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export interface B2bExchangePanelProps {
  partners: LabB2bPartner[];
  orders: LabOutsourceOrder[];
  patients: PatientListItem[];
  samples: SampleListItem[];
  catalogTests: TestListItem[];
  releasedReports: ReportListItem[];
  onRefresh: () => Promise<void>;
}

/** Lives in the URL so the workspace mode (B2B Clients vs Lab Outsourcing) and search survive navigation. */
const B2B_PARAMS = { mode: 'B2B_CLIENTS', q: '' };

/** A guarded action waiting on the operator's confirmation. */
interface PendingAction {
  title: string;
  message: string;
  confirmLabel: string;
  tone?: 'danger';
  /** Resolves false when the action failed, so the dialog can stay open and say so. */
  run: () => Promise<string | null>;
}

export function B2bExchangePanel({
  partners,
  orders,
  patients,
  samples,
  catalogTests,
  releasedReports,
  onRefresh,
}: B2bExchangePanelProps) {
  const toast = useToast();
  const { hasPermission } = useAuth();

  /**
   * The B2B desk mixes operational work with commercial work, and the API stopped treating the two
   * alike: negotiated prices, the ledger and the receivables book read at REPORTING_READ (what
   * /revenue/* uses), while posting to the ledger or rewriting a contract price needs
   * PAYMENT_WRITE. They were LAB_ORDER_READ/WRITE, which a sample collector and a receptionist
   * respectively hold. Mirrored here so the screen does not offer a button that 403s — the server
   * is the enforcement, this is just honesty about it.
   */
  const canReadCommercials = hasPermission(PERMISSIONS.REPORTING_READ);
  const canPostFinancials = hasPermission(PERMISSIONS.PAYMENT_WRITE);

  /**
   * Runs a server action and reports BOTH outcomes.
   *
   * <p>Several handlers here used to be a bare `await` with no `try/catch`: on failure the user saw
   * nothing at all — no toast, no message, just an unhandled rejection in the console — while the
   * UI carried on as though the write had gone through. Some of them rotate credentials.
   */
  /**
   * Runs a mutation, reports the outcome, and hands back why it failed.
   *
   * The reason comes back rather than only going to a toast because a caller inside a
   * ConfirmDialog needs to put it on the dialog itself — a toast behind an open modal is easy
   * to miss, and missing it is how a failure reads as a success.
   */
  const runAction = async (
    fn: () => Promise<unknown>,
    success: string,
    failure: string,
  ): Promise<{ ok: true } | { ok: false; error: string }> => {
    try {
      await fn();
      toast.success(success);
      return { ok: true };
    } catch (err) {
      const error = err instanceof ApiError ? err.message : failure;
      toast.error(error);
      return { ok: false, error };
    }
  };

  // In the URL, like every other list in the app: switching between B2B Clients (Inbound AR)
  // and Lab Outsourcing (Outbound AP) stays cleanly isolated and shareable.
  const { params, set } = useListParams(B2B_PARAMS);
  const workspaceMode = (params.mode === 'OUTSOURCING' ? 'OUTSOURCING' : 'B2B_CLIENTS') as 'B2B_CLIENTS' | 'OUTSOURCING';
  const isOutsourceMode = workspaceMode === 'OUTSOURCING';
  const [searchQuery, setSearchQuery] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [accessioningId, setAccessioningId] = useState<number | null>(null);

  // Add Partner Modal
  const [showPartnerModal, setShowPartnerModal] = useState(false);
  const [pType, setPType] = useState('CLIENT_HOSPITAL');
  const [pCode, setPCode] = useState('');
  const [pName, setPName] = useState('');
  const [pContact, setPContact] = useState('');
  const [pPhone, setPPhone] = useState('');
  const [pCity, setPCity] = useState('Kathmandu');
  const [pDiscount, setPDiscount] = useState('15');
  const [pCredit, setPCredit] = useState('100000');
  // A lab that has traded for years onboards clients who already owe them. This is the only
  // moment it can be recorded: the ledger stamps a running balance per row, so a balance added
  // later would leave every earlier row wrong.
  const [pOpening, setPOpening] = useState('');
  const [pOpeningAsOf, setPOpeningAsOf] = useState('');
  const [pPin, setPPin] = useState('');
  const [pEnforceCredit, setPEnforceCredit] = useState(false);

  // Partner Settings + Custom Contract Rates Modal
  const [configPartner, setConfigPartner] = useState<LabB2bPartner | null>(null);
  const [cfgDiscount, setCfgDiscount] = useState('');
  const [cfgCredit, setCfgCredit] = useState('');
  const [cfgEnforceCredit, setCfgEnforceCredit] = useState(false);
  const [cfgAllowBlank, setCfgAllowBlank] = useState(true);
  const [cfgNewPin, setCfgNewPin] = useState('');
  const [cfgClearPin, setCfgClearPin] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [partnerRates, setPartnerRates] = useState<PartnerRateItem[]>([]);
  const [loadingRates, setLoadingRates] = useState(false);
  const [rateTestId, setRateTestId] = useState('');
  const [ratePrice, setRatePrice] = useState('');
  const [rateDiscountMode, setRateDiscountMode] = useState<'INHERIT' | 'NONE' | 'PERCENT' | 'AMOUNT'>('INHERIT');
  const [rateDiscountValue, setRateDiscountValue] = useState('');
  const [rateTableSearch, setRateTableSearch] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  // Partner Ledger, Payment Settlement & Monthly Statement Modal
  const [ledgerPartner, setLedgerPartner] = useState<LabB2bPartner | null>(null);
  const [statement, setStatement] = useState<B2bStatementResponse | null>(null);
  const [loadingLedger, setLoadingLedger] = useState(false);
  const [stmtFrom, setStmtFrom] = useState(firstOfMonthIso());
  const [stmtTo, setStmtTo] = useState(todayIso());
  const [payAmount, setPayAmount] = useState('');
  const [payType, setPayType] = useState<'PAYMENT' | 'CREDIT_NOTE' | 'ADJUSTMENT'>('PAYMENT');
  const [payMethod, setPayMethod] = useState('BANK_TRANSFER');
  const [payRef, setPayRef] = useState('');
  const [payDesc, setPayDesc] = useState('');
  const [savingPayment, setSavingPayment] = useState(false);
  const [printStatement, setPrintStatement] = useState<B2bStatementResponse | null>(null);

  // Create Sample Transfer Modal (OUTBOUND or INBOUND)
  const [showTransferModal, setShowTransferModal] = useState(false);
  /** One dialog, driven by whichever guarded action is pending — see `confirmAction` below. */
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);

  /**
   * Opens the Add Partner form on a clean sheet.
   *
   * <p>It used to be a bare `setShowPartnerModal(true)`, and the save handler cleared only five of
   * the ten fields — so reopening it showed the previous client's phone number, city, discount and
   * credit limit still filled in, ready to be saved onto a different hospital. The transfer modal
   * has always reset on open; this one never did.
   *
   * <p>Fields are set BEFORE the modal opens, which is what lets useFormDirty baseline against the
   * blank form rather than the previous one.
   */
  const openPartnerModal = (defaultType?: string) => {
    setPType(defaultType ?? (isOutsourceMode ? 'REFERENCE_LAB' : 'CLIENT_HOSPITAL'));
    setPCode('');
    setPName('');
    setPContact('');
    setPPhone('');
    setPCity('Kathmandu');
    setPDiscount(isOutsourceMode ? '0' : '15');
    setPCredit(isOutsourceMode ? '0' : '100000');
    setPOpening('');
    setPOpeningAsOf('');
    setPPin('');
    setPEnforceCredit(false);
    setShowPartnerModal(true);
  };
  const [tDirection, setTDirection] = useState<'OUTBOUND' | 'INBOUND'>('OUTBOUND');
  const [tSelectedSampleId, setTSelectedSampleId] = useState('');
  const [tSelectedPatientId, setTSelectedPatientId] = useState('');
  const [tSelectedTestId, setTSelectedTestId] = useState('');
  const [tBarcode, setTBarcode] = useState('');
  const [tPatient, setTPatient] = useState('');
  const [tAgeSex, setTAgeSex] = useState('');
  const [tPhone, setTPhone] = useState('');
  const [tReferringDoctorId, setTReferringDoctorId] = useState('');
  const [tReferringDoctorName, setTReferringDoctorName] = useState('');
  const [tTest, setTTest] = useState('');
  const [tSpecimen, setTSpecimen] = useState('BLOOD_SERUM');
  const [tPriority, setTPriority] = useState('ROUTINE');
  const [tPartnerId, setTPartnerId] = useState('');
  const [tCost, setTCost] = useState('1500');
  const [tPrice, setTPrice] = useState('2500');
  const [tCourier, setTCourier] = useState('');
  const [tTracking, setTTracking] = useState('');
  const [tNotes, setTNotes] = useState('');

  // So a stray click on the backdrop stops silently throwing away a half-filled form.
  // Every field, not a sample of them. The narrower snapshot reported a form clean when the
  // operator had filled in only the contact, the city or the portal PIN — and the backdrop then
  // discarded it without asking.
  const partnerFormDirty = useFormDirty(
    showPartnerModal,
    JSON.stringify([pType, pCode, pName, pContact, pPhone, pCity, pDiscount, pCredit, pPin, pEnforceCredit, pOpening, pOpeningAsOf]),
  );
  // Likewise: four of eighteen meant choosing a partner, overriding both prices and entering
  // courier and tracking still read as an untouched form.
  const transferFormDirty = useFormDirty(
    showTransferModal,
    JSON.stringify([
      tDirection, tBarcode, tPatient, tAgeSex, tPhone, tReferringDoctorId, tReferringDoctorName,
      tTest, tSpecimen, tPriority, tPartnerId, tCost, tPrice, tCourier, tTracking, tNotes,
    ]),
  );

  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true }).catch(() => null), []);
  const doctorOptions = useMemo(
    () =>
      (doctorsPage?.content ?? []).map((d) => ({
        value: String(d.id),
        label: d.fullName,
        description: [d.specialization, d.affiliatedOrganization].filter(Boolean).join(' · ') || 'Registered Doctor',
        badge: d.nmcNumber || undefined,
      })),
    [doctorsPage],
  );

  // Attach / Link Report Modal
  const [reportTarget, setReportTarget] = useState<LabOutsourceOrder | null>(null);
  const [rLinkedReportId, setRLinkedReportId] = useState('');
  const [rRef, setRRef] = useState('');
  const [rUrl, setRUrl] = useState('');
  const [rFileName, setRFileName] = useState('');
  const [rFileDataUri, setRFileDataUri] = useState('');
  const [rSummary, setRSummary] = useState('');
  const [savingReport, setSavingReport] = useState(false);

  // View Report Modal
  const [viewReport, setViewReport] = useState<LabOutsourceOrder | null>(null);

  const sampleOptions = useMemo(
    () =>
      samples.map((s) => ({
        value: String(s.id),
        label: `${s.accessionNumber} — ${s.patientName}`,
        description: `${s.patientMrn} · ${s.specimenType.replace(/_/g, ' ')} · ${s.orderNumber}`,
        badge: s.status,
      })),
    [samples],
  );

  const patientOptions = useMemo(
    () =>
      patients.map((p) => ({
        value: String(p.id),
        label: p.fullName,
        description: `${p.mrn}${p.phone ? ` · ${p.phone}` : ''}`,
        badge: p.mrn,
      })),
    [patients],
  );

  const testOptions = useMemo(
    () =>
      catalogTests.map((tst) => ({
        value: String(tst.id),
        label: `${tst.name} (${tst.code})`,
        description: `${tst.departmentName} · ${formatMoney(tst.price)}`,
        badge: tst.code,
      })),
    [catalogTests],
  );

  const reportOptions = useMemo(
    () =>
      releasedReports.map((r) => ({
        value: String(r.id),
        label: `${r.reportNumber} — ${r.patientName}`,
        description: `${r.patientMrn} · Order ${r.orderNumber}`,
        badge: r.status,
      })),
    [releasedReports],
  );

  const b2bClientPartners = useMemo(
    () => partners.filter((p) => p.partnerType !== 'REFERENCE_LAB'),
    [partners],
  );
  const referenceLabPartners = useMemo(
    () => partners.filter((p) => p.partnerType === 'REFERENCE_LAB'),
    [partners],
  );
  const visiblePartners = isOutsourceMode ? referenceLabPartners : b2bClientPartners;

  const inboundOrders = useMemo(() => orders.filter((o) => o.direction === 'INBOUND'), [orders]);
  const outboundOrders = useMemo(() => orders.filter((o) => o.direction !== 'INBOUND'), [orders]);
  const inboundCount = inboundOrders.length;
  const outboundCount = outboundOrders.length;

  const totalReceivableAr = useMemo(
    () => b2bClientPartners.reduce((sum, p) => sum + Math.max(0, p.currentBalance || 0), 0),
    [b2bClientPartners],
  );
  const totalPayableAp = useMemo(
    () => referenceLabPartners.reduce((sum, p) => sum + Math.max(0, p.currentBalance || 0), 0),
    [referenceLabPartners],
  );
  const totalOutsourceMargin = useMemo(
    () => outboundOrders.reduce((sum, o) => sum + ((o.patientPrice || 0) - (o.sendOutCost || 0)), 0),
    [outboundOrders],
  );
  const portalEnabledClients = useMemo(
    () => b2bClientPartners.filter((p) => p.portalEnabled && p.portalToken).length,
    [b2bClientPartners],
  );

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const pool = isOutsourceMode ? outboundOrders : inboundOrders;
    return pool.filter((o) => {
      if (!q) return true;
      return (
        o.outsourceNumber.toLowerCase().includes(q) ||
        o.sampleBarcode.toLowerCase().includes(q) ||
        o.patientName.toLowerCase().includes(q) ||
        (o.referringDoctorName ?? '').toLowerCase().includes(q) ||
        o.testName.toLowerCase().includes(q) ||
        o.referenceLabName.toLowerCase().includes(q) ||
        (o.linkedOrderNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [inboundOrders, outboundOrders, isOutsourceMode, searchQuery]);

  const portalUrlFor = (token: string | null) => {
    if (!token) return '';
    const origin = typeof window !== 'undefined' ? window.location.origin : 'https://limssoftwarenepal.com';
    return `${origin}/partner-portal/${token}`;
  };

  const openConfigModal = async (p: LabB2bPartner) => {
    // Only button placement kept these two from being open at once: both `open` props are
    // independent Boolean checks, so nothing in the state stopped two different partners being
    // live simultaneously — one in the rates dialog and another in the ledger behind it.
    setLedgerPartner(null);
    setConfigPartner(p);
    setCfgDiscount(String(p.discountPercent ?? 0));
    setCfgCredit(String(p.creditLimit ?? 0));
    setCfgEnforceCredit(p.enforceCreditLimit);
    setCfgAllowBlank(p.allowBlankLetterhead);
    setCfgNewPin('');
    setCfgClearPin(false);
    setRateTestId('');
    setRatePrice('');
    setRateDiscountMode('INHERIT');
    setRateDiscountValue('');
    setRateTableSearch('');
    // The PIN/credit half of this dialog is still LAB_ORDER_WRITE; only the rates half is
    // commercial, so the dialog opens either way and simply has no Section B without the read.
    if (!canReadCommercials) {
      setPartnerRates([]);
      setLoadingRates(false);
      return;
    }
    setLoadingRates(true);
    try {
      const rates = await pathologyOpsApi.listPartnerRates(p.id);
      setPartnerRates(rates);
    } catch {
      setPartnerRates([]);
    } finally {
      setLoadingRates(false);
    }
  };

  const handleSavePartnerSettings = async () => {
    if (!configPartner) return;
    setSavingSettings(true);
    try {
      const updated = await pathologyOpsApi.updatePartnerSettings(configPartner.id, {
        discountPercent: Number(cfgDiscount) || 0,
        creditLimit: Number(cfgCredit) || 0,
        enforceCreditLimit: cfgEnforceCredit,
        allowBlankLetterhead: cfgAllowBlank,
        portalPin: cfgNewPin.trim() || undefined,
        clearPortalPin: cfgClearPin || undefined,
      });
      setConfigPartner(updated);
      setCfgNewPin('');
      setCfgClearPin(false);
      toast.success(`Updated B2B settings for ${updated.name}`);
      const refreshedRates = await pathologyOpsApi.listPartnerRates(configPartner.id).catch(() => null);
      if (refreshedRates) setPartnerRates(refreshedRates);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save partner settings');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSaveContractRate = async () => {
    if (!configPartner || !rateTestId || ratePrice === '') {
      toast.error('Select a test and enter the billed contract price');
      return;
    }
    const parsedPrice = Number(ratePrice);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      toast.error('Contract price cannot be negative');
      return;
    }
    if (rateDiscountMode === 'PERCENT' || rateDiscountMode === 'AMOUNT') {
      const parsedDisc = Number(rateDiscountValue);
      if (!Number.isFinite(parsedDisc) || parsedDisc < 0) {
        toast.error('Enter a valid non-negative B2B discount');
        return;
      }
      if (rateDiscountMode === 'PERCENT' && parsedDisc > 100) {
        toast.error('Discount percentage must be between 0 and 100');
        return;
      }
    }
    setSavingRate(true);
    try {
      await pathologyOpsApi.upsertPartnerRate(configPartner.id, {
        labTestId: Number(rateTestId),
        customPrice: parsedPrice,
        discountType: rateDiscountMode === 'INHERIT' ? null : rateDiscountMode,
        discountValue:
          rateDiscountMode === 'INHERIT'
            ? null
            : rateDiscountMode === 'NONE'
              ? 0
              : Number(rateDiscountValue) || 0,
      });
      const rates = await pathologyOpsApi.listPartnerRates(configPartner.id);
      setPartnerRates(rates);
      setRateTestId('');
      setRatePrice('');
      setRateDiscountMode('INHERIT');
      setRateDiscountValue('');
      toast.success('Custom contract rate & B2B discount saved');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to save contract rate');
    } finally {
      setSavingRate(false);
    }
  };

  const ratePreview = useMemo(() => {
    if (!configPartner || !rateTestId || ratePrice === '') return null;
    const contract = Math.max(0, Number(ratePrice) || 0);
    const tst = catalogTests.find((t) => String(t.id) === rateTestId);
    let discountAmount = 0;
    let sourceLabel = '';
    if (rateDiscountMode === 'NONE') {
      discountAmount = 0;
      sourceLabel = 'No B2B discount (0%)';
    } else if (rateDiscountMode === 'PERCENT') {
      const pct = Math.min(100, Math.max(0, Number(rateDiscountValue) || 0));
      discountAmount = Math.round(contract * pct) / 100;
      sourceLabel = `${pct}% off contract`;
    } else if (rateDiscountMode === 'AMOUNT') {
      discountAmount = Math.min(contract, Math.max(0, Number(rateDiscountValue) || 0));
      sourceLabel = `Fixed NPR ${discountAmount.toFixed(2)} off`;
    } else if (tst?.b2bDiscountType) {
      if (tst.b2bDiscountType === 'NONE') {
        discountAmount = 0;
        sourceLabel = 'Catalog default: 0%';
      } else if (tst.b2bDiscountType === 'PERCENT') {
        const pct = Math.min(100, Math.max(0, tst.b2bDiscountValue ?? 0));
        discountAmount = Math.round(contract * pct) / 100;
        sourceLabel = `Catalog default: ${pct}%`;
      } else {
        discountAmount = Math.min(contract, Math.max(0, tst.b2bDiscountValue ?? 0));
        sourceLabel = `Catalog default: NPR ${discountAmount.toFixed(2)}`;
      }
    } else {
      const pct = Math.min(100, Math.max(0, configPartner.discountPercent ?? 0));
      discountAmount = Math.round(contract * pct) / 100;
      sourceLabel = `Client default: ${pct}%`;
    }
    const net = Math.max(0, Math.round((contract - discountAmount) * 100) / 100);
    return { contract, discountAmount, net, sourceLabel };
  }, [configPartner, rateTestId, ratePrice, rateDiscountMode, rateDiscountValue, catalogTests]);

  const loadLedger = async (p: LabB2bPartner, from?: string, to?: string) => {
    setLoadingLedger(true);
    try {
      const stmt = await pathologyOpsApi.getPartnerStatement(p.id, from || stmtFrom, to || stmtTo);
      setStatement(stmt);
      setLedgerPartner(stmt.partner);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to load partner ledger');
    } finally {
      setLoadingLedger(false);
    }
  };

  const openLedgerModal = (p: LabB2bPartner) => {
    setConfigPartner(null);
    setLedgerPartner(p);
    setPayAmount('');
    setPayType('PAYMENT');
    setPayMethod('BANK_TRANSFER');
    setPayRef('');
    setPayDesc('');
    void loadLedger(p, stmtFrom, stmtTo);
  };

  const handleRecordPayment = async () => {
    if (!ledgerPartner || !Number(payAmount)) {
      toast.error('Enter a valid settlement amount');
      return;
    }
    setSavingPayment(true);
    try {
      await pathologyOpsApi.recordPartnerPayment(ledgerPartner.id, {
        amount: Number(payAmount),
        entryType: payType,
        paymentMethod: payType === 'PAYMENT' ? payMethod : undefined,
        referenceNo: payRef.trim() || undefined,
        description: payDesc.trim() || undefined,
      });
      toast.success(
        payType === 'PAYMENT'
          ? 'Payment recorded & posted to General Ledger'
          : `${payType} posted to partner account`,
      );
      setPayAmount('');
      setPayRef('');
      setPayDesc('');
      await Promise.all([loadLedger(ledgerPartner, stmtFrom, stmtTo), onRefresh()]);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to post ledger entry');
    } finally {
      setSavingPayment(false);
    }
  };

  const handleAccession = async (o: LabOutsourceOrder) => {
    setAccessioningId(o.id);
    try {
      const res = await pathologyOpsApi.accessionInboundTransfer(o.id);
      toast.success(
        `Accessioned ${res.outsourceNumber} → Order ${res.linkedOrderNumber}! Sample received into Core Lab worklist & B2B fee posted.`,
      );
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to accession transfer');
    } finally {
      setAccessioningId(null);
    }
  };

  const openTransferModal = (direction: 'OUTBOUND' | 'INBOUND') => {
    setTDirection(direction);
    setTSelectedSampleId('');
    setTSelectedPatientId('');
    setTSelectedTestId('');
    setTBarcode('');
    setTPatient('');
    setTAgeSex('');
    setTPhone('');
    setTReferringDoctorId('');
    setTReferringDoctorName('');
    setTTest('');
    setTSpecimen('BLOOD_SERUM');
    setTPriority('ROUTINE');
    setTPartnerId('');
    setTCost('1500');
    setTPrice('2500');
    setTCourier('');
    setTTracking('');
    setTNotes('');
    setShowTransferModal(true);
  };

  const handleReportFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_000_000) {
      toast.error('File must be under 3 MB');
      return;
    }
    setRFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => setRFileDataUri(String(reader.result ?? ''));
    reader.readAsDataURL(file);
  };

  const handleAttachReport = async () => {
    if (!reportTarget) return;
    if (!rLinkedReportId && !rFileDataUri && !rUrl.trim() && !rRef.trim() && !rSummary.trim()) {
      toast.error('Link a released lab report, upload a PDF/image, or enter findings');
      return;
    }
    setSavingReport(true);
    try {
      await pathologyOpsApi.updateOutsourceStatus(reportTarget.id, {
        status: 'REPORTED',
        linkedReportId: rLinkedReportId ? Number(rLinkedReportId) : undefined,
        externalReportRef: rRef.trim() || undefined,
        reportUrl: rUrl.trim() || undefined,
        reportFileName: rFileName || undefined,
        reportFileDataUri: rFileDataUri || undefined,
        reportSummary: rSummary.trim() || undefined,
      });
      toast.success('Report attached — client/partner portal updated immediately');
      setReportTarget(null);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to attach report');
    } finally {
      setSavingReport(false);
    }
  };

  const quickStatus = async (o: LabOutsourceOrder, status: string, notes?: string) => {
    try {
      await pathologyOpsApi.updateOutsourceStatus(o.id, { status, notes });
      toast.success(`Updated ${o.outsourceNumber} → ${status}`);
      await onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Unable to update status');
    }
  };

  return (
    <div className="space-y-4">
      {/* Clear 2-Mode Workspace Switcher: B2B Clients (Inbound AR) vs Lab Outsourcing (Outbound AP) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <button
          type="button"
          onClick={() => set({ mode: 'B2B_CLIENTS', q: '' })}
          aria-pressed={!isOutsourceMode}
          className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
            !isOutsourceMode
              ? 'border-emerald-500/50 bg-emerald-500/[0.06] ring-1 ring-emerald-500/20 shadow-sm'
              : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-muted/40'
          }`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <ArrowDownLeft className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-foreground">B2B Clients · Inbound Samples</span>
              <Badge tone="success" variant="subtle">
                {b2bClientPartners.length} clients · {inboundCount} samples
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Clinics &amp; collection centers sending samples <strong>to us</strong> · Rate cards, Partner Portal &amp;{' '}
              <strong className="text-emerald-700 dark:text-emerald-400">Accounts Receivable (AR)</strong>
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => set({ mode: 'OUTSOURCING', q: '' })}
          aria-pressed={isOutsourceMode}
          className={`flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all ${
            isOutsourceMode
              ? 'border-sky-500/50 bg-sky-500/[0.06] ring-1 ring-sky-500/20 shadow-sm'
              : 'border-border bg-surface hover:border-primary/40 hover:bg-surface-muted/40'
          }`}
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-400">
            <ArrowUpRight className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-bold text-foreground">Lab Outsourcing · Outbound Referrals</span>
              <Badge tone="info" variant="subtle">
                {referenceLabPartners.length} ref labs · {outboundCount} sent out
              </Badge>
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Reference labs we send specialized tests <strong>out to</strong> · Courier tracking, Margin &amp;{' '}
              <strong className="text-sky-700 dark:text-sky-400">Accounts Payable (AP)</strong>
            </p>
          </div>
        </button>
      </div>

      {/* Mode-Specific Financial & Operational KPI Strip */}
      {!isOutsourceMode ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Active B2B Clients</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{b2bClientPartners.length}</div>
            <div className="mt-0.5 text-[11px] text-muted">{portalEnabledClients} with Partner Portal active</div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Incoming B2B Samples</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{inboundCount}</div>
            <div className="mt-0.5 text-[11px] text-muted">
              {inboundOrders.filter((o) => o.status !== 'REPORTED' && o.status !== 'CANCELLED').length} in progress
            </div>
          </div>
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/[0.04] p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Total B2B Receivable (AR)</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatMoney(totalReceivableAr)}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">Money B2B clients owe your lab</div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">B2B Reported</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">
              {inboundOrders.filter((o) => o.status === 'REPORTED').length}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">Auto-published to client portals</div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Reference Labs</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{referenceLabPartners.length}</div>
            <div className="mt-0.5 text-[11px] text-muted">External specialist labs</div>
          </div>
          <div className="rounded-xl border border-border bg-surface p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Outsourced Samples</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-foreground">{outboundCount}</div>
            <div className="mt-0.5 text-[11px] text-muted">
              {outboundOrders.filter((o) => o.status !== 'REPORTED' && o.status !== 'CANCELLED').length} awaiting report
            </div>
          </div>
          <div className="rounded-xl border border-danger/30 bg-danger/[0.04] p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Total Outsource Payable (AP)</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-danger">{formatMoney(totalPayableAp)}</div>
            <div className="mt-0.5 text-[11px] text-muted">Money your lab owes reference labs</div>
          </div>
          <div className="rounded-xl border border-sky-500/30 bg-sky-500/[0.04] p-3.5 shadow-card">
            <div className="text-xs font-medium text-muted">Net Outsource Margin</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-sky-700 dark:text-sky-400">
              {formatMoney(totalOutsourceMargin)}
            </div>
            <div className="mt-0.5 text-[11px] text-muted">Patient fee minus reference lab cost</div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* B2B Receivables aging & quick collection (only in B2B Clients mode) */}
        {!isOutsourceMode && <ClientReceivablesCard onSettled={onRefresh} />}

        {/* Partners Directory (strictly filtered by mode: B2B Clients vs Reference Labs) */}
        <Card className="xl:col-span-4">
          <CardHeader
            title={isOutsourceMode ? 'Reference Labs (Outbound AP)' : 'B2B Clients & Portals (Inbound AR)'}
            description={
              isOutsourceMode
                ? 'External reference labs you outsource specialized tests to and settle payables with'
                : 'Referring clinics & collection centers with rate cards, PIN portals, and receivable ledgers'
            }
            action={
              <Button size="sm" variant="secondary" onClick={() => openPartnerModal()}>
                <Building2 className="h-3.5 w-3.5" /> {isOutsourceMode ? 'Add Ref Lab' : 'Add B2B Client'}
              </Button>
            }
          />
          <CardBody className="space-y-2.5">
            {visiblePartners.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted">
                {isOutsourceMode
                  ? 'No reference labs registered yet. Add one to start outsourcing tests.'
                  : 'No B2B clients registered yet. Add a collection center or referring clinic.'}
              </div>
            ) : (
              visiblePartners.map((p) => {
                const pUrl = portalUrlFor(p.portalToken);
                const utilPct =
                  p.creditLimit > 0 ? Math.min(100, Math.round((p.currentBalance / p.creditLimit) * 100)) : 0;
                return (
                  <div key={p.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-foreground flex items-center gap-1.5">
                          {p.name}
                          {p.pinProtected && (
                            <span title="PIN Protected Portal" className="text-emerald-600">
                              <Lock className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-muted">
                          {p.code} · {p.city || 'Nepal'}
                          {!isOutsourceMode && ` · Disc ${p.discountPercent}%`}
                        </div>
                      </div>
                      <Badge tone={p.partnerType === 'REFERENCE_LAB' ? 'info' : 'success'}>
                        {p.partnerType.replace(/_/g, ' ')}
                      </Badge>
                    </div>

                    {/* Balance & Credit Utilization Strip */}
                    <div className="rounded bg-surface px-2.5 py-1.5 border border-border/70 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-muted">
                          {isOutsourceMode ? 'Payable Due (AP)' : 'Receivable Due (AR)'}
                        </span>
                        <span className={`font-mono font-bold ${isOutsourceMode && p.currentBalance > 0 ? 'text-danger' : 'text-foreground'}`}>
                          {formatMoney(p.currentBalance)}
                          {!isOutsourceMode && p.creditLimit > 0 && (
                            <span className="font-normal text-muted"> / {formatMoney(p.creditLimit)}</span>
                          )}
                        </span>
                      </div>
                    {p.creditLimit > 0 && (
                      <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                        <div
                          className={`h-full ${
                            utilPct >= 90 ? 'bg-danger' : utilPct >= 70 ? 'bg-amber-500' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${utilPct}%` }}
                        />
                      </div>
                    )}
                    {p.enforceCreditLimit && (
                      <div className="flex items-center gap-1 text-[10px] text-amber-700 font-medium">
                        <ShieldAlert className="h-3 w-3" /> Strict Credit-Limit Guard Active
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {p.portalToken && p.portalEnabled ? (
                      <>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            void navigator.clipboard.writeText(pUrl);
                            toast.success(`Copied B2B Portal link for ${p.name}`);
                          }}
                        >
                          <Copy className="h-3 w-3" /> Copy Link
                        </Button>
                        <a
                          href={pUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-2 py-1 text-xs font-medium text-primary hover:bg-surface-muted"
                        >
                          <ExternalLink className="h-3 w-3" /> Portal
                        </a>
                      </>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() =>
                          setPendingAction({
                            title: 'Open a public portal for this client?',
                            message: `${p.name} gets a token URL that shows their patients' samples and reports to anyone holding the link. Set a portal PIN under Rates / PIN if you have not already.`,
                            confirmLabel: 'Enable portal',
                            run: async () => {
                              const res = await runAction(
                                () => pathologyOpsApi.setPartnerPortalEnabled(p.id, true),
                                'Partner portal enabled',
                                'Unable to enable the partner portal',
                              );
                              if (res.ok) await onRefresh();
                              return res.ok ? null : res.error;
                            },
                          })
                        }
                      >
                        Enable Portal
                      </Button>
                    )}

                    {canReadCommercials && (
                      <Button size="sm" variant="secondary" onClick={() => openLedgerModal(p)}>
                        <Receipt className="h-3 w-3" /> Ledger
                      </Button>
                    )}
                    <Button size="sm" variant="ghost" onClick={() => void openConfigModal(p)}>
                      <Settings2 className="h-3.5 w-3.5" /> Rates / PIN
                    </Button>
                    {p.portalToken && p.portalEnabled && (
                      <button
                        type="button"
                        aria-label={`Rotate portal link for ${p.name}`}
                        title="Rotate portal link token"
                        onClick={() =>
                          setPendingAction({
                            title: 'Rotate the portal link?',
                            message: `Every link already given to ${p.name} stops working immediately. You will need to send them the new URL.`,
                            confirmLabel: 'Rotate link',
                            tone: 'danger',
                            run: async () => {
                              const res = await runAction(
                                () => pathologyOpsApi.rotatePartnerPortalToken(p.id),
                                'Rotated portal link (previous URL invalidated)',
                                'Unable to rotate the portal link',
                              );
                              if (res.ok) await onRefresh();
                              return res.ok ? null : res.error;
                            },
                          })
                        }
                        className="ml-auto rounded p-1 text-muted hover:text-foreground"
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </CardBody>
      </Card>

      {/* Mode-Specific Sample Exchange Table */}
      <Card className="xl:col-span-8">
        <CardHeader
          title={isOutsourceMode ? 'Outsourced Samples (Sent to Reference Labs)' : 'Incoming B2B Samples (From Client Clinics)'}
          description={
            isOutsourceMode
              ? 'Dispatch specialized tests to reference labs, track courier & outsource payables, and attach external PDF reports'
              : '1-Click accession incoming B2B referrals into Core Lab — auto-posts B2B receivable & publishes reports to partner portals'
          }
          action={
            <div className="flex flex-wrap gap-1.5">
              {!isOutsourceMode ? (
                <Button size="sm" onClick={() => openTransferModal('INBOUND')}>
                  <ArrowDownLeft className="h-3.5 w-3.5" /> Log Incoming B2B Sample
                </Button>
              ) : (
                <Button size="sm" onClick={() => openTransferModal('OUTBOUND')}>
                  <ArrowUpRight className="h-3.5 w-3.5" /> Send-Out Sample
                </Button>
              )}
              <Button size="sm" variant="ghost" onClick={() => void onRefresh()}>
                <RefreshCw className="h-3.5 w-3.5" />
              </Button>
            </div>
          }
        />

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 bg-surface-muted/20">
          <div className="text-xs font-medium text-muted">
            {isOutsourceMode
              ? `Showing ${filteredOrders.length} of ${outboundCount} outsourced sample(s)`
              : `Showing ${filteredOrders.length} of ${inboundCount} incoming B2B sample(s)`}
          </div>
          <div className="w-full sm:w-64">
            <Input
              placeholder="Search ref, barcode, order, patient…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>

        <CardBody className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-surface-muted/50 uppercase text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-left">Ref #</th>
                <th scope="col" className="px-3 py-2 text-left">Patient &amp; Investigations</th>
                <th scope="col" className="px-3 py-2 text-left">{isOutsourceMode ? 'Reference Lab' : 'B2B Client'}</th>
                <th scope="col" className="px-3 py-2 text-right">{isOutsourceMode ? 'Cost / Patient Fee' : 'B2B Rate / Retail'}</th>
                <th scope="col" className="px-3 py-2 text-center">Status</th>
                <th scope="col" className="px-3 py-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    No sample transfers match this filter.
                  </td>
                </tr>
              ) : (
                filteredOrders.map((o) => {
                  const isInbound = o.direction === 'INBOUND';
                  const canAccession =
                    isInbound &&
                    !o.linkedOrderId &&
                    o.status !== 'REPORTED' &&
                    o.status !== 'REJECTED' &&
                    o.status !== 'CANCELLED';
                  return (
                    <tr key={o.id}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-1">
                          <Badge tone={isInbound ? 'success' : 'info'}>{isInbound ? 'IN' : 'OUT'}</Badge>
                          <span className="font-mono font-semibold">{o.outsourceNumber}</span>
                        </div>
                        <div className="font-mono text-[10.5px] text-muted">{o.sampleBarcode}</div>
                        {o.linkedOrderId && o.linkedOrderNumber && (
                          <Link
                            to={`/app/orders/${o.linkedOrderId}`}
                            className="mt-0.5 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 hover:underline"
                          >
                            <FlaskConical className="h-2.5 w-2.5" /> {o.linkedOrderNumber}
                          </Link>
                        )}
                      </td>
                      <td className="px-3 py-2 max-w-xs">
                        <div className="font-medium text-foreground">
                          {o.patientName}{' '}
                          {o.patientAgeSex ? <span className="text-muted">({o.patientAgeSex})</span> : null}
                        </div>
                        {o.referringDoctorName && (
                          <div className="text-[11px] font-medium text-primary">
                            Ref. Dr: {o.referringDoctorName}
                          </div>
                        )}
                        <div className="text-muted">
                          {o.testName}
                          {o.priority === 'STAT' && <span className="ml-1 font-bold text-danger">STAT</span>}
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <div className="font-medium">{o.referenceLabName}</div>
                        {(o.courierName || o.courierTracking) && (
                          <div className="text-[10.5px] text-muted">
                            Courier: {[o.courierName, o.courierTracking].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {o.submittedByName && (
                          <div className="text-[10px] text-muted">Submitted by: {o.submittedByName}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums">
                        <div>
                          {formatMoney(o.sendOutCost)} / {formatMoney(o.patientPrice)}
                        </div>
                        {isInbound && o.ledgerPosted && (
                          <div className="text-[10px] text-emerald-600 font-semibold">Ledger Posted</div>
                        )}
                        {!isInbound && (
                          <div className="text-emerald-600 font-semibold">Margin: {formatMoney(o.margin)}</div>
                        )}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <Badge tone={statusTone(o.status)}>{o.status}</Badge>
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                        {isInbound ? (
                          <>
                            {canAccession && (
                              <Button
                                size="sm"
                                loading={accessioningId === o.id}
                                onClick={() => void handleAccession(o)}
                                title="Auto-register patient, create Order, receive Sample into Core Lab & post B2B charge"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" /> Receive &amp; Accession
                              </Button>
                            )}
                            {(o.status === 'SUBMITTED' || o.status === 'DISPATCHED') && (
                              <Button
                                size="sm"
                                variant="ghost"
                                title="Reject Sample"
                                onClick={() => {
                                  const reason = window.prompt(
                                    'Rejection reason (e.g., hemolyzed, leaked, wrong tube):',
                                  );
                                  if (reason?.trim()) void quickStatus(o, 'REJECTED', reason.trim());
                                }}
                              >
                                <XCircle className="h-3.5 w-3.5 text-danger" />
                              </Button>
                            )}
                            {o.status !== 'REPORTED' && o.status !== 'REJECTED' && o.status !== 'CANCELLED' && (
                              <Button
                                size="sm"
                                variant={canAccession ? 'secondary' : 'primary'}
                                onClick={() => {
                                  setReportTarget(o);
                                  setRLinkedReportId(o.linkedReportId ? String(o.linkedReportId) : '');
                                  setRRef(o.externalReportRef ?? '');
                                  setRUrl(o.reportUrl ?? '');
                                  setRFileName(o.reportFileName ?? '');
                                  setRFileDataUri(o.reportFileDataUri ?? '');
                                  setRSummary(o.reportSummary ?? '');
                                }}
                              >
                                <Upload className="h-3.5 w-3.5" /> Link Report
                              </Button>
                            )}
                          </>
                        ) : (
                          <>
                            {o.status === 'PENDING' && (
                              <Button size="sm" variant="secondary" onClick={() => void quickStatus(o, 'DISPATCHED')}>
                                <Truck className="h-3.5 w-3.5" /> Dispatch
                              </Button>
                            )}
                            {o.status !== 'REPORTED' && o.status !== 'REJECTED' && o.status !== 'PENDING' && (
                              <Button
                                size="sm"
                                onClick={() => {
                                  setReportTarget(o);
                                  setRLinkedReportId('');
                                  setRRef(o.externalReportRef ?? '');
                                  setRUrl(o.reportUrl ?? '');
                                  setRFileName(o.reportFileName ?? '');
                                  setRFileDataUri(o.reportFileDataUri ?? '');
                                  setRSummary(o.reportSummary ?? '');
                                }}
                              >
                                <Upload className="h-3.5 w-3.5" /> Attach Report
                              </Button>
                            )}
                          </>
                        )}
                        {(o.status === 'REPORTED' || o.reportUrl || o.reportFileDataUri || o.reportSummary) && (
                          <Button size="sm" variant="ghost" onClick={() => setViewReport(o)}>
                            <FileText className="h-3.5 w-3.5 text-primary" /> Report
                          </Button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </CardBody>
      </Card>
      </div>

      {/* Modal 1: Add B2B Partner */}
      <Modal
        open={showPartnerModal}
        confirmClose={partnerFormDirty}
        onClose={() => setShowPartnerModal(false)}
        title="Add B2B Client Hospital / Collection Center / Reference Lab"
        footer={
          <>
            <ModalCancelButton />
            <Button
              onClick={async () => {
                if (!pCode.trim() || !pName.trim()) {
                  toast.error('Partner code and name are required');
                  return;
                }
                try {
                  await pathologyOpsApi.createPartner({
                    partnerType: pType,
                    code: pCode,
                    name: pName,
                    contactPerson: pContact || undefined,
                    phone: pPhone || undefined,
                    city: pCity || undefined,
                    discountPercent: Number(pDiscount) || 0,
                    creditLimit: Number(pCredit) || 0,
                    portalPin: pPin.trim() || undefined,
                    enforceCreditLimit: pEnforceCredit,
                    openingBalance: Number(pOpening) > 0 ? Number(pOpening) : undefined,
                    openingBalanceAsOf: Number(pOpening) > 0 && pOpeningAsOf ? pOpeningAsOf : undefined,
                  });
                  toast.success('Partner registered with live Client Portal link');
                  setShowPartnerModal(false);
                  setPCode('');
                  setPName('');
                  setPContact('');
                  setPPin('');
                  setPEnforceCredit(false);
                  setPOpening('');
                  setPOpeningAsOf('');
                  await onRefresh();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Unable to register partner');
                }
              }}
            >
              Save Partner &amp; Generate Portal
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Partner Type"
              value={pType}
              onChange={(e) => setPType(e.target.value)}
              options={[
                { value: 'CLIENT_HOSPITAL', label: 'Client Hospital (Sends & Receives)' },
                { value: 'COLLECTION_CENTER', label: 'Collection Center (B2B)' },
                { value: 'REFERENCE_LAB', label: 'Reference Lab (Outsource)' },
                { value: 'CORPORATE', label: 'Corporate / Panel Client' },
              ]}
            />
            <Input label="Code *" placeholder="HOSP-KMC" value={pCode} onChange={(e) => setPCode(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Hospital / Partner Name *" value={pName} onChange={(e) => setPName(e.target.value)} />
            <Input label="Contact Person" value={pContact} onChange={(e) => setPContact(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input label="Phone" value={pPhone} onChange={(e) => setPPhone(e.target.value)} />
            <Input label="City" value={pCity} onChange={(e) => setPCity(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="B2B Discount %" type="number" value={pDiscount} onChange={(e) => setPDiscount(e.target.value)} />
            <Input label="Credit Limit (NPR)" type="number" value={pCredit} onChange={(e) => setPCredit(e.target.value)} />
            <Input
              label="Already Owed (NPR)"
              type="number"
              step="0.01"
              min="0"
              value={pOpening}
              onChange={(e) => setPOpening(e.target.value)}
              placeholder="0.00"
              hint="Outstanding from before this system. Posted to opening-balance equity, not as revenue."
            />
            <Input
              label="Owed As Of"
              type="date"
              value={pOpeningAsOf}
              onChange={(e) => setPOpeningAsOf(e.target.value)}
              disabled={!(Number(pOpening) > 0)}
            />
            <Input
              label="Portal Access PIN (Optional)"
              placeholder="e.g. 4829"
              value={pPin}
              onChange={(e) => setPPin(e.target.value)}
            />
          </div>
          <Checkbox
            label="Enforce strict credit limit (block new portal referrals when outstanding exceeds credit limit)"
            checked={pEnforceCredit}
            onChange={(e) => setPEnforceCredit(e.target.checked)}
          />
        </div>
      </Modal>

      {/* Modal 2: Partner Settings, PIN Security & Custom Per-Test Contract Rates.
          Sized "xl" rather than the default: it carries two sections, a test picker and a
          five-column rate table, and at "lg" the numeric columns crowded each other. Matches the
          ledger modal below, the other table-bearing dialog in this panel. */}
      <Modal
        open={Boolean(configPartner)}
        onClose={() => setConfigPartner(null)}
        title={configPartner ? `Enterprise Contract Rates & Portal Security — ${configPartner.name}` : 'Partner Settings'}
        size="xl"
        footer={<Button variant="ghost" onClick={() => setConfigPartner(null)}>Done</Button>}
      >
        {configPartner && (
          <div className="space-y-5">
            {/* Section A: Credit, Discount & PIN Settings */}
            <div className="rounded-lg border border-border bg-surface-muted/30 p-3.5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-bold uppercase text-foreground">Portal Security &amp; Credit Rules</div>
                {configPartner.pinProtected ? (
                  <Badge tone="success">PIN Protected</Badge>
                ) : (
                  <Badge tone="neutral">Open Token Link (No PIN)</Badge>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input
                  label="Default Discount %"
                  type="number"
                  value={cfgDiscount}
                  onChange={(e) => setCfgDiscount(e.target.value)}
                />
                <Input
                  label="Credit Limit (NPR)"
                  type="number"
                  value={cfgCredit}
                  onChange={(e) => setCfgCredit(e.target.value)}
                />
                <Input
                  label={configPartner.pinProtected ? 'Change Portal PIN (4–20 chars)' : 'Set Portal Access PIN (4–20 chars)'}
                  type="password"
                  placeholder="Leave blank to keep"
                  value={cfgNewPin}
                  onChange={(e) => setCfgNewPin(e.target.value)}
                />
              </div>

              <div className="flex flex-wrap gap-4">
                <Checkbox
                  label="Enforce strict credit limit on Partner Portal"
                  checked={cfgEnforceCredit}
                  onChange={(e) => setCfgEnforceCredit(e.target.checked)}
                />
                <Checkbox
                  label="Allow blank / pre-printed letterhead reports"
                  checked={cfgAllowBlank}
                  onChange={(e) => setCfgAllowBlank(e.target.checked)}
                />
                {configPartner.pinProtected && (
                  <Checkbox
                    label="Remove Portal PIN protection"
                    checked={cfgClearPin}
                    onChange={(e) => setCfgClearPin(e.target.checked)}
                  />
                )}
              </div>

              <div className="flex justify-end">
                <Button size="sm" loading={savingSettings} onClick={handleSavePartnerSettings}>
                  Save Security &amp; Credit Rules
                </Button>
              </div>
            </div>

            {/* Section B: Custom Per-Test Contract Rates & B2B Discounts — commercial data. */}
            {canReadCommercials && (
            <div className="space-y-3">
              <div>
                <div className="text-xs font-bold uppercase text-foreground">
                  Per-Test Contract Prices &amp; B2B Discounts
                </div>
                <p className="text-[11px] text-muted">
                  Set the billed contract price (what the client bills their patient) and an optional per-test B2B discount. The client&apos;s ledger is charged the net rate after discount (fallback: test catalog default → client&apos;s {configPartner.discountPercent}% default).
                </p>
              </div>

              {canPostFinancials && (
              <div className="space-y-2 rounded-lg border border-border p-3 bg-surface">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                  <div className="sm:col-span-5">
                    <Combobox
                      label={`Select Test from Catalog (${catalogTests.length} tests)`}
                      value={rateTestId}
                      onChange={(val) => {
                        setRateTestId(val);
                        const existing = partnerRates.find((r) => String(r.labTestId) === val);
                        if (existing) {
                          setRatePrice(String(existing.customPrice));
                          setRateDiscountMode(existing.discountType ?? 'INHERIT');
                          setRateDiscountValue(
                            existing.discountType && existing.discountType !== 'NONE' && existing.discountValue != null
                              ? String(existing.discountValue)
                              : '',
                          );
                          return;
                        }
                        const tst = catalogTests.find((t) => String(t.id) === val);
                        if (tst) {
                          setRatePrice(String(tst.price));
                          setRateDiscountMode('INHERIT');
                          setRateDiscountValue('');
                        }
                      }}
                      placeholder="Search test code or name…"
                      options={testOptions}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label="Contract (NPR)"
                      type="number"
                      step="any"
                      min={0}
                      value={ratePrice}
                      onChange={(e) => setRatePrice(e.target.value)}
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <Select
                      label="B2B Discount"
                      value={rateDiscountMode}
                      onChange={(e) => {
                        const next = e.target.value as 'INHERIT' | 'NONE' | 'PERCENT' | 'AMOUNT';
                        setRateDiscountMode(next);
                        if (next === 'INHERIT' || next === 'NONE') setRateDiscountValue('');
                      }}
                      options={[
                        { value: 'INHERIT', label: 'Inherit default' },
                        { value: 'AMOUNT', label: 'Fixed (NPR)' },
                        { value: 'PERCENT', label: 'Percent (%)' },
                        { value: 'NONE', label: 'No discount (0%)' },
                      ]}
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <Input
                      label={rateDiscountMode === 'AMOUNT' ? 'Disc (NPR)' : 'Disc (%)'}
                      type="number"
                      step="any"
                      min={0}
                      max={rateDiscountMode === 'PERCENT' ? 100 : undefined}
                      disabled={rateDiscountMode === 'INHERIT' || rateDiscountMode === 'NONE'}
                      placeholder={rateDiscountMode === 'AMOUNT' ? '100' : rateDiscountMode === 'PERCENT' ? '15' : 'Auto'}
                      value={rateDiscountValue}
                      onChange={(e) => setRateDiscountValue(e.target.value)}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="text-[11px] text-muted">
                    {ratePreview ? (
                      <span>
                        Contract <strong className="font-mono text-foreground">{formatMoney(ratePreview.contract)}</strong>
                        {' − '}
                        B2B Disc <strong className="font-mono text-amber-700">{formatMoney(ratePreview.discountAmount)}</strong>{' '}
                        <span className="text-[10px]">({ratePreview.sourceLabel})</span>
                        {' = '}
                        Net Ledger <strong className="font-mono text-emerald-700">{formatMoney(ratePreview.net)}</strong>
                      </span>
                    ) : (
                      <span>Pick a test to preview billed contract price vs. net ledger charge.</span>
                    )}
                  </div>
                  <Button size="sm" loading={savingRate} onClick={handleSaveContractRate}>
                    <Plus className="h-3.5 w-3.5" /> Save Rate
                  </Button>
                </div>
              </div>
              )}

              {/* Saved overrides search bar */}
              {partnerRates.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="relative flex-1 min-w-[200px] max-w-sm">
                    <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted" />
                    <input
                      type="text"
                      value={rateTableSearch}
                      onChange={(e) => setRateTableSearch(e.target.value)}
                      placeholder="Search saved custom overrides by code or test name…"
                      className="h-8 w-full rounded-lg border border-input bg-surface pl-8 pr-3 text-xs focus:border-primary focus:outline-none"
                    />
                  </div>
                  <span className="text-[11px] text-muted">
                    {rateTableSearch.trim()
                      ? `${partnerRates.filter((r) => {
                          const q = rateTableSearch.trim().toLowerCase();
                          return r.testCode.toLowerCase().includes(q) || r.testName.toLowerCase().includes(q);
                        }).length} of ${partnerRates.length} overrides`
                      : `${partnerRates.length} custom override${partnerRates.length === 1 ? '' : 's'}`}
                  </span>
                </div>
              )}

              {/* A lab negotiates rates for dozens of tests; at the old height four rows showed
                  before scrolling, so the list read as a scrap rather than the contract it is. */}
              <div className="max-h-[22rem] overflow-x-auto overflow-y-auto rounded-lg border border-border">
                <table className="w-full text-xs">
                  <thead className="bg-surface-muted/60 uppercase text-muted sticky top-0">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left">Test</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">Retail</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">Contract (Billed)</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">B2B Discount</th>
                      <th scope="col" className="whitespace-nowrap px-3 py-2 text-right">Net Ledger Rate</th>
                      <th scope="col" className="w-16 px-3 py-2 text-right"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {loadingRates ? (
                      <TableRowsSkeleton columns={6} rows={3} />
                    ) : partnerRates.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-3 py-4 text-center text-muted">
                          No custom overrides set. Tests use their catalog B2B discount or this client&apos;s {configPartner.discountPercent}% flat discount.
                        </td>
                      </tr>
                    ) : (() => {
                      const q = rateTableSearch.trim().toLowerCase();
                      const visibleRates = q
                        ? partnerRates.filter(
                            (r) => r.testCode.toLowerCase().includes(q) || r.testName.toLowerCase().includes(q),
                          )
                        : partnerRates;
                      if (visibleRates.length === 0) {
                        return (
                          <tr>
                            <td colSpan={6} className="px-3 py-4 text-center text-muted">
                              No custom overrides match &ldquo;{rateTableSearch.trim()}&rdquo;.
                            </td>
                          </tr>
                        );
                      }
                      return visibleRates.map((r) => {
                        const net = r.netPrice ?? r.customPrice;
                        const discAmt = r.discountAmount ?? Math.max(0, r.customPrice - net);
                        const sourceBadge =
                          r.discountSource === 'CLIENT_TEST'
                            ? r.discountType === 'PERCENT'
                              ? `${r.discountValue ?? 0}% custom`
                              : r.discountType === 'AMOUNT'
                                ? 'Fixed custom'
                                : '0% fixed'
                            : r.discountSource === 'CATALOG_TEST'
                              ? 'Catalog default'
                              : r.discountSource === 'CLIENT_DEFAULT'
                                ? `Client ${configPartner.discountPercent}%`
                                : 'No discount';
                        return (
                          <tr key={r.id}>
                            <td className="px-3 py-2">
                              <span className="font-mono font-semibold text-primary">{r.testCode}</span> — {r.testName}
                            </td>
                            <td className="px-3 py-2 text-right font-mono text-muted">{formatMoney(r.retailPrice)}</td>
                            <td className="px-3 py-2 text-right font-mono font-medium text-foreground">
                              {formatMoney(r.customPrice)}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <div className="font-mono text-amber-700">
                                {discAmt > 0 ? `−${formatMoney(discAmt)}` : 'NPR 0.00'}
                              </div>
                              <div className="text-[10px] text-muted">{sourceBadge}</div>
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                              {formatMoney(net)}
                            </td>
                            <td className="px-3 py-2 text-right whitespace-nowrap">
                              <button
                                type="button"
                                aria-label={`Edit the contract rate for ${r.testName}`}
                                title="Edit rate & discount"
                                onClick={() => {
                                  setRateTestId(String(r.labTestId));
                                  setRatePrice(String(r.customPrice));
                                  setRateDiscountMode(r.discountType ?? 'INHERIT');
                                  setRateDiscountValue(
                                    r.discountType && r.discountType !== 'NONE' && r.discountValue != null
                                      ? String(r.discountValue)
                                      : '',
                                  );
                                }}
                                className="rounded p-1 text-muted hover:text-primary"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                aria-label={`Remove the contract rate for ${r.testName}`}
                                title="Remove override"
                                onClick={() =>
                                  setPendingAction({
                                    title: 'Remove this contract rate?',
                                    message: `${r.testName} goes back to the catalog / standard ${configPartner.discountPercent}% discount for ${configPartner.name}.`,
                                    confirmLabel: 'Remove rate',
                                    tone: 'danger',
                                    run: async () => {
                                      const res = await runAction(
                                        () => pathologyOpsApi.deletePartnerRate(configPartner.id, r.labTestId),
                                        'Removed custom rate override',
                                        'Unable to remove the contract rate',
                                      );
                                      if (res.ok) {
                                        setPartnerRates((prev) =>
                                          prev.filter((x) => x.labTestId !== r.labTestId),
                                        );
                                      }
                                      return res.ok ? null : res.error;
                                    },
                                  })
                                }
                                className="rounded p-1 text-muted hover:text-danger"
                                hidden={!canPostFinancials}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      });
                    })()}
                  </tbody>
                </table>
              </div>
            </div>
            )}
          </div>
        )}
      </Modal>

      {/* Modal 3: B2B Receivable (AR) / Outsource Payable (AP) Ledger & Monthly Statement */}
      <Modal
        open={Boolean(ledgerPartner)}
        onClose={() => setLedgerPartner(null)}
        title={
          ledgerPartner
            ? ledgerPartner.partnerType === 'REFERENCE_LAB'
              ? `Outsource Payable Ledger (AP) & Statement — ${ledgerPartner.name}`
              : `B2B Receivable Ledger (AR) & Statement — ${ledgerPartner.name}`
            : 'Partner Ledger'
        }
        size="xl"
        footer={
          <div className="flex w-full items-center justify-between">
            <Button
              variant="secondary"
              disabled={!statement}
              onClick={() => {
                if (!statement) return;
                setPrintStatement(statement);
                printThenClear(() => setPrintStatement(null));
              }}
            >
              <Printer className="h-4 w-4" /> Print Monthly Consolidated Statement
            </Button>
            <Button variant="ghost" onClick={() => setLedgerPartner(null)}>Close</Button>
          </div>
        }
      >
        {ledgerPartner && (
          <div className="space-y-4">
            {/* Period Filter + KPI Summary */}
            <div className="flex flex-wrap items-end justify-between gap-3 rounded-lg border border-border bg-surface-muted/30 p-3">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">From Date</label>
                  <input
                    type="date"
                    value={stmtFrom}
                    onChange={(e) => setStmtFrom(e.target.value)}
                    className="h-8 rounded border border-input bg-surface px-2 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-muted mb-1">To Date</label>
                  <input
                    type="date"
                    value={stmtTo}
                    onChange={(e) => setStmtTo(e.target.value)}
                    className="h-8 rounded border border-input bg-surface px-2 text-xs"
                  />
                </div>
                <Button size="sm" variant="secondary" loading={loadingLedger} onClick={() => void loadLedger(ledgerPartner)}>
                  Load Period
                </Button>
              </div>

              {statement && (
                <div className="flex flex-wrap gap-3 text-xs">
                  <div className="text-right">
                    <div className="text-muted">Opening</div>
                    <div className="font-mono font-semibold">{formatMoney(statement.openingBalance)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted">
                      {ledgerPartner.partnerType === 'REFERENCE_LAB' ? 'Outsource Cost (AP)' : 'B2B Billed (AR)'}
                    </div>
                    <div className="font-mono font-semibold">{formatMoney(statement.totalCharges)}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-muted">
                      {ledgerPartner.partnerType === 'REFERENCE_LAB' ? 'Paid to Lab' : 'Received'}
                    </div>
                    <div className="font-mono font-semibold text-emerald-600">-{formatMoney(statement.totalPayments)}</div>
                  </div>
                  <div className="text-right border-l border-border pl-3">
                    <div className="text-muted font-semibold">
                      {ledgerPartner.partnerType === 'REFERENCE_LAB' ? 'Net Payable Due' : 'Net Receivable Due'}
                    </div>
                    <div
                      className={`font-mono font-extrabold text-sm ${
                        ledgerPartner.partnerType === 'REFERENCE_LAB' ? 'text-danger' : 'text-primary'
                      }`}
                    >
                      {formatMoney(statement.closingBalance)}
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Record Settlement Payment (Auto-posts GL RECEIPT) — PAYMENT_WRITE: a CREDIT_NOTE or
                ADJUSTMENT here is an arbitrary signed delta against receivables. */}
            {canPostFinancials && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                <Wallet className="h-4 w-4 text-emerald-600" /> Record B2B Settlement Payment / Credit Note (Auto-Posts to Accounting GL)
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
                <div className="sm:col-span-2">
                  <Select
                    label="Entry Type"
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as 'PAYMENT' | 'CREDIT_NOTE' | 'ADJUSTMENT')}
                    options={[
                      { value: 'PAYMENT', label: 'Payment' },
                      { value: 'CREDIT_NOTE', label: 'Credit Note' },
                      { value: 'ADJUSTMENT', label: 'Adjustment' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Amount (NPR)"
                    type="number"
                    placeholder="5000"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Select
                    label="Method"
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    options={[
                      { value: 'BANK_TRANSFER', label: 'Bank / IPS' },
                      { value: 'CASH', label: 'Cash' },
                      { value: 'CHEQUE', label: 'Cheque' },
                      { value: 'ESEWA', label: 'eSewa / Wallet' },
                      { value: 'FONEPAY', label: 'Fonepay QR' },
                    ]}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Ref / Cheque #"
                    placeholder="IPS-8821"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Input
                    label="Remarks"
                    placeholder="Monthly settlement"
                    value={payDesc}
                    onChange={(e) => setPayDesc(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button size="sm" className="w-full" loading={savingPayment} onClick={handleRecordPayment}>
                    Post Entry
                  </Button>
                </div>
              </div>
            </div>
            )}

            {/* Ledger Entries Table */}
            <div className="max-h-72 overflow-y-auto rounded-lg border border-border">
              <table className="w-full text-xs">
                <thead className="bg-surface-muted/60 uppercase text-muted sticky top-0">
                  <tr>
                    <th scope="col" className="px-3 py-2 text-left">Date</th>
                    <th scope="col" className="px-3 py-2 text-left">Type</th>
                    <th scope="col" className="px-3 py-2 text-left">Ref #</th>
                    <th scope="col" className="px-3 py-2 text-left">Particulars</th>
                    <th scope="col" className="px-3 py-2 text-right">Charge (Dr)</th>
                    <th scope="col" className="px-3 py-2 text-right">Paid (Cr)</th>
                    <th scope="col" className="px-3 py-2 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {loadingLedger ? (
                    <TableRowsSkeleton columns={7} rows={5} />
                  ) : !statement || statement.entries.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-muted">
                        No ledger transactions in this date range.
                      </td>
                    </tr>
                  ) : (
                    statement.entries.map((e) => {
                      const isCharge = e.entryType === 'CHARGE' || (e.entryType === 'ADJUSTMENT' && e.amount > 0);
                      return (
                        <tr key={e.id}>
                          <td className="px-3 py-2 font-mono whitespace-nowrap">{e.entryDate}</td>
                          <td className="px-3 py-2">
                            <Badge tone={isCharge ? 'warning' : 'success'}>{e.entryType}</Badge>
                          </td>
                          <td className="px-3 py-2 font-mono text-muted">{e.referenceNo || '—'}</td>
                          <td className="px-3 py-2">
                            {e.description}
                            {e.paymentMethod && <span className="ml-1 text-muted">({e.paymentMethod})</span>}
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
          </div>
        )}
      </Modal>

      {/* Modal 4: Create Bidirectional Sample Transfer */}
      <Modal
        open={showTransferModal}
        confirmClose={transferFormDirty}
        onClose={() => setShowTransferModal(false)}
        title={tDirection === 'INBOUND' ? 'Log Incoming Sample from Client Clinic / Hospital' : 'Send-Out Sample to Reference Lab'}
        size="lg"
        footer={
          <>
            <ModalCancelButton />
            <Button
              onClick={async () => {
                if (!tBarcode.trim() || !tPatient.trim() || !tTest.trim() || !tPartnerId) {
                  toast.error('Barcode, patient name, test name, and partner are required');
                  return;
                }
                const res = await runAction(
                  () =>
                    pathologyOpsApi.createOutsourceOrder({
                      direction: tDirection,
                      sampleBarcode: tBarcode,
                      patientName: tPatient,
                      patientAgeSex: tAgeSex || undefined,
                      patientPhone: tPhone || undefined,
                      referringDoctorId: tReferringDoctorId ? Number(tReferringDoctorId) : undefined,
                      referringDoctorName: tReferringDoctorName.trim() || undefined,
                      testName: tTest,
                      specimenType: tSpecimen,
                      priority: tPriority,
                      referenceLabId: Number(tPartnerId),
                      sendOutCost: Number(tCost) || 0,
                      patientPrice: Number(tPrice) || 0,
                      courierName: tCourier || undefined,
                      courierTracking: tTracking || undefined,
                      notes: tNotes || undefined,
                    }),
                  tDirection === 'INBOUND' ? 'Incoming B2B sample logged' : 'Send-out sample created',
                  'Unable to create the sample transfer',
                );
                // Only close on success — closing on failure would discard the whole form and
                // leave the operator with nothing to correct.
                if (!res.ok) return;
                setShowTransferModal(false);
                await onRefresh();
              }}
            >
              <Send className="h-4 w-4" /> {tDirection === 'INBOUND' ? 'Log Incoming Sample' : 'Create Send-Out'}
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-lg border border-border bg-surface-muted/30 p-3">
            <Combobox
              label="Quick-Fill from Sample"
              value={tSelectedSampleId}
              onChange={(val) => {
                setTSelectedSampleId(val);
                const s = samples.find((x) => String(x.id) === val);
                if (s) {
                  setTBarcode(s.accessionNumber);
                  setTPatient(s.patientName);
                  setTSpecimen(s.specimenType);
                }
              }}
              placeholder="Search sample…"
              options={sampleOptions}
            />
            <Combobox
              label="Or Pick Registered Patient"
              value={tSelectedPatientId}
              onChange={(val) => {
                setTSelectedPatientId(val);
                const p = patients.find((x) => String(x.id) === val);
                if (p) {
                  setTPatient(p.fullName);
                  if (p.phone) setTPhone(p.phone);
                  if (p.ageYears != null) {
                    setTAgeSex(`${p.ageYears}Y / ${p.gender.startsWith('M') ? 'M' : p.gender.startsWith('F') ? 'F' : p.gender}`);
                  }
                }
              }}
              placeholder="Search patient…"
              options={patientOptions}
            />
            <Combobox
              label="Pick Test from Catalog"
              value={tSelectedTestId}
              onChange={(val) => {
                setTSelectedTestId(val);
                const tst = catalogTests.find((x) => String(x.id) === val);
                if (tst) {
                  setTTest(`${tst.name} (${tst.code})`);
                  setTSpecimen(tst.specimenType);
                  setTPrice(String(tst.price));
                }
              }}
              placeholder="Search test…"
              options={testOptions}
            />
          </div>

          <Combobox
            label={tDirection === 'INBOUND' ? 'Sending Client Hospital / Clinic *' : 'Receiving Reference Lab / Partner *'}
            value={tPartnerId}
            onChange={(val) => {
              setTPartnerId(val);
              const partner = partners.find((p) => String(p.id) === val);
              if (partner && tDirection === 'INBOUND' && Number(tPrice) > 0) {
                const net = Math.round(Number(tPrice) * (1 - partner.discountPercent / 100));
                setTCost(String(net));
              }
            }}
            placeholder="Select B2B partner…"
            options={partners.map((p) => ({
              value: String(p.id),
              label: p.name,
              description: `${p.partnerType.replace(/_/g, ' ')} · ${p.city || 'Nepal'}`,
              badge: p.code,
            }))}
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Sample Barcode *" value={tBarcode} onChange={(e) => setTBarcode(e.target.value)} />
            <Input label="Patient Name *" value={tPatient} onChange={(e) => setTPatient(e.target.value)} />
            <Input label="Age / Sex" placeholder="35Y / F" value={tAgeSex} onChange={(e) => setTAgeSex(e.target.value)} />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Combobox
              label="Referring Doctor (Select Registered)"
              value={tReferringDoctorId}
              onChange={(val) => {
                setTReferringDoctorId(val);
                const doc = (doctorsPage?.content ?? []).find((d) => String(d.id) === val);
                if (doc) setTReferringDoctorName(doc.fullName);
              }}
              placeholder="Search referring doctor…"
              options={doctorOptions}
            />
            <Input
              label="Referring Doctor Name (or External Dr.)"
              placeholder="e.g. Dr. Ramesh Koirala / Self"
              value={tReferringDoctorName}
              onChange={(e) => {
                setTReferringDoctorName(e.target.value);
                if (tReferringDoctorId) setTReferringDoctorId('');
              }}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Test / Panel Name *" value={tTest} onChange={(e) => setTTest(e.target.value)} />
            <Select
              label="Specimen Type"
              value={tSpecimen}
              onChange={(e) => setTSpecimen(e.target.value)}
              options={[
                { value: 'BLOOD_SERUM', label: 'Blood — Serum' },
                { value: 'BLOOD_EDTA', label: 'Blood — EDTA' },
                { value: 'URINE', label: 'Urine' },
                { value: 'TISSUE', label: 'Biopsy / Tissue' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <Select
              label="Priority"
              value={tPriority}
              onChange={(e) => setTPriority(e.target.value)}
              options={[
                { value: 'ROUTINE', label: 'Routine' },
                { value: 'URGENT', label: 'Urgent' },
                { value: 'STAT', label: 'STAT' },
              ]}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Input
              label={tDirection === 'INBOUND' ? 'B2B Partner Rate' : 'Send-Out Cost'}
              type="number"
              value={tCost}
              onChange={(e) => setTCost(e.target.value)}
            />
            <Input label="Retail / Patient Price" type="number" value={tPrice} onChange={(e) => setTPrice(e.target.value)} />
            <Input label="Courier / Rider" value={tCourier} onChange={(e) => setTCourier(e.target.value)} />
            <Input label="Tracking #" value={tTracking} onChange={(e) => setTTracking(e.target.value)} />
          </div>
          <Input label="Notes / Instructions" value={tNotes} onChange={(e) => setTNotes(e.target.value)} />
        </div>
      </Modal>

      {/* Modal 5: Link Released Lab Report or Upload PDF/Image Report */}
      <Modal
        open={Boolean(reportTarget)}
        onClose={() => setReportTarget(null)}
        title={reportTarget ? `Attach / Link Report — ${reportTarget.outsourceNumber}` : 'Attach Report'}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReportTarget(null)}>Cancel</Button>
            <Button loading={savingReport} onClick={handleAttachReport}>
              <Upload className="h-4 w-4" /> Mark Reported &amp; Share with Partner
            </Button>
          </>
        }
      >
        {reportTarget && (
          <div className="space-y-3">
            <div className="rounded border border-border bg-surface-muted/30 p-3 text-xs">
              <strong>{reportTarget.patientName}</strong> · {reportTarget.testName} · Partner:{' '}
              <strong>{reportTarget.referenceLabName}</strong>
            </div>

            {reportTarget.direction === 'INBOUND' && (
              <div className="rounded-lg border border-primary/30 bg-primary/5 p-3">
                <Combobox
                  label="Option 1: Link Released Lab Report (auto-shares verified online report link)"
                  value={rLinkedReportId}
                  onChange={(val) => {
                    setRLinkedReportId(val);
                    const match = releasedReports.find((r) => String(r.id) === val);
                    if (match && !rRef) setRRef(match.reportNumber);
                  }}
                  placeholder="Search released lab report # or patient…"
                  options={reportOptions}
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Input label="Report Reference #" placeholder="e.g. RPT000001 / EXT-8812" value={rRef} onChange={(e) => setRRef(e.target.value)} />
              <Input label="Report URL (optional)" placeholder="https://..." value={rUrl} onChange={(e) => setRUrl(e.target.value)} />
            </div>

            <div>
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3 py-2 text-xs font-medium hover:bg-surface-muted/40">
                <Upload className="h-4 w-4 text-primary" />
                {rFileName ? `Attached: ${rFileName} (click to replace)` : 'Option 2: Attach PDF / Image Report (max 3 MB)'}
                <input type="file" accept="application/pdf,image/*" onChange={handleReportFile} className="hidden" />
              </label>
            </div>

            <Textarea
              label="Findings / Report Summary"
              rows={3}
              value={rSummary}
              onChange={(e) => setRSummary(e.target.value)}
            />
          </div>
        )}
      </Modal>

      {/* Modal 6: View / Download Attached or Linked Report */}
      <Modal
        open={Boolean(viewReport)}
        onClose={() => setViewReport(null)}
        title={viewReport ? `B2B Exchange Report — ${viewReport.outsourceNumber}` : 'Report'}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setViewReport(null)}>Close</Button>}
      >
        {viewReport && (
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2 rounded border border-border bg-surface-muted/30 p-3 text-xs">
              <div><strong>Patient:</strong> {viewReport.patientName}</div>
              <div><strong>Barcode:</strong> <span className="font-mono">{viewReport.sampleBarcode}</span></div>
              <div><strong>Test:</strong> {viewReport.testName}</div>
              <div><strong>Report Ref:</strong> <span className="font-mono">{viewReport.externalReportRef || '—'}</span></div>
              {viewReport.linkedOrderNumber && (
                <div className="col-span-2 text-emerald-700 font-medium">
                  Accessioned Core Lab Order:{' '}
                  <Link to={`/app/orders/${viewReport.linkedOrderId}`} className="font-mono underline font-bold">
                    {viewReport.linkedOrderNumber}
                  </Link>
                </div>
              )}
            </div>
            {viewReport.reportSummary && (
              <div className="rounded border border-border bg-surface p-3">
                <div className="text-xs font-bold uppercase text-muted mb-1">Summary / Findings</div>
                <p className="whitespace-pre-wrap">{viewReport.reportSummary}</p>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              {viewReport.reportUrl && (
                <a
                  href={viewReport.reportUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground"
                >
                  <ExternalLink className="h-4 w-4" /> Open Online Report
                </a>
              )}
              {viewReport.reportFileDataUri && (
                <a
                  href={viewReport.reportFileDataUri}
                  download={viewReport.reportFileName || `${viewReport.outsourceNumber}-report`}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 py-2 text-xs font-semibold text-foreground"
                >
                  <Download className="h-4 w-4" /> Download {viewReport.reportFileName || 'Report File'}
                </a>
              )}
            </div>
            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:image/') && (
              <img src={viewReport.reportFileDataUri} alt="Report" className="max-h-96 w-full rounded border object-contain bg-white p-2" />
            )}
            {viewReport.reportFileDataUri && viewReport.reportFileDataUri.startsWith('data:application/pdf') && (
              <iframe src={viewReport.reportFileDataUri} title="PDF Preview" className="h-96 w-full rounded border" />
            )}
          </div>
        )}
      </Modal>

      {/* Print Portal for Monthly Consolidated B2B Statement */}
      {printStatement && (
        <PrintPortal>
          <B2bStatementPrintDocument statement={printStatement} />
        </PrintPortal>
      )}

      {/* One dialog for every guarded action on this panel — rotating a client's portal link,
          opening a public portal, dropping a negotiated rate. Each is a server write that is
          awkward or impossible to undo, and each used to fire on a single click. */}
      <ConfirmDialog
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        onConfirm={async () => {
          // Rethrown as a rejection because that is ConfirmDialog's contract for "it did not
          // work": it then keeps itself open and shows the message. Without this the dialog
          // closed on failure exactly as it does on success — so a portal-token rotation that
          // the server refused looked, to the operator, like it had happened.
          const error = await pendingAction?.run();
          // Rethrown because that is ConfirmDialog's contract for "it did not work": it keeps
          // itself open and shows this text, instead of closing as though the action succeeded.
          if (error) throw new Error(error);
        }}
        title={pendingAction?.title ?? ''}
        message={pendingAction?.message ?? ''}
        confirmLabel={pendingAction?.confirmLabel ?? 'Confirm'}
        tone={pendingAction?.tone}
      />
    </div>
  );
}
