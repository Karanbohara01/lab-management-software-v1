import { Plus } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ErrorState, EmptyState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { appointmentsApi } from '@/features/appointments/api';
import { APPOINTMENT_STATUS_LABEL, APPOINTMENT_STATUS_TONE, type AppointmentListItem } from '@/features/appointments/types';
import { formatDateTime } from './format';

export function PatientAppointmentsTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();
  const { hasOpd } = useModuleAccess();

  const { data, loading, error, refetch } = useQuery(
    () => appointmentsApi.list({ patientId, size: 50 }),
    [patientId],
  );

  const columns: Column<AppointmentListItem>[] = [
    {
      key: 'no',
      header: 'Appointment #',
      cell: (a) => <span className="font-mono text-xs font-semibold">{a.appointmentNumber}</span>,
    },
    {
      key: 'when',
      header: 'Scheduled',
      cell: (a) => formatDateTime(a.scheduledAt),
    },
    {
      key: 'doctor',
      header: 'Doctor / Branch',
      cell: (a) => (
        <span className="text-xs text-muted-foreground">
          {a.referringDoctorName || (hasOpd ? 'General OPD' : 'Walk-in / Direct')}{a.branchName ? ` • ${a.branchName}` : ''}
        </span>
      ),
    },
    {
      key: 'tests',
      header: 'Planned Tests',
      cell: (a) => a.testCount,
      numeric: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (a) => (
        <Badge tone={APPOINTMENT_STATUS_TONE[a.status]} variant="subtle">
          {APPOINTMENT_STATUS_LABEL[a.status]}
        </Badge>
      ),
    },
  ];

  return (
    <Card>
      <div className="flex items-center justify-between border-b border-border p-4">
        <p className="text-sm text-muted">
          {data ? `${data.totalElements} appointment(s)` : hasOpd ? 'OPD Appointments' : 'Appointments'}
        </p>
        <Button size="sm" onClick={() => navigate('/app/appointments')}>
          <Plus className="h-4 w-4" aria-hidden />
          Manage Appointments
        </Button>
      </div>

      {error ? (
        <ErrorState message={error} onRetry={refetch} />
      ) : (
        <DataTable
          columns={columns}
          rows={data?.content ?? []}
          rowKey={(a) => a.id}
          loading={loading && !data}
          emptyState={
            <EmptyState
              title="No appointments"
              message={
                hasOpd
                  ? 'Booked outpatient visits and lab sample collection appointments will appear here.'
                  : 'Booked laboratory visits and sample collection appointments will appear here.'
              }
            />
          }
          rowHref={(a) => `/app/appointments/${a.id}`}
          onRowClick={(a) => navigate(`/app/appointments/${a.id}`)}
        />
      )}
    </Card>
  );
}
