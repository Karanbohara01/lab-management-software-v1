import { Plus, FileText } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { formatMoney } from '@/lib/money';
import { radiologyApi } from '@/features/radiology/api';
import type { RadiologyOrder } from '@/features/radiology/types';
import { formatDate } from './format';

export function PatientRadiologyTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();

  const { data, loading, error, refetch } = useQuery(
    () => radiologyApi.orders.byPatient(patientId),
    [patientId],
  );

  const orders = data ?? [];

  const columns: Column<RadiologyOrder>[] = [
    {
      key: 'no',
      header: 'Order #',
      cell: (o) => (
        <div>
          <span className="font-mono text-xs font-semibold block">{o.orderNumber}</span>
          <span className="text-[11px] text-muted-foreground">{formatDate(o.createdAt)}</span>
        </div>
      ),
    },
    {
      key: 'scan',
      header: 'Modality & Study',
      cell: (o) => (
        <div>
          <div className="font-medium text-foreground text-xs">
            {o.items.map((i) => i.procedureName).join(', ') || 'Imaging Study'}
          </div>
          <div className="text-[11px] text-muted-foreground">
            {o.items.map((i) => i.modalityCode).join(', ')} {o.referringDoctorName ? `• ${o.referringDoctorName}` : ''}
          </div>
        </div>
      ),
    },
    {
      key: 'urgency',
      header: 'Urgency',
      cell: (o) => (
        <Badge tone={o.urgency === 'STAT_EMERGENCY' ? 'danger' : o.urgency === 'URGENT' ? 'warning' : 'neutral'} variant="subtle">
          {o.urgency.replace('_', ' ')}
        </Badge>
      ),
    },
    {
      key: 'status',
      header: 'Clinical Status',
      cell: (o) => (
        <Badge
          tone={o.status === 'REPORTED' || o.status === 'VERIFIED' || o.status === 'COMPLETED' ? 'success' : o.status === 'ACQUIRED' ? 'info' : 'warning'}
          variant="subtle"
        >
          {o.status}
        </Badge>
      ),
    },
    {
      key: 'billing',
      header: 'Fee / Billing',
      cell: (o) => {
        const paid = o.paidAmount ?? 0;
        const due = o.paymentStatus === 'BILLED_TO_IPD' ? 0 : Math.max(0, (o.totalAmount || 0) - paid);
        return (
          <div className="text-right">
            <div className="font-mono text-xs font-semibold">{formatMoney(o.totalAmount)}</div>
            <div className="text-[10px] text-muted-foreground">
              {o.paymentStatus === 'BILLED_TO_IPD'
                ? 'Billed to IPD'
                : due > 0
                  ? `Due: ${formatMoney(due)}`
                  : 'Paid'}
            </div>
          </div>
        );
      },
      numeric: true,
    },
    {
      key: 'action',
      header: '',
      cell: (o) => (
        <div className="flex justify-end gap-1.5">
          <Button
            size="sm"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/radiology/reporting?orderId=${o.id}`);
            }}
          >
            <FileText className="h-3.5 w-3.5" aria-hidden />
            {o.status === 'REPORTED' || o.status === 'VERIFIED' ? 'View Report' : 'PACS / Report'}
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-border p-4">
        <p className="text-sm text-muted">
          {orders.length} radiology order(s)
        </p>
        <Button size="sm" onClick={() => navigate(`/app/radiology?patientId=${patientId}`)}>
          <Plus className="h-4 w-4" aria-hidden />
          Order Imaging
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <DataTable
          columns={columns}
          rows={orders}
          rowKey={(o) => o.id}
          loading={loading && !data}
          emptyState={
            <EmptyState
              title="No radiology scans yet"
              message="Imaging orders, PACS studies, and radiologist reports for this patient will appear here."
              action={
                <Button onClick={() => navigate(`/app/radiology?patientId=${patientId}`)}>
                  Order Imaging
                </Button>
              }
            />
          }
          rowHref={(o) => `/app/radiology/reporting?orderId=${o.id}`}
          onRowClick={(o) => navigate(`/app/radiology/reporting?orderId=${o.id}`)}
        />
      )}
    </Card>
  );
}
