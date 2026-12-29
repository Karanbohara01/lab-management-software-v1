import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Filter, RotateCcw, X } from 'lucide-react';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { DateRangePicker } from '@/components/ui/DateRangePicker';
import { SPRING_SNAPPY, isTestEnv } from '@/components/ui/motion';
import { cn } from '@/lib/cn';
import type { Branch } from '@/features/branches/api';
import type { Doctor } from '@/features/doctors/types';
import type { LabB2bPartner } from '@/features/pathologyOps/types';
import type { PaymentMethod } from '@/features/billing/types';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { useT } from '@/i18n';
import { PAYMENT_METHOD_LABEL, REVENUE_PRESET_LABEL, type RevenuePreset } from '../types';
import type { RevenueWindowState } from '../useRevenueWindow';

const PRESETS = Object.keys(REVENUE_PRESET_LABEL) as RevenuePreset[];

const SOURCE_MODULE_LABELS: Record<string, string> = {
  LAB: 'Pathology / Lab',
  OPD: 'Outpatient (OPD)',
  IPD: 'IPD Admissions',
  PHARMACY: 'Pharmacy POS',
  RADIOLOGY: 'Radiology',
  DERMATOLOGY: 'Dermatology',
  DENTAL: 'Dental & Oral Surgery',
};

const PAYER_MODE_LABELS: Record<string, string> = {
  SELF_PAY: 'Walk-in / Self-Pay',
  B2B: 'B2B Corporate / Partner',
};

const METHODS: PaymentMethod[] = ['CASH', 'DIGITAL_WALLET', 'CARD', 'BANK_TRANSFER', 'CHEQUE', 'CREDIT'];

