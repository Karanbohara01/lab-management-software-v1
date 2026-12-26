import type { ComponentType } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  BedDouble,
  BookOpen,
  Calendar,
  ChevronRight,
  ClipboardPlus,
  Clock,
  FileText,
  Package,
  Pill,
  RotateCw,
  ScanLine,
  Stethoscope,
  UserPlus,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { getLocale, LOCALE_TAG, translate, useT } from '@/i18n';
import type { DashboardSummary, HospitalOverview } from '../api';
import type { DashboardRange } from './DashboardHeader';
import type { OpdStats } from '@/features/opd/types';
import type { DermStats } from '@/features/dermatology/types';
import type { DentalStats } from '@/features/dental/types';
import type { AnalyticsPoint } from '@/features/analytics/api';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPatientsIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from './DashboardFlatIcons';
import { FlatDentalDeskIcon, FlatDermDeskIcon } from '@/components/ui/SectionFlatIcons';
import { RevenueTrend } from './RevenueTrend';

const RANGES: { value: DashboardRange; label: string }[] = [
  { value: 1, label: 'Today' },
  { value: 7, label: '7d' },
  { value: 30, label: '30d' },
];

function getGreeting(): string {
  const h = new Date().getHours();
  const tr = (key: string) => translate(getLocale(), key);
  if (h < 12) return tr('Good morning');
  if (h < 17) return tr('Good afternoon');
  return tr('Good evening');
}

interface AppTile {
  id: string;
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  wellClass: string;
  badge?: number;
  badgeTone?: 'primary' | 'warning' | 'danger';
  allowed: boolean;
}

export interface MobileHospitalAppHomeProps {
  summary: DashboardSummary;
  hospital: HospitalOverview | null | undefined;
  opdStats: OpdStats | null | undefined;
  dermStats: DermStats | null | undefined;
  dentalStats: DentalStats | null | undefined;
  duesAmount: number;
  range: DashboardRange;
  onRangeChange: (r: DashboardRange) => void;
  refreshing: boolean;
  onRefresh: () => void;
  revenueByDay?: AnalyticsPoint[] | null;
}

/**
 * Native Mobile-App Home Hub for Hospital & Lab Administrators (`sm:hidden`).
 * Replaces stacked desktop banners, cut-off horizontal ribbons, and duplicate KPI/department
 * cards with a single unified hero card, 2x2 quick actions, live attention alerts, and a
 * 3-column iOS/Android-style icon-card app launcher grid.
 */
