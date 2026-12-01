import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { formatMoney } from '@/lib/money';
import { useNavigateFrom } from '@/lib/navigation';
import { formatDate } from './format';
import { invoicesApi } from '@/features/billing/api';
import { INVOICE_STATUS_TONE, PAYMENT_STATUS_TONE, type InvoiceListItem } from '@/features/billing/types';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';

function ipdDue(a: IpdAdmission): number {
  const paid = a.totalDepositsPaid ?? a.initialDepositAmount ?? 0;
  const net = Math.max(0, (a.runningChargesTotal || 0) - (a.discountAmount || 0));
  return Math.max(0, net - paid);
}

export function PatientInvoicesTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();
  const { data, loading, error, refetch } = useQuery(
    () => invoicesApi.list({ patientId, size: 50 }),
    [patientId],
  );
  const { data: ipdAdmissions, loading: ipdLoading } = useQuery(
    () => ipdApi.admissions.byPatient(patientId).catch(() => [] as IpdAdmission[]),
    [patientId],
  );

  const labInvoices = data?.content ?? [];
  const ipdList = ipdAdmissions ?? [];
  const labDueTotal = labInvoices.reduce((s, i) => s + (i.balance > 0 ? i.balance : 0), 0);
  const ipdDueTotal = ipdList.reduce((s, a) => s + ipdDue(a), 0);
  const combinedDue = labDueTotal + ipdDueTotal;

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

  return (
    <div className="space-y-4">
      {/* Combined Patient Dues Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Laboratory Invoices Due</div>
          <div className="mt-1 text-lg font-bold font-mono text-foreground">{formatMoney(labDueTotal)}</div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Inpatient (IPD) Due</div>
          <div className={`mt-1 text-lg font-bold font-mono ${ipdDueTotal > 0 ? 'text-danger' : 'text-success'}`}>
            {formatMoney(ipdDueTotal)}
          </div>
        </Card>
        <Card className="p-4">
          <div className="text-xs font-medium text-muted-foreground">Total Combined Balance Due</div>
          <div className={`mt-1 text-lg font-bold font-mono ${combinedDue > 0 ? 'text-danger' : 'text-success'}`}>
            {formatMoney(combinedDue)}
          </div>
        </Card>
      </div>

      {/* Inpatient (IPD) Bills & Dues */}
      {(ipdList.length > 0 || ipdLoading) && (
        <Card>
          <CardHeader
            title="Inpatient (IPD) Bills & Dues"
            description="Hospital bed tariffs, procedures, nursing charges, and advance deposits linked to this patient."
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
    </div>
  );
}