export function RevenueFilters({
  window,
  branches,
  showBranch,
  doctors = [],
  partners = [],
}: {
  window: RevenueWindowState;
  branches: Branch[];
  showBranch: boolean;
  doctors?: Doctor[];
  partners?: LabB2bPartner[];
}) {
  const t = useT();
  const skipMotion = isTestEnv();
  const [expanded, setExpanded] = useState(window.activeFilterCount > 0);
  const [cashierInput, setCashierInput] = useState(window.cashier);
  const debouncedCashier = useDebouncedValue(cashierInput, 350);

  useEffect(() => {
    setCashierInput(window.cashier);
  }, [window.cashier]);

  useEffect(() => {
    if (debouncedCashier !== window.cashier) {
      window.setCashier(debouncedCashier);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedCashier]);

  const doctorOptions = doctors.map((d) => ({
    value: String(d.id),
    label: d.fullName,
    description: [d.specialization, d.affiliatedOrganization].filter(Boolean).join(' · ') || undefined,
    badge: d.nmcNumber || undefined,
  }));

  const partnerOptions = partners.map((p) => ({
    value: String(p.id),
    label: p.name,
    description: [p.partnerType.replace(/_/g, ' '), p.city].filter(Boolean).join(' · '),
    badge: p.code,
  }));

  const activeChips: { key: string; label: string; clear: () => void }[] = [];
  if (window.branchId) {
    const name = branches.find((b) => b.id === window.branchId)?.name ?? `#${window.branchId}`;
    activeChips.push({ key: 'branch', label: `${t('Branch')}: ${name}`, clear: () => window.setBranch('') });
  }
  if (window.sourceModule) {
    activeChips.push({
      key: 'dept',
      label: `${t('Department')}: ${t(SOURCE_MODULE_LABELS[window.sourceModule] ?? window.sourceModule)}`,
      clear: () => window.setSourceModule(''),
    });
  }
  if (window.payerMode) {
    activeChips.push({
      key: 'payer',
      label: `${t('Billing')}: ${t(PAYER_MODE_LABELS[window.payerMode] ?? window.payerMode)}`,
      clear: () => window.setPayerMode(''),
    });
  }
  if (window.partnerId) {
    const name = partners.find((p) => p.id === window.partnerId)?.name ?? `Partner #${window.partnerId}`;
    activeChips.push({ key: 'partner', label: `${t('B2B Client')}: ${name}`, clear: () => window.setPartner('') });
  }
  if (window.doctorId) {
    const name = doctors.find((d) => d.id === window.doctorId)?.fullName ?? `Doctor #${window.doctorId}`;
    activeChips.push({ key: 'doctor', label: `${t('Ref. Dr')}: ${name}`, clear: () => window.setDoctor('') });
  }
  if (window.payMethod) {
    activeChips.push({
      key: 'payMethod',
      label: `${t('Method')}: ${t(PAYMENT_METHOD_LABEL[window.payMethod] ?? window.payMethod)}`,
      clear: () => window.setPayMethod(''),
    });
  }
  if (window.cashier.trim()) {
    activeChips.push({
      key: 'cashier',
      label: `${t('Cashier')}: ${window.cashier.trim()}`,
      clear: () => {
        setCashierInput('');
        window.setCashier('');
      },
    });
  }

  return (
    <div className="border-b border-border">
      {/* Row 1: Period Presets + Custom Range + Branch + Advanced Filter Toggle */}
      <div className="flex flex-col gap-3.5 p-3.5 sm:p-4 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 flex-1">
          <p className="mb-2 text-label text-muted">{t('Reporting period')}</p>
          <div className="flex flex-wrap gap-1.5">
            {PRESETS.map((p) => {
              const active = window.preset === p;
              return (
                <button
                  key={p}
                  type="button"
                  aria-pressed={active}
                  onClick={() => window.setPreset(p)}
                  className={cn(
                    'relative shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-medium transition-colors sm:px-3 sm:py-1.5 sm:text-[13px] cursor-pointer',
                    active
                      ? 'border-primary text-primary'
                      : 'border-border text-muted-foreground hover:bg-surface-muted hover:text-foreground',
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId={skipMotion ? undefined : 'revenue-preset-pill'}
                      transition={SPRING_SNAPPY}
                      className="absolute inset-0 rounded-full bg-primary/10"
                      aria-hidden
                    />
                  )}
                  <span className="relative z-10">{t(REVENUE_PRESET_LABEL[p])}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex shrink-0 flex-col gap-2.5 sm:flex-row sm:items-end">
          <DateRangePicker
            label={t('Custom range')}
            className="w-full sm:w-60"
            align="right"
            value={window.range}
            onChange={window.setRange}
            maxDate={new Date()}
            placeholder={t('Pick any two dates')}
          />
          {showBranch && (
            <div className="w-full sm:w-44">
              <Select
                label={t('Branch')}
                value={String(window.branchId ?? '')}
                onChange={(e) => window.setBranch(e.target.value)}
                options={[
                  { value: '', label: t('All branches') },
                  ...branches.map((b) => ({ value: String(b.id), label: b.name })),
                ]}
              />
            </div>
          )}
          <Button
            type="button"
            variant={expanded || window.activeFilterCount > 0 ? 'primary' : 'secondary'}
            onClick={() => setExpanded((v) => !v)}
            className="shrink-0"
          >
            <Filter className="h-3.5 w-3.5" aria-hidden />
            {t('Filters')}
            {window.activeFilterCount > 0 && (
              <span className="ml-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-white/20 px-1 font-mono text-[11px] font-bold">
                {window.activeFilterCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      {/* Row 2: Deep Filters (Department, Billing Type, B2B Client, Referring Doctor, Payment Method, Cashier) */}
      {expanded && (
        <div className="border-t border-border/70 bg-surface-muted/30 px-3.5 py-3 sm:px-4">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
            <Select
              label={t('Department')}
              value={window.sourceModule ?? ''}
              onChange={(e) => window.setSourceModule(e.target.value)}
              options={[
                { value: '', label: t('All departments') },
                ...Object.entries(SOURCE_MODULE_LABELS).map(([val, lbl]) => ({ value: val, label: t(lbl) })),
              ]}
            />
            <Select
              label={t('Billing / Payer Type')}
              value={window.payerMode ?? ''}
              onChange={(e) => window.setPayerMode(e.target.value)}
              options={[
                { value: '', label: t('All payers') },
                { value: 'SELF_PAY', label: t('Walk-in / Self-Pay') },
                { value: 'B2B', label: t('B2B Corporate / Partner') },
              ]}
            />
            <Combobox
              label={t('B2B Client / Partner')}
              value={String(window.partnerId ?? '')}
              onChange={(val) => window.setPartner(val)}
              placeholder={t('All B2B partners…')}
              options={partnerOptions}
            />
            <Combobox
              label={t('Referring Doctor')}
              value={String(window.doctorId ?? '')}
              onChange={(val) => window.setDoctor(val)}
              placeholder={t('All doctors…')}
              options={doctorOptions}
            />
            <Select
              label={t('Payment Method')}
              value={window.payMethod ?? ''}
              onChange={(e) => window.setPayMethod(e.target.value)}
              options={[
                { value: '', label: t('All payment methods') },
                ...METHODS.map((m) => ({ value: m, label: t(PAYMENT_METHOD_LABEL[m]) })),
              ]}
            />
            <Input
              label={t('Cashier / Staff')}
              value={cashierInput}
              onChange={(e) => setCashierInput(e.target.value)}
              placeholder={t('Username…')}
            />
          </div>
        </div>
      )}

      {/* Active filter chips bar */}
      {activeChips.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-border/60 bg-primary/[0.03] px-3.5 py-2 sm:px-4">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-muted mr-1">
            {t('Active filters')}:
          </span>
          {activeChips.map((chip) => (
            <span
              key={chip.key}
              className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary"
            >
              <span>{chip.label}</span>
              <button
                type="button"
                onClick={chip.clear}
                aria-label={t('Remove filter')}
                className="rounded-full p-0.5 hover:bg-primary/20 cursor-pointer"
              >
                <X className="h-3 w-3" aria-hidden />
              </button>
            </span>
          ))}
          <button
            type="button"
            onClick={() => {
              setCashierInput('');
              window.clearFilters();
            }}
            className="ml-auto inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-muted-foreground hover:bg-surface-muted hover:text-foreground cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" aria-hidden />
            {t('Clear all')}
          </button>
        </div>
      )}
    </div>
  );
}
