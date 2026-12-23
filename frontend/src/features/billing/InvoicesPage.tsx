import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CreditCard, Download, FileCheck2 } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Tabs } from '@/components/ui/Tabs';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ActiveFilterBar, type ActiveFilterChip } from '@/components/ui/ActiveFilterBar';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { formatMoney } from '@/lib/money';
import { formatDate } from '@/features/patients/format';
import { adToBs } from '@/lib/nepaliDate';
import { branchesApi, type Branch } from '@/features/branches/api';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { exportCsv, exportExcel, exportXml } from '@/lib/exportData';
import { Modal } from '@/components/ui/Modal';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import { radiologyApi } from '@/features/radiology/api';
import type { RadiologyOrder } from '@/features/radiology/types';
import { pharmacyApi } from '@/features/pharmacy/api';
import type { SaleReceipt } from '@/features/pharmacy/types';
import { dermatologyApi } from '@/features/dermatology/api';
import { dentalApi } from '@/features/dental/api';
import { invoicesApi } from './api';
import {
  INVOICE_STATUS_TONE,
  PAYMENT_STATUS_TONE,
  type InvoiceListItem,
  type InvoiceStatus,
} from './types';
import { useT } from '@/i18n';

const EXPORT_COLUMNS: { key: keyof InvoiceListItem; header: string }[] = [
  { key: 'invoiceNumber', header: 'InvoiceNumber' },
  { key: 'orderNumber', header: 'OrderNumber' },
  { key: 'patientName', header: 'PatientName' },
  { key: 'patientMrn', header: 'PatientMrn' },
  { key: 'status', header: 'Status' },
  { key: 'paymentStatus', header: 'PaymentStatus' },
  { key: 'totalAmount', header: 'TotalAmount' },
  { key: 'balance', header: 'Balance' },
  { key: 'createdAt', header: 'CreatedAt' },
];

const PAGE_SIZE = 20;
/** Lives in the URL, so returning from an invoice lands on the same search, filters and page. */
const PARAMS = { source: 'lab', q: '', status: '', unpaidOnly: false, branchId: '', page: 1 };

function computeIpdBalance(a: IpdAdmission) {
  const paid = a.totalDepositsPaid ?? a.initialDepositAmount;
  const discount = a.discountAmount || 0;
  const netBillable = Math.max(0, a.runningChargesTotal - discount);
  const due = Math.max(0, netBillable - paid);
  return { paid, netBillable, due };
}

function computeRadBalance(o: RadiologyOrder) {
  const paid = o.paidAmount ?? 0;
  const due = o.status === 'CANCELLED' || o.paymentStatus === 'BILLED_TO_IPD' ? 0 : Math.max(0, (o.totalAmount || 0) - paid);
  return { paid, due };
}

function computePharmBalance(s: SaleReceipt) {
  const paid = s.paidAmount ?? 0;
  const due = s.status === 'BILLED_TO_IPD' ? 0 : Math.max(0, (s.netTotal || 0) - paid);
  return { paid, due };
}

interface DermBillRow {
  uid: string;
  kind: 'DERM_VISIT' | 'DERM_SESSION' | 'DENTAL_VISIT' | 'DENTAL_TREATMENT';
  id: number;
  ref: string;
  patientId: number | null;
  patientName: string;
  patientMrn: string | null;
  categoryLabel: string;
  description: string;
  date: string;
  netAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: string;
  status: string;
  invoiceId: number | null;
  invoiceNumber: string | null;
}

type BillingSource = 'lab' | 'ipd' | 'radiology' | 'pharmacy' | 'dermatology' | 'dental';
type CollectTarget =
  | { kind: 'RADIOLOGY'; id: number; ref: string; patientName: string; balance: number }
  | { kind: 'PHARMACY'; id: number; ref: string; patientName: string; balance: number }
  | { kind: 'DERM_VISIT'; id: number; ref: string; patientName: string; balance: number }
  | { kind: 'DERM_SESSION'; id: number; ref: string; patientName: string; balance: number }
  | { kind: 'DENTAL_VISIT'; id: number; ref: string; patientName: string; balance: number }
  | { kind: 'DENTAL_TREATMENT'; id: number; ref: string; patientName: string; balance: number };

