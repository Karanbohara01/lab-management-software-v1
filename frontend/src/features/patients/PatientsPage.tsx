import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ClipboardPlus,
  Download,
  Eye,
  Mail,
  MapPin,
  Phone,
  PhoneOff,
  Plus,
  ShieldAlert,
  Star,
  Stethoscope,
  Upload,
  User,
  UserPlus,
  Users,
} from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { SearchInput } from '@/components/ui/SearchInput';
import { Select } from '@/components/ui/Select';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { ActiveFilterBar, type ActiveFilterChip } from '@/components/ui/ActiveFilterBar';
import { Drawer } from '@/components/ui/Drawer';
import { Pagination } from '@/components/ui/Pagination';
import { ErrorState, EmptyState, LoadingState } from '@/components/ui/PageState';
import { Skeleton } from '@/components/ui/Skeleton';
import { AnimatedNumber } from '@/components/ui/motion';
import { useListParams, useSearchInput } from '@/hooks/useListParams';
import { useQuery } from '@/hooks/useQuery';
import { useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { branchesApi, type Branch } from '@/features/branches/api';
import { ordersApi } from '@/features/orders/api';
import { ORDER_STATUS_TONE } from '@/features/orders/types';
import { formatMoney } from '@/lib/money';
import { adToBs } from '@/lib/nepaliDate';
import { exportCsv, exportExcel } from '@/lib/exportData';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/cn';
import { patientsApi } from './api';
import type { Gender, PatientCategory, PatientListItem } from './types';
import { PATIENT_CATEGORIES, categoryLabel, tOpts } from './constants';
import { formatAge, formatDate } from './format';
import { useT } from '@/i18n';

const PAGE_SIZE_OPTIONS = [20, 50, 100] as const;

function coercePageSize(size: number): number {
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(size) ? size : 20;
}

type DatePreset = '' | 'today' | '7d' | 'month' | 'custom';
type StatusFilter = '' | 'ACTIVE' | 'INACTIVE' | 'DECEASED';

const PARAMS = {
  q: '',
  category: '',
  gender: '',
  status: '',
  branchId: '',
  vipOnly: false,
  missingPhoneOnly: false,
  datePreset: '' as DatePreset,
  from: '',
  to: '',
  sort: 'createdAt,desc',
  page: 1,
  size: 20,
};

function toIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function resolveDateRange(preset: DatePreset, customFrom: string, customTo: string): { from?: string; to?: string } {
  const now = new Date();
  if (preset === 'today') {
    const today = toIsoDate(now);
    return { from: today, to: today };
  }
  if (preset === '7d') {
    const start = new Date(now);
    start.setDate(start.getDate() - 6);
    return { from: toIsoDate(start), to: toIsoDate(now) };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { from: toIsoDate(start), to: toIsoDate(now) };
  }
  if (preset === 'custom') {
    return { from: customFrom || undefined, to: customTo || undefined };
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

function genderBadgeClasses(gender: Gender): string {
  if (gender === 'FEMALE') return 'bg-pink-500/10 text-pink-700 dark:text-pink-300 ring-1 ring-pink-500/20';
  if (gender === 'MALE') return 'bg-sky-500/10 text-sky-700 dark:text-sky-300 ring-1 ring-sky-500/20';
  return 'bg-surface-muted text-muted-foreground ring-1 ring-border';
}

function avatarTone(gender: Gender): string {
  if (gender === 'FEMALE') return 'bg-pink-500/10 text-pink-700 dark:text-pink-300';
  if (gender === 'MALE') return 'bg-primary/10 text-primary';
  return 'bg-surface-muted text-muted-foreground';
}

const EXPORT_COLUMNS: { key: keyof PatientListItem; header: string }[] = [
  { key: 'mrn', header: 'MRN' },
  { key: 'fullName', header: 'FullName' },
  { key: 'gender', header: 'Gender' },
  { key: 'ageYears', header: 'AgeYears' },
  { key: 'phone', header: 'Phone' },
  { key: 'email', header: 'Email' },
  { key: 'category', header: 'Category' },
  { key: 'referringDoctorName', header: 'ReferringDoctor' },
  { key: 'branchName', header: 'Branch' },
  { key: 'active', header: 'Active' },
  { key: 'vip', header: 'VIP' },
  { key: 'dataCompleteness', header: 'CompletenessPct' },
  { key: 'createdAt', header: 'RegisteredAt' },
];

export function PatientsPage() {
  const t = useT();
  const navigate = useNavigateFrom();
  const toast = useToast();
  const { hasPermission, user } = useAuth();
  const { hasOpd, hasAnyHospitalModule } = useModuleAccess();
  const canWrite = hasPermission(PERMISSIONS.PATIENT_WRITE);
  const canImport = hasPermission(PERMISSIONS.PATIENT_IMPORT);
  const canCreateOrder = hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canStartOpd = hasOpd && hasPermission(PERMISSIONS.OPD_WRITE);
  const canReadOrders = hasPermission(PERMISSIONS.LAB_ORDER_READ);
  const isHq = !user?.homeBranchId;

  const { params, set } = useListParams(PARAMS);
  const [search, setSearch] = useSearchInput(params.q, (q) => set({ q }, { replace: true }));
  const [branches, setBranches] = useState<Branch[]>([]);
  const [peekPatientId, setPeekPatientId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    if (isHq) branchesApi.list(true).then(setBranches).catch(() => {});
  }, [isHq]);

  const dateRange = resolveDateRange(params.datePreset as DatePreset, params.from, params.to);
  const branchIdNum = params.branchId ? Number(params.branchId) : undefined;
  const pageSize = coercePageSize(params.size);

  const summaryQ = useQuery(
    () => patientsApi.summary(branchIdNum),
    [branchIdNum],
  );

  const { data, loading, error, refetch } = useQuery(
    () =>
      patientsApi.list({
        query: params.q || undefined,
        category: (params.category as PatientCategory) || undefined,
        activeOnly: false,
        status: (params.status as StatusFilter) || undefined,
        gender: (params.gender as Gender) || undefined,
        vipOnly: params.vipOnly || undefined,
        missingPhoneOnly: params.missingPhoneOnly || undefined,
        from: dateRange.from,
        to: dateRange.to,
        branchId: branchIdNum,
        sort: params.sort || 'createdAt,desc',
        page: params.page - 1,
        size: pageSize,
      }),
    [
      params.q,
      params.category,
      params.status,
      params.gender,
      params.vipOnly,
      params.missingPhoneOnly,
      dateRange.from,
      dateRange.to,
      branchIdNum,
      params.sort,
      params.page,
      pageSize,
    ],
  );

  const peekDetailQ = useQuery(
    () => (peekPatientId != null ? patientsApi.get(peekPatientId) : Promise.resolve(null)),
    [peekPatientId],
  );
  const peekOrdersQ = useQuery(
    () =>
      peekPatientId != null && canReadOrders
        ? ordersApi
            .list({ patientId: peekPatientId, size: 6 })
            .then((r) => r.content)
            .catch(() => [])
        : Promise.resolve([]),
    [peekPatientId, canReadOrders],
  );

  const clearAllFilters = () => {
    setSearch('');
    set({
      q: '',
      category: '',
      gender: '',
      status: '',
      branchId: '',
      vipOnly: false,
      missingPhoneOnly: false,
      datePreset: '',
      from: '',
      to: '',
    });
  };

  const handleExport = async (format: 'csv' | 'xls') => {
    setExporting(true);
    try {
      const res = await patientsApi.list({
        query: params.q || undefined,
        category: (params.category as PatientCategory) || undefined,
        activeOnly: false,
        status: (params.status as StatusFilter) || undefined,
        gender: (params.gender as Gender) || undefined,
        vipOnly: params.vipOnly || undefined,
        missingPhoneOnly: params.missingPhoneOnly || undefined,
        from: dateRange.from,
        to: dateRange.to,
        branchId: branchIdNum,
        sort: params.sort || 'createdAt,desc',
        page: 0,
        size: 500,
      });
      const stamp = toIsoDate(new Date());
      const rows = res.content as unknown as Record<string, unknown>[];
      const cols = EXPORT_COLUMNS as { key: string; header: string }[];
      if (format === 'csv') {
        exportCsv(rows, cols, `patients-${stamp}.csv`);
      } else {
        exportExcel(rows, cols, 'Patients', `patients-${stamp}.xls`);
      }
      toast.success(t('Exported {count} patient(s)', { count: res.content.length }));
    } catch {
      toast.error(t('Unable to export patients'));
    } finally {
      setExporting(false);
    }
  };

  const activeChips: ActiveFilterChip[] = [
    ...(params.q
      ? [{ key: 'q', label: t('Search'), value: params.q, onRemove: () => { setSearch(''); set({ q: '' }); } }]
      : []),
    ...(params.category
      ? [{ key: 'category', label: t('Category'), value: categoryLabel(params.category as PatientCategory), onRemove: () => set({ category: '' }) }]
      : []),
    ...(params.gender
      ? [{ key: 'gender', label: t('Gender'), value: params.gender === 'MALE' ? t('Male') : params.gender === 'FEMALE' ? t('Female') : t('Other'), onRemove: () => set({ gender: '' }) }]
      : []),
    ...(params.status
      ? [{ key: 'status', label: t('Status'), value: params.status === 'ACTIVE' ? t('Active') : params.status === 'INACTIVE' ? t('Inactive') : t('Deceased'), onRemove: () => set({ status: '' }) }]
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
          label: t('Registered'),
          value:
            params.datePreset === 'today'
              ? t('Today')
              : params.datePreset === '7d'
                ? t('Last 7 days')
                : params.datePreset === 'month'
                  ? t('This month')
                  : `${params.from || '…'} → ${params.to || '…'}`,
          onRemove: () => set({ datePreset: '', from: '', to: '' }),
        }]
      : []),
    ...(params.vipOnly
      ? [{ key: 'vip', label: t('Priority'), value: t('VIP only'), onRemove: () => set({ vipOnly: false }) }]
      : []),
    ...(params.missingPhoneOnly
      ? [{ key: 'phone', label: t('Contact'), value: t('Missing phone'), onRemove: () => set({ missingPhoneOnly: false }) }]
      : []),
  ];

  const hasFilters = activeChips.length > 0;
  const s = summaryQ.data;
  const missingPhoneCount = s ? Math.max(0, s.total - s.withPhone) : 0;
  const phonePct = s && s.total > 0 ? Math.round((s.withPhone / s.total) * 100) : 0;

  const columns: Column<PatientListItem>[] = [
    {
      key: 'mrn',
      header: 'MRN',
      sortKey: 'mrn',
      cell: (p) => (
        <span className="inline-flex rounded bg-surface-muted/80 px-1.5 py-0.5 font-mono text-xs font-semibold text-primary">
          {p.mrn}
        </span>
      ),
    },
    {
      key: 'name',
      header: t('Patient'),
      sortKey: 'fullName',
      cell: (p) => (
        <div className="flex items-center gap-2.5">
          <span
            className={cn(
              'hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-bold sm:inline-flex',
              avatarTone(p.gender),
            )}
            aria-hidden
          >
            {initialsOf(p.fullName)}
          </span>
          <div className="min-w-0">
            <span className="flex items-center gap-1.5">
              <span className="truncate font-semibold text-foreground">
                {p.salutation ? `${p.salutation} ` : ''}
                {p.fullName}
              </span>
              {p.vip && <Star className="h-3.5 w-3.5 shrink-0 fill-warning text-warning" aria-label="VIP" />}
              {p.confidential && <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-danger" aria-label="Confidential" />}
            </span>
            {p.email && <span className="block truncate text-[11px] text-muted">{p.email}</span>}
          </div>
        </div>
      ),
    },
    {
      key: 'demo',
      header: t('Age / Sex'),
      sortKey: 'dateOfBirth',
      cell: (p) => (
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-medium tabular-nums text-foreground">{formatAge(p.ageYears)}</span>
          <span className={cn('inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold', genderBadgeClasses(p.gender))}>
            {p.gender[0]}
          </span>
        </span>
      ),
    },
    {
      key: 'phone',
      header: t('Phone'),
      cell: (p) =>
        p.phone ? (
          <a
            href={`tel:${p.phone}`}
            onClick={(e) => e.stopPropagation()}
            className="inline-flex items-center gap-1 font-mono text-xs text-foreground hover:text-primary hover:underline"
          >
            <Phone className="h-3 w-3 text-muted" aria-hidden />
            {p.phone}
          </a>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-muted/70">
            <PhoneOff className="h-3 w-3" aria-hidden />
            {t('No phone')}
          </span>
        ),
      hideOnMobile: true,
    },
    {
      key: 'category',
      header: t('Category & Referrer'),
      sortKey: 'category',
      cell: (p) => (
        <div className="leading-tight">
          <span className="block text-xs font-medium text-foreground">{categoryLabel(p.category)}</span>
          <span className="block truncate text-[11px] text-muted">
            {p.referringDoctorName ?? (p.payerType && p.payerType !== 'SELF' ? p.payerType : t('Self'))}
          </span>
        </div>
      ),
      hideOnMobile: true,
    },
    {
      key: 'registered',
      header: t('Registered'),
      sortKey: 'createdAt',
      cell: (p) => (
        <div className="leading-tight whitespace-nowrap">
          <span className="block text-xs text-foreground">{formatDate(p.createdAt)}</span>
          {adToBs(p.createdAt) && (
            <span className="block font-mono text-[10px] text-muted">{adToBs(p.createdAt)!.formatted} BS</span>
          )}
        </div>
      ),
      hideOnMobile: true,
    },
    {
      key: 'completeness',
      header: t('Profile'),
      hideOnMobile: true,
      cell: (p) => (
        <div className="flex items-center gap-1.5" title={`${p.dataCompleteness}%`}>
          <div className="h-1.5 w-12 overflow-hidden rounded-full bg-surface-muted">
            <div
              className={cn(
                'h-full rounded-full',
                p.dataCompleteness >= 80
                  ? 'bg-success'
                  : p.dataCompleteness >= 50
                    ? 'bg-warning'
                    : 'bg-muted/60',
              )}
              style={{ width: `${Math.min(100, Math.max(0, p.dataCompleteness))}%` }}
            />
          </div>
          <span className="font-mono text-[11px] tabular-nums text-muted">{p.dataCompleteness}%</span>
        </div>
      ),
    },
    ...(isHq && branches.length > 1
      ? [
          {
            key: 'branch',
            header: t('Branch'),
            hideOnMobile: true,
            cell: (p: PatientListItem) => <span className="text-xs text-muted">{p.branchName ?? '—'}</span>,
          } as Column<PatientListItem>,
        ]
      : []),
    {
      key: 'status',
      header: t('Status'),
      cell: (p) =>
        p.deceased ? (
          <Badge tone="neutral" variant="subtle">{t('Deceased')}</Badge>
        ) : (
          <Badge tone={p.active ? 'success' : 'neutral'} variant="subtle" dot={p.active}>
            {t(p.active ? 'Active' : 'Inactive')}
          </Badge>
        ),
    },
    {
      key: 'actions',
      header: '',
      className: 'w-20 text-right',
      cell: (p) => (
        <div className="inline-flex items-center justify-end gap-1">
          {canStartOpd && p.active && !p.deceased && (
            <button
              type="button"
              onClick={() => navigate(`/app/opd?patientId=${p.id}`)}
              title={t('Start OPD visit')}
              aria-label={t('Start OPD visit for {name}', { name: p.fullName })}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-60 transition-all hover:bg-rose-500/10 hover:text-rose-600 group-hover:opacity-100 focus:opacity-100"
            >
              <Stethoscope className="h-4 w-4" aria-hidden />
            </button>
          )}
          {canCreateOrder && p.active && !p.deceased && (
            <button
              type="button"
              onClick={() => navigate(`/app/orders/new?patientId=${p.id}`)}
              title={t('New lab order')}
              aria-label={t('New lab order for {name}', { name: p.fullName })}
              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-60 transition-all hover:bg-primary/10 hover:text-primary group-hover:opacity-100 focus:opacity-100"
            >
              <ClipboardPlus className="h-4 w-4" aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={() => setPeekPatientId(p.id)}
            title={t('Quick view')}
            aria-label={t('Quick view {name}', { name: p.fullName })}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-muted opacity-60 transition-all hover:bg-primary/10 hover:text-primary group-hover:opacity-100 focus:opacity-100"
          >
            <Eye className="h-4 w-4" aria-hidden />
          </button>
        </div>
      ),
    },
  ];

  const totalMatching = data?.totalElements ?? 0;
  const startRow = totalMatching === 0 ? 0 : (data?.page ?? 0) * pageSize + 1;
  const endRow = Math.min(totalMatching, ((data?.page ?? 0) + 1) * pageSize);

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="patients"
        title={t('Patients')}
        description={t(
          hasAnyHospitalModule
            ? 'Register patients and open their 360° clinical record across OPD, IPD, diagnostics, pharmacy, and billing.'
            : 'Register patients and open a longitudinal view of their orders, invoices and reports.',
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
            {canImport && (
              <Button size="sm" variant="secondary" onClick={() => navigate('/app/patients/import')}>
                <Upload className="h-3.5 w-3.5" aria-hidden />
                {t('Import patients')}
              </Button>
            )}
            {canWrite && (
              <Button size="sm" onClick={() => navigate('/app/patients/new')}>
                <Plus className="h-4 w-4" aria-hidden />
                {t('Register patient')}
              </Button>
            )}
          </div>
        }
      />

      {/* Interactive Patient Registry KPI Strip */}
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
            <span className="block truncate text-xs font-medium text-muted">{t('Total patients')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-16" /> : <AnimatedNumber value={s?.total ?? totalMatching} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {s
                ? `${s.active} ${t('active')} · M ${s.male} · F ${s.female}`
                : t('All registered records')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary sm:h-9 sm:w-9">
            <Users className="h-4 w-4" aria-hidden />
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
            <span className="block truncate text-xs font-medium text-muted">{t('Registered today')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-12" /> : <AnimatedNumber value={s?.registeredToday ?? 0} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {t('{count} this month', { count: s?.registeredThisMonth ?? 0 })}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success sm:h-9 sm:w-9">
            <UserPlus className="h-4 w-4" aria-hidden />
          </span>
        </button>

        <button
          type="button"
          onClick={() => set({ missingPhoneOnly: !params.missingPhoneOnly })}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            params.missingPhoneOnly ? 'border-warning/50 bg-warning/[0.04] ring-1 ring-warning/20' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{t('Phone on file')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <>
                  <AnimatedNumber value={phonePct} format={(n) => `${Math.round(n)}%`} />
                </>
              )}
            </p>
            <p className={cn('mt-1.5 truncate text-[11px]', missingPhoneCount > 0 ? 'text-warning' : 'text-muted')}>
              {missingPhoneCount > 0
                ? t('{count} missing phone · click to review', { count: missingPhoneCount })
                : t('Every patient has a phone number')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning sm:h-9 sm:w-9">
            <Phone className="h-4 w-4" aria-hidden />
          </span>
        </button>

        <button
          type="button"
          onClick={() => set({ vipOnly: !params.vipOnly })}
          className={cn(
            'group flex min-w-0 items-start justify-between gap-2 rounded-xl border bg-surface p-3 text-left shadow-card transition-all hover:border-primary/40 hover:shadow-card-hover sm:p-3.5',
            params.vipOnly ? 'border-primary/40 bg-primary/[0.03] ring-1 ring-primary/15' : 'border-border',
          )}
        >
          <div className="min-w-0">
            <span className="block truncate text-xs font-medium text-muted">{t('VIP & priority')}</span>
            <p className="mt-1 text-price tabular-nums text-foreground">
              {summaryQ.loading && !s ? <Skeleton className="h-7 w-12" /> : <AnimatedNumber value={s?.vip ?? 0} />}
            </p>
            <p className="mt-1.5 truncate text-[11px] text-muted">
              {s && (s.inactive > 0 || s.deceased > 0)
                ? `${s.inactive} ${t('inactive')} · ${s.deceased} ${t('deceased')}`
                : t('Click to filter VIP patients')}
            </p>
          </div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 sm:h-9 sm:w-9">
            <Star className="h-4 w-4" aria-hidden />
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
                { id: '7d', label: t('Last 7 days') },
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
                  aria-label={t('Registered from')}
                  value={params.from}
                  onChange={(e) => set({ from: e.target.value })}
                  className="h-7 rounded-md border border-input bg-surface px-2 text-xs text-foreground"
                />
                <span className="text-xs text-muted">→</span>
                <input
                  type="date"
                  aria-label={t('Registered to')}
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
                : t('0 matching patients')}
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
          <div className="w-full sm:min-w-[14rem] sm:max-w-xs sm:flex-1">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t('Search by name, MRN, phone or email')}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:contents">
            <Select
              aria-label={t('Filter by category')}
              className="w-full sm:w-44"
              options={[{ value: '', label: t('All categories') }, ...tOpts(PATIENT_CATEGORIES)]}
              value={params.category}
              onChange={(e) => set({ category: e.target.value })}
            />
            <Select
              aria-label={t('Filter by gender')}
              className="w-full sm:w-36"
              options={[
                { value: '', label: t('All genders') },
                { value: 'MALE', label: t('Male') },
                { value: 'FEMALE', label: t('Female') },
                { value: 'OTHER', label: t('Other') },
              ]}
              value={params.gender}
              onChange={(e) => set({ gender: e.target.value })}
            />
            <Select
              aria-label={t('Filter by status')}
              className="w-full sm:w-36"
              options={[
                { value: '', label: t('All statuses') },
                { value: 'ACTIVE', label: t('Active') },
                { value: 'INACTIVE', label: t('Inactive') },
                { value: 'DECEASED', label: t('Deceased') },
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
              onClick={() => set({ vipOnly: !params.vipOnly })}
              className={cn(
                'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors sm:flex-none',
                params.vipOnly
                  ? 'border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                  : 'border-input bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground',
              )}
            >
              <Star className={cn('h-3.5 w-3.5', params.vipOnly && 'fill-current')} aria-hidden />
              {t('VIP')}
            </button>
            <button
              type="button"
              onClick={() => set({ missingPhoneOnly: !params.missingPhoneOnly })}
              className={cn(
                'inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors sm:flex-none',
                params.missingPhoneOnly
                  ? 'border-warning/50 bg-warning/10 text-warning'
                  : 'border-input bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground',
              )}
            >
              <PhoneOff className="h-3.5 w-3.5" aria-hidden />
              {t('No phone')}
            </button>
          </div>
        </div>

        <ActiveFilterBar chips={activeChips} onClearAll={clearAllFilters} />

        {error ? (
          <ErrorState message={error} onRetry={refetch} />
        ) : (
          <>
            <DataTable
              columns={columns}
              rows={data?.content ?? []}
              rowKey={(p) => p.id}
              loading={loading && !data}
              sort={params.sort}
              onSortChange={(nextSort) => set({ sort: nextSort, page: 1 })}
              emptyState={
                <EmptyState
                  title={t('No patients found')}
                  message={
                    hasFilters
                      ? t('Try adjusting or clearing your active filters.')
                      : t('Register the first patient to get started.')
                  }
                  action={
                    hasFilters ? (
                      <Button variant="secondary" onClick={clearAllFilters}>
                        {t('Clear filters')}
                      </Button>
                    ) : canWrite ? (
                      <Button onClick={() => navigate('/app/patients/new')}>{t('Register patient')}</Button>
                    ) : undefined
                  }
                />
              }
              rowHref={(p) => `/app/patients/${p.id}`}
              onRowClick={(p) => navigate(`/app/patients/${p.id}`)}
            />
            {data && data.totalPages > 1 && (
              <Pagination
                page={data.page}
                totalPages={data.totalPages}
                totalElements={data.totalElements}
                onPageChange={(p) => set({ page: p + 1 })}
              />
            )}
          </>
        )}
      </Card>

      <Drawer
        open={peekPatientId != null}
        onClose={() => setPeekPatientId(null)}
        title={
          peekDetailQ.data
            ? `${peekDetailQ.data.salutation ? `${peekDetailQ.data.salutation} ` : ''}${peekDetailQ.data.fullName}`
            : t('Patient summary')
        }
        subtitle={
          peekDetailQ.data
            ? `${peekDetailQ.data.mrn} · ${formatAge(peekDetailQ.data.ageYears)} · ${peekDetailQ.data.gender}`
            : undefined
        }
        icon={<User className="h-4 w-4" aria-hidden />}
        badge={
          peekDetailQ.data ? (
            <Badge tone={peekDetailQ.data.active ? 'success' : 'neutral'} variant="subtle">
              {t(peekDetailQ.data.active ? 'Active' : 'Inactive')}
            </Badge>
          ) : undefined
        }
        footer={
          peekPatientId != null && (
            <>
              {canStartOpd && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const id = peekPatientId;
                    setPeekPatientId(null);
                    navigate(`/app/opd?patientId=${id}`);
                  }}
                >
                  <Stethoscope className="h-4 w-4" aria-hidden />
                  {t('Start OPD')}
                </Button>
              )}
              {canCreateOrder && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const id = peekPatientId;
                    setPeekPatientId(null);
                    navigate(`/app/orders/new?patientId=${id}`);
                  }}
                >
                  <ClipboardPlus className="h-4 w-4" aria-hidden />
                  {t('New lab order')}
                </Button>
              )}
              <Button
                size="sm"
                onClick={() => {
                  const id = peekPatientId;
                  setPeekPatientId(null);
                  navigate(`/app/patients/${id}`);
                }}
              >
                {t('Open full profile')}
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            </>
          )
        }
      >
        {peekDetailQ.loading && !peekDetailQ.data ? (
          <LoadingState label={t('Loading patient…')} />
        ) : peekDetailQ.error ? (
          <ErrorState message={peekDetailQ.error} onRetry={peekDetailQ.refetch} />
        ) : peekDetailQ.data ? (
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-muted/35 p-3.5 text-xs">
              <div>
                <span className="block text-muted">{t('Category')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {categoryLabel(peekDetailQ.data.category)}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Payer')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekDetailQ.data.payer?.name || peekDetailQ.data.payer?.type || 'SELF'}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Referred by')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {peekDetailQ.data.referringDoctorName ?? '—'}
                </span>
              </div>
              <div>
                <span className="block text-muted">{t('Registered')}</span>
                <span className="mt-0.5 block font-semibold text-foreground">
                  {formatDate(peekDetailQ.data.createdAt)}
                </span>
              </div>
            </div>

            <div className="space-y-2 text-sm">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">{t('Contact')}</p>
              <div className="space-y-1.5 rounded-xl border border-border p-3 text-xs">
                <p className="flex items-center gap-2 text-foreground">
                  <Phone className="h-3.5 w-3.5 text-muted" aria-hidden />
                  <span>{peekDetailQ.data.phone ?? '—'}</span>
                </p>
                {peekDetailQ.data.email && (
                  <p className="flex items-center gap-2 text-foreground">
                    <Mail className="h-3.5 w-3.5 text-muted" aria-hidden />
                    <span>{peekDetailQ.data.email}</span>
                  </p>
                )}
                {(peekDetailQ.data.address?.city || peekDetailQ.data.address?.line) && (
                  <p className="flex items-center gap-2 text-foreground">
                    <MapPin className="h-3.5 w-3.5 text-muted" aria-hidden />
                    <span>
                      {[peekDetailQ.data.address?.line, peekDetailQ.data.address?.city, peekDetailQ.data.address?.district]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </p>
                )}
              </div>
            </div>

            {canReadOrders && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted">
                    {t('Recent lab orders')} ({peekOrdersQ.data?.length ?? 0})
                  </p>
                </div>
                {peekOrdersQ.loading ? (
                  <LoadingState />
                ) : !peekOrdersQ.data || peekOrdersQ.data.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-xs text-muted">
                    {t('No lab orders recorded yet.')}
                  </p>
                ) : (
                  <ul className="divide-y divide-border rounded-xl border border-border">
                    {peekOrdersQ.data.slice(0, 6).map((order) => (
                      <li key={order.id}>
                        <button
                          type="button"
                          onClick={() => {
                            setPeekPatientId(null);
                            navigate(`/app/orders/${order.id}`);
                          }}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-surface-muted/50"
                        >
                          <div className="min-w-0">
                            <p className="font-mono font-semibold text-foreground">{order.orderNumber}</p>
                            <p className="text-[11px] text-muted">
                              {formatDate(order.orderedAt)} · {order.itemCount} {t('test(s)')}
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="font-semibold tabular-nums text-foreground">
                              {formatMoney(order.totalAmount)}
                            </span>
                            <Badge tone={ORDER_STATUS_TONE[order.status]} variant="subtle">
                              {order.status}
                            </Badge>
                          </div>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        ) : null}
      </Drawer>
    </>
  );
}
