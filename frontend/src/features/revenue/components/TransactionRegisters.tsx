import { useEffect, useState } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { Tabs } from '@/components/ui/Tabs';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState } from '@/components/ui/PageState';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { useQuery } from '@/hooks/useQuery';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { formatAmount } from '@/lib/money';
import { exportCsv, exportExcel } from '@/lib/exportData';
import type { PaymentMethod } from '@/features/billing/types';
import { getLocale, LOCALE_TAG, useT } from '@/i18n';
import { revenueApi, type RevenueWindow } from '../api';
import {
  PAYMENT_METHOD_LABEL,
  type OutstandingRow,
  type OutstandingScope,
  type PaymentRow,
  type RefundRow,
  type RevenueSummary,
} from '../types';

const PAGE_SIZE = 25;
const EXPORT_BATCH_SIZE = 200;
const EXPORT_MAX_ROWS = 2000;
const METHODS: PaymentMethod[] = ['CASH', 'CARD', 'BANK_TRANSFER', 'DIGITAL_WALLET', 'CHEQUE', 'CREDIT'];

export type AgingFilterKey = 'ALL' | '0_30' | '31_60' | '61_90' | '91_PLUS';

const AGING_BOUNDS: Record<AgingFilterKey, { label: string; minDays?: number; maxDays?: number | null }> = {
  ALL: { label: 'All ages' },
  '0_30': { label: '0–30d', minDays: 0, maxDays: 30 },
  '31_60': { label: '31–60d', minDays: 31, maxDays: 60 },
  '61_90': { label: '61–90d', minDays: 61, maxDays: 90 },
  '91_PLUS': { label: '90+d', minDays: 91, maxDays: null },
};

const PAYMENT_SORT_OPTIONS = [
  { value: 'receivedAt:desc', label: 'Newest first' },
  { value: 'receivedAt:asc', label: 'Oldest first' },
  { value: 'amount:desc', label: 'Amount: high → low' },
  { value: 'amount:asc', label: 'Amount: low → high' },
  { value: 'receivedBy:asc', label: 'Cashier A → Z' },
];

const REFUND_SORT_OPTIONS = [
  { value: 'decidedAt:desc', label: 'Newest first' },
  { value: 'decidedAt:asc', label: 'Oldest first' },
  { value: 'amount:desc', label: 'Amount: high → low' },
  { value: 'amount:asc', label: 'Amount: low → high' },
];

const OUTSTANDING_SORT_OPTIONS = [
  { value: 'balance:desc', label: 'Largest due first' },
  { value: 'issuedAt:asc', label: 'Oldest unpaid first' },
  { value: 'issuedAt:desc', label: 'Newest unpaid first' },
  { value: 'total:desc', label: 'Invoice total: high → low' },
  { value: 'patient:asc', label: 'Patient A → Z' },
];

function parseSort(encoded: string): { sort: string; dir: 'asc' | 'desc' } {
  const [sort = 'receivedAt', dir = 'desc'] = encoded.split(':');
  return { sort, dir: dir === 'asc' ? 'asc' : 'desc' };
}

function dt(iso: string | null): string {
  return iso ? new Date(iso).toLocaleString(LOCALE_TAG[getLocale()], { dateStyle: 'medium', timeStyle: 'short' }) : '—';
}

function d(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString(LOCALE_TAG[getLocale()], { dateStyle: 'medium' }) : '—';
}

type RegisterTab = 'payments' | 'refunds' | 'outstanding';

/**
 * The transaction-level detail behind the figures: every receipt, every approved refund and every
 * open balance. Lazily queries ONLY the active tab, supports server-side sorting, receivables
 * aging filters, and full-period CSV/Excel exports.
 */