export function InvoicesPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { user } = useAuth();
  const { hasIpd, hasRadiology, hasPharmacy, hasDermatology, hasDental } = useModuleAccess();
  const isHq = !user?.homeBranchId;
  const [branches, setBranches] = useState<Branch[]>([]);
  const [exporting, setExporting] = useState(false);
  const [collectTarget, setCollectTarget] = useState<CollectTarget | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [paying, setPaying] = useState(false);
  const [issuingDermUid, setIssuingDermUid] = useState<string | null>(null);

  const availableTabs: { id: BillingSource; label: string }[] = [
    { id: 'lab', label: t('Laboratory Invoices') },
    ...(hasIpd ? [{ id: 'ipd' as const, label: t('Inpatient (IPD) Bills') }] : []),
    ...(hasRadiology ? [{ id: 'radiology' as const, label: t('Radiology Bills') }] : []),
    ...(hasPharmacy ? [{ id: 'pharmacy' as const, label: t('Pharmacy Bills & Credit') }] : []),
    ...(hasDermatology ? [{ id: 'dermatology' as const, label: t('Dermatology & Laser Bills') }] : []),
    ...(hasDental ? [{ id: 'dental' as const, label: t('Dental & Oral Surgery Bills') }] : []),
  ];

  const { params, set } = useListParams(PARAMS);
  const source: BillingSource = availableTabs.some((tb) => tb.id === params.source)
    ? (params.source as BillingSource)
    : 'lab';
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches);
  }, [isHq]);

  const { data, loading, error, refetch } = useQuery(
    () =>
      source === 'lab'
        ? invoicesApi.list({
            status: (params.status as InvoiceStatus) || undefined,
            unpaidOnly: params.unpaidOnly || undefined,
            branchId: params.branchId ? Number(params.branchId) : undefined,
            query: params.q || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.status, params.unpaidOnly, params.branchId, params.q, params.page],
    { cacheKey: `invoices:${source}:${params.q}:${params.status}:${params.unpaidOnly}:${params.branchId}:${params.page}` },
  );

  const {
    data: ipdPage,
    loading: ipdLoading,
    error: ipdError,
    refetch: refetchIpd,
  } = useQuery(
    () =>
      source === 'ipd'
        ? ipdApi.admissions.list({
            search: params.q || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.q, params.page],
  );

  const {
    data: radPage,
    loading: radLoading,
    error: radError,
    refetch: refetchRad,
  } = useQuery(
    () =>
      source === 'radiology'
        ? radiologyApi.orders.list({
            search: params.q || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.q, params.page],
  );

  const {
    data: pharmPage,
    loading: pharmLoading,
    error: pharmError,
    refetch: refetchPharm,
  } = useQuery(
    () =>
      source === 'pharmacy'
        ? pharmacyApi.dispense.listSales({
            search: params.q || undefined,
            unpaidOnly: params.unpaidOnly || undefined,
            page: params.page - 1,
            size: PAGE_SIZE,
          })
        : Promise.resolve(null),
    [source, params.q, params.unpaidOnly, params.page],
  );

  const {
    data: dermData,
    loading: dermLoading,
    error: dermError,
    refetch: refetchDerm,
  } = useQuery(
    async () => {
      if (source !== 'dermatology') return null;
      const [visitsPage, sessionsPage] = await Promise.all([
        dermatologyApi.visits.list({ search: params.q || undefined, size: 50 }),
        dermatologyApi.sessions.list({ search: params.q || undefined, size: 50 }),
      ]);
      const rows: DermBillRow[] = [
        ...visitsPage.content.map((v) => ({
          uid: `visit-${v.id}`,
          kind: 'DERM_VISIT' as const,
          id: v.id,
          ref: v.visitNumber,
          patientId: v.patientId,
          patientName: v.patientName,
          patientMrn: v.patientMrn,
          categoryLabel: 'Consultation',
          description: v.chiefComplaint || v.visitType.replace(/_/g, ' '),
          date: v.visitDate,
          netAmount: v.consultationFee,
          paidAmount: v.paidAmount,
          dueAmount: v.status === 'CANCELLED' ? 0 : Math.max(0, v.consultationFee - v.paidAmount),
          paymentStatus: v.paymentStatus,
          status: v.status,
          invoiceId: v.invoiceId,
          invoiceNumber: v.invoiceNumber,
        })),
        ...sessionsPage.content.map((s) => {
          const net = Math.max(0, s.feeAmount - s.discountAmount);
          return {
            uid: `session-${s.id}`,
            kind: 'DERM_SESSION' as const,
            id: s.id,
            ref: s.sessionNumber,
            patientId: s.patientId,
            patientName: s.patientName,
            patientMrn: s.patientMrn,
            categoryLabel: s.category,
            description: s.procedureName,
            date: s.scheduledDate,
            netAmount: net,
            paidAmount: s.paidAmount,
            dueAmount: s.status === 'CANCELLED' ? 0 : Math.max(0, net - s.paidAmount),
            paymentStatus: s.paymentStatus,
            status: s.status,
            invoiceId: s.invoiceId,
            invoiceNumber: s.invoiceNumber,
          };
        }),
      ];
      rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
      return rows;
    },
    [source, params.q],
  );

  const {
    data: dentalData,
    loading: dentalLoading,
    error: dentalError,
    refetch: refetchDental,
  } = useQuery(
    async () => {
      if (source !== 'dental') return null;
      const [visitsPage, treatmentsPage] = await Promise.all([
        dentalApi.visits.list({ search: params.q || undefined, size: 50 }),
        dentalApi.treatments.list({ search: params.q || undefined, size: 50 }),
      ]);
      const rows: DermBillRow[] = [
        ...visitsPage.content.map((v) => ({
          uid: `dental-visit-${v.id}`,
          kind: 'DENTAL_VISIT' as const,
          id: v.id,
          ref: v.visitNumber,
          patientId: v.patientId,
          patientName: v.patientName,
          patientMrn: v.patientMrn,
          categoryLabel: 'Consultation',
          description: v.chiefComplaint || v.visitType.replace(/_/g, ' '),
          date: v.visitDate,
          netAmount: v.consultationFee,
          paidAmount: v.paidAmount,
          dueAmount: v.status === 'CANCELLED' ? 0 : Math.max(0, v.consultationFee - v.paidAmount),
          paymentStatus: v.paymentStatus,
          status: v.status,
          invoiceId: v.invoiceId,
          invoiceNumber: v.invoiceNumber,
        })),
        ...treatmentsPage.content.map((s) => {
          const net = Math.max(0, s.feeAmount - s.discountAmount);
          return {
            uid: `dental-tx-${s.id}`,
            kind: 'DENTAL_TREATMENT' as const,
            id: s.id,
            ref: s.sessionNumber,
            patientId: s.patientId,
            patientName: s.patientName,
            patientMrn: s.patientMrn,
            categoryLabel: s.category,
            description: s.procedureName,
            date: s.scheduledDate,
            netAmount: net,
            paidAmount: s.paidAmount,
            dueAmount: s.status === 'CANCELLED' ? 0 : Math.max(0, net - s.paidAmount),
            paymentStatus: s.paymentStatus,
            status: s.status,
            invoiceId: s.invoiceId,
            invoiceNumber: s.invoiceNumber,
          };
        }),
      ];
      rows.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
      return rows;
    },
    [source, params.q],
  );

  const openCollect = (target: CollectTarget) => {
    setCollectTarget(target);
    setPayAmount(String(target.balance));
    setPayMethod('CASH');
  };

  const handleCollectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      toast.error(t('Enter a valid amount'));
      return;
    }
    setPaying(true);
    try {
      if (collectTarget.kind === 'RADIOLOGY') {
        await radiologyApi.orders.recordPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchRad();
      } else if (collectTarget.kind === 'PHARMACY') {
        await pharmacyApi.dispense.collectPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchPharm();
      } else if (collectTarget.kind === 'DERM_VISIT') {
        await dermatologyApi.visits.collectFee(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchDerm();
      } else if (collectTarget.kind === 'DERM_SESSION') {
        await dermatologyApi.sessions.collectPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchDerm();
      } else if (collectTarget.kind === 'DENTAL_VISIT') {
        await dentalApi.visits.collectFee(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchDental();
      } else {
        await dentalApi.treatments.collectPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchDental();
      }
      toast.success(t('Payment recorded'));
      setCollectTarget(null);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Payment failed'));
    } finally {
      setPaying(false);
    }
  };

  const exportAll = async (format: 'csv' | 'xls' | 'xml') => {
    setExporting(true);
    try {
      const rows = await invoicesApi.exportAll({
        status: (params.status as InvoiceStatus) || undefined,
        unpaidOnly: params.unpaidOnly || undefined,
        branchId: params.branchId ? Number(params.branchId) : undefined,
        query: params.q || undefined,
      });
      if (format === 'csv') {
        exportCsv(rows as unknown as Record<string, unknown>[], EXPORT_COLUMNS as { key: string; header: string }[], 'invoices.csv');
      } else if (format === 'xls') {
        exportExcel(rows as unknown as Record<string, unknown>[], EXPORT_COLUMNS as { key: string; header: string }[], 'Invoices', 'invoices.xls');
      } else {
        exportXml(
          rows as unknown as Record<string, unknown>[],
          EXPORT_COLUMNS as { key: string; header: string }[],
          'Invoices',
          'Invoice',
          'invoices.xml',
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Export failed'));
    } finally {
      setExporting(false);
    }
  };

  const columns: Column<InvoiceListItem>[] = [
    { key: 'no', header: t('Invoice'), cell: (i) => <span className="font-mono text-xs">{i.invoiceNumber ?? t('Draft')}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (i) => (
        <span>
          <span className="font-medium">{i.patientName}</span>
          <span className="ml-2 font-mono text-xs text-muted">{i.patientMrn}</span>
        </span>
      ),
    },
    {
      key: 'date',
      header: t('Date'),
      cell: (i) => (
        <span className="flex flex-col">
          <span>{formatDate(i.createdAt)}</span>
          {adToBs(i.createdAt) && (
            <span className="font-mono text-xs text-muted">
              {adToBs(i.createdAt)!.formatted} BS
            </span>
          )}
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: 'total',
      header: t('Total'),
      cell: (i) => (
        <span className="flex flex-col items-end">
          <span>{formatMoney(i.totalAmount)}</span>
          {i.b2bDiscountAmount != null && i.b2bDiscountAmount > 0 && (
            <span className="text-[11px] text-amber-700">
              −{formatMoney(i.b2bDiscountAmount)} {t('B2B disc')}
            </span>
          )}
        </span>
      ),
      className: 'text-right',
    },
    {
      key: 'balance',
      header: t('Balance'),
      cell: (i) => (
        <span className="flex flex-col items-end">
          <span>{formatMoney(i.balance)}</span>
          {i.billToClientName && (
            <span className="max-w-[140px] truncate text-[11px] text-muted" title={i.billToClientName}>
              B2B · {i.billToClientName}
            </span>
          )}
        </span>
      ),
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Status'),
      cell: (i) => (
        <span className="flex items-center gap-1.5">
          <Badge tone={INVOICE_STATUS_TONE[i.status]}>{i.status}</Badge>
          {i.status === 'ISSUED' && <Badge tone={PAYMENT_STATUS_TONE[i.paymentStatus]}>{i.paymentStatus}</Badge>}
        </span>
      ),
    },
  ];

  const ipdRows = (ipdPage?.content ?? []).filter((a) => {
    if (!params.unpaidOnly) return true;
    return computeIpdBalance(a).due > 0;
  });

  const ipdColumns: Column<IpdAdmission>[] = [
    {
      key: 'no',
      header: t('IPD / Bill #'),
      cell: (a) => (
        <span className="flex flex-col">
          <span className="font-mono text-xs font-semibold text-foreground">{a.finalBillNumber || a.admissionNumber}</span>
          {a.finalBillNumber && <span className="font-mono text-[11px] text-muted">{a.admissionNumber}</span>}
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (a) => (
        <span>
          {a.patientId ? (
            <Link
              to={`/app/patients/${a.patientId}`}
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-primary hover:underline"
            >
              {a.patientName}
            </Link>
          ) : (
            <span className="font-medium">{a.patientName}</span>
          )}
          {a.patientMrn && <span className="ml-2 font-mono text-xs text-muted">{a.patientMrn}</span>}
        </span>
      ),
    },
    {
      key: 'ward',
      header: t('Ward & Bed'),
      cell: (a) => (
        <span className="text-xs text-muted">
          {a.wardName} · <strong className="text-foreground">{a.bedNumber}</strong>
        </span>
      ),
      hideOnMobile: true,
    },
    {
      key: 'net',
      header: t('Net Billable'),
      cell: (a) => formatMoney(computeIpdBalance(a).netBillable),
      className: 'text-right',
    },
    {
      key: 'paid',
      header: t('Paid / Deposits'),
      cell: (a) => <span className="text-emerald-600 dark:text-emerald-400">{formatMoney(computeIpdBalance(a).paid)}</span>,
      className: 'text-right',
      hideOnMobile: true,
    },
    {
      key: 'due',
      header: t('Balance Due'),
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        return (
          <span className={due > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-muted'}>
            {formatMoney(due)}
          </span>
        );
      },
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Status'),
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        const settled = a.billingStatus === 'SETTLED' || due === 0;
        return (
          <span className="flex items-center gap-1.5">
            <Badge tone={settled ? 'success' : 'warning'}>{settled ? t('SETTLED') : t('DUE')}</Badge>
            <Badge tone={a.status === 'ADMITTED' ? 'info' : 'neutral'}>{a.status}</Badge>
          </span>
        );
      },
    },
    {
      key: 'action',
      header: '',
      cell: (a) => {
        const { due } = computeIpdBalance(a);
        return (
          <Button
            size="sm"
            variant={due > 0 ? 'primary' : 'secondary'}
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`);
            }}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            {due > 0 ? t('Pay Bill') : t('View Folio')}
          </Button>
        );
      },
      className: 'text-right',
    },
  ];

  const radRows = (radPage?.content ?? []).filter((o) => {
    if (!params.unpaidOnly) return true;
    return computeRadBalance(o).due > 0;
  });

  const radColumns: Column<RadiologyOrder>[] = [
    { key: 'no', header: t('Radiology Order #'), cell: (o) => <span className="font-mono text-xs font-semibold">{o.orderNumber}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (o) => (
        <span>
          {o.patientId ? (
            <Link to={`/app/patients/${o.patientId}`} className="font-medium text-primary hover:underline">
              {o.patientName}
            </Link>
          ) : (
            <span className="font-medium">{o.patientName}</span>
          )}
          {o.patientMrn && <span className="ml-2 font-mono text-xs text-muted">{o.patientMrn}</span>}
        </span>
      ),
    },
    {
      key: 'scan',
      header: t('Procedures'),
      cell: (o) => <span className="text-xs text-muted">{o.items.map((i) => i.procedureName).join(', ')}</span>,
      hideOnMobile: true,
    },
    { key: 'total', header: t('Total'), cell: (o) => formatMoney(o.totalAmount), className: 'text-right' },
    {
      key: 'due',
      header: t('Balance Due'),
      cell: (o) => {
        const { due } = computeRadBalance(o);
        return (
          <span className={due > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-muted'}>
            {o.paymentStatus === 'BILLED_TO_IPD' ? t('In IPD Folio') : formatMoney(due)}
          </span>
        );
      },
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Payment'),
      cell: (o) => (
        <Badge tone={o.paymentStatus === 'PAID' || o.paymentStatus === 'BILLED_TO_IPD' ? 'success' : 'warning'}>
          {(o.paymentStatus || 'UNPAID').replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: '',
      cell: (o) => {
        const { due } = computeRadBalance(o);
        if (o.paymentStatus === 'BILLED_TO_IPD' && o.ipdAdmissionId) {
          return (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/app/ipd/patient/${o.ipdAdmissionId}?tab=FOLIO`)}>
              {t('IPD Folio')}
            </Button>
          );
        }
        return due > 0 ? (
          <Button
            size="sm"
            onClick={() => openCollect({ kind: 'RADIOLOGY', id: o.id, ref: o.orderNumber, patientName: o.patientName, balance: due })}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            {t('Collect')}
          </Button>
        ) : null;
      },
      className: 'text-right',
    },
  ];

  const pharmColumns: Column<SaleReceipt>[] = [
    { key: 'no', header: t('Pharmacy Bill #'), cell: (s) => <span className="font-mono text-xs font-semibold">{s.invoiceNumber}</span> },
    {
      key: 'patient',
      header: t('Customer / Patient'),
      cell: (s) =>
        s.patientId ? (
          <Link to={`/app/patients/${s.patientId}`} className="font-medium text-primary hover:underline">
            {s.customerName}
          </Link>
        ) : (
          <span className="font-medium">{s.customerName}</span>
        ),
    },
    { key: 'date', header: t('Date'), cell: (s) => formatDate(s.createdAt), hideOnMobile: true },
    { key: 'total', header: t('Net Total'), cell: (s) => formatMoney(s.netTotal), className: 'text-right' },
    { key: 'paid', header: t('Paid'), cell: (s) => formatMoney(s.paidAmount), className: 'text-right', hideOnMobile: true },
    {
      key: 'due',
      header: t('Due'),
      cell: (s) => {
        const { due } = computePharmBalance(s);
        return (
          <span className={due > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-muted'}>
            {s.status === 'BILLED_TO_IPD' ? t('In IPD Folio') : formatMoney(due)}
          </span>
        );
      },
      className: 'text-right',
    },
    {
      key: 'action',
      header: '',
      cell: (s) => {
        const { due } = computePharmBalance(s);
        if (s.status === 'BILLED_TO_IPD' && s.ipdAdmissionId) {
          return (
            <Button size="sm" variant="secondary" onClick={() => navigate(`/app/ipd/patient/${s.ipdAdmissionId}?tab=FOLIO`)}>
              {t('IPD Folio')}
            </Button>
          );
        }
        return due > 0 ? (
          <Button
            size="sm"
            onClick={() => openCollect({ kind: 'PHARMACY', id: s.id, ref: s.invoiceNumber, patientName: s.customerName, balance: due })}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            {t('Collect')}
          </Button>
        ) : null;
      },
      className: 'text-right',
    },
  ];

  const handleIssueDermInvoice = async (r: DermBillRow) => {
    setIssuingDermUid(r.uid);
    try {
      const updated =
        r.kind === 'DERM_VISIT'
          ? await dermatologyApi.visits.issueInvoice(r.id)
          : r.kind === 'DERM_SESSION'
            ? await dermatologyApi.sessions.issueInvoice(r.id)
            : r.kind === 'DENTAL_VISIT'
              ? await dentalApi.visits.issueInvoice(r.id)
              : await dentalApi.treatments.issueInvoice(r.id);
      toast.success(t('Issued IRD Tax Invoice {num}', { num: updated.invoiceNumber ?? '' }));
      if (r.kind === 'DENTAL_VISIT' || r.kind === 'DENTAL_TREATMENT') {
        await refetchDental();
      } else {
        await refetchDerm();
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to issue IRD invoice'));
    } finally {
      setIssuingDermUid(null);
    }
  };

  const dermRows = (dermData ?? []).filter((r) => (!params.unpaidOnly ? true : r.dueAmount > 0));
  const dentalRows = (dentalData ?? []).filter((r) => (!params.unpaidOnly ? true : r.dueAmount > 0));

  const dermColumns: Column<DermBillRow>[] = [
    { key: 'ref', header: t('Ref #'), cell: (r) => <span className="font-mono text-xs font-semibold">{r.ref}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (r) => (
        <span>
          {r.patientId ? (
            <Link to={`/app/patients/${r.patientId}`} className="font-medium text-primary hover:underline">
              {r.patientName}
            </Link>
          ) : (
            <span className="font-medium">{r.patientName}</span>
          )}
          {r.patientMrn && <span className="ml-2 font-mono text-xs text-muted">{r.patientMrn}</span>}
        </span>
      ),
    },
    {
      key: 'service',
      header: t('Service / Procedure'),
      cell: (r) => (
        <div>
          <span className="text-xs font-medium text-foreground">{r.description}</span>
          <span className="ml-2 text-[11px] text-muted">({r.categoryLabel})</span>
        </div>
      ),
      hideOnMobile: true,
    },
    { key: 'date', header: t('Date'), cell: (r) => r.date, hideOnMobile: true },
    { key: 'total', header: t('Net Fee'), cell: (r) => formatMoney(r.netAmount), className: 'text-right' },
    { key: 'paid', header: t('Paid'), cell: (r) => formatMoney(r.paidAmount), className: 'text-right', hideOnMobile: true },
    {
      key: 'due',
      header: t('Due'),
      cell: (r) => (
        <span className={r.dueAmount > 0 ? 'font-semibold text-rose-600 dark:text-rose-400' : 'text-muted'}>
          {formatMoney(r.dueAmount)}
        </span>
      ),
      className: 'text-right',
    },
    {
      key: 'status',
      header: t('Payment'),
      cell: (r) => (
        <Badge tone={r.paymentStatus === 'PAID' ? 'success' : r.paymentStatus === 'PARTIAL' ? 'warning' : 'danger'}>
          {r.paymentStatus}
        </Badge>
      ),
    },
    {
      key: 'ird',
      header: t('IRD Tax Bill'),
      cell: (r) =>
        r.invoiceId ? (
          <Link
            to={`/app/invoices/${r.invoiceId}`}
            className="inline-flex items-center gap-1 font-mono text-xs font-semibold text-primary hover:underline"
          >
            <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
            {r.invoiceNumber}
          </Link>
        ) : (
          <span className="text-xs text-muted">{t('Not issued')}</span>
        ),
    },
    {
      key: 'action',
      header: '',
      cell: (r) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          {!r.invoiceId && r.status !== 'CANCELLED' && (
            <Button
              size="sm"
              variant="secondary"
              disabled={!r.patientId || r.netAmount <= 0}
              loading={issuingDermUid === r.uid}
              title={!r.patientId ? t('Link patient MRN first') : r.netAmount <= 0 ? t('Zero-amount bill') : t('Issue IRD Tax Invoice')}
              onClick={() => handleIssueDermInvoice(r)}
            >
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden />
              {t('Issue IRD Bill')}
            </Button>
          )}
          {r.dueAmount > 0 && (
            <Button
              size="sm"
              onClick={() =>
                openCollect({ kind: r.kind, id: r.id, ref: r.ref, patientName: r.patientName, balance: r.dueAmount })
              }
            >
              <CreditCard className="h-3.5 w-3.5" aria-hidden />
              {t('Collect')}
            </Button>
          )}
        </div>
      ),
      className: 'text-right',
    },
  ];

  return (
    <>
      <SectionWorkspaceHeader
        section="finance"
        active="invoices"
        title={t('Invoices')}
        description={
          availableTabs.length > 1
            ? t('Centralized billing across enabled departments.')
            : t('Laboratory & diagnostic patient invoices, B2B credit billing, and payment collections.')
        }
        actions={
          source === 'lab' ? (
            <div className="flex items-center gap-2">
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('csv')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export CSV')}
              </Button>
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('xls')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export Excel')}
              </Button>
              <Button variant="secondary" loading={exporting} onClick={() => exportAll('xml')}>
                <Download className="h-4 w-4" aria-hidden />
                {t('Export XML')}
              </Button>
            </div>
          ) : undefined
        }
      />

      {availableTabs.length > 1 && (
        <Tabs
          tabs={availableTabs}
          value={source}
          onChange={(next) => set({ source: next, page: 1 })}
          className="mb-4"
        />
      )}

      <Card>
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center">
          <div className="sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                source === 'lab'
                  ? t('Search invoice no., patient or MRN')
                  : t('Search IPD #, patient or MRN')
              }
            />
          </div>
          {source === 'lab' && (
            <div className="sm:w-44">
              <Select
                options={[
                  { value: '', label: t('All statuses') },
                  { value: 'DRAFT', label: t('Draft') },
                  { value: 'ISSUED', label: t('Issued') },
                  { value: 'CANCELLED', label: t('Cancelled') },
                ]}
                value={params.status}
                onChange={(e) => set({ status: e.target.value })}
              />
            </div>
          )}
          {source === 'lab' && isHq && (
            <div className="sm:w-56">
              <Select
                options={[{ value: '', label: t('All branches') }, ...branches.map((b) => ({ value: String(b.id), label: b.name }))]}
                value={params.branchId}
                onChange={(e) => set({ branchId: e.target.value })}
              />
            </div>
          )}
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              checked={params.unpaidOnly}
              onChange={(e) => set({ unpaidOnly: e.target.checked })}
              className="h-4 w-4 rounded border-input"
            />
            {t('Outstanding only')}
          </label>
        </div>

        <ActiveFilterBar
          chips={[
            ...(params.q
              ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
              : []),
            ...(source === 'lab' && params.status
              ? [{ key: 'status', label: t('Status'), value: t(params.status === 'DRAFT' ? 'Draft' : params.status === 'ISSUED' ? 'Issued' : 'Cancelled'), onRemove: () => set({ status: '' }) }]
              : []),
            ...(source === 'lab' && params.branchId
              ? [{
                  key: 'branchId',
                  label: t('Branch'),
                  value: branches.find((b) => String(b.id) === params.branchId)?.name ?? `#${params.branchId}`,
                  onRemove: () => set({ branchId: '' }),
                }]
              : []),
            ...(params.unpaidOnly
              ? [{ key: 'unpaid', label: t('Balance'), value: t('Outstanding only'), onRemove: () => set({ unpaidOnly: false }) }]
              : []),
          ] as ActiveFilterChip[]}
          onClearAll={() => {
            setSearch('');
            set({ q: '', status: '', branchId: '', unpaidOnly: false });
          }}
        />

        {source === 'lab' ? (
          loading && !data ? (
            <TableSkeleton columns={columns.length} />
          ) : error ? (
            <ErrorState message={error} onRetry={refetch} />
          ) : data && data.content.length === 0 ? (
            <EmptyState title={t('No invoices')} message={t('Raise an invoice from a confirmed lab order.')} />
          ) : (
            data && (
              <>
                <DataTable
                  columns={columns}
                  rows={data.content}
                  rowKey={(i) => i.id}
                  rowHref={(i) => `/app/invoices/${i.id}`}
                  onRowClick={(i) => navigate(`/app/invoices/${i.id}`)}
                />
                <Pagination
                  page={data.page}
                  totalPages={data.totalPages}
                  totalElements={data.totalElements}
                  onPageChange={(p) => set({ page: p + 1 })}
                />
              </>
            )
          )
        ) : source === 'ipd' ? (
          ipdLoading && !ipdPage ? (
            <TableSkeleton columns={ipdColumns.length} />
          ) : ipdError ? (
            <ErrorState message={ipdError} onRetry={refetchIpd} />
          ) : ipdRows.length === 0 ? (
            <EmptyState
              title={t('No IPD bills found')}
              message={params.unpaidOnly ? t('All inpatient bills are settled.') : t('Admit a patient in IPD to generate an inpatient bill.')}
            />
          ) : (
            ipdPage && (
              <>
                <DataTable
                  columns={ipdColumns}
                  rows={ipdRows}
                  rowKey={(a) => a.id}
                  rowHref={(a) => `/app/ipd/patient/${a.id}?tab=FOLIO`}
                  onRowClick={(a) => navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`)}
                />
                <Pagination
                  page={ipdPage.page}
                  totalPages={ipdPage.totalPages}
                  totalElements={ipdPage.totalElements}
                  onPageChange={(p) => set({ page: p + 1 })}
                />
              </>
            )
          )
        ) : source === 'radiology' ? (
          radLoading && !radPage ? (
            <TableSkeleton columns={radColumns.length} />
          ) : radError ? (
            <ErrorState message={radError} onRetry={refetchRad} />
          ) : radRows.length === 0 ? (
            <EmptyState
              title={t('No radiology bills found')}
              message={params.unpaidOnly ? t('All radiology orders are paid.') : t('Orders created in Radiology appear here.')}
            />
          ) : (
            radPage && (
              <>
                <DataTable columns={radColumns} rows={radRows} rowKey={(o) => o.id} />
                <Pagination
                  page={radPage.page}
                  totalPages={radPage.totalPages}
                  totalElements={radPage.totalElements}
                  onPageChange={(p) => set({ page: p + 1 })}
                />
              </>
            )
          )
        ) : source === 'pharmacy' ? (
          pharmLoading && !pharmPage ? (
            <TableSkeleton columns={pharmColumns.length} />
          ) : pharmError ? (
            <ErrorState message={pharmError} onRetry={refetchPharm} />
          ) : !pharmPage || pharmPage.content.length === 0 ? (
            <EmptyState
              title={t('No pharmacy bills found')}
              message={params.unpaidOnly ? t('No unpaid pharmacy credit bills.') : t('Counter POS bills appear here.')}
            />
          ) : (
            <>
              <DataTable columns={pharmColumns} rows={pharmPage.content} rowKey={(s) => s.id} />
              <Pagination
                page={pharmPage.page}
                totalPages={pharmPage.totalPages}
                totalElements={pharmPage.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        ) : source === 'dermatology' ? (
          dermLoading && !dermData ? (
            <TableSkeleton columns={dermColumns.length} />
          ) : dermError ? (
            <ErrorState message={dermError} onRetry={refetchDerm} />
          ) : dermRows.length === 0 ? (
            <EmptyState
              title={t('No dermatology bills found')}
              message={params.unpaidOnly ? t('All dermatology consultations and laser sessions are paid.') : t('Dermatology consultations and laser procedure bills appear here.')}
            />
          ) : (
            <DataTable columns={dermColumns} rows={dermRows} rowKey={(r) => r.uid} />
          )
        ) : dentalLoading && !dentalData ? (
          <TableSkeleton columns={dermColumns.length} />
        ) : dentalError ? (
          <ErrorState message={dentalError} onRetry={refetchDental} />
        ) : dentalRows.length === 0 ? (
          <EmptyState
            title={t('No dental bills found')}
            message={params.unpaidOnly ? t('All dental consultations and treatments are paid.') : t('Dental consultations, ortho, and implant bills appear here.')}
          />
        ) : (
          <DataTable columns={dermColumns} rows={dentalRows} rowKey={(r) => r.uid} />
        )}
      </Card>

      {collectTarget && (
        <Modal
          open={true}
          onClose={() => setCollectTarget(null)}
          title={`${t('Collect Payment')} · ${collectTarget.ref}`}
          size="md"
        >
          <form onSubmit={handleCollectSubmit} className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-surface-muted p-3 space-y-1">
              <div className="text-muted-foreground">
                {t('Patient')}: <strong className="text-foreground">{collectTarget.patientName}</strong>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-muted-foreground">{t('Balance Due')}</span>
                <strong className="font-mono text-sm text-rose-600 dark:text-rose-400">
                  {formatMoney(collectTarget.balance)}
                </strong>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-foreground mb-1">{t('Amount Collecting')}</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full h-9 px-3 rounded-lg border border-input bg-surface text-foreground font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-semibold text-foreground mb-1">{t('Payment Method')}</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-input bg-surface text-foreground"
                >
                  <option value="CASH">{t('Cash')}</option>
                  <option value="CARD">{t('Card / POS')}</option>
                  <option value="QR_FONEPAY">{t('Fonepay QR / Digital')}</option>
                  <option value="BANK_TRANSFER">{t('Bank Transfer')}</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setCollectTarget(null)}>
                {t('Cancel')}
              </Button>
              <Button type="submit" loading={paying}>
                {t('Confirm Payment')}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
