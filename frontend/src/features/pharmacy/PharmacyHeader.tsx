import { Fragment, useEffect, useRef, useState, type ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
import { LayoutGrid, X } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { useT } from '@/i18n';
import {
  FlatPharmacyBottleIcon,
  FlatPosRegisterIcon,
  FlatInvoiceReceiptIcon,
  FlatRxClipboardIcon,
  FlatWardBedIcon,
  FlatCapsuleIcon,
  FlatGrnInwardIcon,
  FlatTransferTruckIcon,
  FlatReorderBoxIcon,
  FlatWholesalerBuildingIcon,
  FlatExpiryHourglassIcon,
  FlatReturnsArrowsIcon,
  FlatRefillBellIcon,
  FlatNarcoticsShieldIcon,
  FlatBarcodeLabelIcon,
  type FlatIconProps,
} from './PharmacyFlatIcons';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';

interface NavItem {
  to: string;
  label: string;
  title: string;
  icon: ComponentType<FlatIconProps>;
  group: 'dispensing' | 'inventory' | 'safety';
}

export function PharmacyHeader() {
  const t = useT();
  const location = useLocation();
  const [labelModalOpen, setLabelModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const activeTabRef = useRef<HTMLAnchorElement | null>(null);

  const navItems: NavItem[] = [
    // Group 1: Dispensing
    {
      to: '/app/pharmacy/pos',
      label: t('POS'),
      title: t('POS Counter & Billing'),
      icon: FlatPosRegisterIcon,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/sales',
      label: t('Sales'),
      title: t('Sales & Tax Invoices'),
      icon: FlatInvoiceReceiptIcon,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/prescriptions',
      label: t('Doctor Rx'),
      title: t('Doctor E-Prescriptions Queue'),
      icon: FlatRxClipboardIcon,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/ward-indents',
      label: t('Ward IPD'),
      title: t('Ward Indents & IPD Requisitions'),
      icon: FlatWardBedIcon,
      group: 'dispensing',
    },
    // Group 2: Inventory
    {
      to: '/app/pharmacy/medicines',
      label: t('Medicines'),
      title: t('Medicines & Formulary Catalog'),
      icon: FlatCapsuleIcon,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/purchases',
      label: t('Purchases'),
      title: t('Purchases & Stock Inward (GRN)'),
      icon: FlatGrnInwardIcon,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/transfers',
      label: t('Transfers'),
      title: t('Satellite Stores & Stock Transfers'),
      icon: FlatTransferTruckIcon,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/reorder',
      label: t('Reorder & PO'),
      title: t('Re-Order Intelligence & Purchase Orders'),
      icon: FlatReorderBoxIcon,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/wholesalers',
      label: t('Wholesalers'),
      title: t('Wholesalers & Institutional Resellers'),
      icon: FlatWholesalerBuildingIcon,
      group: 'inventory',
    },
    // Group 3: Safety & Care
    {
      to: '/app/pharmacy/expiry',
      label: t('Expiry'),
      title: t('Expiry & FEFO Quarantine Tracker'),
      icon: FlatExpiryHourglassIcon,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/returns',
      label: t('Returns'),
      title: t('Sales Returns & Supplier Debit Notes'),
      icon: FlatReturnsArrowsIcon,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/refills',
      label: t('Refills'),
      title: t('Chronic Medication Refill Tracker & SMS'),
      icon: FlatRefillBellIcon,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/narcotics',
      label: t('Narcotics'),
      title: t('Narcotics & Schedule H DDA Register'),
      icon: FlatNarcoticsShieldIcon,
      group: 'safety',
    },
  ];

  // Keep the active pharmacy tab centered in view on mobile screens.
  useEffect(() => {
    activeTabRef.current?.scrollIntoView?.({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const skipMotion = isTestEnv();

  const groupedMobile = [
    { key: 'dispensing' as const, label: t('Dispensing & Counter') },
    { key: 'inventory' as const, label: t('Purchasing & Stock') },
    { key: 'safety' as const, label: t('Safety, Expiry & Returns') },
  ];

  return (
    <div
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
      data-print-hide
    >
      {/* Top Banner */}
      <div className="flex items-center justify-between gap-2.5 border-b border-border bg-surface-muted/35 px-3 py-2.5 sm:px-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10">
            <FlatPharmacyBottleIcon className="h-5 w-5 sm:h-6 sm:w-6" />
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-sm font-bold tracking-tight text-foreground sm:text-lg truncate">
              {t('Hospital Pharmacy & Dispensary')}
            </h1>
            <p className="hidden text-xs text-muted truncate sm:block">
              {t('Clinical POS dispensing, FEFO batch inventory, IPD ward supply & IRD VAT billing')}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-success" aria-hidden="true" />
            <span>{t('DDA · FEFO · IRD VAT')}</span>
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setLabelModalOpen(true)}
            className="h-9 sm:h-8 gap-1.5 px-2.5 text-xs font-semibold"
            title={t('Thermal Labels')}
          >
            <FlatBarcodeLabelIcon className="h-4 w-4" />
            <span className="hidden sm:inline">{t('Thermal Labels')}</span>
          </Button>
          <Button
            type="button"
            variant={mobileMenuOpen ? 'primary' : 'secondary'}
            size="sm"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="h-9 gap-1.5 px-2.5 text-xs font-semibold sm:hidden"
            aria-expanded={mobileMenuOpen}
            aria-label={t('All pharmacy sections')}
          >
            {mobileMenuOpen ? <X className="h-4 w-4" aria-hidden /> : <LayoutGrid className="h-4 w-4" aria-hidden />}
            <span>{t('Menu')}</span>
          </Button>
        </div>
      </div>

      {/* Mobile All-Sections Quick Grid (1-tap access to all 13 pharmacy tools) */}
      {mobileMenuOpen && (
        <div className="border-b border-border bg-surface-muted/30 p-3 space-y-3 sm:hidden">
          {groupedMobile.map((grp) => (
            <div key={grp.key} className="space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted px-0.5">{grp.label}</p>
              <div className="grid grid-cols-2 gap-1.5">
                {navItems
                  .filter((item) => item.group === grp.key)
                  .map((item) => {
                    const isActive = location.pathname.startsWith(item.to);
                    const Icon = item.icon;
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`flex min-h-[42px] items-center gap-2 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          isActive
                            ? 'border-primary/40 bg-primary/10 text-primary'
                            : 'border-border bg-surface text-foreground active:bg-surface-muted'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    );
                  })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Sleek Animated Single-Row Sub-Navigation Strip */}
      <nav
        aria-label={t('Pharmacy sections')}
        className="touch-scroll no-scrollbar flex snap-x items-center gap-0.5 overflow-x-auto bg-surface px-2"
      >
        {navItems.map((item, idx) => {
          const isActive = location.pathname.startsWith(item.to);
          const Icon = item.icon;
          const prevGroup = idx > 0 ? navItems[idx - 1]?.group : item.group;
          const showDivider = idx > 0 && prevGroup !== item.group;

          return (
            <Fragment key={item.to}>
              {showDivider && (
                <span
                  aria-hidden="true"
                  className="mx-1 h-4 w-px shrink-0 bg-border"
                />
              )}
              <Link
                ref={isActive ? activeTabRef : undefined}
                to={item.to}
                title={item.title}
                className={`relative flex min-h-[42px] shrink-0 snap-start items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-xs transition-colors ${
                  isActive
                    ? 'bg-primary/5 font-semibold text-primary'
                    : 'font-medium text-muted-foreground hover:bg-surface-muted/50 hover:text-foreground'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
                {isActive &&
                  (skipMotion ? (
                    <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary" />
                  ) : (
                    <motion.span
                      layoutId="pharmacy-nav-active-bar"
                      transition={SPRING_SNAPPY}
                      className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full bg-primary"
                    />
                  ))}
              </Link>
            </Fragment>
          );
        })}
      </nav>

      {/* Standalone Bedside & POS Thermal Label Modal */}
      {labelModalOpen && (
        <PharmacyThermalLabelModal
          open={labelModalOpen}
          onClose={() => setLabelModalOpen(false)}
        />
      )}
    </div>
  );
}