export function TransactionRegisters({
  window,
  windowLabel,
  summary,
  agingJump,
}: {
  window: RevenueWindow;
  windowLabel: string;
  summary?: RevenueSummary;
  /** Bumped when the user clicks an aging bucket card above to jump straight into Outstanding. */
  agingJump?: { key: AgingFilterKey; seq: number } | null;
}) {
  const t = useT();
  const toast = useToast();
  const [tab, setTab] = useState<RegisterTab>('payments');
  const [page, setPage] = useState(0);
  const [method, setMethod] = useState<PaymentMethod | ''>('');
  const [cashier, setCashier] = useState('');
  const [search, setSearch] = useState('');
  const [scope, setScope] = useState<OutstandingScope>('PERIOD');
  const [agingKey, setAgingKey] = useState<AgingFilterKey>('ALL');
  const [paymentSort, setPaymentSort] = useState('receivedAt:desc');
  const [refundSort, setRefundSort] = useState('decidedAt:desc');
  const [outstandingSort, setOutstandingSort] = useState('balance:desc');
  const [exporting, setExporting] = useState(false);
  const debouncedCashier = useDebouncedValue(cashier, 300);
  const debouncedSearch = useDebouncedValue(search, 300);

  useEffect(() => {
    if (!agingJump) return;
    setTab('outstanding');
    setScope('ALL');
    setAgingKey(agingJump.key);
    setPage(0);
  }, [agingJump]);

  const key = JSON.stringify(window);
  const reset = <T,>(fn: (v: T) => void) => (v: T) => {
    fn(v);
    setPage(0);
  };

  const pSort = parseSort(paymentSort);
  const rSort = parseSort(refundSort);
  const oSort = parseSort(outstandingSort);
  const agingBounds = AGING_BOUNDS[agingKey];

  // Only fetch the currently active tab — eliminates 2 unnecessary API calls per filter/page change.
  const payments = useQuery(
    () =>
      tab === 'payments'
        ? revenueApi.payments(window, {
            page,
            size: PAGE_SIZE,
            method,
            receivedBy: debouncedCashier,
            search: debouncedSearch,
            sort: pSort.sort,
            dir: pSort.dir,
          })
        : Promise.resolve(null),
    [key, page, method, debouncedCashier, debouncedSearch, paymentSort, tab === 'payments'],
    {
      cacheKey:
        tab === 'payments'
          ? `revenue-payments:${key}:${page}:${method}:${debouncedCashier}:${debouncedSearch}:${paymentSort}`
          : undefined,
    },
  );
  const refunds = useQuery(
    () =>
      tab === 'refunds'
        ? revenueApi.refunds(window, {
            page,
            size: PAGE_SIZE,
            search: debouncedSearch,
            sort: rSort.sort,
            dir: rSort.dir,
          })
        : Promise.resolve(null),
    [key, page, debouncedSearch, refundSort, tab === 'refunds'],
    {
      cacheKey:
        tab === 'refunds' ? `revenue-refunds:${key}:${page}:${debouncedSearch}:${refundSort}` : undefined,
    },
  );
  const outstanding = useQuery(
    () =>
      tab === 'outstanding'
        ? revenueApi.outstanding(window, {
            page,
            size: PAGE_SIZE,
            scope,
            minDays: agingBounds.minDays,
            maxDays: agingBounds.maxDays,
            search: debouncedSearch,
            sort: oSort.sort,
            dir: oSort.dir,
          })
        : Promise.resolve(null),
    [key, page, scope, agingKey, debouncedSearch, outstandingSort, tab === 'outstanding'],
    {
      cacheKey:
        tab === 'outstanding'
          ? `revenue-outstanding:${key}:${page}:${scope}:${agingKey}:${debouncedSearch}:${outstandingSort}`
          : undefined,
    },
  );

  const paymentColumns: Column<PaymentRow>[] = [
    { key: 'receivedAt', header: t('Received'), cell: (r) => dt(r.receivedAt) },
    { key: 'receipt', header: t('Receipt'), cell: (r) => <span className="font-mono text-xs">#{r.id}</span> },
    { key: 'invoice', header: t('Invoice'), cell: (r) => <span className="font-mono text-xs">{r.invoiceNumber}</span> },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{r.patientName}</span>
          <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
        </span>
      ),
    },
    { key: 'method', header: t('Method'), cell: (r) => t(PAYMENT_METHOD_LABEL[r.method] ?? r.method), hideOnMobile: true },
    { key: 'reference', header: t('Reference'), cell: (r) => r.reference ?? <span className="text-muted">—</span>, hideOnMobile: true },
    { key: 'receivedBy', header: t('Received by'), cell: (r) => r.receivedBy, hideOnMobile: true },
    { key: 'amount', header: t('Amount'), cell: (r) => formatAmount(r.amount), className: 'text-right tabular-nums' },
    {
      key: 'status',
      header: t('Status'),
      cell: (r) =>
        r.refundedAmount > 0 ? (
          <Badge tone="warning">{t('Refunded {amount}', { amount: formatAmount(r.refundedAmount) })}</Badge>
        ) : (
          <Badge tone="success">{t('Settled')}</Badge>
        ),
    },
  ];

  const refundColumns: Column<RefundRow>[] = [
    { key: 'decidedAt', header: t('Approved'), cell: (r) => dt(r.decidedAt) },
    { key: 'invoice', header: t('Invoice'), cell: (r) => <span className="font-mono text-xs">{r.invoiceNumber}</span> },
    { key: 'patient', header: t('Patient'), cell: (r) => r.patientName },
    { key: 'reason', header: t('Reason'), cell: (r) => r.reason, hideOnMobile: true },
    { key: 'method', header: t('Original method'), cell: (r) => (r.paymentMethod ? t(PAYMENT_METHOD_LABEL[r.paymentMethod]) : '—'), hideOnMobile: true },
    { key: 'requestedBy', header: t('Requested by'), cell: (r) => r.requestedBy, hideOnMobile: true },
    { key: 'decidedBy', header: t('Approved by'), cell: (r) => r.decidedBy ?? '—', hideOnMobile: true },
    { key: 'amount', header: t('Amount'), cell: (r) => formatAmount(r.amount), className: 'text-right tabular-nums' },
  ];

  const outstandingColumns: Column<OutstandingRow>[] = [
    { key: 'invoice', header: t('Invoice'), cell: (r) => <span className="font-mono text-xs">{r.invoiceNumber}</span> },
    { key: 'issuedAt', header: t('Issued'), cell: (r) => d(r.issuedAt) },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (r) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{r.patientName}</span>
          <span className="font-mono text-xs text-muted">{r.patientMrn}</span>
        </span>
      ),
    },
    { key: 'payer', header: t('Payer'), cell: (r) => r.payerName ?? <span className="text-muted">{t('Self')}</span>, hideOnMobile: true },
    { key: 'total', header: t('Invoice total'), cell: (r) => formatAmount(r.totalAmount), className: 'text-right tabular-nums', hideOnMobile: true },
    { key: 'paid', header: t('Paid'), cell: (r) => formatAmount(r.netPaid), className: 'text-right tabular-nums', hideOnMobile: true },
    { key: 'balance', header: t('Balance'), cell: (r) => formatAmount(r.balance), className: 'text-right tabular-nums font-medium' },
    {
      key: 'status',
      header: t('Status'),
      cell: (r) => (
        <span className="flex flex-col gap-0.5">
          <Badge tone={r.paymentStatus === 'PARTIAL' ? 'warning' : 'neutral'}>
            {t(r.paymentStatus === 'PARTIAL' ? 'Part paid' : 'Unpaid')}
          </Badge>
          <span
            className={cn(
              'text-xs tabular-nums',
              r.daysOutstanding > 90
                ? 'font-semibold text-danger'
                : r.daysOutstanding > 60
                  ? 'font-medium text-warning'
                  : 'text-muted',
            )}
          >
            {t('{days}d', { days: r.daysOutstanding })}
          </span>
        </span>
      ),
    },
  ];

  const active =
    tab === 'payments' ? payments : tab === 'refunds' ? refunds : outstanding;

  const fetchAllForExport = async <T,>(
    loader: (p: number) => Promise<{ content: T[]; totalPages: number }>,
  ): Promise<T[]> => {
    const out: T[] = [];
    let p = 0;
    while (out.length < EXPORT_MAX_ROWS) {
      const res = await loader(p);
      out.push(...res.content);
      p += 1;
      if (p >= res.totalPages || res.content.length === 0) break;
    }
    return out.slice(0, EXPORT_MAX_ROWS);
  };

  const handleExport = async (format: 'csv' | 'excel') => {
    setExporting(true);
    try {
      if (tab === 'payments') {
        const rows = await fetchAllForExport((p) =>
          revenueApi.payments(window, {
            page: p,
            size: EXPORT_BATCH_SIZE,
            method,
            receivedBy: debouncedCashier,
            search: debouncedSearch,
            sort: pSort.sort,
            dir: pSort.dir,
          }),
        );
        const cols = [
          { key: 'id', header: t('Receipt') },
          { key: 'receivedAt', header: t('Received at') },
          { key: 'invoiceNumber', header: t('Invoice') },
          { key: 'patientMrn', header: t('Patient ID') },
          { key: 'patientName', header: t('Patient') },
          { key: 'method', header: t('Method') },
          { key: 'reference', header: t('Reference') },
          { key: 'receivedBy', header: t('Received by') },
          { key: 'amount', header: t('Amount') },
          { key: 'refundedAmount', header: t('Refunded') },
        ];
        if (format === 'excel') {
          exportExcel(rows as unknown as Record<string, unknown>[], cols, 'Payments', `revenue-payments-${windowLabel}.xls`);
        } else {
          exportCsv(rows as unknown as Record<string, unknown>[], cols, `revenue-payments-${windowLabel}.csv`);
        }
      } else if (tab === 'refunds') {
        const rows = await fetchAllForExport((p) =>
          revenueApi.refunds(window, {
            page: p,
            size: EXPORT_BATCH_SIZE,
            search: debouncedSearch,
            sort: rSort.sort,
            dir: rSort.dir,
          }),
        );
        const cols = [
          { key: 'decidedAt', header: t('Approved at') },
          { key: 'invoiceNumber', header: t('Invoice') },
          { key: 'patientName', header: t('Patient') },
          { key: 'amount', header: t('Amount') },
          { key: 'reason', header: t('Reason') },
          { key: 'requestedBy', header: t('Requested by') },
          { key: 'decidedBy', header: t('Approved by') },
        ];
        if (format === 'excel') {
          exportExcel(rows as unknown as Record<string, unknown>[], cols, 'Refunds', `revenue-refunds-${windowLabel}.xls`);
        } else {
          exportCsv(rows as unknown as Record<string, unknown>[], cols, `revenue-refunds-${windowLabel}.csv`);
        }
      } else {
        const rows = await fetchAllForExport((p) =>
          revenueApi.outstanding(window, {
            page: p,
            size: EXPORT_BATCH_SIZE,
            scope,
            minDays: agingBounds.minDays,
            maxDays: agingBounds.maxDays,
            search: debouncedSearch,
            sort: oSort.sort,
            dir: oSort.dir,
          }),
        );
        const cols = [
          { key: 'invoiceNumber', header: t('Invoice') },
          { key: 'issuedAt', header: t('Issued at') },
          { key: 'patientMrn', header: t('Patient ID') },
          { key: 'patientName', header: t('Patient') },
          { key: 'payerName', header: t('Payer') },
          { key: 'totalAmount', header: t('Invoice total') },
          { key: 'netPaid', header: t('Paid') },
          { key: 'balance', header: t('Balance') },
          { key: 'daysOutstanding', header: t('Days outstanding') },
        ];
        if (format === 'excel') {
          exportExcel(rows as unknown as Record<string, unknown>[], cols, 'Outstanding', `revenue-outstanding-${windowLabel}.xls`);
        } else {
          exportCsv(rows as unknown as Record<string, unknown>[], cols, `revenue-outstanding-${windowLabel}.csv`);
        }
      }
      toast.success(t('Exported full filtered register'));
    } catch {
      toast.error(t('Unable to export register'));
    } finally {
      setExporting(false);
    }
  };

  const paymentsCount = payments.data?.totalElements ?? summary?.collections.paymentCount;
  const refundsCount = refunds.data?.totalElements ?? summary?.refunds.count;
  const outstandingCount =
    outstanding.data?.totalElements ??
    (scope === 'ALL' ? summary?.outstanding.invoiceCount : summary?.billing.outstandingInvoiceCount);

  return (
    <Card id="revenue-registers" className="min-w-0 scroll-mt-20">
      <div className="flex flex-col gap-3 border-b border-border px-4 pt-3 sm:flex-row sm:items-end sm:justify-between">
        <Tabs
          className="border-b-0"
          value={tab}
          onChange={(tabId) => {
            setTab(tabId);
            setPage(0);
          }}
          tabs={[
            { id: 'payments', label: `${t('Payments')}${paymentsCount != null ? ` (${paymentsCount})` : ''}` },
            { id: 'refunds', label: `${t('Refunds')}${refundsCount != null ? ` (${refundsCount})` : ''}` },
            { id: 'outstanding', label: `${t('Outstanding')}${outstandingCount != null ? ` (${outstandingCount})` : ''}` },
          ]}
        />
        <div className="mb-3 flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            loading={exporting}
            onClick={() => void handleExport('csv')}
            disabled={!active.data || active.data.content.length === 0}
          >
            <Download className="h-3.5 w-3.5" aria-hidden />
            {t('Export CSV')}
          </Button>
          <Button
            variant="secondary"
            size="sm"
            loading={exporting}
            onClick={() => void handleExport('excel')}
            disabled={!active.data || active.data.content.length === 0}
          >
            <FileSpreadsheet className="h-3.5 w-3.5" aria-hidden />
            {t('Excel')}
          </Button>
        </div>
      </div>

      {tab === 'payments' && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5 sm:gap-3 sm:p-4">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder={t('Search patient, MRN, invoice #, ref…')}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label={t('Filter by payment method')}
              value={method}
              onChange={(e) => reset(setMethod)(e.target.value as PaymentMethod | '')}
              options={[
                { value: '', label: t('All payment methods') },
                ...METHODS.map((m) => ({ value: m, label: t(PAYMENT_METHOD_LABEL[m]) })),
              ]}
            />
          </div>
          <div className="w-full sm:w-48">
            <SearchInput
              value={cashier}
              onChange={(e) => reset(setCashier)(e.target.value)}
              placeholder={t('Cashier username…')}
            />
          </div>
          <div className="w-full sm:ml-auto sm:w-48">
            <Select
              aria-label={t('Sort payments')}
              value={paymentSort}
              onChange={(e) => reset(setPaymentSort)(e.target.value)}
              options={PAYMENT_SORT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            />
          </div>
        </div>
      )}

      {tab === 'refunds' && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-3.5 sm:p-4">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder={t('Search patient, MRN, invoice #, reason…')}
            />
          </div>
          <div className="w-full sm:w-48">
            <Select
              aria-label={t('Sort refunds')}
              value={refundSort}
              onChange={(e) => reset(setRefundSort)(e.target.value)}
              options={REFUND_SORT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            />
          </div>
        </div>
      )}

      {tab === 'outstanding' && (
        <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3.5 sm:gap-3 sm:p-4">
          <div className="w-full sm:w-64">
            <SearchInput
              value={search}
              onChange={(e) => reset(setSearch)(e.target.value)}
              placeholder={t('Search patient, MRN, invoice #, B2B client…')}
            />
          </div>
          <div className="w-full sm:w-56">
            <Select
              aria-label={t('Which unpaid invoices to list')}
              value={scope}
              onChange={(e) => reset(setScope)(e.target.value as OutstandingScope)}
              options={[
                { value: 'PERIOD', label: t('Issued in this period') },
                { value: 'ALL', label: t('Every unpaid invoice, all time') },
              ]}
            />
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(Object.keys(AGING_BOUNDS) as AgingFilterKey[]).map((k) => {
              const isSelected = agingKey === k;
              return (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setAgingKey(k);
                    if (k !== 'ALL') setScope('ALL');
                    setPage(0);
                  }}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    isSelected
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted hover:bg-surface-muted hover:text-foreground',
                  )}
                >
                  {t(AGING_BOUNDS[k].label)}
                </button>
              );
            })}
          </div>
          <div className="w-full sm:ml-auto sm:w-52">
            <Select
              aria-label={t('Sort unpaid invoices')}
              value={outstandingSort}
              onChange={(e) => reset(setOutstandingSort)(e.target.value)}
              options={OUTSTANDING_SORT_OPTIONS.map((o) => ({ value: o.value, label: t(o.label) }))}
            />
          </div>
        </div>
      )}

      {active.loading && !active.data ? (
        <TableSkeleton columns={6} />
      ) : active.error ? (
        <ErrorState message={active.error} onRetry={active.refetch} />
      ) : tab === 'payments' && payments.data ? (
        payments.data.content.length === 0 ? (
          <EmptyState title={t('No payments')} message={t('No money was received in this period under these filters.')} />
        ) : (
          <>
            <DataTable columns={paymentColumns} rows={payments.data.content} rowKey={(r) => r.id} rowHref={(r) => `/app/invoices/${r.invoiceId}`} />
            <Pagination page={payments.data.page} totalPages={payments.data.totalPages} totalElements={payments.data.totalElements} onPageChange={setPage} />
          </>
        )
      ) : tab === 'refunds' && refunds.data ? (
        refunds.data.content.length === 0 ? (
          <EmptyState title={t('No refunds')} message={t('No refunds were approved in this period.')} />
        ) : (
          <>
            <DataTable columns={refundColumns} rows={refunds.data.content} rowKey={(r) => r.id} rowHref={(r) => `/app/invoices/${r.invoiceId}`} />
            <Pagination page={refunds.data.page} totalPages={refunds.data.totalPages} totalElements={refunds.data.totalElements} onPageChange={setPage} />
          </>
        )
      ) : outstanding.data ? (
        outstanding.data.content.length === 0 ? (
          <EmptyState title={t('Nothing outstanding')} message={t('Every invoice in this view is settled.')} />
        ) : (
          <>
            <DataTable columns={outstandingColumns} rows={outstanding.data.content} rowKey={(r) => r.invoiceId} rowHref={(r) => `/app/invoices/${r.invoiceId}`} />
            <Pagination page={outstanding.data.page} totalPages={outstanding.data.totalPages} totalElements={outstanding.data.totalElements} onPageChange={setPage} />
          </>
        )
      ) : null}
    </Card>
  );
}
