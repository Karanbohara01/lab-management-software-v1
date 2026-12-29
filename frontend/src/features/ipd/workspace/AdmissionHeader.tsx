import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRightLeft,
  ChevronDown,
  CreditCard,
  Droplets,
  FileText,
  FlaskConical,
  MoreHorizontal,
  PanelLeft,
  Pencil,
  Pill,
  Plus,
  Printer,
  ScanLine,
  ShieldCheck,
  User,
  Utensils,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { getNews2BadgeStyle } from '../IpdVitalsTrendChart';
import type { IpdAdmission, IpdVitalSign } from '../types';

export interface AdmissionHeaderProps {
  admission: IpdAdmission;
  latestVital: IpdVitalSign | null;
  netBalance: number;
  storyboardOpen?: boolean;
  onToggleStoryboard?: () => void;
  onBack: () => void;
  onOpenPatient: (patientId: number) => void;
  onOrderLab: (patientId: number) => void;
  onOrderImaging: (patientId: number) => void;
  onOrderMeds: (patientId: number) => void;
  onOrderPhysio?: () => void;
  onRecordVitals?: () => void;
  onAddSoap?: () => void;
  onScheduleMar?: () => void;
  onSettleBill: () => void;
  onPrintBill: () => void;
  onTransferBed: () => void;
  onEditProfile: () => void;
  onPrintWristband: () => void;
  onDischarge: () => void;
}

/**
 * Decluttered sticky executive workstation header (3-Control Rule):
 * 1) `+ Clinical Order` menu  2) `Actions` menu  3) `Discharge` / `Settle` CTA.
 */
