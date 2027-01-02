import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Activity,
  AlertTriangle,
  BedDouble,
  ClipboardList,
  FlaskConical,
  Home,
  LayoutDashboard,
  LayoutGrid,
  PackagePlus,
  Pill,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Smile,
  Sparkles,
  Stethoscope,
  Users,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS, ROLES } from '@/features/auth/permissions';
import { PharmacyAppDrawerSheet } from '@/features/pharmacy/PharmacyAppDrawerSheet';
import { HospitalAppDrawerSheet } from './HospitalAppDrawerSheet';
import { useT } from '@/i18n';

/**
 * Native mobile bottom navigation dock (`sm:hidden`).
 * Inside Pharmacy (or for pharmacy roles), switches to an app-grade 5-tab Pharmacy dock:
 * - Home (App Icon Hub) + primary role tabs (POS highlighted as primary CTA) + Apps (slide-up icon grid).
 * Outside Pharmacy, keeps the hospital/pathology quick dock.
 */
export function MobileBottomBar() {
  const t = useT();
  const { pathname } = useLocation();
  const { hasPermission, hasAnyPermission, hasRole } = useAuth();
  const { hasOpd, hasIpd, hasDental, hasDermatology, hasPhysio, hasPharmacy, hasAnyHospitalModule } = useModuleAccess();
  const [pharmacyAppsOpen, setPharmacyAppsOpen] = useState(false);
  const [hospitalAppsOpen, setHospitalAppsOpen] = useState(false);
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);

  if (isPlatformOperator) return null;

  const isPharmacyRole =
    hasRole(ROLES.PHARMACIST) ||
    hasRole(ROLES.PHARMACY_DISPENSER) ||
    hasRole(ROLES.PHARMACY_STORE_MANAGER);
  const canDispense = hasAnyPermission([PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_MANAGE]);
  const canPurchase = hasAnyPermission([PERMISSIONS.PHARMACY_PURCHASE, PERMISSIONS.PHARMACY_MANAGE]);
  const canCatalog = hasAnyPermission([PERMISSIONS.PHARMACY_CATALOG, PERMISSIONS.PHARMACY_MANAGE]);

  const isPharmacyContext =
    hasPharmacy &&
    (isPharmacyRole || (pathname.startsWith('/app/pharmacy') && (canDispense || canPurchase || canCatalog)));

  const pharmacyLinks: Array<{
    to: string;
    label: string;
    icon: typeof Home;
    exact: boolean;
    primary?: boolean;
    allowed: boolean;
  }> =
    canDispense && canPurchase
      ? [
          { to: '/app/pharmacy', label: t('Home'), icon: Home, exact: true, allowed: true },
          { to: '/app/pharmacy/pos', label: t('POS'), icon: ShoppingCart, exact: false, primary: true, allowed: true },
          { to: '/app/pharmacy/purchases', label: t('Purchase'), icon: PackagePlus, exact: false, allowed: true },
          { to: '/app/pharmacy/prescriptions', label: t('Rx'), icon: ClipboardList, exact: false, allowed: true },
        ]
      : canDispense
        ? [
            { to: '/app/pharmacy', label: t('Home'), icon: Home, exact: true, allowed: true },
            { to: '/app/pharmacy/pos', label: t('POS'), icon: ShoppingCart, exact: false, primary: true, allowed: true },
            { to: '/app/pharmacy/prescriptions', label: t('Rx'), icon: ClipboardList, exact: false, allowed: true },
            { to: '/app/pharmacy/sales', label: t('Sales'), icon: Receipt, exact: false, allowed: true },
          ]
        : [
            { to: '/app/pharmacy', label: t('Home'), icon: Home, exact: true, allowed: true },
            { to: '/app/pharmacy/purchases', label: t('Purchase'), icon: PackagePlus, exact: false, primary: true, allowed: true },
            { to: '/app/pharmacy/medicines', label: t('Stock'), icon: Pill, exact: false, allowed: canCatalog },
            { to: '/app/pharmacy/reorder', label: t('Reorder'), icon: RefreshCw, exact: false, allowed: canPurchase },
            { to: '/app/pharmacy/expiry', label: t('Expiry'), icon: AlertTriangle, exact: false, allowed: !canPurchase },
          ].filter((i) => i.allowed);

  const links = isPharmacyContext
    ? pharmacyLinks
    : hasAnyHospitalModule
      ? [
          { to: '/app', label: t('Home'), icon: LayoutDashboard, exact: true, allowed: true },
          { to: '/app/patients', label: t('Patients'), icon: Users, exact: false, allowed: hasPermission(PERMISSIONS.PATIENT_READ) },
          hasOpd
            ? { to: '/app/opd', label: t('OPD'), icon: Stethoscope, exact: false, allowed: true }
            : hasDental
              ? { to: '/app/dental', label: t('Dental'), icon: Smile, exact: false, allowed: true }
              : hasDermatology
                ? { to: '/app/dermatology', label: t('Derm'), icon: Sparkles, exact: false, allowed: true }
                : hasPhysio
                  ? { to: '/app/physiotherapy', label: t('Physio'), icon: Activity, exact: false, allowed: true }
                  : { to: '/app/orders', label: t('Orders'), icon: ClipboardList, exact: false, allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ) },
          hasIpd
            ? { to: '/app/ipd', label: t('IPD'), icon: BedDouble, exact: false, allowed: true }
            : hasPharmacy && (canDispense || canPurchase || canCatalog)
              ? { to: '/app/pharmacy', label: t('Pharmacy'), icon: Pill, exact: false, allowed: true }
              : { to: '/app/orders', label: t('Orders'), icon: ClipboardList, exact: false, allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ) },
        ].filter((item) => item.allowed)
      : [
          { to: '/app', label: t('Home'), icon: LayoutDashboard, exact: true, allowed: true },
          { to: '/app/patients', label: t('Patients'), icon: Users, exact: false, allowed: hasPermission(PERMISSIONS.PATIENT_READ) },
          { to: '/app/samples', label: t('Samples'), icon: FlaskConical, exact: false, allowed: hasPermission(PERMISSIONS.SAMPLE_READ) },
          { to: '/app/orders', label: t('Orders'), icon: ClipboardList, exact: false, allowed: hasPermission(PERMISSIONS.LAB_ORDER_READ) },
        ].filter((item) => item.allowed);

  return (
    <>
      <nav
        data-print-hide
        aria-label={t('Mobile quick navigation')}
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-surface/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_16px_rgba(15,23,42,0.06)] backdrop-blur-md sm:hidden print:hidden"
      >
        {links.map((item) => {
          const active = item.exact
            ? pathname === item.to
            : pathname === item.to || pathname.startsWith(`${item.to}/`);
          const Icon = item.icon;
          const isPrimaryAction = 'primary' in item && item.primary;

          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'flex min-h-[46px] min-w-[3.6rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[10px] font-semibold leading-tight transition-all active:scale-95',
                isPrimaryAction
                  ? active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'bg-primary/12 text-primary'
                  : active
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        {isPharmacyContext ? (
          <button
            type="button"
            onClick={() => setPharmacyAppsOpen(true)}
            className="flex min-h-[46px] min-w-[3.6rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[10px] font-semibold leading-tight text-muted-foreground transition-all active:scale-95 hover:text-foreground"
          >
            <LayoutGrid className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span>{t('Apps')}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setHospitalAppsOpen(true)}
            className="flex min-h-[46px] min-w-[3.6rem] flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1 text-[10px] font-semibold leading-tight text-muted-foreground transition-all active:scale-95 hover:text-foreground"
          >
            <LayoutGrid className="h-[18px] w-[18px] shrink-0" aria-hidden />
            <span>{t('Apps')}</span>
          </button>
        )}
      </nav>

      {isPharmacyContext ? (
        <PharmacyAppDrawerSheet
          open={pharmacyAppsOpen}
          onClose={() => setPharmacyAppsOpen(false)}
        />
      ) : (
        <HospitalAppDrawerSheet
          open={hospitalAppsOpen}
          onClose={() => setHospitalAppsOpen(false)}
        />
      )}
    </>
  );
}
