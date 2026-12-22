import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { formatMoney } from '@/lib/money';
import { useNavigateFrom } from '@/lib/navigation';
import { opdApi } from '@/features/opd/api';
import { OpdPriorityBadge, OpdStatusBadge } from '@/features/opd/OpdUi';
import type { OpdVisit } from '@/features/opd/types';
import { Stethoscope } from 'lucide-react';

export function PatientOpdTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();
  // The swallowing `.catch` that used to sit on the fetcher hid every failure from `useQuery`,
  // so a backend hiccup looked exactly like a patient with no OPD history. Let the rejection
  // through and say so instead.
  const { data, loading, error, refetch } = useQuery(
    () => opdApi.visits.byPatient(patientId),
    [patientId],
  );

  const columns: Column<OpdVisit>[] = [
    {
      key: 'visit',
      header: 'Token & Visit #',
      cell: (v) => (
        <div>
          <span className="font-mono text-xs font-bold text-primary">{v.tokenDisplay}</span>
          <div className="font-mono text-[10px] text-muted">{v.visitNumber}</div>
        </div>
      ),
    },
    { key: 'date', header: 'Visit Date', cell: (v) => v.visitDate },
    {
      key: 'doctor',
      header: 'Consultant & Dept',
      cell: (v) => (
        <div>
          <span className="font-medium text-foreground">{v.doctorName}</span>
          <div className="text-[11px] text-muted">{v.departmentName || 'General Medicine'}</div>
        </div>
      ),
    },
    {
      key: 'complaint',
      header: 'Chief Complaint',
      cell: (v) => <span className="line-clamp-1 max-w-xs text-xs">{v.chiefComplaint || '—'}</span>,
    },
    {
      key: 'priority',
      header: 'Priority',
      cell: (v) => <OpdPriorityBadge priority={v.triagePriority} />,
    },
    {
      key: 'fee',
      header: 'OPD Fee',
      numeric: true,
      cell: (v) => (
        <span className="font-semibold tabular-nums">{formatMoney(v.netFee)}</span>
      ),
    },
    {
      key: 'status',
      header: 'Status',
      cell: (v) => <OpdStatusBadge status={v.status} />,
    },
    {
      key: 'action',
      header: '',
      cell: (v) => (
        <Button
          size="sm"
          variant="secondary"
          onClick={(e) => {
            e.stopPropagation();
            navigate(`/app/opd/consult/${v.id}`);
          }}
        >
          Open EMR
        </Button>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Outpatient (OPD) Visits & Consultations"
        description="Complete outpatient visit history, triage vitals, and clinical consultations for this patient."
        action={
          <Button
            size="sm"
            onClick={() => navigate(`/app/opd?patientId=${patientId}`)}
          >
            <Stethoscope className="h-3.5 w-3.5" aria-hidden />
            New OPD Visit
          </Button>
        }
      />
      <DataTable
        columns={columns}
        rows={data ?? []}
        rowKey={(v) => v.id}
        loading={loading && !data}
        emptyState={
          error ? (
            <ErrorState
              title="Could not load OPD visits"
              message={error}
              onRetry={refetch}
            />
          ) : (
            <EmptyState
              title="No OPD visits recorded"
              message="Register an outpatient consultation from here or the OPD Queue Desk."
            />
          )
        }
      />
    </Card>
  );
}