export function MobileHospitalAppHome({
  summary,
  hospital,
  opdStats,
  dermStats,
  dentalStats,
  duesAmount,
  range,
  onRangeChange,
  refreshing,
  onRefresh,
  revenueByDay,
}: MobileHospitalAppHomeProps) {
  const t = useT();
  const { user, hasPermission } = useAuth();
  const {
    hasOpd,
    hasIpd,
    hasRadiology,
    hasPharmacy,
    hasDermatology,
    hasDental,
    hasAnyHospitalModule,
  } = useModuleAccess();

  const firstName = user?.fullName?.trim().split(/\s+/)[0] ?? t('Admin');
  const todayLabel = new Date().toLocaleDateString(LOCALE_TAG[getLocale()], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });

  const opdWaiting = opdStats ? opdStats.waitingCount + opdStats.vitalsDoneCount : 0;
  const opdConsult = opdStats?.inConsultationCount ?? 0;
  const opdVisitsToday = opdStats?.totalVisitsToday ?? 0;
  const radPending = (hospital?.radiologyPendingAcquisitions ?? 0) + (hospital?.radiologyPendingReports ?? 0);
  const rxPending = hospital?.pharmacyPendingPrescriptions ?? 0;
  const pendingVerify = (summary.resultsPendingVerification ?? 0) + (summary.resultsPendingApproval ?? 0);

  // 2x2 Primary Quick Actions (thumb-first, zero horizontal clipping)
  const quickActions = [
    hasOpd && {
      label: t('OPD Check-In'),
      sub: t('Issue token'),
      to: '/app/opd',
      icon: Stethoscope,
      primary: true,
      iconBg: 'bg-primary text-primary-foreground',
    },
    hasPermission(PERMISSIONS.PATIENT_WRITE) && {
      label: t('Register Patient'),
      sub: t('New MRN'),
      to: '/app/patients/new',
      icon: UserPlus,
      primary: false,
      iconBg: 'bg-sky-500/12 text-sky-600 dark:text-sky-400 border border-sky-500/20',
    },
    hasPharmacy && {
      label: t('Pharmacy POS'),
      sub: t('Fast dispense'),
      to: '/app/pharmacy/pos',
      icon: Pill,
      primary: false,
      iconBg: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20',
    },
    hasPermission(PERMISSIONS.LAB_ORDER_WRITE) && {
      label: t('New Lab Order'),
      sub: t('Pathology test'),
      to: '/app/orders/new',
      icon: ClipboardPlus,
      primary: !hasOpd,
      iconBg: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20',
    },
    hasIpd && {
      label: t('Admit IPD'),
      sub: t('Assign ward bed'),
      to: '/app/ipd/admissions',
      icon: BedDouble,
      primary: false,
      iconBg: 'bg-violet-500/12 text-violet-600 dark:text-violet-400 border border-violet-500/20',
    },
    hasRadiology && {
      label: t('Radiology'),
      sub: t('Scan & report'),
      to: '/app/radiology',
      icon: ScanLine,
      primary: false,
      iconBg: 'bg-cyan-500/12 text-cyan-600 dark:text-cyan-400 border border-cyan-500/20',
    },
  ]
    .filter(
      (
        x,
      ): x is {
        label: string;
        sub: string;
        to: string;
        icon: typeof Stethoscope;
        primary: boolean;
        iconBg: string;
      } => Boolean(x),
    )
    .slice(0, 4);

  // Live Action-Needed Alert Cards (only shown when count > 0)
  const alerts = [
    summary.unresolvedCriticalResults > 0 && {
      id: 'critical',
      to: '/app/results',
      label: t('{n} Critical Lab Results', { n: summary.unresolvedCriticalResults }),
      sub: t('Immediate clinical review needed'),
      tone: 'danger' as const,
    },
    pendingVerify > 0 && hasPermission(PERMISSIONS.RESULT_READ) && {
      id: 'verify',
      to: '/app/results',
      label: t('{n} Results Pending Sign-Off', { n: pendingVerify }),
      sub: t('Awaiting verification or approval'),
      tone: 'warning' as const,
    },
    rxPending > 0 && hasPharmacy && {
      id: 'rx',
      to: '/app/pharmacy/prescriptions',
      label: t('{n} Pending Doctor e-Rx', { n: rxPending }),
      sub: t('Ready for pharmacy counter dispensing'),
      tone: 'warning' as const,
    },
    radPending > 0 && hasRadiology && {
      id: 'rad',
      to: '/app/radiology',
      label: t('{n} Radiology Studies Pending', { n: radPending }),
      sub: t('Acquisitions & radiologist reporting'),
      tone: 'info' as const,
    },
    opdWaiting > 0 && hasOpd && {
      id: 'opd',
      to: '/app/opd',
      label: t('{n} Patients Waiting in OPD', { n: opdWaiting }),
      sub: t('{c} currently in consultation', { c: opdConsult }),
      tone: 'info' as const,
    },
    duesAmount > 0 && hasPermission(PERMISSIONS.INVOICE_READ) && {
      id: 'dues',
      to: '/app/invoices',
      label: t('{amt} Outstanding Dues', { amt: formatMoney(duesAmount) }),
      sub: t('Tap to inspect unpaid invoices'),
      tone: 'danger' as const,
    },
  ].filter(Boolean) as Array<{
    id: string;
    to: string;
    label: string;
    sub: string;
    tone: 'danger' | 'warning' | 'info';
  }>;

  // Clinical Departments Icon Grid
  const clinicalApps: AppTile[] = (
    [
      {
        id: 'opd',
        label: t('OPD'),
        to: '/app/opd',
        icon: FlatDashOpdIcon,
        wellClass: 'bg-sky-500/10 border-sky-500/20',
        badge: opdWaiting + opdConsult,
        badgeTone: 'primary',
        allowed: hasOpd,
      },
      {
        id: 'ipd',
        label: t('IPD Beds'),
        to: '/app/ipd',
        icon: FlatDashIpdBedIcon,
        wellClass: 'bg-indigo-500/10 border-indigo-500/20',
        badge: hospital?.ipdActiveAdmissions ?? 0,
        badgeTone: 'primary',
        allowed: hasIpd,
      },
      {
        id: 'lab',
        label: t('Pathology'),
        to: '/app/orders',
        icon: FlatDashLabIcon,
        wellClass: 'bg-blue-500/10 border-blue-500/20',
        badge: summary.samplesInLab,
        badgeTone: 'primary',
        allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ),
      },
      {
        id: 'radiology',
        label: t('Radiology'),
        to: '/app/radiology',
        icon: FlatDashRadiologyIcon,
        wellClass: 'bg-cyan-500/10 border-cyan-500/20',
        badge: radPending,
        badgeTone: (hospital?.radiologyCriticalReports ?? 0) > 0 ? 'danger' : 'warning',
        allowed: hasRadiology,
      },
      {
        id: 'pharmacy',
        label: t('Pharmacy'),
        to: '/app/pharmacy',
        icon: FlatDashPharmacyIcon,
        wellClass: 'bg-emerald-500/10 border-emerald-500/20',
        badge: rxPending,
        badgeTone: 'warning',
        allowed: hasPharmacy,
      },
      {
        id: 'dermatology',
        label: t('Dermatology'),
        to: '/app/dermatology',
        icon: FlatDermDeskIcon,
        wellClass: 'bg-rose-500/10 border-rose-500/20',
        badge: dermStats?.totalVisitsToday ?? 0,
        badgeTone: 'primary',
        allowed: hasDermatology,
      },
      {
        id: 'dental',
        label: t('Dental'),
        to: '/app/dental',
        icon: FlatDentalDeskIcon,
        wellClass: 'bg-teal-500/10 border-teal-500/20',
        badge: dentalStats?.totalVisitsToday ?? 0,
        badgeTone: 'primary',
        allowed: hasDental,
      },
    ] satisfies AppTile[]
  ).filter((a) => a.allowed);

  // Operations, Billing & Admin Icon Grid
  const opsApps: AppTile[] = (
    [
      {
        id: 'patients',
        label: t('Patients'),
        to: '/app/patients',
        icon: FlatDashPatientsIcon,
        wellClass: 'bg-primary/10 border-primary/20',
        allowed: hasPermission(PERMISSIONS.PATIENT_READ),
      },
      {
        id: 'appointments',
        label: t('Bookings'),
        to: '/app/appointments',
        icon: Calendar,
        wellClass: 'bg-sky-500/10 border-sky-500/20 text-sky-600 dark:text-sky-400',
        badge: summary.todayAppointments,
        badgeTone: 'primary',
        allowed: hasPermission(PERMISSIONS.APPOINTMENT_READ),
      },
      {
        id: 'invoices',
        label: t('Billing'),
        to: '/app/invoices',
        icon: FlatDashDuesIcon,
        wellClass: 'bg-amber-500/10 border-amber-500/20',
        allowed: hasPermission(PERMISSIONS.INVOICE_READ),
      },
      {
        id: 'revenue',
        label: t('Revenue'),
        to: '/app/revenue',
        icon: FlatDashRevenueIcon,
        wellClass: 'bg-emerald-500/10 border-emerald-500/20',
        allowed: hasPermission(PERMISSIONS.INVOICE_READ),
      },
      {
        id: 'accounting',
        label: t('Ledger'),
        to: '/app/accounting',
        icon: BookOpen,
        wellClass: 'bg-violet-500/10 border-violet-500/20 text-violet-600 dark:text-violet-400',
        allowed: hasPermission(PERMISSIONS.ACCOUNTING_READ),
      },
      {
        id: 'inventory',
        label: t('Inventory'),
        to: '/app/inventory',
        icon: Package,
        wellClass: 'bg-orange-500/10 border-orange-500/20 text-orange-600 dark:text-orange-400',
        badge: summary.inventoryAlerts,
        badgeTone: 'danger',
        allowed: hasPermission(PERMISSIONS.INVENTORY_READ),
      },
      {
        id: 'reports',
        label: t('Reports'),
        to: '/app/reports',
        icon: FileText,
        wellClass: 'bg-indigo-500/10 border-indigo-500/20 text-indigo-600 dark:text-indigo-400',
        allowed: hasPermission(PERMISSIONS.REPORT_READ),
      },
      {
        id: 'hr',
        label: t('HR & Staff'),
        to: '/app/hr',
        icon: Users,
        wellClass: 'bg-slate-500/10 border-slate-500/20 text-slate-600 dark:text-slate-300',
        allowed: hasPermission(PERMISSIONS.HR_READ),
      },
    ] satisfies AppTile[]
  ).filter((a) => a.allowed);

  return (
    <div className="space-y-4 sm:hidden">
      {/* Native Mobile Hero Card: Greeting + Range Pill + 2x2 Glanceable Live KPIs */}
      <section className="overflow-hidden rounded-3xl border border-primary/25 bg-primary text-white shadow-card dark:border-border dark:bg-surface dark:text-foreground">
        <div className="flex items-start justify-between gap-2 px-4 pt-4 pb-3">
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-white/75 dark:text-muted-foreground">
              {todayLabel} · {user?.homeBranchName ?? (hasAnyHospitalModule ? t('Hospital') : t('Laboratory'))}
            </p>
            <h1 className="font-display text-lg font-bold tracking-tight truncate text-white dark:text-foreground">
              {getGreeting()}, {firstName}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <div className="inline-flex rounded-xl bg-white/15 p-0.5 ring-1 ring-white/15 dark:bg-surface-muted dark:ring-border">
              {RANGES.map((r) => (
                <button
                  key={r.value}
                  type="button"
                  onClick={() => onRangeChange(r.value)}
                  className={cn(
                    'rounded-lg px-2 py-1 text-[10px] font-bold transition-colors cursor-pointer',
                    range === r.value
                      ? 'bg-white text-primary shadow-xs dark:bg-primary dark:text-primary-foreground'
                      : 'text-white/80 dark:text-muted-foreground',
                  )}
                >
                  {t(r.label)}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={onRefresh}
              aria-label={t('Refresh dashboard')}
              className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/15 active:scale-95 dark:bg-surface-muted dark:text-foreground dark:ring-border cursor-pointer"
            >
              <RotateCw className={cn('h-3.5 w-3.5', refreshing && 'animate-spin')} />
            </button>
          </div>
        </div>

        {/* 2x2 Clean Glanceable Metrics inside Hero (Zero Truncation, Zero Duplication) */}
        <div className="grid grid-cols-2 gap-2 px-3 pb-3.5">
          <Link
            to="/app/revenue"
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t("Today's Revenue")}
              </span>
              <FlatDashRevenueIcon className="h-4 w-4 opacity-95" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums truncate text-white dark:text-foreground">
              {formatMoney(summary.todayRevenue)}
            </p>
            <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
              {duesAmount > 0 ? t('{amt} dues', { amt: formatMoney(duesAmount) }) : t('All cleared')}
            </p>
          </Link>

          {hasAnyHospitalModule && hasOpd ? (
            <Link
              to="/app/opd"
              className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                  {t('OPD Visits')}
                </span>
                <FlatDashOpdIcon className="h-4 w-4 opacity-95" />
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-white dark:text-foreground">{opdVisitsToday}</p>
              <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
                {t('{q} queue · {c} consult', { q: opdWaiting, c: opdConsult })}
              </p>
            </Link>
          ) : (
            <Link
              to="/app/orders"
              className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                  {t('Lab Orders')}
                </span>
                <FlatDashLabIcon className="h-4 w-4 opacity-95" />
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-white dark:text-foreground">{summary.todayOrders}</p>
              <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
                {t('{n} reports today', { n: summary.reportsToday })}
              </p>
            </Link>
          )}

          {hasAnyHospitalModule && hasIpd ? (
            <Link
              to="/app/ipd"
              className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                  {t('IPD Beds')}
                </span>
                <FlatDashIpdBedIcon className="h-4 w-4 opacity-95" />
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-white dark:text-foreground">
                {hospital?.ipdOccupiedBeds ?? 0} / {hospital?.ipdTotalBeds ?? 0}
              </p>
              <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
                {t('{n} active inpatients', { n: hospital?.ipdActiveAdmissions ?? 0 })}
              </p>
            </Link>
          ) : (
            <Link
              to="/app/samples"
              className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                  {t('Samples In Lab')}
                </span>
                <FlatDashLabIcon className="h-4 w-4 opacity-95" />
              </div>
              <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-white dark:text-foreground">{summary.samplesInLab}</p>
              <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
                {t('{n} pending collect', { n: summary.pendingCollection })}
              </p>
            </Link>
          )}

          <Link
            to="/app/patients"
            className="rounded-2xl bg-white/12 px-3 py-2.5 ring-1 ring-white/15 transition-transform active:scale-[0.98] dark:bg-surface-muted/60 dark:ring-border"
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/75 dark:text-muted-foreground">
                {t('Patients Today')}
              </span>
              <FlatDashPatientsIcon className="h-4 w-4 opacity-95" />
            </div>
            <p className="mt-1 font-mono text-base font-extrabold tabular-nums text-white dark:text-foreground">{summary.todayPatients}</p>
            <p className="text-[10px] text-white/75 dark:text-muted-foreground truncate">
              {t('{n} appointments', { n: summary.todayAppointments })}
            </p>
          </Link>
        </div>
      </section>

      {/* Thumb-First 2x2 Quick Actions */}
      {quickActions.length > 0 && (
        <section className="grid grid-cols-2 gap-2.5">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <Link
                key={act.to}
                to={act.to}
                className={cn(
                  'flex items-center gap-3 rounded-2xl border bg-surface p-3 shadow-card transition-transform active:scale-[0.97]',
                  act.primary ? 'border-primary/30' : 'border-border',
                )}
              >
                <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', act.iconBg)}>
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-foreground truncate">{act.label}</p>
                  <p className="text-[11px] text-muted truncate">{act.sub}</p>
                </div>
              </Link>
            );
          })}
        </section>
      )}

      {/* Live Attention Needed Queue */}
      {alerts.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between px-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">{t('Needs Attention')}</h2>
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-muted">
              <Clock className="h-3 w-3" /> {t('Live')}
            </span>
          </div>
          <div className="space-y-2">
            {alerts.slice(0, 4).map((alert) => (
              <Link
                key={alert.id}
                to={alert.to}
                className={cn(
                  'flex items-center justify-between gap-3 rounded-2xl border bg-surface px-3.5 py-2.5 shadow-xs transition-transform active:scale-[0.98]',
                  alert.tone === 'danger'
                    ? 'border-danger/30 bg-danger/[0.04]'
                    : alert.tone === 'warning'
                      ? 'border-warning/35 bg-warning/[0.05]'
                      : 'border-primary/25 bg-primary/[0.04]',
                )}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-xl',
                      alert.tone === 'danger'
                        ? 'bg-danger/15 text-danger'
                        : alert.tone === 'warning'
                          ? 'bg-warning/15 text-warning'
                          : 'bg-primary/15 text-primary',
                    )}
                  >
                    <AlertTriangle className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-foreground truncate">{alert.label}</p>
                    <p className="text-[11px] text-muted truncate">{alert.sub}</p>
                  </div>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted" />
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Clinical Departments — 3-Column Native App Icon Grid */}
      {clinicalApps.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">
              {t('Clinical Departments')}
            </h2>
            <span className="text-[10px] text-muted">
              {clinicalApps.length} {t('apps')}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {clinicalApps.map((app) => {
              const Icon = app.icon;
              return (
                <Link
                  key={app.id}
                  to={app.to}
                  className="relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-3.5 text-center shadow-card transition-transform active:scale-95"
                >
                  {app.badge !== undefined && app.badge > 0 && (
                    <span
                      className={cn(
                        'absolute right-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-extrabold text-white shadow-xs',
                        app.badgeTone === 'danger'
                          ? 'bg-danger'
                          : app.badgeTone === 'warning'
                            ? 'bg-warning'
                            : 'bg-primary',
                      )}
                    >
                      {app.badge > 99 ? '99+' : app.badge}
                    </span>
                  )}
                  <div className={cn('flex h-12 w-12 items-center justify-center rounded-2xl border', app.wellClass)}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="line-clamp-1 text-xs font-semibold leading-tight text-foreground">
                    {app.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Front Desk, Finance & Operations — 3-Column Native App Icon Grid */}
      {opsApps.length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-baseline justify-between px-1">
            <h2 className="text-[11px] font-bold uppercase tracking-wider text-muted">
              {t('Front Desk & Operations')}
            </h2>
            <span className="text-[10px] text-muted">
              {opsApps.length} {t('apps')}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5">
            {opsApps.map((app) => {
              const Icon = app.icon;
              return (
                <Link
                  key={app.id}
                  to={app.to}
                  className="relative flex flex-col items-center justify-center gap-2 rounded-2xl border border-border bg-surface p-3.5 text-center shadow-card transition-transform active:scale-95"
                >
                  {app.badge !== undefined && app.badge > 0 && (
                    <span
                      className={cn(
                        'absolute right-2 top-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 font-mono text-[10px] font-extrabold text-white shadow-xs',
                        app.badgeTone === 'danger'
                          ? 'bg-danger'
                          : app.badgeTone === 'warning'
                            ? 'bg-warning'
                            : 'bg-primary',
                      )}
                    >
                      {app.badge > 99 ? '99+' : app.badge}
                    </span>
                  )}
                  <div className={cn('flex h-12 w-12 items-center justify-center rounded-2xl border', app.wellClass)}>
                    <Icon className="h-6 w-6" />
                  </div>
                  <span className="line-clamp-1 text-xs font-semibold leading-tight text-foreground">
                    {app.label}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Compact Revenue Trend */}
      {revenueByDay && revenueByDay.length > 0 && (
        <RevenueTrend points={revenueByDay} days={range} />
      )}
    </div>
  );
}
