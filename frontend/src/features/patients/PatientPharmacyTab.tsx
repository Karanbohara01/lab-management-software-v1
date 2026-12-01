import { ShoppingCart } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { formatMoney } from '@/lib/money';
import { pharmacyApi } from '@/features/pharmacy/api';
import type { Prescription, SaleReceipt } from '@/features/pharmacy/types';
import { formatDate } from './format';

export function PatientPharmacyTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();

  const {
    data: prescriptions,
    loading: rxLoading,
    error: rxError,
    refetch: refetchRx,
  } = useQuery(() => pharmacyApi.prescriptions.getAllByPatient(patientId), [patientId]);

  const {
    data: sales,
    loading: salesLoading,
    error: salesError,
    refetch: refetchSales,
  } = useQuery(() => pharmacyApi.dispense.salesByPatient(patientId), [patientId]);

  const rxColumns: Column<Prescription>[] = [
    {
      key: 'no',
      header: 'Rx #',
      cell: (rx) => (
        <div>
          <span className="font-mono text-xs font-semibold block">{rx.prescriptionNumber}</span>
          <span className="text-[11px] text-muted-foreground">{formatDate(rx.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'doctor',
      header: 'Doctor / Dept',
      cell: (rx) => (
        <div className="text-xs">
          <div className="font-medium text-foreground">{rx.doctorName}</div>
          <div className="text-[11px] text-muted-foreground">{rx.department}{rx.diagnosis ? ` • ${rx.diagnosis}` : ''}</div>
        </div>
      ),
    },
    {
      key: 'meds',
      header: 'Medicines',
      cell: (rx) => (
        <span className="text-xs text-muted-foreground">
          {rx.items.map((i) => `${i.itemName} (${i.dosage})`).join(', ')}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (rx) => (
        <Badge tone={rx.status === 'COMPLETED' ? 'success' : rx.status === 'CANCELLED' ? 'neutral' : 'warning'} variant="subtle">
          {rx.status}
        </Badge>
      ),
    },
    {
      key: 'action',
      header: '',
      cell: (rx) =>
        rx.status !== 'COMPLETED' && rx.status !== 'CANCELLED' ? (
          <Button
            size="sm"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/pharmacy/pos?rx=${encodeURIComponent(rx.prescriptionNumber)}`);
            }}
          >
            <ShoppingCart className="h-3.5 w-3.5" aria-hidden />
            Dispense at POS
          </Button>
        ) : null,
    },
  ];

  const salesColumns: Column<SaleReceipt>[] = [
    {
      key: 'inv',
      header: 'Pharmacy Bill #',
      cell: (s) => (
        <div>
          <span className="font-mono text-xs font-semibold block">{s.invoiceNumber}</span>
          <span className="text-[11px] text-muted-foreground">{formatDate(s.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'items',
      header: 'Dispensed Items',
      cell: (s) => (
        <span className="text-xs text-muted-foreground">
          {s.items.map((i) => `${i.itemName} × ${i.quantity}`).join(', ')}
        </span>
      ),
    },
    {
      key: 'total',
      header: 'Net Total',
      cell: (s) => formatMoney(s.netTotal),
      numeric: true,
    },
    {
      key: 'due',
      header: 'Due / Method',
      cell: (s) => {
        const due = s.status === 'BILLED_TO_IPD' ? 0 : Math.max(0, (s.netTotal || 0) - (s.paidAmount || 0));
        return (
          <div className="text-right">
            <div className={`font-mono text-xs font-semibold ${due > 0 ? 'text-danger' : 'text-success'}`}>
              {s.status === 'BILLED_TO_IPD' ? 'IPD Folio' : due > 0 ? `Due ${formatMoney(due)}` : 'Paid'}
            </div>
            <div className="text-[10px] text-muted-foreground">{s.paymentMethod}</div>
          </div>
        );
      },
      numeric: true,
    },
  ];

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader
          title="E-Prescriptions"
          description="Clinician prescriptions ready to dispense or already fulfilled."
          action={
            <Button size="sm" variant="secondary" onClick={() => navigate(`/app/pharmacy/pos?patientId=${patientId}`)}>
              <ShoppingCart className="h-3.5 w-3.5" aria-hidden />
              Open Pharmacy POS
            </Button>
          }
        />
        {rxError ? (
          <ErrorState message={rxError} onRetry={refetchRx} />
        ) : (
          <DataTable
            columns={rxColumns}
            rows={prescriptions ?? []}
            rowKey={(rx) => rx.id}
            loading={rxLoading && !prescriptions}
            emptyState={
              <EmptyState
                title="No e-prescriptions"
                message="Prescriptions written for this patient will appear here."
              />
            }
          />
        )}
      </Card>

      <Card>
        <CardHeader
          title="Pharmacy Dispensing & Medication History"
          description="Counter POS bills, inpatient-linked medications, and credit balances."
        />
        {salesError ? (
          <ErrorState message={salesError} onRetry={refetchSales} />
        ) : (
          <DataTable
            columns={salesColumns}
            rows={sales ?? []}
            rowKey={(s) => s.id}
            loading={salesLoading && !sales}
            emptyState={
              <EmptyState
                title="No pharmacy dispenses yet"
                message="Medicines dispensed to this patient at the Pharmacy POS will appear here."
              />
            }
          />
        )}
      </Card>
    </div>
  );
}
