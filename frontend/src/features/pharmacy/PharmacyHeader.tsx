import { Fragment, useState, type ComponentType } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion } from 'framer-motion';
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

  const skipMotion = isTestEnv();

  return (
    <div
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
      data-print-hide
    >
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <motion.div
            whileHover={skipMotion ? undefined : { scale: 1.06, rotate: -3 }}
            transition={SPRING_SNAPPY}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-muted/60 shadow-sm"
          >
            <FlatPharmacyBottleIcon className="h-6 w-6" />
          </motion.div>
          <div className="min-w-0">
            <h1 className="text-base font-bold tracking-tight text-foreground sm:text-lg truncate">
              {t('Hospital Pharmacy & Dispensary')}
            </h1>
            <p className="text-xs text-muted truncate">
              {t('Clinical POS dispensing, FEFO batch inventory, IPD ward supply & IRD VAT billing')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            <span className="h-2 w-2 rounded-full bg-success animate-pulse" aria-hidden="true" />
            <span>{t('DDA · FEFO · IRD VAT')}</span>
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setLabelModalOpen(true)}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <FlatBarcodeLabelIcon className="h-4 w-4" />
            <span>{t('Thermal Labels')}</span>
          </Button>
        </div>
      </div>

      {/* Sleek Animated Single-Row Sub-Navigation Strip */}
      <nav
        aria-label={t('Pharmacy sections')}
        className="flex items-center gap-0.5 overflow-x-auto bg-surface px-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none]"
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
                to={item.to}
                title={item.title}
                className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap px-2.5 py-2.5 text-xs transition-colors ${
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