export function AdmissionHeader({
  admission,
  latestVital,
  netBalance,
  storyboardOpen = true,
  onToggleStoryboard,
  onBack,
  onOpenPatient,
  onOrderLab,
  onOrderImaging,
  onOrderMeds,
  onOrderPhysio,
  onRecordVitals,
  onAddSoap,
  onScheduleMar,
  onSettleBill,
  onPrintBill,
  onTransferBed,
  onEditProfile,
  onPrintWristband,
  onDischarge,
}: AdmissionHeaderProps) {
  const t = useT();
  const patientId = admission.patientId;
  const [openMenu, setOpenMenu] = useState<'ORDER' | 'MORE' | null>(null);
  const menuContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openMenu) return;
    const onPointerDown = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setOpenMenu(null);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenu(null);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openMenu]);

  return (
    <header className="bg-surface border-b border-border px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-0 z-30">
      {/* Left: Back, Storyboard Toggle & Patient Identity */}
      <div className="flex items-center gap-2.5 min-w-0">
        <button
          type="button"
          onClick={onBack}
          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-border bg-surface hover:bg-surface-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          title={t('Back to Bed Census')}
          aria-label={t('Back to Bed Census')}
        >
          <ArrowLeft className="h-4 w-4" />
        </button>

        {onToggleStoryboard && (
          <button
            type="button"
            onClick={onToggleStoryboard}
            className={cn(
              'hidden xl:inline-flex h-8 w-8 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0',
              storyboardOpen
                ? 'border-primary/30 bg-primary/8 text-primary'
                : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted hover:text-foreground',
            )}
            title={t('Toggle Patient Storyboard ([)')}
            aria-label={t('Toggle Patient Storyboard')}
          >
            <PanelLeft className="h-4 w-4" />
          </button>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-sm sm:text-base font-semibold tracking-tight text-foreground truncate">
              {admission.patientName}
            </h1>
            <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-surface-muted border border-border text-foreground font-mono">
              {admission.admissionNumber}
            </span>
            <span className="hidden sm:inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-medium bg-surface-muted text-muted-foreground">
              {admission.wardName} · {admission.bedNumber}
            </span>
            {admission.triageLevel === 'CRITICAL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-rose-600 text-white">
                <span className="h-1.5 w-1.5 rounded-full bg-white" />
                {t('Critical')}
              </span>
            )}
            {admission.triageLevel === 'URGENT' && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300">
                {t('Urgent')}
              </span>
            )}
            {latestVital && (
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full text-[10px] font-bold border tabular-nums',
                  getNews2BadgeStyle(latestVital.news2Risk),
                )}
              >
                NEWS2 {latestVital.news2Score}
              </span>
            )}
          </div>
          <p className="text-[11px] text-muted-foreground truncate mt-0.5">
            {admission.patientMrn ? `MRN ${admission.patientMrn} · ` : ''}
            {admission.patientAgeGender ? `${admission.patientAgeGender} · ` : ''}
            {t('Day {count}', { count: Math.max(1, admission.losDays) })}
            {admission.attendingDoctorName ? ` · ${admission.attendingDoctorName}` : ''}
          </p>
        </div>
      </div>

      {/* Right: Clean 3-Control Action Bar */}
      <div ref={menuContainerRef} className="flex items-center gap-2 shrink-0">
        {/* Control 1: + Clinical Order Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'ORDER' ? null : 'ORDER'))}
            aria-expanded={openMenu === 'ORDER'}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-border bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground transition-colors cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5 text-primary" />
            <span>{t('Order / Log')}</span>
            <ChevronDown className="h-3 w-3 text-muted-foreground" />
          </button>

          {openMenu === 'ORDER' && (
            <div className="absolute right-0 mt-1.5 w-56 rounded-xl border border-border bg-surface shadow-lg py-1.5 z-40 text-xs">
              <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                {t('Bedside Charting')}
              </div>
              {onRecordVitals && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onRecordVitals();
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Activity className="h-3.5 w-3.5 text-primary" />
                    {t('Record Vitals & NEWS2')}
                  </span>
                  <kbd className="text-[10px] font-mono text-muted-foreground">V</kbd>
                </button>
              )}
              {onAddSoap && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onAddSoap();
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <FileText className="h-3.5 w-3.5 text-primary" />
                    {t('Add SOAP Round Note')}
                  </span>
                  <kbd className="text-[10px] font-mono text-muted-foreground">N</kbd>
                </button>
              )}
              {onScheduleMar && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onScheduleMar();
                  }}
                  className="flex w-full items-center justify-between px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Pill className="h-3.5 w-3.5 text-primary" />
                    {t('Schedule eMAR Dose')}
                  </span>
                  <kbd className="text-[10px] font-mono text-muted-foreground">M</kbd>
                </button>
              )}

              {patientId && (
                <>
                  <div className="my-1 border-t border-border" />
                  <div className="px-3 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {t('Department Orders (IPD Folio)')}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOrderLab(patientId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                  >
                    <FlaskConical className="h-3.5 w-3.5 text-muted-foreground" />
                    {t('Order Laboratory Tests')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOrderImaging(patientId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                  >
                    <ScanLine className="h-3.5 w-3.5 text-muted-foreground" />
                    {t('Order Radiology Imaging')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOrderMeds(patientId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                  >
                    <Pill className="h-3.5 w-3.5 text-muted-foreground" />
                    {t('Dispense Pharmacy Meds')}
                  </button>
                  {onOrderPhysio && (
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOrderPhysio();
                      }}
                      className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-teal-600 dark:text-teal-400 font-medium cursor-pointer"
                    >
                      <Activity className="h-3.5 w-3.5" />
                      {t('Refer to Bedside Physiotherapy')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setOpenMenu(null);
                      onOpenPatient(patientId);
                    }}
                    className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                  >
                    <User className="h-3.5 w-3.5 text-muted-foreground" />
                    {t('Open Full Patient EMR')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>

        {/* Control 2: Actions / Billing / Print Overflow Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenMenu((m) => (m === 'MORE' ? null : 'MORE'))}
            aria-expanded={openMenu === 'MORE'}
            className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-surface-muted text-xs font-medium text-foreground transition-colors cursor-pointer"
          >
            <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
            <span className="hidden sm:inline">{t('Actions')}</span>
          </button>

          {openMenu === 'MORE' && (
            <div className="absolute right-0 mt-1.5 w-52 rounded-xl border border-border bg-surface shadow-lg py-1.5 z-40 text-xs">
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onSettleBill();
                }}
                className="flex w-full items-center justify-between px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
              >
                <span className="inline-flex items-center gap-2">
                  <CreditCard className="h-3.5 w-3.5 text-emerald-600" />
                  {netBalance > 0 ? t('Pay / Settle Bill') : t('Billing Settled')}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onPrintBill();
                }}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                {t('Print Interim Bill')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onPrintWristband();
                }}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5 text-muted-foreground" />
                {t('Print Wristband')}
              </button>
              <div className="my-1 border-t border-border" />
              {admission.status === 'ADMITTED' && (
                <button
                  type="button"
                  onClick={() => {
                    setOpenMenu(null);
                    onTransferBed();
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5 text-muted-foreground" />
                  {t('Transfer Bed / Ward')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setOpenMenu(null);
                  onEditProfile();
                }}
                className="flex w-full items-center gap-2 px-3 py-2 hover:bg-surface-muted text-foreground cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                {t('Edit Safety, Diet & Code')}
              </button>
            </div>
          )}
        </div>

        {/* Control 3: Primary CTA */}
        <button
          type="button"
          onClick={onDischarge}
          className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-lg bg-primary hover:bg-primary/90 text-primary-foreground text-xs font-semibold shadow-xs transition-colors cursor-pointer"
        >
          {t('Discharge')}
        </button>
      </div>
    </header>
  );
}

