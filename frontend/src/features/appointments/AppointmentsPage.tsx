import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Phone,
  Plus,
  Stethoscope,
  UserCheck,
  XCircle,
} from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { SearchInput } from '@/components/ui/SearchInput';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ActiveFilterBar, type ActiveFilterChip } from '@/components/ui/ActiveFilterBar';
import { Drawer } from '@/components/ui/Drawer';
import { Pagination } from '@/components/ui/Pagination';
import { TableSkeleton, ErrorState, EmptyState, LoadingState } from '@/components/ui/PageState';
import { Skeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/motion';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { formatDateTime } from '@/features/patients/format';
import { adToBs } from '@/lib/nepaliDate';
import { exportCsv, exportExcel } from '@/lib/exportData';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { branchesApi, type Branch } from '@/features/branches/api';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor } from '@/features/doctors/types';
import { appointmentsApi } from './api';
import { AppointmentFormModal } from './AppointmentFormModal';
import {
  APPOINTMENT_STATUS_LABEL,
  APPOINTMENT_STATUS_TONE,
  type AppointmentListItem,
  type AppointmentStatus,
} from './types';
import { useT } from '@/i18n';

const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : 20;
}

type DatePreset = '' | 'today' | 'tomorrow' | '7d' | 'month' | 'custom';

/** Lives in the URL, so returning from an appointment lands on the same search, filters and page. */
const PARAMS = {
  q: '',
  status: '',
  doctorId: '',
  branchId: '',
  datePreset: '' as DatePreset,
  from: '',
  to: '',
  sort: 'scheduledAt,desc',
  page: 1,
  size: 20,
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function localDayStartIso(isoYmd: string): string | undefined {
  if (!isoYmd) return undefined;
  const parts = isoYmd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  return new Date(parts[0]!, parts[1]! - 1, parts[2]!, 0, 0, 0, 0).toISOString();
}

function localNextDayStartIso(isoYmd: string): string | undefined {
  if (!isoYmd) return undefined;
  const parts = isoYmd.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return undefined;
  return new Date(parts[0]!, parts[1]! - 1, parts[2]! + 1, 0, 0, 0, 0).toISOString();
}

function resolveScheduledRange(
  preset: DatePreset,
  customFrom: string,
  customTo: string,
): { scheduledFrom?: string; scheduledTo?: string } {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  if (preset === 'today') {
    const end = new Date(startOfToday);
    end.setDate(end.getDate() + 1);
    return { scheduledFrom: startOfToday.toISOString(), scheduledTo: end.toISOString() };
  }
  if (preset === 'tomorrow') {
    const start = new Date(startOfToday);
    start.setDate(start.getDate() + 1);
    const end = new Date(start);
    end.setDate(end.getDate() + 1);
    return { scheduledFrom: start.toISOString(), scheduledTo: end.toISOString() };
  }
  if (preset === '7d') {
    const end = new Date(startOfToday);
    end.setDate(end.getDate() + 7);
    return { scheduledFrom: startOfToday.toISOString(), scheduledTo: end.toISOString() };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0);
    const end = new Date(now.getFullYear(), now.getMonth() + 1, 1, 0, 0, 0, 0);
    return { scheduledFrom: start.toISOString(), scheduledTo: end.toISOString() };
  }
  if (preset === 'custom') {
    return {
      scheduledFrom: localDayStartIso(customFrom),
      scheduledTo: localNextDayStartIso(customTo),
    };
  }
  return {};
}

