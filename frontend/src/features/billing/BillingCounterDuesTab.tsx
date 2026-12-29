import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  Calculator,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  CornerDownLeft,
  CreditCard,
  ExternalLink,
  Percent,
  Phone,
  Pill,
  Plus,
  QrCode,
  Search,
  Square,
  Stethoscope,
  Trash2,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import type { DiscountType } from '@/features/orders/types';
import type { PaymentMethod } from './types';
import {
  FlatDentalDeskIcon,
  FlatDermDeskIcon,
  FlatFinInvoicesIcon,
  FlatRadWorklistIcon,
} from '@/components/ui/SectionFlatIcons';
import { FlatLabOrderIcon } from '@/features/pathology/PathologyFlatIcons';
import { FlatTokenTicketIcon } from '@/features/opd/OpdFlatIcons';
import {
  billingCounterApi,
  type LabOrderLineItem,
  type PendingDueItem,
  type SettleItemsResponse,
  type SplitPaymentTenderPayload,
} from './counterApi';

type DeptFilter = 'ALL' | 'LAB' | 'RADIOLOGY' | 'PROCEDURE' | 'OPD' | 'SPECIALTY' | 'PHARMACY' | 'IPD' | 'INVOICE';

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'QR / eSewa / Fonepay / Khalti' },
  { value: 'CARD', label: 'Card (POS)' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

const QUICK_TENDER_MODES: { value: PaymentMethod; label: string; keyHint: string }[] = [
  { value: 'CASH', label: 'Cash', keyHint: '1' },
  { value: 'DIGITAL_WALLET', label: 'QR / Wallet', keyHint: '2' },
  { value: 'CARD', label: 'Card POS', keyHint: '3' },
  { value: 'BANK_TRANSFER', label: 'Bank', keyHint: '4' },
];

const DEPT_FILTERS: { key: DeptFilter; label: string }[] = [
  { key: 'ALL', label: 'All Pending' },
  { key: 'LAB', label: 'Lab Orders' },
  { key: 'RADIOLOGY', label: 'Radiology' },
  { key: 'PROCEDURE', label: 'Minor Procedures' },
  { key: 'OPD', label: 'OPD Consults' },
  { key: 'SPECIALTY', label: 'Dental, Derm & Physio' },
  { key: 'PHARMACY', label: 'Pharmacy & Rx' },
  { key: 'IPD', label: 'IPD Dues' },
  { key: 'INVOICE', label: 'Unpaid Invoices' },
];

function itemKey(d: PendingDueItem): string {
  return `${d.kind}:${d.id}`;
}

function matchesFilter(d: PendingDueItem, filter: DeptFilter): boolean {
  if (filter === 'ALL') return true;
  if (filter === 'LAB') return d.kind === 'LAB_ORDER' || (d.kind === 'INVOICE' && d.department === 'LAB');
  if (filter === 'RADIOLOGY') return d.kind === 'RADIOLOGY_ORDER' || d.department === 'RADIOLOGY';
  if (filter === 'PROCEDURE') return d.kind === 'OPD_PROCEDURE';
  if (filter === 'OPD') return d.kind === 'OPD_VISIT';
  if (filter === 'SPECIALTY')
    return (
      d.kind === 'DENTAL_VISIT' ||
      d.kind === 'DENTAL_TREATMENT' ||
      d.kind === 'DERM_VISIT' ||
      d.kind === 'DERM_SESSION' ||
      d.kind === 'DERM_HAIR_TRANSPLANT' ||
      d.kind === 'PHYSIO_VISIT' ||
      d.kind === 'PHYSIO_SESSION' ||
      d.kind === 'PHYSIO_PLAN'
    );
  if (filter === 'PHARMACY')
    return d.kind === 'PHARMACY_SALE' || d.kind === 'PHARMACY_RX' || d.department === 'PHARMACY';
  if (filter === 'IPD') return d.kind === 'IPD_ADMISSION' || d.department === 'IPD';
  if (filter === 'INVOICE') return d.kind === 'INVOICE';
  return true;
}

function kindBadgeLabel(d: PendingDueItem): string {
  switch (d.kind) {
    case 'LAB_ORDER':
      return 'Lab Order';
    case 'RADIOLOGY_ORDER':
      return 'Radiology';
    case 'OPD_PROCEDURE':
      return 'Procedure';
    case 'OPD_VISIT':
      return 'OPD Visit';
    case 'DENTAL_VISIT':
    case 'DENTAL_TREATMENT':
      return 'Dental';
    case 'DERM_VISIT':
    case 'DERM_SESSION':
    case 'DERM_HAIR_TRANSPLANT':
      return 'Dermatology';
    case 'PHYSIO_VISIT':
    case 'PHYSIO_SESSION':
    case 'PHYSIO_PLAN':
      return 'Physiotherapy';
    case 'PHARMACY_SALE':
      return 'Pharmacy Credit';
    case 'PHARMACY_RX':
      return 'Pharmacy e-Rx';
    case 'IPD_ADMISSION':
      return 'IPD';
    default:
      return d.department || 'Invoice';
  }
}

function kindPillClasses(d: PendingDueItem): string {
  switch (d.kind) {
    case 'LAB_ORDER':
      return 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800/70 dark:bg-sky-950/50 dark:text-sky-300';
    case 'RADIOLOGY_ORDER':
      return 'border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-800/70 dark:bg-indigo-950/50 dark:text-indigo-300';
    case 'OPD_PROCEDURE':
      return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-300';
    case 'OPD_VISIT':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'DENTAL_VISIT':
    case 'DENTAL_TREATMENT':
      return 'border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-800/70 dark:bg-cyan-950/50 dark:text-cyan-300';
    case 'DERM_VISIT':
    case 'DERM_SESSION':
    case 'DERM_HAIR_TRANSPLANT':
      return 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800/70 dark:bg-violet-950/50 dark:text-violet-300';
    case 'PHYSIO_VISIT':
    case 'PHYSIO_SESSION':
    case 'PHYSIO_PLAN':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800/70 dark:bg-emerald-950/50 dark:text-emerald-300';
    case 'PHARMACY_SALE':
    case 'PHARMACY_RX':
      return 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800/70 dark:bg-teal-950/50 dark:text-teal-300';
    case 'IPD_ADMISSION':
      return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800/70 dark:bg-rose-950/50 dark:text-rose-300';
    default:
      return 'border-border bg-surface-muted text-foreground';
  }
}

function kindFlatIcon(d: PendingDueItem) {
  switch (d.kind) {
    case 'LAB_ORDER':
      return <FlatLabOrderIcon className="h-4 w-4 shrink-0" />;
    case 'RADIOLOGY_ORDER':
      return <FlatRadWorklistIcon className="h-4 w-4 shrink-0" />;
    case 'OPD_PROCEDURE':
    case 'OPD_VISIT':
      return <FlatTokenTicketIcon className="h-4 w-4 shrink-0" />;
    case 'DENTAL_VISIT':
    case 'DENTAL_TREATMENT':
      return <FlatDentalDeskIcon className="h-4 w-4 shrink-0" />;
    case 'DERM_VISIT':
    case 'DERM_SESSION':
    case 'DERM_HAIR_TRANSPLANT':
      return <FlatDermDeskIcon className="h-4 w-4 shrink-0" />;
    case 'PHARMACY_RX':
    case 'PHARMACY_SALE':
      return <Pill className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />;
    default:
      return <FlatFinInvoicesIcon className="h-4 w-4 shrink-0" />;
  }
}

function isCashCollectible(d: PendingDueItem): boolean {
  return d.kind !== 'PHARMACY_RX';
}

function canDeclineItem(d: PendingDueItem): boolean {
  return (
    d.paidAmount <= 0 &&
    d.kind !== 'INVOICE' &&
    d.kind !== 'IPD_ADMISSION' &&
    d.kind !== 'PHARMACY_SALE'
  );
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

interface PatientGroup {
  groupKey: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  patientPhone: string | null;
  items: PendingDueItem[];
  totalDue: number;
  latestAt: string | null;
}

interface Props {
  dues: PendingDueItem[];
  loading: boolean;
  search: string;
  onSearchChange: (val: string) => void;
  onRefresh: () => void;
  onSettled: (response: SettleItemsResponse) => void;
}

export function BillingCounterDuesTab({
  dues,
  loading,
  search,
  onSearchChange,
  onRefresh,
  onSettled,
}: Props) {
  const toast = useToast();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const discountInputRef = useRef<HTMLInputElement>(null);
  const cashGivenRef = useRef<HTMLInputElement>(null);

  const [deptFilter, setDeptFilter] = useState<DeptFilter>('ALL');
  const [uncheckedKeys, setUncheckedKeys] = useState<Set<string>>(new Set());
  const [focusedGroupIdx, setFocusedGroupIdx] = useState<number>(0);
  const [decliningKey, setDecliningKey] = useState<string | null>(null);
  const [confirmDeclineItem, setConfirmDeclineItem] = useState<PendingDueItem | null>(null);
  const [declineReason, setDeclineReason] = useState('');
  const [confirmRemoveTest, setConfirmRemoveTest] = useState<{
    orderId: number;
    orderRef: string;
    lineItem: LabOrderLineItem;
    totalInOrder: number;
  } | null>(null);
  const [expandedLabOrders, setExpandedLabOrders] = useState<
    Record<number, { loading: boolean; items: LabOrderLineItem[] }>
  >({});
  const [removingLabItemKey, setRemovingLabItemKey] = useState<string | null>(null);

  // Settlement modal state
  const [settlingItems, setSettlingItems] = useState<PendingDueItem[] | null>(null);
  const [settlingPatientLabel, setSettlingPatientLabel] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('NONE');
  const [discountValue, setDiscountValue] = useState('');
  const [discountReason, setDiscountReason] = useState('');
  const [tenders, setTenders] = useState<SplitPaymentTenderPayload[]>([]);
  const [tenderAutoSync, setTenderAutoSync] = useState(true);
  const [cashGiven, setCashGiven] = useState('');
  const [buyerPan, setBuyerPan] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const filterCounts = useMemo(() => {
    const counts: Record<DeptFilter, number> = {
      ALL: dues.length,
      LAB: 0,
      RADIOLOGY: 0,
      PROCEDURE: 0,
      OPD: 0,
      SPECIALTY: 0,
      PHARMACY: 0,
      IPD: 0,
      INVOICE: 0,
    };
    for (const d of dues) {
      if (matchesFilter(d, 'LAB')) counts.LAB++;
      if (matchesFilter(d, 'RADIOLOGY')) counts.RADIOLOGY++;
      if (matchesFilter(d, 'PROCEDURE')) counts.PROCEDURE++;
      if (matchesFilter(d, 'OPD')) counts.OPD++;
      if (matchesFilter(d, 'SPECIALTY')) counts.SPECIALTY++;
      if (matchesFilter(d, 'PHARMACY')) counts.PHARMACY++;
      if (matchesFilter(d, 'IPD')) counts.IPD++;
      if (matchesFilter(d, 'INVOICE')) counts.INVOICE++;
    }
    return counts;
  }, [dues]);

  const filteredDues = useMemo(
    () => (deptFilter === 'ALL' ? dues : dues.filter((d) => matchesFilter(d, deptFilter))),
    [dues, deptFilter],
  );

  const patientGroups = useMemo<PatientGroup[]>(() => {
    const map = new Map<string, PatientGroup>();
    for (const item of filteredDues) {
      const key = item.patientId
        ? `P-${item.patientId}`
        : `N-${item.patientName.toLowerCase()}-${item.patientPhone || ''}`;
      const existing = map.get(key);
      if (existing) {
        existing.items.push(item);
        existing.totalDue = Number((existing.totalDue + item.balanceDue).toFixed(2));
        if (item.createdAt && (!existing.latestAt || item.createdAt > existing.latestAt)) {
          existing.latestAt = item.createdAt;
        }
      } else {
        map.set(key, {
          groupKey: key,
          patientId: item.patientId,
          patientName: item.patientName,
          patientMrn: item.patientMrn,
          patientPhone: item.patientPhone,
          items: [item],
          totalDue: item.balanceDue,
          latestAt: item.createdAt,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => (b.latestAt || '').localeCompare(a.latestAt || ''));
  }, [filteredDues]);

  useEffect(() => {
    if (focusedGroupIdx >= patientGroups.length) {
      setFocusedGroupIdx(Math.max(0, patientGroups.length - 1));
    }
  }, [patientGroups.length, focusedGroupIdx]);

  function toggleItem(key: string) {
    setUncheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const openDeclineModal = useCallback((item: PendingDueItem) => {
    setDeclineReason('');
    setConfirmDeclineItem(item);
  }, []);

  const executeDeclineItem = useCallback(async () => {
    if (!confirmDeclineItem) return;
    const item = confirmDeclineItem;
    const k = itemKey(item);
    setDecliningKey(k);
    try {
      await billingCounterApi.declineItem({
        kind: item.kind,
        id: item.id,
        reason: declineReason.trim() || 'Declined by patient at billing counter',
      });
      toast.success(`Cancelled ${item.refNumber}`);
      setConfirmDeclineItem(null);
      setDeclineReason('');
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to cancel order');
    } finally {
      setDecliningKey(null);
    }
  }, [confirmDeclineItem, declineReason, toast, onRefresh]);

  const toggleLabOrderItems = useCallback(
    async (orderId: number) => {
      if (expandedLabOrders[orderId]) {
        setExpandedLabOrders((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
        return;
      }
      setExpandedLabOrders((prev) => ({
        ...prev,
        [orderId]: { loading: true, items: [] },
      }));
      try {
        const items = await billingCounterApi.getLabOrderItems(orderId);
        setExpandedLabOrders((prev) => ({
          ...prev,
          [orderId]: { loading: false, items },
        }));
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Failed to load lab order tests');
        setExpandedLabOrders((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      }
    },
    [expandedLabOrders, toast],
  );

  const openRemoveLabTestModal = useCallback(
    (orderId: number, orderRef: string, lineItem: LabOrderLineItem, totalInOrder: number) => {
      setConfirmRemoveTest({ orderId, orderRef, lineItem, totalInOrder });
    },
    [],
  );

  const executeRemoveLabTest = useCallback(async () => {
    if (!confirmRemoveTest) return;
    const { orderId, lineItem, totalInOrder } = confirmRemoveTest;
    const key = `${orderId}:${lineItem.id}`;
    setRemovingLabItemKey(key);
    try {
      await billingCounterApi.removeLabOrderItem(orderId, lineItem.id);
      toast.success(
        totalInOrder <= 1
          ? `Removed ${lineItem.testName} and cancelled empty lab order`
          : `Removed ${lineItem.testName} from order`,
      );
      setConfirmRemoveTest(null);
      if (totalInOrder <= 1) {
        setExpandedLabOrders((prev) => {
          const next = { ...prev };
          delete next[orderId];
          return next;
        });
      } else {
        const remaining = await billingCounterApi.getLabOrderItems(orderId);
        setExpandedLabOrders((prev) => ({
          ...prev,
          [orderId]: { loading: false, items: remaining },
        }));
      }
      onRefresh();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to remove test from lab order');
    } finally {
      setRemovingLabItemKey(null);
    }
  }, [confirmRemoveTest, toast, onRefresh]);

  const openSettleModal = useCallback(
    (items: PendingDueItem[], patientLabel: string) => {
      if (items.length === 0) {
        toast.error('Select at least one order to collect');
        return;
      }
      const sum = Number(items.reduce((s, x) => s + x.balanceDue, 0).toFixed(2));
      setSettlingItems(items);
      setSettlingPatientLabel(patientLabel);
      setDiscountType('NONE');
      setDiscountValue('');
      setDiscountReason('');
      setTenders([{ amount: sum, method: 'CASH', reference: '', note: '' }]);
      setTenderAutoSync(true);
      setCashGiven('');
      setBuyerPan('');
      setNotes('');
    },
    [toast],
  );

  const modalGrossTotal = useMemo(
    () => Number((settlingItems ?? []).reduce((s, x) => s + x.balanceDue, 0).toFixed(2)),
    [settlingItems],
  );
  // Already-issued IRD invoices are immutable; discount applies to unbilled doctor orders before IRD issuance.
  const modalDiscountEligibleTotal = useMemo(
    () =>
      Number(
        (settlingItems ?? [])
          .filter((x) => x.kind !== 'INVOICE')
          .reduce((s, x) => s + x.balanceDue, 0)
          .toFixed(2),
      ),
    [settlingItems],
  );
  const hasIssuedInvoiceSelected = useMemo(
    () => (settlingItems ?? []).some((x) => x.kind === 'INVOICE'),
    [settlingItems],
  );
  const computedDiscount = useMemo(() => {
    const val = parseFloat(discountValue || '0');
    if (discountType === 'NONE' || Number.isNaN(val) || val <= 0 || modalDiscountEligibleTotal <= 0) return 0;
    if (discountType === 'PERCENT') {
      const pct = Math.min(100, Math.max(0, val));
      return Number(((modalDiscountEligibleTotal * pct) / 100).toFixed(2));
    }
    return Number(Math.min(modalDiscountEligibleTotal, Math.max(0, val)).toFixed(2));
  }, [discountType, discountValue, modalDiscountEligibleTotal]);

  const modalDueTotal = useMemo(
    () => Math.max(0, Number((modalGrossTotal - computedDiscount).toFixed(2))),
    [modalGrossTotal, computedDiscount],
  );

  // Auto-sync single payment tender whenever discount changes Net Payable
  useEffect(() => {
    if (settlingItems && tenderAutoSync && tenders.length === 1) {
      setTenders((prev) => {
        const first = prev[0];
        if (!first) return [{ amount: modalDueTotal, method: 'CASH', reference: '', note: '' }];
        return [{ ...first, amount: modalDueTotal }];
      });
    }
  }, [settlingItems, modalDueTotal, tenderAutoSync, tenders.length]);

  const totalTendered = tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0);
  const remaining = Math.max(0, Number((modalDueTotal - totalTendered).toFixed(2)));
  const cashTenderTotal = tenders
    .filter((t) => t.method === 'CASH')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const cashChange = useMemo(() => {
    const g = parseFloat(cashGiven || '0');
    if (Number.isNaN(g) || g <= cashTenderTotal) return 0;
    return Number((g - cashTenderTotal).toFixed(2));
  }, [cashGiven, cashTenderTotal]);

  const addSplitRow = useCallback(() => {
    setTenderAutoSync(false);
    setTenders((prev) => [
      ...prev,
      { amount: remaining > 0 ? remaining : 0, method: 'DIGITAL_WALLET', reference: '', note: '' },
    ]);
  }, [remaining]);

  const handleConfirmSettle = useCallback(async () => {
    if (!settlingItems || settlingItems.length === 0 || saving) return;
    const valid = tenders
      .filter((t) => Number(t.amount) > 0)
      .map((t) => ({
        amount: Number(t.amount),
        method: t.method,
        reference: t.reference?.trim() || undefined,
        note: t.note?.trim() || undefined,
      }));
    if (valid.length === 0 && modalDueTotal > 0) {
      toast.error('Enter a payment amount greater than 0');
      return;
    }
    if (totalTendered > modalDueTotal + 0.01) {
      toast.error(
        `Total payment (${formatMoney(totalTendered)}) exceeds Net Payable (${formatMoney(modalDueTotal)})`,
      );
      return;
    }
    setSaving(true);
    try {
      const discValNum = parseFloat(discountValue || '0') || 0;
      const res = await billingCounterApi.settleItems({
        items: settlingItems.map((it) => ({ kind: it.kind, id: it.id })),
        payments: valid,
        discountType: computedDiscount > 0 ? discountType : 'NONE',
        discountValue: computedDiscount > 0 ? discValNum : 0,
        discountReason: discountReason.trim() || undefined,
        buyerPan: buyerPan.trim() || undefined,
        notes: notes.trim() || undefined,
      });
      toast.success(
        `Settled ${res.settledItems.length} order(s) · ${formatMoney(res.totalCollected)} collected${
          res.totalDiscount > 0 ? ` (Discount ${formatMoney(res.totalDiscount)})` : ''
        }`,
      );
      setSettlingItems(null);
      onSettled(res);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to collect payment');
    } finally {
      setSaving(false);
    }
  }, [
    settlingItems,
    saving,
    tenders,
    totalTendered,
    modalDueTotal,
    computedDiscount,
    discountType,
    discountValue,
    discountReason,
    buyerPan,
    notes,
    toast,
    onSettled,
  ]);

  // Keyboard shortcuts for Dues Queue & Settlement Modal
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT');

      // Skip queue shortcuts while any modal is open
      if (confirmDeclineItem || confirmRemoveTest) return;

      // Inside Collect Payment Modal
      if (settlingItems) {
        if (e.key === 'F6' && modalDiscountEligibleTotal > 0) {
          e.preventDefault();
          if (discountType === 'NONE') setDiscountType('PERCENT');
          setTimeout(() => {
            discountInputRef.current?.focus();
            discountInputRef.current?.select();
          }, 20);
        } else if (e.key === 'F7') {
          e.preventDefault();
          cashGivenRef.current?.focus();
          cashGivenRef.current?.select();
        } else if (e.key === 'F8') {
          e.preventDefault();
          addSplitRow();
        } else if (e.key === 'F9' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) {
          e.preventDefault();
          void handleConfirmSettle();
        } else if (!inInput && ['1', '2', '3', '4'].includes(e.key)) {
          const idx = Number(e.key) - 1;
          const mode = QUICK_TENDER_MODES[idx];
          if (mode) {
            e.preventDefault();
            setTenderAutoSync(true);
            setTenders([{ amount: modalDueTotal, method: mode.value, reference: '', note: '' }]);
          }
        }
        return;
      }

      // Queue navigation when modal is closed
      if (e.key === 'F2' || (!inInput && e.key === '/')) {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'ArrowDown' && patientGroups.length > 0) {
        e.preventDefault();
        setFocusedGroupIdx((prev) => (prev + 1) % patientGroups.length);
      } else if (e.key === 'ArrowUp' && patientGroups.length > 0) {
        e.preventDefault();
        setFocusedGroupIdx((prev) => (prev - 1 + patientGroups.length) % patientGroups.length);
      } else if ((e.key === 'F9' || (!inInput && e.key === 'Enter')) && patientGroups.length > 0) {
        const grp = patientGroups[focusedGroupIdx];
        if (grp) {
          e.preventDefault();
          const chosen = grp.items.filter((it) => isCashCollectible(it) && !uncheckedKeys.has(itemKey(it)));
          if (chosen.length > 0) {
            const label = `${grp.patientName}${grp.patientMrn ? ` (${grp.patientMrn})` : ''}`;
            openSettleModal(chosen, label);
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    settlingItems,
    confirmDeclineItem,
    confirmRemoveTest,
    patientGroups,
    focusedGroupIdx,
    uncheckedKeys,
    modalDueTotal,
    modalDiscountEligibleTotal,
    discountType,
    addSplitRow,
    handleConfirmSettle,
    openSettleModal,
  ]);

  return (
    <div className="space-y-3.5">
      {/* Search + Clean Department Filter Pills */}
      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative min-w-[260px] flex-1 max-w-lg">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <Input
              ref={searchInputRef}
              className="pl-9 pr-14"
              placeholder="Search doctor orders & dues by patient, MRN, phone, or order #..."
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
            />
            <kbd className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">
              F2
            </kbd>
          </div>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span>
              <strong className="font-semibold text-foreground">{patientGroups.length}</strong> patients
            </span>
            <span className="text-border">·</span>
            <span>
              <strong className="font-semibold text-foreground">{filteredDues.length}</strong> pending items
            </span>
            <span className="text-border">·</span>
            <span>
              Total Due:{' '}
              <strong className="font-mono text-sm font-bold text-danger tabular-nums">
                {formatMoney(filteredDues.reduce((s, d) => s + d.balanceDue, 0))}
              </strong>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {DEPT_FILTERS.map((f) => {
            const count = filterCounts[f.key];
            const active = deptFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => {
                  setDeptFilter(f.key);
                  setFocusedGroupIdx(0);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                  active
                    ? 'border-primary bg-primary text-primary-foreground shadow-sm'
                    : 'border-border bg-surface text-foreground hover:border-primary/40 hover:bg-surface-muted'
                }`}
              >
                <span>{f.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold tabular-nums ${
                    active
                      ? 'bg-white/20 text-primary-foreground'
                      : count > 0
                        ? 'bg-surface-muted text-foreground'
                        : 'bg-surface-muted/60 text-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Patient-Grouped Pending Orders Queue */}
      {loading ? (
        <Card className="p-10 text-center text-sm text-muted">
          Loading doctor orders &amp; pending dues...
        </Card>
      ) : patientGroups.length === 0 ? (
        <Card className="p-10 text-center space-y-1">
          <p className="text-sm font-medium text-foreground">No pending doctor orders in this filter</p>
          <p className="text-xs text-muted">
            Any Lab, Radiology, Minor Procedure, OPD, Dental, or Dermatology order placed by a doctor appears here automatically.
          </p>
        </Card>
      ) : (
        <div className="space-y-3">
          {patientGroups.map((group, gIdx) => {
            const collectibleItems = group.items.filter(isCashCollectible);
            const selectedItems = collectibleItems.filter((it) => !uncheckedKeys.has(itemKey(it)));
            const selectedTotal = Number(selectedItems.reduce((s, x) => s + x.balanceDue, 0).toFixed(2));
            const patientLabel = `${group.patientName}${group.patientMrn ? ` (${group.patientMrn})` : ''}`;
            const isFocused = gIdx === focusedGroupIdx;

            return (
              <Card
                key={group.groupKey}
                onClick={() => setFocusedGroupIdx(gIdx)}
                className={`overflow-hidden transition ${
                  isFocused
                    ? 'border-primary/50 ring-2 ring-primary/15 shadow-sm'
                    : 'hover:border-border/90'
                }`}
              >
                {/* Airy Patient Header Strip */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface-muted/60 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                      {initialsOf(group.patientName)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-foreground">{group.patientName}</span>
                        {group.patientMrn && (
                          <span className="rounded-md border border-border bg-surface px-1.5 py-0.5 font-mono text-[11px] font-medium text-muted">
                            {group.patientMrn}
                          </span>
                        )}
                        <span className="rounded-full border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted">
                          {group.items.length} {group.items.length === 1 ? 'order' : 'orders'}
                        </span>
                      </div>
                      {group.patientPhone && (
                        <div className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted">
                          <Phone className="h-3 w-3" />
                          <span className="font-mono">{group.patientPhone}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="text-right">
                      <div className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        Selected Due
                      </div>
                      <div className="font-mono text-base font-bold text-danger tabular-nums">
                        {formatMoney(selectedTotal)}
                      </div>
                    </div>
                    <Button
                      size="sm"
                      disabled={selectedItems.length === 0}
                      onClick={(e) => {
                        e.stopPropagation();
                        openSettleModal(selectedItems, patientLabel);
                      }}
                      className="gap-1.5"
                    >
                      <Wallet className="h-3.5 w-3.5" />
                      <span>Collect {selectedItems.length > 1 ? `All (${selectedItems.length})` : 'Payment'}</span>
                      {isFocused && (
                        <kbd className="hidden rounded bg-white/20 px-1 py-0.5 font-mono text-[10px] sm:inline-flex items-center">
                          <CornerDownLeft className="h-2.5 w-2.5" />
                        </kbd>
                      )}
                    </Button>
                  </div>
                </div>

                {/* Individual Doctor Orders / Unpaid Items with Checkboxes */}
                <div className="divide-y divide-border bg-surface">
                  {group.items.map((item) => {
                    const k = itemKey(item);
                    const collectible = isCashCollectible(item);
                    const checked = collectible && !uncheckedKeys.has(k);
                    const declinable = canDeclineItem(item);
                    const isLabEditable = item.kind === 'LAB_ORDER' && item.paidAmount <= 0;
                    const labExpanded = isLabEditable ? expandedLabOrders[item.id] : undefined;

                    return (
                      <div
                        key={k}
                        className={`px-4 py-3 text-xs transition ${
                          !collectible || checked
                            ? 'bg-surface hover:bg-surface-muted/35'
                            : 'bg-surface-muted/40 opacity-55'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            {collectible ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleItem(k);
                                }}
                                className="mt-0.5 text-primary hover:opacity-80 cursor-pointer"
                                aria-label={checked ? 'Uncheck order to defer' : 'Check order to bill'}
                              >
                                {checked ? (
                                  <CheckSquare className="h-4 w-4" />
                                ) : (
                                  <Square className="h-4 w-4 text-muted" />
                                )}
                              </button>
                            ) : (
                              <span
                                className="mt-0.5 flex h-4 w-4 items-center justify-center text-teal-600 dark:text-teal-400"
                                title="Dispense in Pharmacy POS (FEFO batch & stock)"
                              >
                                <Pill className="h-3.5 w-3.5" />
                              </span>
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                {kindFlatIcon(item)}
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${kindPillClasses(item)}`}
                                >
                                  {kindBadgeLabel(item)}
                                </span>
                                <span className="font-mono font-semibold text-foreground">{item.refNumber}</span>
                                {item.orderStatus === 'DRAFT' && (
                                  <span className="rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                    Draft · Auto-confirms on pay
                                  </span>
                                )}
                                {item.doctorName && (
                                  <span className="inline-flex items-center gap-1 text-[11px] text-muted">
                                    <Stethoscope className="h-3 w-3 text-primary/70" />
                                    {item.doctorName}
                                  </span>
                                )}
                              </div>
                              <div className="mt-1 truncate text-xs font-medium text-foreground">
                                {item.description}
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            {collectible ? (
                              <div className="text-right mr-1">
                                <div className="font-mono text-sm font-semibold text-foreground tabular-nums">
                                  {formatMoney(item.balanceDue)}
                                </div>
                                {item.paidAmount > 0 && (
                                  <div className="text-[10px] font-medium text-success">
                                    Paid {formatMoney(item.paidAmount)} / {formatMoney(item.totalAmount)}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="rounded-md border border-teal-200 bg-teal-50/70 px-2 py-0.5 text-[10px] font-medium text-teal-700 dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-300">
                                Bill &amp; Dispense at Pharmacy
                              </span>
                            )}

                            {item.kind === 'PHARMACY_RX' && (
                              <Link
                                to="/app/pharmacy/pos"
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-teal-600 px-2.5 py-1.5 text-xs font-medium text-white shadow-sm hover:bg-teal-700 transition"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                Dispense in Pharmacy
                              </Link>
                            )}

                            {isLabEditable && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void toggleLabOrderItems(item.id);
                                }}
                                className="gap-1"
                              >
                                <span>{labExpanded ? 'Hide Tests' : 'Edit Tests'}</span>
                                {labExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </Button>
                            )}

                            {collectible && collectibleItems.length > 1 && (
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openSettleModal([item], patientLabel);
                                }}
                              >
                                Bill Only
                              </Button>
                            )}

                            {declinable && (
                              <Button
                                size="sm"
                                variant="ghost"
                                disabled={decliningKey === k}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openDeclineModal(item);
                                }}
                                className="gap-1 text-danger hover:bg-danger/10 hover:text-danger"
                                title="Patient declined this order — cancel and remove from billing queue"
                              >
                                <XCircle className="h-3.5 w-3.5" />
                                <span>{decliningKey === k ? 'Cancelling...' : 'Decline'}</span>
                              </Button>
                            )}
                          </div>
                        </div>

                        {/* Inline Lab Order Test Editor (remove declined tests one-by-one) */}
                        {labExpanded && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-2.5 ml-7 rounded-lg border border-border bg-surface-muted/50 p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between text-[11px] font-semibold text-muted">
                              <span>Ordered Lab Tests — remove any test the patient declines:</span>
                              {!labExpanded.loading && (
                                <span className="font-mono">{labExpanded.items.length} tests</span>
                              )}
                            </div>
                            {labExpanded.loading ? (
                              <div className="py-2 text-xs text-muted">Loading tests...</div>
                            ) : labExpanded.items.length === 0 ? (
                              <div className="py-1 text-xs text-muted">No tests in this order.</div>
                            ) : (
                              <div className="divide-y divide-border rounded-md border border-border bg-surface">
                                {labExpanded.items.map((line) => {
                                  const remKey = `${item.id}:${line.id}`;
                                  const busy = removingLabItemKey === remKey;
                                  return (
                                    <div
                                      key={line.id}
                                      className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs"
                                    >
                                      <div className="min-w-0 flex items-center gap-2">
                                        <span className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
                                          {line.testCode}
                                        </span>
                                        <span className="truncate font-medium text-foreground">
                                          {line.testName}
                                        </span>
                                        {line.quantity > 1 && (
                                          <span className="text-[11px] text-muted">×{line.quantity}</span>
                                        )}
                                      </div>
                                      <div className="flex shrink-0 items-center gap-2.5">
                                        <span className="font-mono font-semibold text-foreground tabular-nums">
                                          {formatMoney(line.lineTotal)}
                                        </span>
                                        <button
                                          type="button"
                                          disabled={busy}
                                          onClick={() =>
                                            openRemoveLabTestModal(
                                              item.id,
                                              item.refNumber,
                                              line,
                                              labExpanded.items.length,
                                            )
                                          }
                                          className="inline-flex items-center gap-1 rounded border border-danger/30 bg-danger/5 px-1.5 py-0.5 text-[11px] font-medium text-danger hover:bg-danger/15 disabled:opacity-50 cursor-pointer"
                                          title="Remove this test from the lab order"
                                        >
                                          <X className="h-3 w-3" />
                                          {busy ? '...' : 'Remove'}
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Multi-Order Split Payment Collection Modal (Wide 2-Column Checkout) */}
      <Modal
        open={Boolean(settlingItems)}
        onClose={() => !saving && setSettlingItems(null)}
        title="Collect Payment & Issue IRD Bill"
        description={settlingPatientLabel}
        size="xl"
        flush
        footer={
          settlingItems ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-4 text-xs text-muted">
                <span>
                  Collecting:{' '}
                  <strong className="font-mono text-sm font-semibold text-foreground tabular-nums">
                    {formatMoney(totalTendered)}
                  </strong>
                </span>
                <span className="text-border">·</span>
                <span>
                  Remaining:{' '}
                  <strong
                    className={`font-mono text-sm font-semibold tabular-nums ${
                      remaining > 0 ? 'text-warning' : 'text-success'
                    }`}
                  >
                    {formatMoney(remaining)}
                  </strong>
                </span>
              </div>
              <div className="flex items-center gap-2.5">
                <Button variant="secondary" onClick={() => setSettlingItems(null)} disabled={saving}>
                  Cancel
                </Button>
                <Button onClick={handleConfirmSettle} disabled={saving} className="gap-1.5 px-5">
                  <CreditCard className="h-4 w-4" />
                  {saving ? 'Issuing & Settling...' : `Collect ${formatMoney(totalTendered)}`}
                </Button>
              </div>
            </div>
          ) : undefined
        }
      >
        {settlingItems && (
          <div className="grid grid-cols-1 lg:grid-cols-12 lg:divide-x lg:divide-border/60">
            {/* LEFT COLUMN: Bill Items, Counter Discount & Reference Details */}
            <div className="lg:col-span-7 p-6 space-y-6">
              {/* Itemized Orders List */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    Billable Orders ({settlingItems.length})
                  </h3>
                  <span className="text-[11px] font-medium text-muted">Amount</span>
                </div>
                <div className="max-h-52 divide-y divide-border/50 overflow-y-auto border-y border-border/60">
                  {settlingItems.map((it) => (
                    <div key={itemKey(it)} className="flex items-center justify-between gap-4 py-3 text-xs">
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${kindPillClasses(it)}`}
                          >
                            {kindBadgeLabel(it)}
                          </span>
                          <span className="font-mono text-xs font-semibold text-foreground">{it.refNumber}</span>
                          {it.doctorName && (
                            <span className="text-[11px] text-muted">· {it.doctorName}</span>
                          )}
                        </div>
                        <div className="truncate text-[13px] text-muted-foreground">{it.description}</div>
                      </div>
                      <span className="shrink-0 font-mono text-sm font-semibold text-foreground tabular-nums">
                        {formatMoney(it.balanceDue)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Counter Discount */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                    <Percent className="h-3.5 w-3.5 text-primary" />
                    Counter Discount
                  </span>
                  {modalDiscountEligibleTotal > 0 && (
                    <div className="inline-flex items-center rounded-lg border border-border/70 bg-surface-muted/40 p-0.5">
                      {[
                        { label: 'None', type: 'NONE' as DiscountType, val: '', reason: '' },
                        { label: '5%', type: 'PERCENT' as DiscountType, val: '5', reason: '' },
                        { label: '10%', type: 'PERCENT' as DiscountType, val: '10', reason: 'Senior Citizen / Courtesy' },
                        { label: '15%', type: 'PERCENT' as DiscountType, val: '15', reason: 'Courtesy Discount' },
                        { label: '20%', type: 'PERCENT' as DiscountType, val: '20', reason: 'Staff / Family' },
                      ].map((preset) => {
                        const active =
                          discountType === preset.type &&
                          (preset.type === 'NONE' || discountValue === preset.val);
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setDiscountType(preset.type);
                              setDiscountValue(preset.val);
                              if (preset.reason && !discountReason) setDiscountReason(preset.reason);
                              if (preset.type === 'NONE') setDiscountReason('');
                            }}
                            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition cursor-pointer ${
                              active
                                ? 'bg-primary text-primary-foreground shadow-sm'
                                : 'text-muted-foreground hover:text-foreground'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {modalDiscountEligibleTotal > 0 ? (
                  <div className="space-y-2">
                    <div className="grid grid-cols-12 gap-2.5">
                      <div className="col-span-4">
                        <Select
                          size="sm"
                          value={discountType}
                          onChange={(e) => {
                            const next = e.target.value as DiscountType;
                            setDiscountType(next);
                            if (next === 'NONE') {
                              setDiscountValue('');
                              setDiscountReason('');
                            }
                          }}
                          options={[
                            { value: 'NONE', label: 'No Discount' },
                            { value: 'PERCENT', label: 'Percent (%)' },
                            { value: 'AMOUNT', label: 'Flat (NPR)' },
                          ]}
                        />
                      </div>
                      <div className="col-span-3">
                        <Input
                          ref={discountInputRef}
                          type="number"
                          min="0"
                          max={discountType === 'PERCENT' ? 100 : modalDiscountEligibleTotal}
                          step="0.01"
                          disabled={discountType === 'NONE'}
                          className="h-9 font-mono text-xs tabular-nums"
                          placeholder={discountType === 'PERCENT' ? '0 %' : '0.00'}
                          value={discountValue}
                          onChange={(e) => setDiscountValue(e.target.value)}
                        />
                      </div>
                      <div className="col-span-5">
                        <Input
                          disabled={discountType === 'NONE'}
                          className="h-9 text-xs"
                          placeholder="Reason (Senior, Staff, Doctor...)"
                          value={discountReason}
                          onChange={(e) => setDiscountReason(e.target.value)}
                        />
                      </div>
                    </div>
                    {hasIssuedInvoiceSelected && (
                      <p className="text-[11px] text-muted">
                        Discount applies to unbilled doctor orders ({formatMoney(modalDiscountEligibleTotal)}). Issued IRD invoices cannot be discounted post-issuance.
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    This IRD tax invoice is already issued — use Credit Note / Refund for post-issue adjustments.
                  </p>
                )}
              </div>

              {/* Optional Invoice Metadata */}
              <div className="grid grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-muted">Buyer PAN (optional)</label>
                  <Input
                    className="h-9 text-xs"
                    placeholder="9-digit PAN number"
                    value={buyerPan}
                    onChange={(e) => setBuyerPan(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-[11px] font-medium text-muted">Counter Note (optional)</label>
                  <Input
                    className="h-9 text-xs"
                    placeholder="Internal billing remark"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Summary Totals & Payment Collection */}
            <div className="lg:col-span-5 bg-surface-muted/20 p-6 space-y-5 flex flex-col justify-between">
              <div className="space-y-5">
                {/* Clean Totals Summary */}
                <div className="space-y-2 border-b border-border/60 pb-4">
                  {computedDiscount > 0 && (
                    <>
                      <div className="flex justify-between text-xs text-muted">
                        <span>Gross Total</span>
                        <span className="font-mono tabular-nums">{formatMoney(modalGrossTotal)}</span>
                      </div>
                      <div className="flex justify-between text-xs font-medium text-success">
                        <span>
                          Discount
                          {discountType === 'PERCENT' && discountValue ? ` (${discountValue}%)` : ''}
                        </span>
                        <span className="font-mono tabular-nums">-{formatMoney(computedDiscount)}</span>
                      </div>
                    </>
                  )}
                  <div className="flex items-baseline justify-between pt-1">
                    <span className="text-xs font-semibold uppercase tracking-wider text-muted">Net Payable</span>
                    <span className="font-mono text-2xl font-bold tracking-tight text-foreground tabular-nums">
                      {formatMoney(modalDueTotal)}
                    </span>
                  </div>
                </div>

                {/* Payment Mode Selector */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                      Payment Method
                    </span>
                    <button
                      type="button"
                      onClick={addSplitRow}
                      className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Split Payment
                    </button>
                  </div>

                  {tenders.length === 1 ? (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        {QUICK_TENDER_MODES.map((m) => {
                          const active = tenders[0]?.method === m.value;
                          return (
                            <button
                              key={m.value}
                              type="button"
                              onClick={() =>
                                setTenders([{ amount: modalDueTotal, method: m.value, reference: '', note: '' }])
                              }
                              className={`flex items-center justify-center gap-2 whitespace-nowrap rounded-lg border px-3 py-2 text-xs font-medium transition cursor-pointer ${
                                active
                                  ? 'border-primary bg-primary/10 text-primary shadow-sm'
                                  : 'border-border/70 bg-surface text-foreground hover:bg-surface-muted/60'
                              }`}
                            >
                              {m.value === 'CASH' && <Banknote className="h-3.5 w-3.5 shrink-0" />}
                              {m.value === 'DIGITAL_WALLET' && <QrCode className="h-3.5 w-3.5 shrink-0" />}
                              {m.value === 'CARD' && <CreditCard className="h-3.5 w-3.5 shrink-0" />}
                              <span>{m.label}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div>
                          <label className="mb-1.5 block text-[11px] font-medium text-muted">Amount Collected</label>
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            className="h-9 font-mono text-sm font-semibold tabular-nums"
                            value={tenders[0]?.amount ?? 0}
                            onChange={(e) => {
                              setTenderAutoSync(false);
                              const val = parseFloat(e.target.value) || 0;
                              setTenders((prev) =>
                                prev.map((r, i) => (i === 0 ? { ...r, amount: val } : r)),
                              );
                            }}
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block text-[11px] font-medium text-muted">
                            {tenders[0]?.method === 'CASH' ? 'Receipt Ref (optional)' : 'QR / Txn Reference'}
                          </label>
                          <Input
                            className="h-9 text-xs"
                            placeholder={tenders[0]?.method === 'CASH' ? 'Optional' : 'Fonepay / POS ref #'}
                            value={tenders[0]?.reference || ''}
                            onChange={(e) =>
                              setTenders((prev) =>
                                prev.map((r, i) => (i === 0 ? { ...r, reference: e.target.value } : r)),
                              )
                            }
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="space-y-2">
                      {tenders.map((row, idx) => (
                        <div key={idx} className="grid grid-cols-12 items-center gap-2">
                          <div className="col-span-5">
                            <Select
                              size="sm"
                              value={row.method}
                              options={PAYMENT_METHODS}
                              onChange={(e) =>
                                setTenders((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, method: e.target.value as PaymentMethod } : r,
                                  ),
                                )
                              }
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              type="number"
                              min="0"
                              step="0.01"
                              className="h-9 font-mono text-xs tabular-nums"
                              value={row.amount}
                              onChange={(e) => {
                                setTenderAutoSync(false);
                                setTenders((prev) =>
                                  prev.map((r, i) =>
                                    i === idx ? { ...r, amount: parseFloat(e.target.value) || 0 } : r,
                                  ),
                                );
                              }}
                            />
                          </div>
                          <div className="col-span-3">
                            <Input
                              className="h-9 text-xs"
                              placeholder="Txn Ref"
                              value={row.reference || ''}
                              onChange={(e) =>
                                setTenders((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, reference: e.target.value } : r)),
                                )
                              }
                            />
                          </div>
                          <div className="col-span-1 text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => setTenders((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-danger" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Cash Tender & Change Return (only when Cash is selected) */}
                {cashTenderTotal > 0 && (
                  <div className="space-y-2.5 border-t border-border/60 pt-4 text-xs">
                    <div className="flex items-center justify-between gap-3">
                      <label className="inline-flex items-center gap-1.5 font-medium text-muted">
                        <Calculator className="h-3.5 w-3.5 text-primary" />
                        Cash Received
                      </label>
                      <Input
                        ref={cashGivenRef}
                        type="number"
                        min="0"
                        placeholder={String(cashTenderTotal)}
                        className="h-8 w-32 px-2.5 text-right font-mono text-xs tabular-nums"
                        value={cashGiven}
                        onChange={(e) => setCashGiven(e.target.value)}
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { label: 'Exact', val: cashTenderTotal },
                          { label: '500', val: 500 },
                          { label: '1,000', val: 1000 },
                          { label: '2,000', val: 2000 },
                          { label: '5,000', val: 5000 },
                        ]
                          .filter((c) => c.label === 'Exact' || c.val >= cashTenderTotal)
                          .map((chip) => (
                            <button
                              key={chip.label}
                              type="button"
                              onClick={() => setCashGiven(String(chip.val))}
                              className="rounded-md border border-border/70 bg-surface px-2 py-0.5 font-mono text-[11px] font-medium text-muted-foreground hover:border-primary/40 hover:text-foreground cursor-pointer"
                            >
                              {chip.label}
                            </button>
                          ))}
                      </div>
                      <div className="text-right">
                        <span className="text-muted">Change: </span>
                        <strong className="font-mono text-sm font-bold text-success tabular-nums">
                          {formatMoney(cashChange)}
                        </strong>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Decline / Cancel Order Modal */}
      <Modal
        open={Boolean(confirmDeclineItem)}
        onClose={() => !decliningKey && setConfirmDeclineItem(null)}
        title="Decline & Cancel Order"
        size="sm"
      >
        {confirmDeclineItem && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-danger/25 bg-danger/5 p-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-semibold text-foreground">
                  Cancel this unpaid order and remove it from the billing queue?
                </div>
                <p className="text-muted">
                  No IRD invoice or doctor/provider commission will be generated for cancelled items.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold uppercase ${kindPillClasses(confirmDeclineItem)}`}
                  >
                    {kindBadgeLabel(confirmDeclineItem)}
                  </span>
                  <span className="font-mono font-semibold text-foreground">
                    {confirmDeclineItem.refNumber}
                  </span>
                </div>
                {isCashCollectible(confirmDeclineItem) && (
                  <span className="font-mono font-bold text-foreground tabular-nums">
                    {formatMoney(confirmDeclineItem.balanceDue)}
                  </span>
                )}
              </div>
              <div className="font-medium text-foreground">{confirmDeclineItem.description}</div>
              <div className="text-[11px] text-muted">
                Patient: <span className="font-medium text-foreground">{confirmDeclineItem.patientName}</span>
                {confirmDeclineItem.doctorName ? ` · Ordered by ${confirmDeclineItem.doctorName}` : ''}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-muted">
                Reason for declining (optional)
              </label>
              <Input
                placeholder="e.g. Patient declined procedure / will do later"
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                disabled={Boolean(decliningKey)}
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                onClick={() => setConfirmDeclineItem(null)}
                disabled={Boolean(decliningKey)}
              >
                Keep Order
              </Button>
              <Button
                variant="danger"
                onClick={() => void executeDeclineItem()}
                disabled={Boolean(decliningKey)}
                className="gap-1.5"
              >
                <XCircle className="h-4 w-4" />
                {decliningKey ? 'Cancelling...' : 'Confirm Decline'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Confirm Remove Single Test from Lab Order Modal */}
      <Modal
        open={Boolean(confirmRemoveTest)}
        onClose={() => !removingLabItemKey && setConfirmRemoveTest(null)}
        title="Remove Test from Lab Order"
        size="sm"
      >
        {confirmRemoveTest && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-lg border border-danger/25 bg-danger/5 p-3">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-danger" />
              <div className="min-w-0 space-y-1 text-xs">
                <div className="font-semibold text-foreground">
                  {confirmRemoveTest.totalInOrder <= 1
                    ? 'This is the last test in the order — removing it will cancel the entire lab order.'
                    : 'Remove this declined test from the lab order?'}
                </div>
                <p className="text-muted">
                  The lab order total and uncollected sample barcode list will be updated automatically.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-xs space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <span className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold text-muted">
                    {confirmRemoveTest.lineItem.testCode}
                  </span>
                  <span className="font-mono text-[11px] text-muted">{confirmRemoveTest.orderRef}</span>
                </div>
                <span className="font-mono text-sm font-bold text-foreground tabular-nums">
                  {formatMoney(confirmRemoveTest.lineItem.lineTotal)}
                </span>
              </div>
              <div className="text-sm font-semibold text-foreground">
                {confirmRemoveTest.lineItem.testName}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button
                variant="secondary"
                onClick={() => setConfirmRemoveTest(null)}
                disabled={Boolean(removingLabItemKey)}
              >
                Keep Test
              </Button>
              <Button
                variant="danger"
                onClick={() => void executeRemoveLabTest()}
                disabled={Boolean(removingLabItemKey)}
                className="gap-1.5"
              >
                <Trash2 className="h-4 w-4" />
                {removingLabItemKey
                  ? 'Removing...'
                  : confirmRemoveTest.totalInOrder <= 1
                    ? 'Remove & Cancel Order'
                    : 'Remove Test'}
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
