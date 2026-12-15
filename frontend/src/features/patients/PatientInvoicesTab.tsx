import { useEffect, useState } from 'react';
import { CreditCard, Printer } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { formatMoney } from '@/lib/money';
import { useNavigateFrom } from '@/lib/navigation';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { settingsApi } from '@/features/settings/api';
import { formatDate } from './format';
import { PatientStatementPrint, type StatementProfile } from './PatientStatementPrint';
import type { PatientDetail } from './types';
import { invoicesApi } from '@/features/billing/api';
import { INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, type InvoiceListItem } from '@/features/billing/types';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';
import { radiologyApi } from '@/features/radiology/api';
import type { RadiologyOrder } from '@/features/radiology/types';
import { pharmacyApi } from '@/features/pharmacy/api';
import type { SaleReceipt } from '@/features/pharmacy/types';

function ipdDue(a: IpdAdmission): number {
  const paid = a.totalDepositsPaid ?? a.initialDepositAmount ?? 0;
  const net = Math.max(0, (a.runningChargesTotal || 0) - (a.discountAmount || 0));
  return Math.max(0, net - paid);
}

function radDue(o: RadiologyOrder): number {
  if (o.status === 'CANCELLED' || o.paymentStatus === 'BILLED_TO_IPD') return 0;
  return Math.max(0, (o.totalAmount || 0) - (o.paidAmount || 0));
}

function pharmDue(s: SaleReceipt): number {
  if (s.status === 'BILLED_TO_IPD') return 0;
  return Math.max(0, (s.netTotal || 0) - (s.paidAmount || 0));
}

type CollectTarget =
  | { kind: 'RADIOLOGY'; id: number; ref: string; balance: number }
  | { kind: 'PHARMACY'; id: number; ref: string; balance: number };