function initialsOf(name: string): string {
  const cleaned = name
    .replace(/^(mr\.?|mrs\.?|ms\.?|miss|dr\.?|master|baby)\s+/i, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

const EXPORT_COLUMNS: { key: keyof AppointmentListItem; header: string }[] = [
  { key: 'appointmentNumber', header: 'AppointmentNumber' },
  { key: 'patientMrn', header: 'MRN' },
  { key: 'patientName', header: 'PatientName' },
  { key: 'patientPhone', header: 'Phone' },
  { key: 'scheduledAt', header: 'ScheduledAt' },
  { key: 'referringDoctorName', header: 'Doctor' },
  { key: 'reason', header: 'Reason' },
  { key: 'status', header: 'Status' },
  { key: 'branchName', header: 'Branch' },
];

export function AppointmentsPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { hasPermission, user } = useAuth();
  const { hasPathology, hasDental, hasPhysio, hasDermatology, hasOpd, isDentalOnly, hasAnyHospitalModule } = useModuleAccess();
  const canSendToQueue = hasPhysio || hasDental || hasDermatology || hasOpd;
  const primaryQueueLabel = hasPhysio && !hasOpd
    ? 'Send to Physio Queue'
    : hasDental && !hasOpd
      ? 'Send to Dental Queue'
      : hasDermatology && !hasOpd
        ? 'Send to Dermatology Queue'
        : 'Send to Clinical Queue';
  const canWrite = hasPermission(PERMISSIONS.APPOINTMENT_WRITE);
  const canReadDoctors = hasPermission(PERMISSIONS.DOCTOR_READ);
  const isHq = !user?.homeBranchId;

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [branches, setBranches] = useState<Branch[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [peekId, setPeekId] = useState<number | null>(null);
  const [checkingInId, setCheckingInId] = useState<number | null>(null);
  const [sendingQueueId, setSendingQueueId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches).catch(() => {});
  }, [isHq]);

  useEffect(() => {
    if (canReadDoctors) {
      doctorsApi
        .list({ activeOnly: true, size: 100 })
        .then((res) => setDoctors(res.content))
        .catch(() => {});
    }
  }, [canReadDoctors]);

  const scheduledRange = resolveScheduledRange(params.datePreset as DatePreset, params.from, params.to);
  const branchIdNum = params.branchId ? Number(params.branchId) : undefined;
  const doctorIdNum = params.doctorId ? Number(params.doctorId) : undefined;
  const pageSize = coercePageSize(params.size);

  const summaryQ = useQuery(
    () => appointmentsApi.summary({ branchId: branchIdNum, doctorId: doctorIdNum }),
    [branchIdNum, doctorIdNum],
  );

  const { data, loading, error, refetch } = useQuery(
    () =>
      appointmentsApi.list({
        query: params.q || undefined,
        status: (params.status as AppointmentStatus) || undefined,
        branchId: branchIdNum,
        doctorId: doctorIdNum,
        scheduledFrom: scheduledRange.scheduledFrom,
        scheduledTo: scheduledRange.scheduledTo,
        sort: params.sort || 'scheduledAt,desc',
        page: params.page - 1,
        size: pageSize,
      }),
    [
      params.q,
      params.status,
      branchIdNum,
      doctorIdNum,
      scheduledRange.scheduledFrom,
      scheduledRange.scheduledTo,
      params.sort,
      params.page,
      pageSize,
    ],
  );

  const peekDetailQ = useQuery(
    () => (peekId != null ? appointmentsApi.get(peekId) : Promise.resolve(null)),
    [peekId],
  );

  const refreshAll = () => {
    refetch();
    summaryQ.refetch();
  };

  const statusLabel = (status: AppointmentStatus): string => {
    if (status === 'CONVERTED' && !hasPathology) return t('Completed');
    return t(APPOINTMENT_STATUS_LABEL[status]);
  };

  const clearAllFilters = () => {
    setSearch('');
    set({
      q: '',
      status: '',
      doctorId: '',
      branchId: '',
      datePreset: '',
      from: '',
      to: '',
    });
  };

  const handleQuickCheckIn = async (appt: AppointmentListItem) => {
    setCheckingInId(appt.id);
    try {
      await appointmentsApi.checkIn(appt.id);
      toast.success(t('{name} checked in', { name: appt.patientName }));
      refreshAll();
      if (peekId === appt.id) peekDetailQ.refetch();
    } catch {
      toast.error(t('Unable to check in appointment'));
    } finally {
      setCheckingInId(null);
    }
  };

  const handleExport = async (format: 'csv' | 'xls') => {
    setExporting(true);
    try {
      const res = await appointmentsApi.list({
        query: params.q || undefined,
        status: (params.status as AppointmentStatus) || undefined,
        branchId: branchIdNum,
        doctorId: doctorIdNum,
        scheduledFrom: scheduledRange.scheduledFrom,
        scheduledTo: scheduledRange.scheduledTo,
        sort: params.sort || 'scheduledAt,desc',
        page: 0,
        size: 500,
      });
      const stamp = toIsoDate(new Date());
      const rows = res.content as unknown as Record<string, unknown>[];
      const cols = EXPORT_COLUMNS as { key: string; header: string }[];
      if (format === 'csv') {
        exportCsv(rows, cols, `appointments-${stamp}.csv`);
      } else {
        exportExcel(rows, cols, 'Appointments', `appointments-${stamp}.xls`);
      }
      toast.success(t('Exported {count} appointment(s)', { count: res.content.length }));
    } catch {
      toast.error(t('Unable to export appointments'));
    } finally {
      setExporting(false);
    }
  };

  const activeChips: ActiveFilterChip[] = [
    ...(params.q
      ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
      : []),
    ...(params.status
      ? [{
          key: 'status',
          label: t('Status'),
          value: statusLabel(params.status as AppointmentStatus),
          onRemove: () => set({ status: '' }),
        }]
      : []),
    ...(params.doctorId
      ? [{
          key: 'doctorId',
          label: t('Doctor'),
          value: doctors.find((d) => String(d.id) === params.doctorId)?.fullName ?? `#${params.doctorId}`,
          onRemove: () => set({ doctorId: '' }),
        }]
      : []),
    ...(params.branchId
      ? [{
          key: 'branchId',
          label: t('Branch'),
          value: branches.find((b) => String(b.id) === params.branchId)?.name ?? `#${params.branchId}`,
          onRemove: () => set({ branchId: '' }),
        }]
      : []),
    ...(params.datePreset
      ? [{
          key: 'date',
          label: t('Scheduled'),
          value:
            params.datePreset === 'today'
              ? t('Today')
              : params.datePreset === 'tomorrow'
                ? t('Tomorrow')
                : params.datePreset === '7d'
                  ? t('Next 7 days')
                  : params.datePreset === 'month'
                    ? t('This month')
                    : `${params.from || '…'} → ${params.to || '…'}`,
          onRemove: () => set({ datePreset: '', from: '', to: '' }),
        }]
      : []),
  ];

  const hasFilters = activeChips.length > 0;
  const s = summaryQ.data;
  const totalMatching = data?.totalElements ?? 0;
  const startRow = totalMatching === 0 ? 0 : (data?.page ?? 0) * pageSize + 1;
  const endRow = Math.min(totalMatching, ((data?.page ?? 0) + 1) * pageSize);

  const columns: Column<AppointmentListItem>[] = [
    {
      key: 'no',
      header: t('Appointment'),
      sortKey: 'appointmentNumber',
      cell: (a) => (
        <span className="inline-flex rounded bg-surface-muted/80 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">
          {a.appointmentNumber}
        </span>
      ),
    },
    {
      key: 'patient',
      header: t('Patient'),
      cell: (a) => (
        <div className="flex items-center gap-2.5">
          <span
            className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[11px] font-bold text-primary sm:inline-flex"
            aria-hidden
          >
            {initialsOf(a.patientName)}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-foreground">{a.patientName}</span>
              <span className="shrink-0 font-mono text-[11px] text-muted">{a.patientMrn}</span>
            </div>
            {a.patientPhone && (
              <a
                href={`tel:${a.patientPhone}`}
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 font-mono text-[11px] text-muted hover:text-primary hover:underline"
              >
                <Phone className="h-2.5 w-2.5" aria-hidden />
                {a.patientPhone}
              </a>
            )}
          </div>
        </div>
      ),
    },
    {
      key: 'when',
      header: t('Scheduled'),
      sortKey: 'scheduledAt',
      cell: (a) => (
        <div className="whitespace-nowrap leading-tight">
          <span className="block text-xs font-medium text-foreground">{formatDateTime(a.scheduledAt)}</span>
          {adToBs(a.scheduledAt) && (
            <span className="block font-mono text-[10px] text-muted">{adToBs(a.scheduledAt)!.formatted} BS</span>
          )}
        </div>
      ),
    },
    {
      key: 'doctor',
      header: t('Doctor & Reason'),
      hideOnMobile: true,
      cell: (a) => (
        <div className="max-w-xs leading-tight">
          <span className="block truncate text-xs font-medium text-foreground">
            {a.referringDoctorName ?? '—'}
          </span>
          {a.reason && <span className="block truncate text-[11px] text-muted">{a.reason}</span>}
        </div>
      ),
    },
    ...(isHq && branches.length > 1
      ? [
          {
            key: 'branch',
            header: t('Branch'),
            hideOnMobile: true,
            cell: (a: AppointmentListItem) => <span className="text-xs text-muted">{a.branchName ?? '—'}</span>,
          } as Column<AppointmentListItem>,
        ]
      : []),
    {
      key: 'status',
      header: t('Status'),
      sortKey: 'status',
      cell: (a) => (
        <Badge
          tone={APPOINTMENT_STATUS_TONE[a.status]}
          variant="subtle"
          dot={a.status === 'CHECKED_IN' || a.status === 'CONVERTED'}
        >
          {statusLabel(a.status)}
        </Badge>
      ),
    },
    {
      key: 'actions',
      header: '',
      className: 'w-20 text-right',
      cell: (a) => (
        <div className="inline-flex items-center justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {canWrite && a.status === 'SCHEDULED' && (
            <button
              type="button"
              disabled={checkingInId === a.id}
              onClick={() => void handleQuickCheckIn(a)}
              title={t('Check in')}
              aria-label={t('Check in {name}', { name: a.patientName })}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-70 transition-all hover:bg-success/10 hover:text-success group-hover:opacity-100 focus:opacity-100 disabled:opacity-40"
            >
              <UserCheck className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPeekId(a.id)}
            title={t('Quick view')}
            aria-label={t('Quick view {number}', { number: a.appointmentNumber })}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-70 transition-all hover:bg-primary/10 hover:text-primary group-hover:opacity-100 focus:opacity-100"
          >
            <Eye className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ),
    },
  ];

  const cancelledOrNoShow = (s?.cancelled ?? 0) + (s?.noShow ?? 0);

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="appointments"
        title={t('Appointments')}
        description={t(
          isDentalOnly
            ? 'Scheduled dental consultations, procedures, and follow-ups. Check patients in at arrival to start chairside care.'
            : hasAnyHospitalModule
              ? 'Scheduled patient visits across consultations, procedures, and diagnostics. Check in at arrival to start a visit or order.'
              : 'Booked time slots for a patient visit. Converting one into a lab order happens at arrival.',
        )}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" loading={exporting} onClick={() => void handleExport('csv')}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              CSV
            </Button>
            <Button size="sm" variant="secondary" loading={exporting} onClick={() => void handleExport('xls')}>
              <Download className="h-3.5 w-3.5" aria-hidden />
              Excel
            </Button>
            {canWrite && (
              <Button size="sm" onClick={() => setFormOpen(true)}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('New appointment')}
              </Button>
            )}
          </div>
        }
      />

      {/* Interactive Appointment Registry KPI Strip */}
      <div className="mb-4 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
        <button
          type="button"
          onClick={clearAllFilters}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            !hasFilters ? 'border-primary/40 ring-1 ring-primary/15' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{t('Total appointments')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-16" /> : <AnimatedNumber value={s?.total ?? totalMatching} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {s
                ? `${s.scheduled} ${t('scheduled')} · ${s.converted} ${t('completed')}`
                : t('All booked slots')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:h-9 sm:w-9">
            <Calendar className="h-4 w-4" aria-hidden />
          </span>
        </button>

        <button
          type="button"
          onClick={() => set({ datePreset: params.datePreset === 'today' ? '' : 'today', from: '', to: '' })}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            params.datePreset === 'today' ? 'border-primary/40 bg-primary/[0.03] ring-1 ring-primary/15' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{t('Scheduled today')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-12" /> : <AnimatedNumber value={s?.todayTotal ?? 0} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {t('{tomorrow} tomorrow · {month} this month', {
                tomorrow: s?.tomorrowTotal ?? 0,
                month: s?.thisMonth ?? 0,
              })}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success sm:h-9 sm:w-9">
            <CalendarCheck2 className="h-4 w-4" aria-hidden />
          </span>
        </button>

        <button
          type="button"
          onClick={() => set({ status: params.status === 'CHECKED_IN' ? '' : 'CHECKED_IN' })}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            params.status === 'CHECKED_IN' ? 'border-warning/50 bg-warning/[0.04] ring-1 ring-warning/20' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{t('Checked in')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-12" /> : <AnimatedNumber value={s?.checkedIn ?? 0} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {s && s.scheduled > 0
                ? t('{count} waiting arrival · click to filter', { count: s.scheduled })
                : t('Click to filter checked-in patients')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning sm:h-9 sm:w-9">
            <Clock className="h-4 w-4" aria-hidden />
          </span>
        </button>

        <button
          type="button"
          onClick={() => set({ status: params.status === 'CONVERTED' ? '' : 'CONVERTED' })}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            params.status === 'CONVERTED' ? 'border-primary/40 bg-primary/[0.03] ring-1 ring-primary/15' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">
              {hasPathology ? t('Converted to order') : t('Completed visits')}
            </span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-12" /> : <AnimatedNumber value={s?.converted ?? 0} />}
            </p>
            <p className={cn('mt-1.5 truncate text-[11px]', cancelledOrNoShow > 0 ? 'text-danger' : 'text-muted')}>
              {cancelledOrNoShow > 0
                ? t('{cancelled} cancelled · {noShow} no-show', {
                    cancelled: s?.cancelled ?? 0,
                    noShow: s?.noShow ?? 0,
                  })
                : t('No cancellations or no-shows')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-400 sm:h-9 sm:w-9">
            <CheckCircle2 className="h-4 w-4" aria-hidden />
          </span>
        </button>
      </div>

      <Card>
        {/* Top Quick-Date Strip + Result Counter + Page Size */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/80 bg-surface-muted/25 px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Calendar className="mr-0.5 h-3.5 w-3.5 text-muted" aria-hidden />
            {(
              [
                { id: '', label: t('All time') },
                { id: 'today', label: t('Today') },
                { id: 'tomorrow', label: t('Tomorrow') },
                { id: '7d', label: t('Next 7 days') },
                { id: 'month', label: t('This month') },
                { id: 'custom', label: t('Custom') },
              ] as { id: DatePreset; label: string }[]
            ).map((preset) => {
              const active = params.datePreset === preset.id;
              return (
                <button
                  key={preset.id || 'all'}
                  type="button"
                  onClick={() =>
                    set({
                      datePreset: preset.id,
                      ...(preset.id !== 'custom' ? { from: '', to: '' } : {}),
                    })
                  }
                  className={cn(
                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-primary text-primary-foreground shadow-sm'
                      : 'text-muted-foreground hover:bg-surface hover:text-foreground',
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
            {params.datePreset === 'custom' && (
              <div className="ml-1 flex flex-wrap items-center gap-1.5">
                <input
                  type="date"
                  aria-label={t('Scheduled from')}
                  value={params.from}
                  onChange={(e) => set({ from: e.target.value })}
                  className="h-7 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
                />
                <span className="text-xs text-muted">→</span>
                <input
                  type="date"
                  aria-label={t('Scheduled to')}
                  value={params.to}
                  onChange={(e) => set({ to: e.target.value })}
                  className="h-7 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
                />
              </div>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="tabular-nums font-medium">
              {totalMatching > 0
                ? t('Showing {start}–{end} of {total}', { start: startRow, end: endRow, total: totalMatching })
                : t('0 matching appointments')}
            </span>
            <select
              aria-label={t('Rows per page')}
              value={String(pageSize)}
              onChange={(e) => set({ size: Number(e.target.value), page: 1 })}
              className="h-7 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
            >
              {PAGE_SIZE_OPTIONS.map((n) => (
                <option key={n} value={n}>
                  {n} / {t('page')}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Multi-facet Filter Toolbar */}
        <div className="grid grid-cols-1 gap-2.5 border-b border-border p-3.5 sm:flex sm:flex-wrap sm:items-center">
          <div className="w-full sm:min-w-[15rem] sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by appt #, patient, MRN, phone or reason')}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:contents">
            {canReadDoctors && doctors.length > 0 && (
              <Select
                aria-label={t('Filter by doctor')}
                className="w-full sm:w-48"
                options={[
                  { value: '', label: t('All doctors') },
                  ...doctors.map((d) => ({ value: String(d.id), label: d.fullName })),
                ]}
                value={params.doctorId}
                onChange={(e) => set({ doctorId: e.target.value })}
              />
            )}
            <Select
              aria-label={t('Filter by status')}
              className="w-full sm:w-44"
              options={[
                { value: '', label: t('All statuses') },
                { value: 'SCHEDULED', label: t('Scheduled') },
                { value: 'CHECKED_IN', label: t('Checked in') },
                { value: 'CONVERTED', label: hasPathology ? t('Converted to order') : t('Completed') },
                { value: 'CANCELLED', label: t('Cancelled') },
                { value: 'NO_SHOW', label: t('No-show') },
              ]}
              value={params.status}
              onChange={(e) => set({ status: e.target.value })}
            />
            {isHq && branches.length > 1 && (
              <Select
                aria-label={t('Filter by branch')}
                className="w-full sm:w-44"
                options={[
                  { value: '', label: t('All branches') },
                  ...branches.map((b) => ({ value: String(b.id), label: b.name })),
                ]}
                value={params.branchId}
                onChange={(e) => set({ branchId: e.target.value })}
              />
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:contents">
            <button
              type="button"
              onClick={() => set({ status: params.status === 'SCHEDULED' ? '' : 'SCHEDULED' })}
              className={cn(
                'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors sm:flex-none',
                params.status === 'SCHEDULED'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-input bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground',
              )}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden />
              {t('Upcoming')}
            </button>
            <button
              type="button"
              onClick={() => set({ status: params.status === 'CHECKED_IN' ? '' : 'CHECKED_IN' })}
              className={cn(
                'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors sm:flex-none',
                params.status === 'CHECKED_IN'
                  ? 'border-warning/50 bg-warning/10 text-warning'
                  : 'border-input bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground',
              )}
            >
              <UserCheck className="h-3.5 w-3.5" aria-hidden />
              {t('Checked in')}
            </button>
          </div>
        </div>

        <ActiveFilterBar chips={activeChips} onClearAll={clearAllFilters} />

        {loading && !data ? (
          <TableSkeleton columns={columns.length} />
        ) : error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : data && data.content.length === 0 ? (
          <EmptyState
            title={t('No appointments found')}
            message={hasFilters ? t('Adjust or clear filters to see all appointments.') : t('Book the first appointment.')}
            action={
              hasFilters ? (
                <Button variant="secondary" onClick={clearAllFilters}>
                  {t('Clear filters')}
                </Button>
              ) : canWrite ? (
                <Button onClick={() => setFormOpen(true)}>{t('New appointment')}</Button>
              ) : undefined
            }
          />
        ) : (
          data && (
            <>
              <DataTable
                columns={columns}
                rows={data.content}
                rowKey={(a) => a.id}
                sort={params.sort}
                onSortChange={(nextSort) => set({ sort: nextSort, page: 1 })}
                rowHref={(a) => `/app/appointments/${a.id}`}
                onRowClick={(a) => navigate(`/app/appointments/${a.id}`)}
              />
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            </>
          )
        )}
      </Card>

      {/* Quick-View Slide-Over Drawer */}
      <Drawer
        open={peekId != null}
        onClose={() => setPeekId(null)}
        title={peekDetailQ.data?.appointmentNumber ?? t('Appointment details')}
      >
        {peekDetailQ.loading && !peekDetailQ.data ? (
          <LoadingState label={t('Loading appointment…')} />
        ) : peekDetailQ.error ? (
          <ErrorState message={peekDetailQ.error} onRetry={peekDetailQ.refetch} />
        ) : (
          peekDetailQ.data && (
            <div className="space-y-5">
              <div className="flex items-start justify-between gap-3 rounded-xl border border-border bg-surface-muted/30 p-3.5">
                <div className="min-w-0">
                  <p className="truncate text-base font-semibold text-foreground">{peekDetailQ.data.patientName}</p>
                  <p className="mt-0.5 font-mono text-xs text-muted">{peekDetailQ.data.patientMrn}</p>
                </div>
                <Badge tone={APPOINTMENT_STATUS_TONE[peekDetailQ.data.status]} variant="subtle" dot>
                  {statusLabel(peekDetailQ.data.status)}
                </Badge>
              </div>

              <div className="grid grid-cols-1 gap-3 text-sm">
                <div className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Calendar className="h-3.5 w-3.5" aria-hidden />
                    {t('Scheduled time')}
                  </div>
                  <p className="mt-1 font-medium text-foreground">{formatDateTime(peekDetailQ.data.scheduledAt)}</p>
                  {adToBs(peekDetailQ.data.scheduledAt) && (
                    <p className="font-mono text-xs text-muted">{adToBs(peekDetailQ.data.scheduledAt)!.formatted} BS</p>
                  )}
                </div>

                <div className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted">
                    <Stethoscope className="h-3.5 w-3.5" aria-hidden />
                    {t('Assigned doctor')}
                  </div>
                  <p className="mt-1 font-medium text-foreground">{peekDetailQ.data.referringDoctorName ?? '—'}</p>
                  {peekDetailQ.data.branchName && (
                    <p className="text-xs text-muted">{peekDetailQ.data.branchName}</p>
                  )}
                </div>

                {peekDetailQ.data.reason && (
                  <div className="rounded-lg border border-border p-3">
                    <div className="text-xs font-medium text-muted">{t('Visit reason / notes')}</div>
                    <p className="mt-1 text-sm text-foreground">{peekDetailQ.data.reason}</p>
                  </div>
                )}

                {peekDetailQ.data.queuedVisitNumber && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-success/30 bg-success/5 p-3">
                    <div className="flex items-center gap-2 text-xs font-medium text-success">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />
                      <span>
                        {t('Already in {dept} queue', { dept: peekDetailQ.data.queuedDepartment ?? 'clinical' })} ·{' '}
                        <span className="font-mono font-semibold">{peekDetailQ.data.queuedVisitNumber}</span>
                      </span>
                    </div>
                  </div>
                )}

                {peekDetailQ.data.cancelReason && (
                  <div className="rounded-lg border border-danger/30 bg-danger/5 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-medium text-danger">
                      <XCircle className="h-3.5 w-3.5" aria-hidden />
                      {t('Cancellation reason')}
                    </div>
                    <p className="mt-1 text-sm text-foreground">{peekDetailQ.data.cancelReason}</p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {canWrite && peekDetailQ.data.status === 'SCHEDULED' && (
                  <Button
                    size="sm"
                    onClick={async () => {
                      const id = peekDetailQ.data!.id;
                      await appointmentsApi.checkIn(id);
                      toast.success(
                        canSendToQueue
                          ? t('Patient checked in & added to clinical queue')
                          : t('Patient checked in'),
                      );
                      peekDetailQ.refetch();
                      refreshAll();
                    }}
                  >
                    <UserCheck className="h-3.5 w-3.5" aria-hidden />
                    {t('Check in now')}
                  </Button>
                )}
                {peekDetailQ.data.queuedVisitNumber && peekDetailQ.data.queuedRoute ? (
                  <Button
                    size="sm"
                    variant="primary"
                    onClick={() => {
                      const route = peekDetailQ.data!.queuedRoute!;
                      setPeekId(null);
                      navigate(route);
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
                    {t('Open Queue ({visit})', { visit: peekDetailQ.data.queuedVisitNumber })}
                  </Button>
                ) : (
                  canWrite &&
                  canSendToQueue &&
                  (peekDetailQ.data.status === 'CHECKED_IN' || peekDetailQ.data.status === 'SCHEDULED') && (
                    <Button
                      size="sm"
                      variant={peekDetailQ.data.status === 'CHECKED_IN' ? 'primary' : 'secondary'}
                      loading={sendingQueueId === peekDetailQ.data.id}
                      onClick={async () => {
                        const id = peekDetailQ.data!.id;
                        setSendingQueueId(id);
                        try {
                          const res = await appointmentsApi.sendToQueue(id);
                          toast.success(
                            res.alreadyQueued
                              ? t('Already in {dept} queue ({visit})', {
                                  dept: res.department,
                                  visit: res.visitNumber,
                                })
                              : t('Sent to {dept} queue ({visit})', {
                                  dept: res.department,
                                  visit: res.visitNumber,
                                }),
                          );
                          setPeekId(null);
                          navigate(res.route);
                        } catch {
                          toast.error(t('Could not send patient to queue'));
                        } finally {
                          setSendingQueueId(null);
                        }
                      }}
                    >
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                      {t(primaryQueueLabel)}
                    </Button>
                  )
                )}
                {hasDental && !canSendToQueue && (
                  <Button size="sm" variant="secondary" onClick={() => navigate('/app/dental')}>
                    {t('Open Dental Desk')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => navigate(`/app/appointments/${peekDetailQ.data!.id}`)}
                >
                  {t('Full details')}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </Button>
              </div>
            </div>
          )
        )}
      </Drawer>

      <AppointmentFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        appointment={null}
        onSaved={refreshAll}
      />
    </>
  );
}
