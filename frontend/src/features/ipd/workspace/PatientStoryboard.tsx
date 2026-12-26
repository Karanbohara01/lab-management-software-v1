import {
  Activity,
  AlertTriangle,
  BedDouble,
  Clock,
  CreditCard,
  Droplets,
  Pencil,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Utensils,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { useT } from '@/i18n';
import { getNews2BadgeStyle } from '../IpdVitalsTrendChart';
import type { IpdAdmission, IpdVitalSign } from '../types';

export interface PatientStoryboardProps {
  admission: IpdAdmission;
  latestVital: IpdVitalSign | null;
  netBalance: number;
  totalDeposits: number;
  netFluidBalance: number;
  pendingMedsCount: number;
  creditLimitExceeded: boolean;
  onEditProfile: () => void;
  onSettleBill: () => void;
  onRecordVitals: () => void;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'PT';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[parts.length - 1]![0] ?? ''}`.toUpperCase();
}

/**
 * Epic-style persistent clinical Storyboard docked to the left of the Inpatient Workstation.
 * Anchors patient safety context (allergies, code status, diet, latest vitals/NEWS2, and folio)
 * so clinicians never lose critical context while switching tabs.
 */
export function PatientStoryboard({
  admission,
  latestVital,
  netBalance,
  totalDeposits,
  netFluidBalance,
  pendingMedsCount,
  creditLimitExceeded,
  onEditProfile,
  onSettleBill,
  onRecordVitals,
}: PatientStoryboardProps) {
  const t = useT();
  const charges = admission.runningChargesTotal;
  const discount = admission.discountAmount ?? 0;
  const coveragePct = charges > 0 ? Math.min(100, Math.round(((totalDeposits + discount) / charges) * 100)) : 100;

  return (
    <aside
      aria-label={t('Patient clinical storyboard')}
      className="hidden xl:flex w-[276px] shrink-0 flex-col border-r border-border bg-surface sticky top-[57px] h-[calc(100vh-57px)] overflow-y-auto"
    >
      {/* Identity Block */}
      <div className="p-4 border-b border-border space-y-3">
        <div className="flex items-start gap-3">
          <div
            className={cn(
              'h-10 w-10 rounded-lg border flex items-center justify-center text-xs font-bold shrink-0',
              admission.triageLevel === 'CRITICAL'
                ? 'border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                : 'border-border bg-surface-muted text-foreground',
            )}
          >
            {getInitials(admission.patientName)}
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="text-sm font-semibold text-foreground leading-snug truncate" title={admission.patientName}>
              {admission.patientName}
            </h2>
            <p className="text-[11px] text-muted-foreground font-mono truncate">
              {admission.admissionNumber}
              {admission.patientMrn ? ` · ${admission.patientMrn}` : ''}
            </p>
            <p className="text-[11px] text-muted-foreground mt-0.5">
              {admission.patientAgeGender || t('Demographics N/A')}
            </p>
          </div>
        </div>

        {/* Bed + LOS Pill Row */}
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-surface-muted/50 px-2.5 py-2 text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
            <BedDouble className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate">
              {admission.wardName} · {admission.bedNumber}
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-muted-foreground tabular-nums shrink-0">
            <Clock className="h-3 w-3" />
            {t('Day {count}', { count: Math.max(1, admission.losDays) })}
          </span>
        </div>
      </div>

      {/* Clinical Safety Stack */}
      <div className="p-4 border-b border-border space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
            {t('Clinical Safety')}
          </span>
          <button
            type="button"
            onClick={onEditProfile}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-primary transition-colors cursor-pointer"
          >
            <Pencil className="h-3 w-3" />
            {t('Edit')}
          </button>
        </div>

        {admission.allergies ? (
          <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-2 text-xs text-rose-700 dark:text-rose-300">
            <div className="flex items-center gap-1.5 font-semibold text-[11px]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              {t('Allergy Alert')}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug font-medium">{admission.allergies}</p>
          </div>
        ) : (
          <div className="flex items-center gap-1.5 rounded-lg border border-border bg-surface-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>{t('NKDA (No known allergies)')}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div
            className={cn(
              'rounded-lg border px-2.5 py-1.5',
              admission.codeStatus && admission.codeStatus !== 'FULL_CODE'
                ? 'border-amber-500/35 bg-amber-500/10 text-amber-800 dark:text-amber-300'
                : 'border-border bg-surface-muted/30 text-foreground',
            )}
          >
            <span className="block text-[10px] text-muted-foreground">{t('Code Status')}</span>
            <span className="font-semibold flex items-center gap-1 mt-0.5 truncate">
              {admission.codeStatus && admission.codeStatus !== 'FULL_CODE' && (
                <ShieldAlert className="h-3 w-3 shrink-0" />
              )}
              {(admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')}
            </span>
          </div>

          <div className="rounded-lg border border-border bg-surface-muted/30 px-2.5 py-1.5">
            <span className="block text-[10px] text-muted-foreground">{t('Diet Order')}</span>
            <span className="font-medium text-foreground flex items-center gap-1 mt-0.5 truncate" title={admission.dietOrder || ''}>
              <Utensils className="h-3 w-3 text-muted-foreground shrink-0" />
              <span className="truncate">{admission.dietOrder || t('Not set')}</span>
            </span>
          </div>
        </div>

        <div className="space-y-1.5 pt-1 text-[11px]">
          <div>
            <span className="text-[10px] uppercase tracking-wider text-muted-foreground block">{t('Diagnosis')}</span>
            <p className="text-foreground font-medium leading-snug mt-0.5">
              {admission.admittingDiagnosis || t('Not documented')}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-muted-foreground pt-0.5">
            <Stethoscope className="h-3.5 w-3.5 text-primary shrink-0" />
            <span className="truncate font-medium text-foreground/90">
              {admission.attendingDoctorName || t('Unassigned')}
            </span>
          </div>
          {(admission.emergencyContactName || admission.emergencyContactPhone) && (
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <Phone className="h-3 w-3 shrink-0" />
              <span className="truncate">
                {admission.emergencyContactName || t('Next of kin')}
                {admission.emergencyContactPhone ? ` · ${admission.emergencyContactPhone}` : ''}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Latest Vitals + Fluid Balance Snapshot */}
      <div className="p-4 border-b border-border space-y-2.5">
        <div className="flex items-center justify-between gap-1">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <Activity className="h-3 w-3 text-primary" />
            {t('Bedside Telemetry')}
          </span>
          {latestVital ? (
            <span
              className={cn(
                'px-1.5 py-0.5 rounded-full text-[10px] font-bold border tabular-nums',
                getNews2BadgeStyle(latestVital.news2Risk),
              )}
            >
              NEWS2 {latestVital.news2Score}
            </span>
          ) : (
            <button
              type="button"
              onClick={onRecordVitals}
              className="text-[10px] font-semibold text-primary hover:underline cursor-pointer"
            >
              + {t('Log')}
            </button>
          )}
        </div>

        {latestVital ? (
          <div className="grid grid-cols-2 gap-1.5 text-[11px] tabular-nums">
            <div className="rounded-md border border-border/70 bg-surface-muted/35 px-2 py-1.5">
              <span className="text-[10px] text-muted-foreground block">{t('Pulse')}</span>
              <span className="font-semibold text-foreground">{latestVital.pulseBpm ?? '—'} bpm</span>
            </div>
            <div
              className={cn(
                'rounded-md border px-2 py-1.5',
                (latestVital.spo2Percent ?? 100) < 94
                  ? 'border-rose-500/35 bg-rose-500/8 text-rose-700 dark:text-rose-300'
                  : 'border-border/70 bg-surface-muted/35 text-foreground',
              )}
            >
              <span className="text-[10px] text-muted-foreground block">SpO₂</span>
              <span className="font-semibold">{latestVital.spo2Percent ?? '—'}%</span>
            </div>
            <div className="rounded-md border border-border/70 bg-surface-muted/35 px-2 py-1.5">
              <span className="text-[10px] text-muted-foreground block">BP</span>
              <span className="font-semibold text-foreground">
                {latestVital.bpSystolic ?? '—'}/{latestVital.bpDiastolic ?? '—'}
              </span>
            </div>
            <div className="rounded-md border border-border/70 bg-surface-muted/35 px-2 py-1.5">
              <span className="text-[10px] text-muted-foreground block">{t('Temp')}</span>
              <span className="font-semibold text-foreground">{latestVital.temperatureC ?? '—'} °C</span>
            </div>
          </div>
        ) : (
          <p className="text-[11px] text-muted-foreground">{t('No vitals logged yet.')}</p>
        )}

        <div className="flex items-center justify-between text-[11px] pt-1 text-muted-foreground tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Droplets className="h-3 w-3 text-sky-500" />
            {t('Net Fluid')}
          </span>
          <span className="font-semibold text-foreground">
            {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
          </span>
        </div>

        {pendingMedsCount > 0 && (
          <div className="flex items-center justify-between rounded-md border border-amber-500/30 bg-amber-500/8 px-2 py-1 text-[11px] text-amber-800 dark:text-amber-300 tabular-nums">
            <span>{t('Pending eMAR')}</span>
            <strong className="font-semibold">{pendingMedsCount} {t('due')}</strong>
          </div>
        )}
      </div>

      {/* Live Folio Card */}
      <div className="p-4 border-b border-border space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1">
            <CreditCard className="h-3 w-3" />
            {t('Folio Balance')}
          </span>
          <button
            type="button"
            onClick={onSettleBill}
            className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
          >
            {netBalance > 0 ? t('Settle') : t('Ledger')}
          </button>
        </div>

        <div className="flex items-baseline justify-between gap-2 tabular-nums">
          <span
            className={cn(
              'text-sm font-semibold font-mono',
              netBalance > 0 ? 'text-foreground' : 'text-emerald-700 dark:text-emerald-400',
            )}
          >
            NPR {Math.abs(netBalance).toLocaleString()}
          </span>
          <span className="text-[10px] font-medium text-muted-foreground">
            {netBalance > 0 ? t('Due') : t('Settled / Credit')}
          </span>
        </div>

        <div className="h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
          <div
            className={cn(
              'h-full rounded-full transition-all duration-300',
              creditLimitExceeded ? 'bg-rose-600' : 'bg-primary',
            )}
            style={{ width: `${coveragePct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[10px] text-muted-foreground tabular-nums">
          <span>{t('Billed')} {charges.toLocaleString()}</span>
          <span>{t('Paid')} {totalDeposits.toLocaleString()}</span>
        </div>

        {creditLimitExceeded && (
          <p className="rounded-md bg-rose-500/10 border border-rose-500/30 px-2 py-1 text-[10px] font-semibold text-rose-700 dark:text-rose-300">
            {t('Exceeds credit limit (NPR {limit})', { limit: admission.creditLimit.toLocaleString() })}
          </p>
        )}
      </div>

      {/* Subtle Keyboard Shortcuts Legend */}
      <div className="mt-auto px-4 py-3 text-[10px] text-muted-foreground space-y-1">
        <div className="flex items-center justify-between">
          <span>{t('Switch tabs')}</span>
          <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[9px] text-foreground">
            1 – 7
          </kbd>
        </div>
        <div className="flex items-center justify-between">
          <span>{t('Vitals / Note / eMAR')}</span>
          <span className="flex items-center gap-1">
            <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-mono text-[9px] text-foreground">V</kbd>
            <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-mono text-[9px] text-foreground">N</kbd>
            <kbd className="rounded border border-border bg-surface-muted px-1 py-0.5 font-mono text-[9px] text-foreground">M</kbd>
          </span>
        </div>
      </div>
    </aside>
  );
}