export function PatientInvoicesTab({ patientId, patient }: { patientId: number; patient?: PatientDetail }) {
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { hasIpd, hasRadiology, hasPharmacy } = useModuleAccess();
  const hasExtraBillingDepts = hasIpd || hasRadiology || hasPharmacy;

  const [collectTarget, setCollectTarget] = useState<CollectTarget | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('CASH');
  const [paying, setPaying] = useState(false);
  const [printingStatement, setPrintingStatement] = useState(false);

  const { data: clinicProfile } = useQuery<StatementProfile | null>(
    () =>
      settingsApi
        .getLaboratory()
        .catch(() => settingsApi.getBranding().catch(() => null)),
    [],
    { cacheKey: 'patients:statement-branding' },
  );

  useEffect(() => {
    if (!printingStatement) return;
    const handleAfterPrint = () => setPrintingStatement(false);
    window.addEventListener('afterprint', handleAfterPrint, { once: true });
    const rafId = window.requestAnimationFrame(() => window.print());
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('afterprint', handleAfterPrint);
    };
  }, [printingStatement]);

  const { data, loading, error, refetch } = useQuery(
    () => invoicesApi.list({ patientId, size: 50 }),
    [patientId],
  );
  const { data: ipdAdmissions, loading: ipdLoading } = useQuery(
    () => (hasIpd ? ipdApi.admissions.byPatient(patientId).catch(() => [] as IpdAdmission[]) : Promise.resolve([] as IpdAdmission[])),
    [patientId, hasIpd],
  );
  const {
    data: radOrders,
    loading: radLoading,
    refetch: refetchRad,
  } = useQuery(
    () => (hasRadiology ? radiologyApi.orders.byPatient(patientId).catch(() => [] as RadiologyOrder[]) : Promise.resolve([] as RadiologyOrder[])),
    [patientId, hasRadiology],
  );

  const {
    data: pharmSales,
    loading: pharmLoading,
    refetch: refetchPharm,
  } = useQuery(
    () => (hasPharmacy ? pharmacyApi.dispense.salesByPatient(patientId).catch(() => [] as SaleReceipt[]) : Promise.resolve([] as SaleReceipt[])),
    [patientId, hasPharmacy],
  );

  const labInvoices = data?.content ?? [];
  const ipdList = ipdAdmissions ?? [];
  const radList = radOrders ?? [];
  const pharmList = pharmSales ?? [];

  const labDueTotal = labInvoices.reduce((s, i) => s + (i.balance > 0 ? i.balance : 0), 0);
  const ipdDueTotal = ipdList.reduce((s, a) => s + ipdDue(a), 0);
  const radDueTotal = radList.reduce((s, o) => s + radDue(o), 0);
  const pharmDueTotal = pharmList.reduce((s, sale) => s + pharmDue(sale), 0);
  const combinedDue = labDueTotal + ipdDueTotal + radDueTotal + pharmDueTotal;

  const openCollect = (target: CollectTarget) => {
    setCollectTarget(target);
    setPayAmount(String(target.balance));
    setPayMethod('CASH');
  };

  const submitCollect = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget) return;
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      toast.error('Enter a valid payment amount');
      return;
    }
    setPaying(true);
    try {
      if (collectTarget.kind === 'RADIOLOGY') {
        await radiologyApi.orders.recordPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchRad();
      } else {
        await pharmacyApi.dispense.collectPayment(collectTarget.id, { amount: amt, paymentMethod: payMethod });
        await refetchPharm();
      }
      toast.success(`Payment collected for ${collectTarget.ref}`);
      setCollectTarget(null);
    } catch {
      toast.error('Failed to record payment');
    } finally {
      setPaying(false);
    }
  };

  const labColumns: Column<InvoiceListItem>[] = [
    { key: 'no', header: 'Invoice', cell: (i) => <span className="font-mono text-xs">{i.invoiceNumber ?? 'Draft'}</span> },
    { key: 'date', header: 'Date', cell: (i) => formatDate(i.createdAt) },
    { key: 'total', header: 'Total', cell: (i) => formatMoney(i.totalAmount), numeric: true },
    { key: 'balance', header: 'Balance', cell: (i) => formatMoney(i.balance), numeric: true },
    {
      key: 'status',
      header: 'Status',
      cell: (i) => (
        <span className="flex gap-1.5">
          <Badge tone={INVOICE_STATUS_TONE[i.status]} variant="subtle">{i.status}</Badge>
          {i.status === 'ISSUED' && <Badge tone={PAYMENT_STATUS_TONE[i.paymentStatus]} variant="subtle">{i.paymentStatus}</Badge>}
        </span>
      ),
    },
  ];

  const ipdColumns: Column<IpdAdmission>[] = [
    {
      key: 'no',
      header: 'IPD / Bill #',
      cell: (a) => (
        <div>
          <span className="font-mono text-xs font-semibold block">{a.finalBillNumber || a.admissionNumber}</span>
          <span className="text-[11px] text-muted-foreground">{a.wardName} • Bed {a.bedNumber}</span>
        </div>
      ),
    },
    { key: 'date', header: 'Admitted', cell: (a) => formatDate(a.admissionDate) },
    {
      key: 'gross',
      header: 'Net Billable',
      cell: (a) => formatMoney(Math.max(0, (a.runningChargesTotal || 0) - (a.discountAmount || 0))),
      numeric: true,
    },
    {
      key: 'paid',
      header: 'Paid / Deposits',
      cell: (a) => formatMoney(a.totalDepositsPaid ?? a.initialDepositAmount ?? 0),
      numeric: true,
    },
    {
      key: 'due',
      header: 'IPD Due',
      cell: (a) => {
        const due = ipdDue(a);
        return (
          <span className={due > 0 ? 'font-bold text-danger' : 'font-semibold text-success'}>
            {formatMoney(due)}
          </span>
        );
      },
      numeric: true,
    },
    {
      key: 'status',
      header: 'Billing Status',
      cell: (a) => {
        const due = ipdDue(a);
        const status = a.billingStatus || (due > 0 ? 'OPEN' : 'SETTLED');
        return (
          <Badge tone={due > 0 ? 'warning' : 'success'} variant="subtle">
            {status.replace(/_/g, ' ')}
          </Badge>
        );
      },
    },
    {
      key: 'action',
      header: '',
      cell: (a) => (
        <Button
          size="sm"
          variant={ipdDue(a) > 0 ? 'primary' : 'secondary'}
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`);
          }}
        >
          {ipdDue(a) > 0 ? 'Pay IPD Bill' : 'View Folio'}
        </Button>
      ),
    },
  ];

  const radColumns: Column<RadiologyOrder>[] = [
    { key: 'no', header: 'Radiology Order', cell: (o) => <span className="font-mono text-xs">{o.orderNumber}</span> },
    {
      key: 'desc',
      header: 'Study',
      cell: (o) => <span className="text-xs">{o.items.map((i) => i.procedureName).join(', ')}</span>,
    },
    { key: 'total', header: 'Total', cell: (o) => formatMoney(o.totalAmount), numeric: true },
    {
      key: 'due',
      header: 'Due',
      cell: (o) => {
        const due = radDue(o);
        return (
          <span className={due > 0 ? 'font-bold text-danger' : 'text-success font-semibold'}>
            {o.paymentStatus === 'BILLED_TO_IPD' ? 'In IPD Folio' : formatMoney(due)}
          </span>
        );
      },
      numeric: true,
    },
    {
      key: 'status',
      header: 'Payment Status',
      cell: (o) => (
        <Badge
          tone={o.paymentStatus === 'PAID' || o.paymentStatus === 'BILLED_TO_IPD' ? 'success' : 'warning'}
          variant="subtle"
        >
          {(o.paymentStatus || 'UNPAID').replace(/_/g, ' ')}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: '',
      cell: (o) => {
        const due = radDue(o);
        return due > 0 ? (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              openCollect({ kind: 'RADIOLOGY', id: o.id, ref: o.orderNumber, balance: due });
            }}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            Collect
          </Button>
        ) : null;
      },
    },
  ];

  const pharmColumns: Column<SaleReceipt>[] = [
    { key: 'no', header: 'Pharmacy Bill', cell: (s) => <span className="font-mono text-xs">{s.invoiceNumber}</span> },
    { key: 'date', header: 'Date', cell: (s) => formatDate(s.createdAt) },
    { key: 'total', header: 'Net Total', cell: (s) => formatMoney(s.netTotal), numeric: true },
    { key: 'paid', header: 'Paid', cell: (s) => formatMoney(s.paidAmount), numeric: true },
    {
      key: 'due',
      header: 'Due',
      cell: (s) => {
        const due = pharmDue(s);
        return (
          <span className={due > 0 ? 'font-bold text-danger' : 'text-success font-semibold'}>
            {s.status === 'BILLED_TO_IPD' ? 'In IPD Folio' : formatMoney(due)}
          </span>
        );
      },
      numeric: true,
    },
    {
      key: 'action',
      header: '',
      cell: (s) => {
        const due = pharmDue(s);
        return due > 0 ? (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              openCollect({ kind: 'PHARMACY', id: s.id, ref: s.invoiceNumber, balance: due });
            }}
          >
            <CreditCard className="h-3.5 w-3.5" aria-hidden />
            Collect
          </Button>
        ) : null;
      },
    },
  ];

  const enabledDeptLabels = [
    'Laboratory',
    ...(hasIpd ? ['Inpatient (IPD)'] : []),
    ...(hasRadiology ? ['Radiology'] : []),
    ...(hasPharmacy ? ['Pharmacy'] : []),
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {hasExtraBillingDepts
            ? `Unified billing ledger across ${enabledDeptLabels.join(', ')}.`
            : 'Laboratory & diagnostic billing ledger for this patient.'}
        </p>
        <Button variant="secondary" size="sm" onClick={() => setPrintingStatement(true)}>
          <Printer className="h-3.5 w-3.5" aria-hidden />
          {hasExtraBillingDepts ? 'Print Consolidated Statement' : 'Print Billing Statement'}
        </Button>
      </div>

      {/* Patient Dues Summary */}
      {hasExtraBillingDepts ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Card className="p-3.5">
            <div className="text-[11px] font-medium text-muted-foreground">Laboratory Due</div>
            <div className="mt-1 text-base font-bold font-mono text-foreground">{formatMoney(labDueTotal)}</div>
          </Card>
          {hasIpd && (
            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">Inpatient (IPD) Due</div>
              <div className={`mt-1 text-base font-bold font-mono ${ipdDueTotal > 0 ? 'text-danger' : 'text-success'}`}>
                {formatMoney(ipdDueTotal)}
              </div>
            </Card>
          )}
          {hasRadiology && (
            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">Radiology Due</div>
              <div className={`mt-1 text-base font-bold font-mono ${radDueTotal > 0 ? 'text-danger' : 'text-success'}`}>
                {formatMoney(radDueTotal)}
              </div>
            </Card>
          )}
          {hasPharmacy && (
            <Card className="p-3.5">
              <div className="text-[11px] font-medium text-muted-foreground">Pharmacy Credit Due</div>
              <div className={`mt-1 text-base font-bold font-mono ${pharmDueTotal > 0 ? 'text-danger' : 'text-success'}`}>
                {formatMoney(pharmDueTotal)}
              </div>
            </Card>
          )}
          <Card className="p-3.5 col-span-2 sm:col-span-1 border-primary/30 bg-primary/5">
            <div className="text-[11px] font-semibold text-foreground">Total Combined Due</div>
            <div className={`mt-1 text-base font-extrabold font-mono ${combinedDue > 0 ? 'text-danger' : 'text-success'}`}>
              {formatMoney(combinedDue)}
            </div>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
          <Card className="p-3.5 border-primary/30 bg-primary/5">
            <div className="text-[11px] font-semibold text-foreground">Laboratory Balance Due</div>
            <div className={`mt-1 text-base font-extrabold font-mono ${labDueTotal > 0 ? 'text-danger' : 'text-success'}`}>
              {formatMoney(labDueTotal)}
            </div>
          </Card>
        </div>
      )}

      {/* Inpatient (IPD) Bills & Dues */}
      {hasIpd && (ipdList.length > 0 || ipdLoading) && (
        <Card>
          <CardHeader
            title="Inpatient (IPD) Bills & Dues"
            description="Hospital bed tariffs, procedures, cross-posted charges, and advance deposits linked to this patient."
          />
          <DataTable
            columns={ipdColumns}
            rows={ipdList}
            rowKey={(a) => a.id}
            loading={ipdLoading && !ipdAdmissions}
            emptyState={<EmptyState title="No IPD bills" message="No inpatient admissions found." />}
            rowHref={(a) => `/app/ipd/patient/${a.id}?tab=FOLIO`}
            onRowClick={(a) => navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`)}
          />
        </Card>
      )}

      {/* Radiology Imaging Bills */}
      {hasRadiology && (radList.length > 0 || radLoading) && (
        <Card>
          <CardHeader
            title="Radiology & Imaging Bills"
            description="Diagnostic imaging fees (orders billed directly to IPD show in the IPD Folio above)."
          />
          <DataTable
            columns={radColumns}
            rows={radList}
            rowKey={(o) => o.id}
            loading={radLoading && !radOrders}
            emptyState={<EmptyState title="No radiology bills" message="No radiology orders found." />}
          />
        </Card>
      )}

      {/* Pharmacy POS Bills */}
      {hasPharmacy && (pharmList.length > 0 || pharmLoading) && (
        <Card>
          <CardHeader
            title="Pharmacy Bills & Credit Account"
            description="Pharmacy dispenses and credit dues linked to this patient."
          />
          <DataTable
            columns={pharmColumns}
            rows={pharmList}
            rowKey={(s) => s.id}
            loading={pharmLoading && !pharmSales}
            emptyState={<EmptyState title="No pharmacy bills" message="No pharmacy sales found." />}
          />
        </Card>
      )}

      {/* Laboratory Invoices */}
      <Card>
        <CardHeader title="Laboratory & Diagnostic Invoices" />
        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <DataTable
            columns={labColumns}
            rows={labInvoices}
            rowKey={(i) => i.id}
            loading={loading && !data}
            emptyState={
              <EmptyState title="No laboratory invoices" message="Lab invoices raised for this patient will appear here." />
            }
            rowHref={(i) => `/app/invoices/${i.id}`}
            onRowClick={(i) => navigate(`/app/invoices/${i.id}`)}
          />
        )}
      </Card>

      {collectTarget && (
        <Modal
          open={true}
          onClose={() => setCollectTarget(null)}
          title={`Collect Payment · ${collectTarget.ref}`}
          size="md"
        >
          <form onSubmit={submitCollect} className="space-y-4 text-xs">
            <div className="rounded-lg border border-border bg-surface-muted p-3 flex justify-between items-center">
              <span className="text-muted-foreground">Outstanding Balance</span>
              <strong className="font-mono text-sm text-danger">{formatMoney(collectTarget.balance)}</strong>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-foreground mb-1">Amount Collecting</label>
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
                <label className="block font-semibold text-foreground mb-1">Payment Method</label>
                <select
                  value={payMethod}
                  onChange={(e) => setPayMethod(e.target.value)}
                  className="w-full h-9 px-2.5 rounded-lg border border-input bg-surface text-foreground"
                >
                  <option value="CASH">Cash</option>
                  <option value="CARD">Card / POS</option>
                  <option value="QR_FONEPAY">Fonepay QR / Digital</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button type="button" variant="secondary" onClick={() => setCollectTarget(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={paying}>
                Confirm Payment
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {printingStatement && (
        <PatientStatementPrint
          patient={patient ?? null}
          labProfile={clinicProfile ?? null}
          labInvoices={labInvoices}
          ipdAdmissions={hasIpd ? ipdList : []}
          radOrders={hasRadiology ? radList : []}
          pharmSales={hasPharmacy ? pharmList : []}
          showIpd={hasIpd}
          showRadiology={hasRadiology}
          showPharmacy={hasPharmacy}
        />
      )}
    </div>
  );
}
