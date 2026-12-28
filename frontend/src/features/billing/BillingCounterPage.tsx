import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Banknote,
  Calculator,
  CheckCircle2,
  Clock,
  CreditCard,
  ExternalLink,
  FileText,
  Plus,
  Printer,
  QrCode,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Trash2,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Modal } from '@/components/ui/Modal';
import { formatMoney } from '@/lib/money';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { patientsApi } from '@/features/patients/api';
import type { Gender, PatientListItem } from '@/features/patients/types';
import type { DiscountType } from '@/features/orders/types';
import type { InvoiceDetail, PaymentMethod } from './types';
import {
  billingCounterApi,
  type CashierShiftSummary,
  type CounterCatalogItem,
  type CounterDashboardStats,
  type PendingDueItem,
  type SettleItemsResponse,
  type SplitPaymentTenderPayload,
} from './counterApi';
import { BillingCounterDuesTab } from './BillingCounterDuesTab';
import { BillingCounterShiftTab } from './BillingCounterShiftTab';

type CounterTab = 'pos' | 'dues' | 'shift';
type CatalogCategory = 'ALL' | 'OPD' | 'PROCEDURE' | 'LAB' | 'RADIOLOGY';

interface CartLine {
  uid: string;
  code: string;
  name: string;
  category: string;
  unitPrice: number;
  quantity: number;
  lineDiscount: number;
}

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'QR / eSewa / Fonepay' },
  { value: 'CARD', label: 'Card (POS)' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
  { value: 'CHEQUE', label: 'Cheque' },
];

const CATEGORY_TABS: { key: CatalogCategory; label: string }[] = [
  { key: 'ALL', label: 'All Services' },
  { key: 'OPD', label: 'OPD Consult' },
  { key: 'PROCEDURE', label: 'Minor Procedures' },
  { key: 'LAB', label: 'Lab Tests' },
  { key: 'RADIOLOGY', label: 'Radiology' },
];

