import type { ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  BookOpen,
  Calendar,
  FileText,
  FlaskConical,
  Home,
  Package,
  Search,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useT } from '@/i18n';
import {
  FlatDashDuesIcon,
  FlatDashIpdBedIcon,
  FlatDashLabIcon,
  FlatDashOpdIcon,
  FlatDashPatientsIcon,
  FlatDashPharmacyIcon,
  FlatDashRadiologyIcon,
  FlatDashRevenueIcon,
} from '@/features/dashboard/components/DashboardFlatIcons';
import { FlatDentalDeskIcon, FlatDermDeskIcon } from '@/components/ui/SectionFlatIcons';

interface DrawerTile {
  id: string;
  label: string;
  to: string;
  icon: ComponentType<{ className?: string }>;
  wellClass: string;
  allowed: boolean;
}

/**
 * Native slide-up Hospital & Lab App Launcher Bottom Sheet (`sm:hidden`).
 * Gives 1-tap icon-card access to every enabled hospital/pathology department from any page.
 */
export function HospitalAppDrawerSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const t = useT();
  const { pathname } = useLocation();
  const { hasPermission } = useAuth();
  const {
    hasOpd,
    hasIpd,
    hasRadiology,
    hasPharmacy,
    hasDermatology,
    hasDental,
    hasAnyHospitalModule,
  } = useModuleAccess();

  if (!open) return null;

  const clinicalTiles: DrawerTile[] = [
    {
      id: 'opd',
      label: t('OPD'),
      to: '/app/opd',
      icon: FlatDashOpdIcon,
      wellClass: 'bg-sky-500/10 border-sky-500/20',
      allowed: hasOpd,
    },
    {
      id: 'ipd',
      label: t('IPD Beds'),
      to: '/app/ipd',
      icon: FlatDashIpdBedIcon,
      wellClass: 'bg-indigo-500/10 border-indigo-500/20',
      allowed: hasIpd,
    },
    {
      id: 'orders',
      label: t('Pathology'),
      to: '/app/orders',
      icon: FlatDashLabIcon,
      wellClass: 'bg-blue-500/10 border-blue-500/20',
      allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ),
    },
    {
      id: 'samples',
      label: t('Samples'),
      to: '/app/samples',
      icon: FlaskConical,
      wellClass: 'bg-sky-500/10 border-sky-500/20 text-sky-600 dark:text-sky-400',
      allowed: hasPermission(PERMISSIONS.SAMPLE_READ),
    },
    {
      id: 'radiology',
      label: t('Radiology'),
      to: '/app/radiology',
      icon: FlatDashRadiologyIcon,
      wellClass: 'bg-cyan-500/10 border-cyan-500/20',
      allowed: hasRadiology,
    },
    {
      id: 'pharmacy',
      label: t('Pharmacy'),
      to: '/app/pharmacy',
      icon: FlatDashPharmacyIcon,
      wellClass: 'bg-emerald-500/10 border-emerald-500/20',
      allowed: hasPharmacy,
    },
    {
      id: 'dermatology',
      label: t('Dermatology'),
      to: '/app/dermatology',
      icon: FlatDermDeskIcon,
      wellClass: 'bg-rose-500/10 border-rose-500/20',
      allowed: hasDermatology,
    },
    {
      id: 'dental',
      label: t('Dental'),
      to: '/app/dental',
      icon: FlatDentalDeskIcon,
      wellClass: 'bg-teal-500/10 border-teal-500/20',
      allowed: hasDental,
    },
  ].filter((x) => x.allowed);

  const opsTiles: DrawerTile[] = [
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
    {
      id: 'settings',
      label: t('Settings'),
      to: '/app/settings',
      icon: Settings,
      wellClass: 'bg-slate-500/10 border-slate-500/20 text-slate-600 dark:text-slate-300',
      allowed: hasPermission(PERMISSIONS.SETTINGS_READ),
    },
  ].filter((x) => x.allowed);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-foreground/50 backdrop-blur-[2px] sm:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={hasAnyHospitalModule ? t('Hospital Apps') : t('Laboratory Apps')}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full flex-col overflow-hidden rounded-t-3xl border-t border-border bg-surface shadow-2xl"
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <span className="h-1 w-10 rounded-full bg-border" />
        </div>

        <div className="flex items-center justify-between border-b border-border px-4 pb-3 pt-1">
          <div>
            <h2 className="font-display text-base font-bold text-foreground">
              {hasAnyHospitalModule ? t('Hospital Apps') : t('Laboratory Apps')}
            </h2>
            <p className="text-[11px] text-muted">{t('Jump straight to any department')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-surface-muted text-muted-foreground active:scale-95"
            aria-label={t('Close')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          {/* Top Quick Actions */}
          <div className="grid grid-cols-2 gap-2">
            <Link
              to="/app"
              onClick={onClose}
              className={cn(
                'flex items-center justify-center gap-2 rounded-2xl border p-2.5 text-xs font-semibold active:scale-95',
                pathname === '/app'
                  ? 'border-primary/40 bg-primary/10 text-primary'
                  : 'border-border bg-surface-muted/60 text-foreground',
              )}
            >
              <Home className="h-4 w-4 text-primary" />
              <span>{t('App Home')}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                onClose();
                window.dispatchEvent(new CustomEvent('lims:open-command-palette'));
              }}
              className="flex items-center justify-center gap-2 rounded-2xl border border-border bg-surface-muted/60 p-2.5 text-xs font-semibold text-foreground active:scale-95"
            >
              <Search className="h-4 w-4 text-primary" />
              <span>{t('Quick Search')}</span>
            </button>
          </div>

          {clinicalTiles.length > 0 && (
            <div className="space-y-2">
              <p className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                {t('Clinical Departments')}
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {clinicalTiles.map((tile) => {
                  const Icon = tile.icon;
                  const active = pathname === tile.to || pathname.startsWith(`${tile.to}/`);
                  return (
                    <Link
                      key={tile.id}
                      to={tile.to}
                      onClick={onClose}
                      className={cn(
                        'flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-transform active:scale-95',
                        active
                          ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/25'
                          : 'border-border bg-surface',
                      )}
                    >
                      <div className={cn('flex h-11 w-11 items-center justify-center rounded-2xl border', tile.wellClass)}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="line-clamp-1 text-[11px] font-semibold leading-tight text-foreground">
                        {tile.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}

          {opsTiles.length > 0 && (
            <div className="space-y-2">
              <p className="px-0.5 text-[11px] font-bold uppercase tracking-wider text-muted">
                {t('Operations & Finance')}
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {opsTiles.map((tile) => {
                  const Icon = tile.icon;
                  const active = pathname === tile.to || pathname.startsWith(`${tile.to}/`);
                  return (
                    <Link
                      key={tile.id}
                      to={tile.to}
                      onClick={onClose}
                      className={cn(
                        'flex flex-col items-center justify-center gap-2 rounded-2xl border p-3 text-center transition-transform active:scale-95',
                        active
                          ? 'border-primary bg-primary/[0.08] ring-1 ring-primary/25'
                          : 'border-border bg-surface',
                      )}
                    >
                      <div className={cn('flex h-11 w-11 items-center justify-center rounded-2xl border', tile.wellClass)}>
                        <Icon className="h-5 w-5" />
                      </div>
                      <span className="line-clamp-1 text-[11px] font-semibold leading-tight text-foreground">
                        {tile.label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
