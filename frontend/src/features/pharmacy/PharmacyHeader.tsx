import { Fragment, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  FaCashRegister,
  FaFileInvoiceDollar,
  FaFilePrescription,
  FaBedPulse,
  FaCapsules,
  FaTruckRampBox,
  FaRightLeft,
  FaBoxesPacking,
  FaBuilding,
  FaHourglassHalf,
  FaRotateLeft,
  FaBell,
  FaShieldHalved,
  FaTags,
  FaPrescriptionBottleMedical,
} from 'react-icons/fa6';
import { Button } from '@/components/ui/Button';
import { useT } from '@/i18n';
import { PharmacyThermalLabelModal } from './PharmacyThermalLabelModal';

interface NavItem {
  to: string;
  label: string;
  title: string;
  icon: typeof FaCashRegister;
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
      icon: FaCashRegister,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/sales',
      label: t('Sales'),
      title: t('Sales & Tax Invoices'),
      icon: FaFileInvoiceDollar,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/prescriptions',
      label: t('Doctor Rx'),
      title: t('Doctor E-Prescriptions Queue'),
      icon: FaFilePrescription,
      group: 'dispensing',
    },
    {
      to: '/app/pharmacy/ward-indents',
      label: t('Ward IPD'),
      title: t('Ward Indents & IPD Requisitions'),
      icon: FaBedPulse,
      group: 'dispensing',
    },
    // Group 2: Inventory
    {
      to: '/app/pharmacy/medicines',
      label: t('Medicines'),
      title: t('Medicines & Formulary Catalog'),
      icon: FaCapsules,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/purchases',
      label: t('Purchases'),
      title: t('Purchases & Stock Inward (GRN)'),
      icon: FaTruckRampBox,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/transfers',
      label: t('Transfers'),
      title: t('Satellite Stores & Stock Transfers'),
      icon: FaRightLeft,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/reorder',
      label: t('Reorder & PO'),
      title: t('Re-Order Intelligence & Purchase Orders'),
      icon: FaBoxesPacking,
      group: 'inventory',
    },
    {
      to: '/app/pharmacy/wholesalers',
      label: t('Wholesalers'),
      title: t('Wholesalers & Institutional Resellers'),
      icon: FaBuilding,
      group: 'inventory',
    },
    // Group 3: Safety & Care
    {
      to: '/app/pharmacy/expiry',
      label: t('Expiry'),
      title: t('Expiry & FEFO Quarantine Tracker'),
      icon: FaHourglassHalf,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/returns',
      label: t('Returns'),
      title: t('Sales Returns & Supplier Debit Notes'),
      icon: FaRotateLeft,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/refills',
      label: t('Refills'),
      title: t('Chronic Medication Refill Tracker & SMS'),
      icon: FaBell,
      group: 'safety',
    },
    {
      to: '/app/pharmacy/narcotics',
      label: t('Narcotics'),
      title: t('Narcotics & Schedule H DDA Register'),
      icon: FaShieldHalved,
      group: 'safety',
    },
  ];

  return (
    <div
      className="overflow-hidden rounded-xl border border-border bg-surface shadow-card"
      data-print-hide
    >
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-primary/20 bg-primary/10 text-primary">
            <FaPrescriptionBottleMedical className="h-4 w-4" />
          </div>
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
          <span className="hidden md:inline-flex items-center gap-1.5 rounded-md border border-border bg-surface-muted px-2.5 py-1 text-[11px] font-semibold text-muted-foreground">
            <FaShieldHalved className="h-3 w-3 text-success" />
            <span>{t('DDA · FEFO · IRD VAT')}</span>
          </span>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setLabelModalOpen(true)}
            className="h-8 gap-1.5 text-xs font-semibold"
          >
            <FaTags className="h-3.5 w-3.5 text-primary" />
            <span>{t('Thermal Labels')}</span>
          </Button>
        </div>
      </div>

      {/* Sleek Single-Row Sub-Navigation Strip */}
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
                className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-2.5 text-xs transition-colors ${
                  isActive
                    ? 'border-primary bg-primary/5 font-semibold text-primary'
                    : 'border-transparent font-medium text-muted-foreground hover:border-border hover:text-foreground'
                }`}
              >
                <Icon
                  className={`h-3.5 w-3.5 shrink-0 ${
                    isActive ? 'text-primary' : 'text-muted'
                  }`}
                />
                <span>{item.label}</span>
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