function printThermalReceipt(inv: InvoiceDetail) {
  const win = window.open('', '_blank', 'width=380,height=660');
  if (!win) return;
  const rows = inv.items
    .map(
      (it) =>
        `<tr>
          <td style="padding:3px 0;">${it.testName}<div style="font-size:10px;color:#64748b;">${it.testCode} × ${it.quantity}</div></td>
          <td style="text-align:right;vertical-align:top;padding:3px 0;">${formatMoney(it.lineTotal)}</td>
        </tr>`,
    )
    .join('');
  const paymentsHtml = inv.payments
    .map(
      (p) =>
        `<div class="row"><span>Paid (${p.method.replace('_', ' ')})</span><span>${formatMoney(p.amount)}</span></div>`,
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
<title>Receipt ${inv.invoiceNumber || inv.id}</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; width: 76mm; margin: 0 auto; padding: 10px; font-size: 12px; color: #0f172a; }
  h2 { font-size: 14px; text-align: center; margin: 0 0 2px; }
  .sub { text-align: center; font-size: 10px; color: #475569; margin-bottom: 6px; }
  hr { border: none; border-top: 1px dashed #94a3b8; margin: 7px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; }
  .bold { font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  .foot { text-align: center; font-size: 10px; color: #64748b; margin-top: 10px; }
</style>
</head>
<body>
  <h2>${inv.labName || 'Clinic Billing Receipt'}</h2>
  <div class="sub">${[inv.labAddress, inv.labPhone ? 'Tel: ' + inv.labPhone : '', inv.labPan ? 'PAN: ' + inv.labPan : ''].filter(Boolean).join(' · ')}</div>
  <hr />
  <div class="row"><span>Bill #:</span><span class="bold">${inv.invoiceNumber || '#' + inv.id}</span></div>
  <div class="row"><span>Date:</span><span>${new Date(inv.issuedAt || Date.now()).toLocaleString()}</span></div>
  <div class="row"><span>Patient:</span><span class="bold">${inv.patientName}</span></div>
  ${inv.patientMrn ? `<div class="row"><span>MRN:</span><span>${inv.patientMrn}</span></div>` : ''}
  ${inv.buyerPan ? `<div class="row"><span>Buyer PAN:</span><span>${inv.buyerPan}</span></div>` : ''}
  <hr />
  <table><tbody>${rows}</tbody></table>
  <hr />
  <div class="row"><span>Subtotal</span><span>${formatMoney(inv.subtotal)}</span></div>
  ${inv.discountAmount > 0 ? `<div class="row"><span>Discount</span><span>-${formatMoney(inv.discountAmount)}</span></div>` : ''}
  ${inv.taxAmount > 0 ? `<div class="row"><span>VAT (${inv.taxRate}%)</span><span>${formatMoney(inv.taxAmount)}</span></div>` : ''}
  <div class="row bold" style="font-size:13px;"><span>NET TOTAL</span><span>${formatMoney(inv.totalAmount)}</span></div>
  ${paymentsHtml}
  ${inv.balance > 0 ? `<div class="row bold" style="color:#be123c;"><span>BALANCE DUE</span><span>${formatMoney(inv.balance)}</span></div>` : ''}
  <hr />
  <div class="foot">Thank you for visiting. Get well soon!</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

function printCombinedSettlementReceipt(res: SettleItemsResponse) {
  const win = window.open('', '_blank', 'width=380,height=680');
  if (!win) return;
  const rows = res.settledItems
    .map(
      (it) =>
        `<tr>
          <td style="padding:3px 0;">${it.description}<div style="font-size:10px;color:#64748b;">${it.department} · ${it.invoiceNumber || it.refNumber}</div></td>
          <td style="text-align:right;vertical-align:top;padding:3px 0;">${formatMoney(it.amountCollected)}</td>
        </tr>`,
    )
    .join('');
  const paymentsHtml = res.payments
    .map(
      (p) =>
        `<div class="row"><span>Paid (${p.method.replace('_', ' ')})</span><span>${formatMoney(p.amount)}</span></div>`,
    )
    .join('');

  win.document.write(`<!DOCTYPE html>
<html>
<head>
<title>Counter Receipt ${res.receiptNumber}</title>
<style>
  body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; width: 76mm; margin: 0 auto; padding: 10px; font-size: 12px; color: #0f172a; }
  h2 { font-size: 14px; text-align: center; margin: 0 0 2px; }
  .sub { text-align: center; font-size: 10px; color: #475569; margin-bottom: 6px; }
  hr { border: none; border-top: 1px dashed #94a3b8; margin: 7px 0; }
  .row { display: flex; justify-content: space-between; margin: 3px 0; }
  .bold { font-weight: 700; }
  table { width: 100%; border-collapse: collapse; font-size: 11px; }
  .foot { text-align: center; font-size: 10px; color: #64748b; margin-top: 10px; }
</style>
</head>
<body>
  <h2>${res.labName || 'Clinic Billing Counter'}</h2>
  <div class="sub">${[res.labAddress, res.labPhone ? 'Tel: ' + res.labPhone : '', res.labPan ? 'PAN: ' + res.labPan : ''].filter(Boolean).join(' · ')}</div>
  <hr />
  <div class="row"><span>Receipt #:</span><span class="bold">${res.receiptNumber}</span></div>
  <div class="row"><span>Date:</span><span>${new Date().toLocaleString()}</span></div>
  <div class="row"><span>Patient:</span><span class="bold">${res.patientName}</span></div>
  ${res.patientMrn ? `<div class="row"><span>MRN:</span><span>${res.patientMrn}</span></div>` : ''}
  <hr />
  <table><tbody>${rows}</tbody></table>
  <hr />
  <div class="row bold" style="font-size:13px;"><span>TOTAL COLLECTED</span><span>${formatMoney(res.totalCollected)}</span></div>
  ${paymentsHtml}
  <hr />
  <div class="foot">Clinical desks notified (PAID). Get well soon!</div>
  <script>window.onload = function(){ window.print(); };</script>
</body>
</html>`);
  win.document.close();
}

export function BillingCounterPage() {
  const toast = useToast();
  const patientInputRef = useRef<HTMLInputElement>(null);
  const serviceInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<CounterTab>('pos');
  const [stats, setStats] = useState<CounterDashboardStats | null>(null);
  const [activeShift, setActiveShift] = useState<CashierShiftSummary | null>(null);
  const [shiftHistory, setShiftHistory] = useState<CashierShiftSummary[]>([]);

  // Catalog state
  const [catFilter, setCatFilter] = useState<CatalogCategory>('ALL');
  const [catQuery, setCatQuery] = useState('');
  const [catalog, setCatalog] = useState<CounterCatalogItem[]>([]);
  const [catLoading, setCatLoading] = useState(false);

  // Patient picker state
  const [patientQuery, setPatientQuery] = useState('');
  const [patientResults, setPatientResults] = useState<PatientListItem[]>([]);
  const [selectedPatient, setSelectedPatient] = useState<{
    id: number;
    fullName: string;
    mrn: string;
    phone: string | null;
  } | null>(null);
  const [quickRegOpen, setQuickRegOpen] = useState(false);
  const [quickRegName, setQuickRegName] = useState('');
  const [quickRegPhone, setQuickRegPhone] = useState('');
  const [quickRegAge, setQuickRegAge] = useState('');
  const [quickRegGender, setQuickRegGender] = useState<Gender>('MALE');
  const [quickRegSaving, setQuickRegSaving] = useState(false);

  // Cart & pricing state
  const [cart, setCart] = useState<CartLine[]>([]);
  const [customName, setCustomName] = useState('');
  const [customRate, setCustomRate] = useState('');
  const [discountType, setDiscountType] = useState<DiscountType>('NONE');
  const [discountValue, setDiscountValue] = useState('0');
  const [taxRate, setTaxRate] = useState('0');
  const [buyerPan, setBuyerPan] = useState('');
  const [billNotes, setBillNotes] = useState('');

  // Split payment state
  const [tenders, setTenders] = useState<SplitPaymentTenderPayload[]>([
    { amount: 0, method: 'CASH', reference: '', note: '' },
  ]);
  const [tenderAutoSync, setTenderAutoSync] = useState(true);
  const [cashReceivedInput, setCashReceivedInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Post-bill receipt modal
  const [completedInvoice, setCompletedInvoice] = useState<InvoiceDetail | null>(null);
  const [settledReceipt, setSettledReceipt] = useState<SettleItemsResponse | null>(null);

  // Pending dues tab state
  const [dues, setDues] = useState<PendingDueItem[]>([]);
  const [duesLoading, setDuesLoading] = useState(false);
  const [duesSearch, setDuesSearch] = useState('');

  const loadCoreData = useCallback(async () => {
    try {
      const [st, active, shifts] = await Promise.all([
        billingCounterApi.stats(),
        billingCounterApi.activeShift(),
        billingCounterApi.shifts(),
      ]);
      setStats(st);
      setActiveShift(active);
      setShiftHistory(shifts);
    } catch {
      // non-blocking
    }
  }, []);

  const loadCatalog = useCallback(async () => {
    setCatLoading(true);
    try {
      const items = await billingCounterApi.catalog({
        category: catFilter === 'ALL' ? undefined : catFilter,
        query: catQuery.trim() || undefined,
      });
      setCatalog(items);
    } catch {
      setCatalog([]);
    } finally {
      setCatLoading(false);
    }
  }, [catFilter, catQuery]);

  const loadDues = useCallback(async () => {
    setDuesLoading(true);
    try {
      const list = await billingCounterApi.pendingDues(duesSearch.trim() || undefined);
      setDues(list);
    } catch {
      setDues([]);
    } finally {
      setDuesLoading(false);
    }
  }, [duesSearch]);

  useEffect(() => {
    loadCoreData();
    const poll = window.setInterval(loadCoreData, 30_000);
    return () => window.clearInterval(poll);
  }, [loadCoreData]);

  useEffect(() => {
    const timer = window.setTimeout(loadCatalog, 180);
    return () => window.clearTimeout(timer);
  }, [loadCatalog]);

  useEffect(() => {
    if (tab === 'dues') {
      const timer = window.setTimeout(loadDues, 180);
      const poll = window.setInterval(loadDues, 20_000);
      return () => {
        window.clearTimeout(timer);
        window.clearInterval(poll);
      };
    }
  }, [tab, loadDues]);

  // Live patient search
  useEffect(() => {
    if (!patientQuery.trim() || selectedPatient) {
      setPatientResults([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const res = await patientsApi.list({ query: patientQuery.trim(), size: 8, activeOnly: true });
        setPatientResults(res.content);
      } catch {
        setPatientResults([]);
      }
    }, 200);
    return () => window.clearTimeout(timer);
  }, [patientQuery, selectedPatient]);

  // Pricing totals
  const pricing = useMemo(() => {
    const subtotal = cart.reduce((sum, l) => sum + Math.max(0, l.unitPrice * l.quantity - l.lineDiscount), 0);
    const discVal = parseFloat(discountValue || '0') || 0;
    const discountAmount =
      discountType === 'PERCENT'
        ? Math.min(subtotal, (subtotal * Math.min(100, Math.max(0, discVal))) / 100)
        : discountType === 'AMOUNT'
          ? Math.min(subtotal, Math.max(0, discVal))
          : 0;
    const taxable = Math.max(0, subtotal - discountAmount);
    const vatPct = Math.max(0, parseFloat(taxRate || '0') || 0);
    const taxAmount = (taxable * vatPct) / 100;
    const netTotal = Number((taxable + taxAmount).toFixed(2));
    return { subtotal, discountAmount, taxable, taxAmount, netTotal };
  }, [cart, discountType, discountValue, taxRate]);

  // Auto-sync single tender amount to netTotal when user hasn't manually split
  useEffect(() => {
    if (tenderAutoSync && tenders.length === 1) {
      setTenders((prev) => {
        const first = prev[0];
        if (!first) return [{ amount: pricing.netTotal, method: 'CASH', reference: '', note: '' }];
        return [{ ...first, amount: pricing.netTotal }];
      });
    }
  }, [pricing.netTotal, tenderAutoSync, tenders.length]);

  const totalTendered = useMemo(
    () => tenders.reduce((sum, t) => sum + (Number(t.amount) || 0), 0),
    [tenders],
  );
  const balanceRemaining = Math.max(0, Number((pricing.netTotal - totalTendered).toFixed(2)));
  const cashTenderTotal = tenders
    .filter((t) => t.method === 'CASH')
    .reduce((s, t) => s + (Number(t.amount) || 0), 0);
  const cashChange = useMemo(() => {
    const given = parseFloat(cashReceivedInput || '0');
    if (Number.isNaN(given) || given <= cashTenderTotal) return 0;
    return Number((given - cashTenderTotal).toFixed(2));
  }, [cashReceivedInput, cashTenderTotal]);

  function addCatalogItem(item: CounterCatalogItem) {
    setCart((prev) => {
      const existing = prev.find((l) => l.code === item.code && l.name === item.name);
      if (existing) {
        return prev.map((l) => (l.uid === existing.uid ? { ...l, quantity: l.quantity + 1 } : l));
      }
      return [
        ...prev,
        {
          uid: `${item.key}-${Date.now()}`,
          code: item.code,
          name: item.name,
          category: item.category,
          unitPrice: item.price,
          quantity: 1,
          lineDiscount: 0,
        },
      ];
    });
  }

  function addCustomCharge() {
    const name = customName.trim();
    const rate = parseFloat(customRate);
    if (!name || Number.isNaN(rate) || rate < 0) {
      toast.error('Enter description and valid rate for custom charge');
      return;
    }
    setCart((prev) => [
      ...prev,
      {
        uid: `MISC-${Date.now()}`,
        code: 'MISC',
        name,
        category: 'MISC',
        unitPrice: rate,
        quantity: 1,
        lineDiscount: 0,
      },
    ]);
    setCustomName('');
    setCustomRate('');
  }

  function resetBill() {
    setSelectedPatient(null);
    setPatientQuery('');
    setCart([]);
    setDiscountType('NONE');
    setDiscountValue('0');
    setTaxRate('0');
    setBuyerPan('');
    setBillNotes('');
    setTenders([{ amount: 0, method: 'CASH', reference: '', note: '' }]);
    setTenderAutoSync(true);
    setCashReceivedInput('');
  }

  const handleCheckout = useCallback(async () => {
    if (!selectedPatient) {
      toast.error('Select or register a patient first (F2)');
      patientInputRef.current?.focus();
      return;
    }
    if (cart.length === 0) {
      toast.error('Add at least one service or charge to the bill (F4)');
      serviceInputRef.current?.focus();
      return;
    }
    const validPayments = tenders
      .filter((t) => Number(t.amount) > 0)
      .map((t) => ({
        amount: Number(t.amount),
        method: t.method,
        reference: t.reference?.trim() || undefined,
        note: t.note?.trim() || undefined,
      }));
    if (totalTendered > pricing.netTotal + 0.01) {
      toast.error(
        `Tendered amount (${formatMoney(totalTendered)}) exceeds Net Total (${formatMoney(pricing.netTotal)})`,
      );
      return;
    }

    setSubmitting(true);
    try {
      const invoice = await billingCounterApi.quickBill({
        patientId: selectedPatient.id,
        counterName: activeShift?.counterName || 'Billing Counter',
        discountType,
        discountValue: parseFloat(discountValue || '0') || 0,
        taxRate: parseFloat(taxRate || '0') || 0,
        buyerPan: buyerPan.trim() || undefined,
        notes: billNotes.trim() || undefined,
        lines: cart.map((l) => ({
          code: l.code,
          name: l.name,
          category: l.category,
          unitPrice: l.unitPrice,
          quantity: l.quantity,
          lineDiscount: l.lineDiscount,
        })),
        payments: validPayments,
      });
      toast.success(`Issued ${invoice.invoiceNumber ?? 'bill'} · ${formatMoney(invoice.totalAmount)}`);
      setCompletedInvoice(invoice);
      resetBill();
      loadCoreData();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to issue bill');
    } finally {
      setSubmitting(false);
    }
  }, [
    selectedPatient,
    cart,
    tenders,
    totalTendered,
    pricing.netTotal,
    activeShift?.counterName,
    discountType,
    discountValue,
    taxRate,
    buyerPan,
    billNotes,
    toast,
    loadCoreData,
  ]);

  // Keyboard shortcuts: F2 Patient, F4 Service, F9 Issue & Collect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (tab !== 'pos' || quickRegOpen || completedInvoice) return;
      if (e.key === 'F2') {
        e.preventDefault();
        patientInputRef.current?.focus();
      } else if (e.key === 'F4') {
        e.preventDefault();
        serviceInputRef.current?.focus();
      } else if (e.key === 'F9') {
        e.preventDefault();
        if (!submitting) handleCheckout();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [tab, quickRegOpen, completedInvoice, submitting, handleCheckout]);

  async function handleQuickRegister(e: React.FormEvent) {
    e.preventDefault();
    if (!quickRegName.trim()) {
      toast.error('Patient name is required');
      return;
    }
    setQuickRegSaving(true);
    try {
      const created = await patientsApi.create({
        fullName: quickRegName.trim(),
        gender: quickRegGender,
        approximateAgeYears: quickRegAge ? parseInt(quickRegAge, 10) : undefined,
        phone: quickRegPhone.trim() || undefined,
      });
      setSelectedPatient({
        id: created.id,
        fullName: created.fullName,
        mrn: created.mrn,
        phone: created.phone,
      });
      setQuickRegOpen(false);
      setQuickRegName('');
      setQuickRegPhone('');
      setQuickRegAge('');
      toast.success(`Registered ${created.fullName} (${created.mrn})`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to register patient');
    } finally {
      setQuickRegSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <SectionWorkspaceHeader
        section="finance"
        active="billing-counter"
        title="Billing Counter"
        description="Front-desk unified cashier workstation — combine OPD, Lab, Radiology & Procedures into one IRD bill, collect pending dues with split tenders, and reconcile cashier shifts."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {activeShift ? (
              <button
                type="button"
                onClick={() => setTab('shift')}
                className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
              >
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                {activeShift.counterName} · Drawer {formatMoney(activeShift.expectedCash)}
              </button>
            ) : (
              <Button variant="secondary" size="sm" onClick={() => setTab('shift')}>
                <Clock className="h-3.5 w-3.5" />
                Open Cashier Shift
              </Button>
            )}
            <Button variant="ghost" size="sm" onClick={() => { loadCoreData(); if (tab === 'dues') loadDues(); }}>
              <RefreshCw className="h-3.5 w-3.5" />
            </Button>
          </div>
        }
      />

      {/* Compact Live Counter KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Today&apos;s Collection</span>
            <Receipt className="h-4 w-4 text-primary" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-foreground">
            {formatMoney(stats?.todayTotalCollected ?? 0)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {stats?.todayBillsCount ?? 0} bills issued today
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Cash Collected</span>
            <Banknote className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {formatMoney(stats?.todayCash ?? 0)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            Refunds: {formatMoney(stats?.todayRefunds ?? 0)}
          </div>
        </Card>
        <Card className="p-3.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>QR / Digital & Card</span>
            <QrCode className="h-4 w-4 text-blue-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-foreground">
            {formatMoney((stats?.todayDigital ?? 0) + (stats?.todayCard ?? 0))}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            QR/Bank: {formatMoney(stats?.todayDigital ?? 0)} · Card: {formatMoney(stats?.todayCard ?? 0)}
          </div>
        </Card>
        <Card
          className="cursor-pointer p-3.5 transition hover:border-rose-300"
          onClick={() => setTab('dues')}
        >
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>Pending Dues</span>
            <Wallet className="h-4 w-4 text-rose-600" />
          </div>
          <div className="mt-1 font-mono text-lg font-bold text-rose-600">
            {formatMoney(stats?.pendingDuesTotal ?? 0)}
          </div>
          <div className="mt-0.5 text-[11px] text-muted-foreground">
            {stats?.pendingDuesCount ?? 0} unpaid bills · Click to collect
          </div>
        </Card>
      </div>

      {/* Main Counter Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2">
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant={tab === 'pos' ? 'primary' : 'secondary'}
            onClick={() => setTab('pos')}
          >
            <ShoppingCart className="h-3.5 w-3.5" />
            Quick Billing POS
          </Button>
          <Button
            size="sm"
            variant={tab === 'dues' ? 'primary' : 'secondary'}
            onClick={() => setTab('dues')}
          >
            <Wallet className="h-3.5 w-3.5" />
            Doctor Orders &amp; Pending Dues
            {(stats?.pendingDuesCount ?? 0) > 0 && (
              <span className="ml-1 rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {stats?.pendingDuesCount}
              </span>
            )}
          </Button>
          <Button
            size="sm"
            variant={tab === 'shift' ? 'primary' : 'secondary'}
            onClick={() => setTab('shift')}
          >
            <Clock className="h-3.5 w-3.5" />
            Cashier Shift & Handover
          </Button>
        </div>

        {tab === 'pos' && (
          <div className="hidden items-center gap-2 text-[11px] text-muted-foreground lg:flex">
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono">F2</kbd> Patient
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono">F4</kbd> Service
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono">F9</kbd> Issue &amp; Collect
          </div>
        )}
      </div>

      {tab === 'pos' && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
          {/* LEFT: Patient + Unified Service Catalog */}
          <div className="space-y-4 xl:col-span-7">
            {/* Patient Selector */}
            <Card className="p-4">
              <div className="mb-2 flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Users className="h-3.5 w-3.5" />
                  1. Patient (F2)
                </div>
                <Button variant="ghost" size="sm" onClick={() => setQuickRegOpen(true)}>
                  <UserPlus className="h-3.5 w-3.5" />
                  Quick Register
                </Button>
              </div>

              {selectedPatient ? (
                <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3.5 py-2.5">
                  <div>
                    <div className="text-sm font-semibold text-foreground">{selectedPatient.fullName}</div>
                    <div className="text-xs text-muted-foreground">
                      MRN: <span className="font-mono font-medium">{selectedPatient.mrn}</span>
                      {selectedPatient.phone ? ` · ${selectedPatient.phone}` : ''}
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSelectedPatient(null);
                      setPatientQuery('');
                      setTimeout(() => patientInputRef.current?.focus(), 50);
                    }}
                  >
                    <X className="h-4 w-4" />
                    Change
                  </Button>
                </div>
              ) : (
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    ref={patientInputRef}
                    className="pl-9"
                    placeholder="Search patient by name, MRN, or phone number..."
                    value={patientQuery}
                    onChange={(e) => setPatientQuery(e.target.value)}
                  />
                  {patientResults.length > 0 && (
                    <div className="absolute left-0 right-0 top-full z-20 mt-1 max-h-60 overflow-y-auto rounded-lg border border-border bg-card shadow-lg">
                      {patientResults.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setSelectedPatient({
                              id: p.id,
                              fullName: p.fullName,
                              mrn: p.mrn,
                              phone: p.phone,
                            });
                            setPatientResults([]);
                            serviceInputRef.current?.focus();
                          }}
                          className="flex w-full items-center justify-between border-b border-border/60 px-3.5 py-2 text-left text-xs last:border-0 hover:bg-muted/50"
                        >
                          <div>
                            <div className="font-medium text-foreground">{p.fullName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {p.mrn} · {p.gender} {p.ageYears != null ? `· ${p.ageYears}y` : ''}
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-muted-foreground">{p.phone || '—'}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>

            {/* Unified Service Catalog */}
            <Card className="p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Add Services to Bill (F4)
                </div>
                <div className="flex flex-wrap gap-1">
                  {CATEGORY_TABS.map((c) => (
                    <button
                      key={c.key}
                      type="button"
                      onClick={() => setCatFilter(c.key)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                        catFilter === c.key
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground'
                      }`}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="relative mb-3">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  ref={serviceInputRef}
                  className="pl-9"
                  placeholder="Search doctor consultation, lab test, minor procedure, X-Ray/USG..."
                  value={catQuery}
                  onChange={(e) => setCatQuery(e.target.value)}
                />
              </div>

              <div className="max-h-[340px] overflow-y-auto rounded-lg border border-border divide-y divide-border">
                {catLoading ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">Loading clinic services...</div>
                ) : catalog.length === 0 ? (
                  <div className="p-6 text-center text-xs text-muted-foreground">
                    No matching services found. Use &ldquo;Custom Charge&rdquo; below to add any ad-hoc fee.
                  </div>
                ) : (
                  catalog.map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => addCatalogItem(item)}
                      className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left transition hover:bg-muted/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-xs font-medium text-foreground">{item.name}</span>
                          <Badge tone="neutral">{item.category}</Badge>
                        </div>
                        <div className="truncate text-[11px] text-muted-foreground">
                          <span className="font-mono">{item.code}</span>
                          {item.subtitle ? ` · ${item.subtitle}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-foreground">
                          {formatMoney(item.price)}
                        </span>
                        <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 text-primary">
                          <Plus className="h-3.5 w-3.5" />
                        </span>
                      </div>
                    </button>
                  ))
                )}
              </div>

              {/* Ad-Hoc Custom Charge */}
              <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-dashed border-border bg-muted/20 p-2.5">
                <Input
                  className="h-8 min-w-[180px] flex-1 text-xs"
                  placeholder="Custom charge (e.g. Registration Card, Medical Certificate, Dressing)"
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                />
                <Input
                  type="number"
                  min="0"
                  step="0.01"
                  className="h-8 w-28 text-xs"
                  placeholder="Rate (NPR)"
                  value={customRate}
                  onChange={(e) => setCustomRate(e.target.value)}
                />
                <Button size="sm" variant="secondary" onClick={addCustomCharge}>
                  <Plus className="h-3.5 w-3.5" />
                  Add Charge
                </Button>
              </div>
            </Card>
          </div>

          {/* RIGHT: Active Bill Cart & Split-Tender Checkout */}
          <div className="xl:col-span-5">
            <Card className="flex flex-col p-4">
              <div className="mb-3 flex items-center justify-between border-b border-border pb-2.5">
                <div className="flex items-center gap-2">
                  <Receipt className="h-4 w-4 text-primary" />
                  <h2 className="text-sm font-semibold text-foreground">Active Bill</h2>
                  <Badge tone="neutral">{cart.length} items</Badge>
                </div>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCart([])}
                    className="text-xs text-muted-foreground hover:text-rose-600"
                  >
                    Clear cart
                  </button>
                )}
              </div>

              {/* Cart lines */}
              {cart.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border py-10 text-center text-xs text-muted-foreground">
                  Select a patient and click services on the left to build a combined bill.
                </div>
              ) : (
                <div className="max-h-[240px] divide-y divide-border overflow-y-auto rounded-lg border border-border">
                  {cart.map((line) => (
                    <div key={line.uid} className="flex items-center gap-2 px-3 py-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium text-foreground">{line.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {line.code} · {line.category}
                        </div>
                      </div>
                      <Input
                        type="number"
                        min="1"
                        className="h-7 w-14 px-1.5 text-center text-xs"
                        value={line.quantity}
                        onChange={(e) => {
                          const q = Math.max(1, parseInt(e.target.value || '1', 10) || 1);
                          setCart((prev) => prev.map((l) => (l.uid === line.uid ? { ...l, quantity: q } : l)));
                        }}
                      />
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="h-7 w-20 px-1.5 text-right font-mono text-xs"
                        value={line.unitPrice}
                        onChange={(e) => {
                          const p = Math.max(0, parseFloat(e.target.value || '0') || 0);
                          setCart((prev) => prev.map((l) => (l.uid === line.uid ? { ...l, unitPrice: p } : l)));
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((l) => l.uid !== line.uid))}
                        className="text-muted-foreground hover:text-rose-600"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Discount, VAT & PAN */}
              <div className="mt-3 grid grid-cols-3 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">Discount</label>
                  <Select
                    size="sm"
                    value={discountType}
                    onChange={(e) => setDiscountType(e.target.value as DiscountType)}
                    options={[
                      { value: 'NONE', label: 'None' },
                      { value: 'PERCENT', label: 'Percent (%)' },
                      { value: 'AMOUNT', label: 'Flat (NPR)' },
                    ]}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                    {discountType === 'PERCENT' ? 'Disc %' : 'Disc NPR'}
                  </label>
                  <Input
                    type="number"
                    min="0"
                    step="0.01"
                    disabled={discountType === 'NONE'}
                    className="h-8 text-xs"
                    value={discountValue}
                    onChange={(e) => setDiscountValue(e.target.value)}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-muted-foreground">VAT %</label>
                  <Select
                    size="sm"
                    value={taxRate}
                    onChange={(e) => setTaxRate(e.target.value)}
                    options={[
                      { value: '0', label: '0% (Exempt)' },
                      { value: '13', label: '13% VAT' },
                    ]}
                  />
                </div>
              </div>

              <div className="mt-2 grid grid-cols-2 gap-2">
                <Input
                  className="h-8 text-xs"
                  placeholder="Buyer PAN (optional)"
                  value={buyerPan}
                  onChange={(e) => setBuyerPan(e.target.value)}
                />
                <Input
                  className="h-8 text-xs"
                  placeholder="Bill note (optional)"
                  value={billNotes}
                  onChange={(e) => setBillNotes(e.target.value)}
                />
              </div>

              {/* Totals Summary */}
              <div className="mt-3 space-y-1 rounded-lg border border-border bg-muted/30 px-3 py-2.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Subtotal</span>
                  <span className="font-mono">{formatMoney(pricing.subtotal)}</span>
                </div>
                {pricing.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                    <span>Discount</span>
                    <span className="font-mono">-{formatMoney(pricing.discountAmount)}</span>
                  </div>
                )}
                {pricing.taxAmount > 0 && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">VAT ({taxRate}%)</span>
                    <span className="font-mono">{formatMoney(pricing.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold text-foreground">
                  <span>Net Payable</span>
                  <span className="font-mono text-primary">{formatMoney(pricing.netTotal)}</span>
                </div>
              </div>

              {/* Split Payment Section */}
              <div className="mt-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    3. Payment Tenders
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTenderAutoSync(false);
                      setTenders((prev) => [
                        ...prev,
                        {
                          amount: balanceRemaining > 0 ? balanceRemaining : 0,
                          method: 'DIGITAL_WALLET',
                          reference: '',
                          note: '',
                        },
                      ]);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                  >
                    <Plus className="h-3 w-3" />
                    Split Payment
                  </button>
                </div>

                {tenders.map((t, idx) => (
                  <div key={idx} className="grid grid-cols-12 items-center gap-1.5">
                    <div className="col-span-5">
                      <Select
                        size="sm"
                        value={t.method}
                        options={PAYMENT_METHODS}
                        onChange={(e) =>
                          setTenders((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, method: e.target.value as PaymentMethod } : row,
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
                        className="h-8 font-mono text-xs"
                        value={t.amount}
                        onChange={(e) => {
                          setTenderAutoSync(false);
                          const val = parseFloat(e.target.value || '0') || 0;
                          setTenders((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, amount: val } : row)),
                          );
                        }}
                      />
                    </div>
                    <div className="col-span-3">
                      <Input
                        className="h-8 text-xs"
                        placeholder="QR / Ref"
                        value={t.reference || ''}
                        onChange={(e) =>
                          setTenders((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, reference: e.target.value } : row)),
                          )
                        }
                      />
                    </div>
                    <div className="col-span-1 text-right">
                      {tenders.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setTenders((prev) => prev.filter((_, i) => i !== idx))}
                          className="text-muted-foreground hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}

                {/* Cash Change Calculator */}
                {cashTenderTotal > 0 && (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-background px-2.5 py-1.5 text-xs">
                    <div className="flex items-center gap-1.5 text-muted-foreground">
                      <Calculator className="h-3.5 w-3.5" />
                      <span>Cash Given:</span>
                      <Input
                        type="number"
                        min="0"
                        placeholder={String(cashTenderTotal)}
                        className="h-6 w-24 px-1.5 font-mono text-xs"
                        value={cashReceivedInput}
                        onChange={(e) => setCashReceivedInput(e.target.value)}
                      />
                    </div>
                    <div>
                      Change:{' '}
                      <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                        {formatMoney(cashChange)}
                      </strong>
                    </div>
                  </div>
                )}

                {balanceRemaining > 0 && (
                  <div className="flex justify-between text-xs text-amber-700 dark:text-amber-400">
                    <span>Remaining Balance (will stay in Pending Dues)</span>
                    <span className="font-mono font-semibold">{formatMoney(balanceRemaining)}</span>
                  </div>
                )}
              </div>

              <Button
                className="mt-4 w-full"
                onClick={handleCheckout}
                disabled={submitting || !selectedPatient || cart.length === 0}
              >
                <CreditCard className="h-4 w-4" />
                {submitting
                  ? 'Issuing IRD Bill...'
                  : totalTendered > 0
                    ? `Issue Bill & Collect ${formatMoney(totalTendered)} (F9)`
                    : 'Issue Unpaid / Credit Bill (F9)'}
              </Button>
            </Card>
          </div>
        </div>
      )}

      {tab === 'dues' && (
        <BillingCounterDuesTab
          dues={dues}
          loading={duesLoading}
          search={duesSearch}
          onSearchChange={setDuesSearch}
          onSettled={(res) => {
            setSettledReceipt(res);
            loadDues();
            loadCoreData();
          }}
        />
      )}

      {tab === 'shift' && (
        <BillingCounterShiftTab
          activeShift={activeShift}
          history={shiftHistory}
          onRefresh={loadCoreData}
        />
      )}

      {/* Quick Register Patient Modal */}
      <Modal
        open={quickRegOpen}
        onClose={() => !quickRegSaving && setQuickRegOpen(false)}
        title="Quick Register Patient"
        size="sm"
      >
        <form onSubmit={handleQuickRegister} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Full Name *</label>
            <Input
              required
              autoFocus
              placeholder="e.g. Ramesh Kumar Thapa"
              value={quickRegName}
              onChange={(e) => setQuickRegName(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Gender *</label>
              <Select
                value={quickRegGender}
                onChange={(e) => setQuickRegGender(e.target.value as Gender)}
                options={[
                  { value: 'MALE', label: 'Male' },
                  { value: 'FEMALE', label: 'Female' },
                  { value: 'OTHER', label: 'Other' },
                ]}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">Age (Years)</label>
              <Input
                type="number"
                min="0"
                max="130"
                placeholder="e.g. 34"
                value={quickRegAge}
                onChange={(e) => setQuickRegAge(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">Phone Number</label>
            <Input
              placeholder="98XXXXXXXX"
              value={quickRegPhone}
              onChange={(e) => setQuickRegPhone(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setQuickRegOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={quickRegSaving}>
              <UserPlus className="h-4 w-4" />
              {quickRegSaving ? 'Saving...' : 'Register & Select'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Combined Multi-Order Settlement Receipt Modal */}
      <Modal
        open={Boolean(settledReceipt)}
        onClose={() => setSettledReceipt(null)}
        title="Doctor Orders Settled & Paid"
        size="sm"
      >
        {settledReceipt && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold">
                  {settledReceipt.receiptNumber} · {formatMoney(settledReceipt.totalCollected)}
                </div>
                <div>
                  {settledReceipt.patientName}
                  {settledReceipt.patientMrn ? ` (${settledReceipt.patientMrn})` : ''}
                </div>
              </div>
            </div>

            <div className="divide-y divide-border rounded-lg border border-border text-xs">
              {settledReceipt.settledItems.map((it, idx) => (
                <div key={idx} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-foreground">{it.description}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {it.department} · {it.invoiceNumber || it.refNumber}
                    </div>
                  </div>
                  <span className="shrink-0 font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {formatMoney(it.amountCollected)}
                  </span>
                </div>
              ))}
            </div>

            <div className="flex flex-col gap-2">
              <Button onClick={() => printCombinedSettlementReceipt(settledReceipt)}>
                <Printer className="h-4 w-4" />
                Print 80mm Combined Receipt
              </Button>
              {settledReceipt.invoices.map((inv) => (
                <Link
                  key={inv.id}
                  to={`/app/invoices/${inv.id}`}
                  className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
                >
                  <FileText className="h-3.5 w-3.5" />
                  Open IRD Tax Invoice {inv.invoiceNumber}
                  <ExternalLink className="h-3 w-3" />
                </Link>
              ))}
              <Button variant="ghost" size="sm" onClick={() => setSettledReceipt(null)}>
                Done
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Post-Checkout Receipt & IRD Tax Invoice Modal */}
      <Modal
        open={Boolean(completedInvoice)}
        onClose={() => setCompletedInvoice(null)}
        title="Bill Issued Successfully"
        size="sm"
      >
        {completedInvoice && (
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
              <CheckCircle2 className="h-5 w-5 shrink-0" />
              <div className="text-xs">
                <div className="font-semibold">
                  {completedInvoice.invoiceNumber || `Invoice #${completedInvoice.id}`}
                </div>
                <div>
                  {completedInvoice.patientName} ({completedInvoice.patientMrn})
                </div>
              </div>
            </div>

            <div className="space-y-1.5 rounded-lg border border-border p-3 text-xs">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Net Total</span>
                <span className="font-mono font-semibold">{formatMoney(completedInvoice.totalAmount)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Amount Paid</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  {formatMoney(completedInvoice.amountPaid)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Balance Due</span>
                <span className="font-mono font-semibold text-rose-600">
                  {formatMoney(completedInvoice.balance)}
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Button onClick={() => printThermalReceipt(completedInvoice)}>
                <Printer className="h-4 w-4" />
                Print 80mm Thermal Receipt
              </Button>
              <Link
                to={`/app/invoices/${completedInvoice.id}`}
                className="inline-flex items-center justify-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-medium text-foreground hover:bg-muted"
              >
                <FileText className="h-3.5 w-3.5" />
                Open Full A5 / A4 IRD Tax Invoice
                <ExternalLink className="h-3 w-3" />
              </Link>
              <Button variant="ghost" size="sm" onClick={() => setCompletedInvoice(null)}>
                Start Next Bill
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
