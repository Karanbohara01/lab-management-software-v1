import { Link, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  BedDouble,
  ClipboardList,
  FlaskConical,
  LayoutDashboard,
  PackagePlus,
  Pill,
  Receipt,
  RefreshCw,
  Search,
  ShoppingCart,
  Stethoscope,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS, ROLES } from '@/features/auth/permissions';
import { useT } from '@/i18n';

/**
 * Compact mobile-only bottom quick-action dock (`sm:hidden`). Adapts automatically to the user's
 * active role & pharmacy permissions:
 * - Chief Pharmacist: POS / Purchase / Rx / Stock / Search
 * - Counter Dispenser: POS / Rx / Sales / Expiry / Search
 * - Store & Purchase Manager: Purchase / Stock / Reorder / Expiry / Search
 * - Hospital staff: Home / Patients / OPD / IPD (or Pharmacy) / Search
 * - Pathology-only staff: Home / Patients / Samples / Orders / Search
 */
export function MobileBottomBar() {
  const t = useT();
  const { pathname } = useLocation();
  const { hasPermission, hasAnyPermission, hasRole } = useAuth();
  const { hasOpd, hasIpd, hasPharmacy, hasAnyHospitalModule } = useModuleAccess();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);

  if (isPlatformOperator) return null;

  const isPharmacyRole =
    hasRole(ROLES.PHARMACIST) ||
    hasRole(ROLES.PHARMACY_DISPENSER) ||
    hasRole(ROLES.PHARMACY_STORE_MANAGER);
  const canDispense = hasAnyPermission([PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE]);
  const canPurchase = hasAnyPermission([PERMISSIONS.PHARMACY_PURCHASE, PERMISSIONS.PHARMACY_MANAGE]);
  const canCatalog = hasAnyPermission([PERMISSIONS.PHARMACY_CATALOG, PERMISSIONS.PHARMACY_MANAGE]);

  // Only show the Pharmacy bottom dock for pharmacy roles or when actively inside Pharmacy with
  // dispensing/purchasing access (nurses visiting Ward Indents keep the Hospital dock!).
  const isPharmacyContext =
    hasPharmacy &&
    (isPharmacyRole || (pathname.startsWith('/app/pharmacy') && (canDispense || canPurchase)));

  const pharmacyLinks =
    canDispense && canPurchase
      ? [
          { to: '/app/pharmacy/pos', label: t('POS'), icon: ShoppingCart, exact: false, allowed: true },
          { to: '/app/pharmacy/purchases', label: t('Purchase'), icon: PackagePlus, exact: false, allowed: true },
          { to: '/app/pharmacy/prescriptions', label: t('Rx'), icon: ClipboardList, exact: false, allowed: true },
          { to: '/app/pharmacy/medicines', label: t('Stock'), icon: Pill, exact: false, allowed: canCatalog },
        ].filter((i) => i.allowed)
      : canDispense
        ? [
            { to: '/app/pharmacy/pos', label: t('POS'), icon: ShoppingCart, exact: false, allowed: true },
            { to: '/app/pharmacy/prescriptions', label: t('Rx'), icon: ClipboardList, exact: false, allowed: true },
            { to: '/app/pharmacy/sales', label: t('Sales'), icon: Receipt, exact: false, allowed: true },
            { to: '/app/pharmacy/expiry', label: t('Expiry'), icon: AlertTriangle, exact: false, allowed: true },
          ]
        : [
            { to: '/app/pharmacy/purchases', label: t('Purchase'), icon: PackagePlus, exact: false, allowed: true },
            { to: '/app/pharmacy/medicines', label: t('Stock'), icon: Pill, exact: false, allowed: canCatalog },
            { to: '/app/pharmacy/reorder', label: t('Reorder'), icon: RefreshCw, exact: false, allowed: true },
            { to: '/app/pharmacy/expiry', label: t('Expiry'), icon: AlertTriangle, exact: false, allowed: true },
          ].filter((i) => i.allowed);

  const links = isPharmacyContext
    ? pharmacyLinks
    : hasAnyHospitalModule
      ? [
          { to: '/app', label: t('Home'), icon: LayoutDashboard, exact: true, allowed: true },
          { to: '/app/patients', label: t('Patients'), icon: Users, exact: false, allowed: hasPermission(PERMISSIONS.PATIENT_READ) },
          { to: '/app/opd', label: t('OPD'), icon: Stethoscope, exact: false, allowed: hasOpd },
          hasIpd
            ? { to: '/app/ipd', label: t('IPD'), icon: BedDouble, exact: false, allowed: true }
            : hasPharmacy && canDispense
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