export interface ClinicalSafetyBannerProps {
  admission: IpdAdmission;
  creditLimitExceeded: boolean;
}

/** Compact clinical safety bar shown on screens below xl (or when Storyboard is collapsed). */
export function ClinicalSafetyBanner({ admission, creditLimitExceeded }: ClinicalSafetyBannerProps) {
  const t = useT();

  return (
    <div className="bg-surface-muted/50 border-b border-border px-4 lg:px-6 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
      <div className="flex items-center gap-2 flex-wrap">
        {admission.allergies ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md bg-rose-500/12 border border-rose-500/35 text-rose-700 dark:text-rose-300 font-semibold">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            {t('ALLERGIES:')} {admission.allergies}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-surface border border-border text-muted-foreground font-medium">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            {t('NKDA')}
          </span>
        )}

        <span
          className={cn(
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-md font-semibold border',
            admission.codeStatus === 'FULL_CODE'
              ? 'bg-surface border-border text-foreground'
              : 'bg-amber-500/12 text-amber-800 dark:text-amber-300 border-amber-500/35',
          )}
        >
          {t('Code:')} {(admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')}
        </span>

        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-surface border border-border text-foreground">
          <Utensils className="h-3 w-3 text-muted-foreground" />
          <span className="text-muted-foreground">{t('Diet:')}</span>
          <strong className="font-medium">{admission.dietOrder || t('Not recorded')}</strong>
        </span>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {admission.insuranceProvider && (
          <span className="px-2 py-0.5 rounded-md bg-surface border border-border text-muted-foreground font-medium">
            {t('Insurance:')} <strong className="text-foreground">{admission.insuranceProvider}</strong>
            {admission.insurancePolicyNo ? ` (${admission.insurancePolicyNo})` : ''}
          </span>
        )}
        {creditLimitExceeded && (
          <span className="px-2.5 py-0.5 rounded-md bg-rose-600 text-white font-semibold">
            {t('Credit Limit Exceeded (NPR {limit})', { limit: admission.creditLimit.toLocaleString() })}
          </span>
        )}
      </div>
    </div>
  );
}

export interface AdmissionStatsBannerProps {
  admission: IpdAdmission;
  netBalance: number;
  netFluidBalance: number;
}

/** Monochrome executive telemetry strip shown on compact screens (or when Storyboard is collapsed). */
export function AdmissionStatsBanner({ admission, netBalance, netFluidBalance }: AdmissionStatsBannerProps) {
  const t = useT();

  return (
    <div className="bg-surface border-b border-border px-4 lg:px-6 py-2.5">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs tabular-nums">
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Ward & Bed')}
          </span>
          <span className="font-semibold text-foreground truncate block">
            {admission.wardName} · {admission.bedNumber}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Attending')}
          </span>
          <span className="font-semibold text-foreground truncate block">
            {admission.attendingDoctorName || t('Not Assigned')}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Diagnosis')}
          </span>
          <span className="font-medium text-foreground truncate block">
            {admission.admittingDiagnosis || t('N/A')}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Emergency Contact')}
          </span>
          <span className="font-medium text-foreground truncate block">
            {admission.emergencyContactName || t('N/A')}
            {admission.emergencyContactPhone ? ` (${admission.emergencyContactPhone})` : ''}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Folio Balance')}
          </span>
          <span
            className={cn(
              'font-semibold font-mono',
              netBalance > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            NPR {Math.abs(netBalance).toLocaleString()} {netBalance > 0 ? t('Due') : t('Credit')}
          </span>
        </div>
        <div>
          <span className="text-muted-foreground block text-[10px] uppercase font-medium tracking-wider">
            {t('Fluid Balance')}
          </span>
          <span className="font-semibold text-foreground inline-flex items-center gap-1">
            <Droplets className="h-3 w-3 text-sky-500" />
            {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
          </span>
        </div>
      </div>
    </div>
  );
}
