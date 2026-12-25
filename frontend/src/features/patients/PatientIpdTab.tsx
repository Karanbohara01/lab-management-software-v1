import { BedDouble } from 'lucide-react';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { EmptyState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatMoney } from '@/lib/money';
import { useNavigateFrom } from '@/lib/navigation';
import { formatDate } from './format';
import { ipdApi } from '@/features/ipd/api';
import type { IpdAdmission } from '@/features/ipd/types';

export function PatientIpdTab({ patientId }: { patientId: number }) {
  const navigate = useNavigateFrom();
  const { hasPermission } = useAuth();
  const canAdmit = hasPermission(PERMISSIONS.IPD_ADMIT);
  // See PatientOpdTab: the fetcher's own swallowing `.catch` hid every failure from `useQuery`,
  // so an unreachable backend read as "this patient has never been admitted".
  const { data, loading, error, refetch } = useQuery(
    () => ipdApi.admissions.byPatient(patientId),
    [patientId],
  );

  const columns: Column<IpdAdmission>[] = [
    {
      key: 'adm',
      header: 'Admission #',
      cell: (a) => <span className="font-mono text-xs font-semibold">{a.admissionNumber}</span>,
    },
    {
      key: 'ward',
      header: 'Ward & Bed',
      cell: (a) => (
        <span>
          {a.wardName} — <strong>{a.bedNumber}</strong>
        </span>
      ),
    },
    { key: 'doctor', header: 'Attending Doctor', cell: (a) => a.attendingDoctorName },
    { key: 'diag', header: 'Diagnosis', cell: (a) => <span className="line-clamp-1 max-w-xs">{a.admittingDiagnosis}</span> },
    { key: 'admitted', header: 'Admitted', cell: (a) => `${formatDate(a.admissionDate)} (${a.losDays}d)` },
    {
      key: 'due',
      header: 'IPD Due',
      cell: (a) => {
        const paid = a.totalDepositsPaid ?? a.initialDepositAmount ?? 0;
        const due = Math.max(0, (a.runningChargesTotal || 0) - (a.discountAmount || 0) - paid);
        return <span className={due > 0 ? 'font-bold text-danger' : 'text-success'}>{formatMoney(due)}</span>;
      },
      numeric: true,
    },
    {
      key: 'status',
      header: 'Status',
      cell: (a) => (
        <Badge tone={a.status === 'ADMITTED' ? 'info' : 'neutral'} variant="subtle">
          {a.status}
        </Badge>
      ),
    },
    {
      key: 'open',
      header: '',
      cell: (a) => (
        <div className="flex items-center gap-1.5 justify-end">
          <Button
            size="sm"
            variant="secondary"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/ipd/patient/${a.id}`);
            }}
          >
            Workstation
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={(e) => {
              e.stopPropagation();
              navigate(`/app/ipd/patient/${a.id}?tab=FOLIO`);
            }}
          >
            Billing
          </Button>
        </div>
      ),
    },
  ];

  return (
    <Card>
      <CardHeader
        title="Inpatient (IPD) Admissions History"
        description="All active and past hospital stays linked to this patient."
        action={
          canAdmit ? (
            <Button size="sm" onClick={() => navigate(`/app/ipd?patientId=${patientId}`)}>
              <BedDouble className="h-3.5 w-3.5" aria-hidden />
              Admit to IPD
            </Button>
          ) : undefined
        }
      />
      <DataTable
        columns={columns}
        rows={data ?? []}
        rowKey={(a) => a.id}
        loading={loading && !data}
        emptyState={
          error ? (
            <ErrorState
              title="Could not load IPD admissions"
              message={error}
              onRetry={refetch}
            />
          ) : (
            <EmptyState
              title="No IPD admissions"
              message="When this patient is admitted to a ward/bed, their inpatient stays will appear here."
            />
          )
        }
        rowHref={(a) => `/app/ipd/patient/${a.id}`}
        onRowClick={(a) => navigate(`/app/ipd/patient/${a.id}`)}
      />
    </Card>
  );
}
