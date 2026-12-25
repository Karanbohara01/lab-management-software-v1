import { Link, useLocation } from 'react-router-dom';
import { BedDouble, ClipboardList, FlaskConical, LayoutDashboard, Pill, Search, Stethoscope, Users } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useT } from '@/i18n';

/**
 * Compact mobile-only bottom quick-action dock (`sm:hidden`). Adapts automatically to the user's
 * active modules: hospital staff get Home / Patients / OPD / IPD (or Pharmacy) / Search, while
 * pathology-only staff get Home / Patients / Samples / Orders / Search.
 */
export function MobileBottomBar() {
  const t = useT();
  const { pathname } = useLocation();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasPharmacy, hasAnyHospitalModule } = useModuleAccess();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);

  if (isPlatformOperator) return null;

  const links = hasAnyHospitalModule
    ? [
        { to: '/app', label: t('Home'), icon: LayoutDashboard, exact: true, allowed: true },
        { to: '/app/patients', label: t('Patients'), icon: Users, exact: false, allowed: hasPermission(PERMISSIONS.PATIENT_READ) },
        { to: '/app/opd', label: t('OPD'), icon: Stethoscope, exact: false, allowed: hasOpd },
        hasIpd
          ? { to: '/app/ipd', label: t('IPD'), icon: BedDouble, exact: false, allowed: true }
          : hasPharmacy
            ? { to: '/app/pharmacy/pos', label: t('Pharmacy'), icon: Pill, exact: false, allowed: true }
            : { to: '/app/orders', label: t('Orders'), icon: ClipboardList, exact: false, allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ) },
      ].filter((item) => item.allowed)
    : [
        { to: '/app', label: t('Home'), icon: LayoutDashboard, exact: true, allowed: true },
        { to: '/app/patients', label: t('Patients'), icon: Users, exact: false, allowed: hasPermission(PERMISSIONS.PATIENT_READ) },
        { to: '/app/samples', label: t('Samples'), icon: FlaskConical, exact: false, allowed: hasPermission(PERMISSIONS.SAMPLE_READ) },
        { to: '/app/orders', label: t('Orders'), icon: ClipboardList, exact: false, allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ) },
      ].filter((item) => item.allowed);

  return (
    <nav
      data-print-hide
      aria-label={t('Mobile quick navigation')}
      className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface/95 px-1.5 pt-1.5 pb-[max(0.45rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden print:hidden"
    >
      {links.map((item) => {
        const active = item.exact ? pathname === item.to : pathname === item.to || pathname.startsWith(`${item.to}/`);
        const Icon = item.icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex min-h-[44px] min-w-[3.5rem] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium leading-tight transition-colors',
              active ? 'bg-primary/10 font-semibold text-primary' : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            <span className="truncate">{item.label}</span>
          </Link>
        );
      })}
      <button
        type="button"
        onClick={() => window.dispatchEvent(new CustomEvent('lims:open-command-palette'))}
        className="flex min-h-[44px] min-w-[3.5rem] flex-col items-center justify-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium leading-tight text-muted-foreground transition-colors hover:text-foreground"
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden />
        <span>{t('Search')}</span>
      </button>
    </nav>
  );
}
