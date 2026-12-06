import {
  FaPills,
  FaArrowLeft,
  FaPrint,
  FaFileWaveform,
  FaTriangleExclamation,
  FaDroplet,
  FaShieldHalved,
  FaUtensils,
  FaPenToSquare,
  FaArrowRightArrowLeft,
  FaCreditCard,
  FaUser,
  FaFlask,
  FaXRay,
} from 'react-icons/fa6';
import { useT } from '@/i18n';
import { getNews2BadgeStyle } from '../IpdVitalsTrendChart';
import type { IpdAdmission, IpdVitalSign } from '../types';

export interface AdmissionHeaderProps {
  admission: IpdAdmission;
  latestVital: IpdVitalSign | null;
  netBalance: number;
  onBack: () => void;
  onOpenPatient: (patientId: number) => void;
  onOrderLab: (patientId: number) => void;
  onOrderImaging: (patientId: number) => void;
  onOrderMeds: (patientId: number) => void;
  onSettleBill: () => void;
  onPrintBill: () => void;
  onTransferBed: () => void;
  onEditProfile: () => void;
  onPrintWristband: () => void;
  onDischarge: () => void;
}

/** The sticky top bar: patient identity, triage and NEWS2 badges, and the workstation's quick actions. */
export function AdmissionHeader({
  admission,
  latestVital,
  netBalance,
  onBack,
  onOpenPatient,
  onOrderLab,
  onOrderImaging,
  onOrderMeds,
  onSettleBill,
  onPrintBill,
  onTransferBed,
  onEditProfile,
  onPrintWristband,
  onDischarge,
}: AdmissionHeaderProps) {
  const t = useT();
  const patientId = admission.patientId;

  return (
    <div className="bg-surface border-b border-border px-4 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3 lg:sticky lg:top-0 z-20">
      <div className="flex items-center gap-3 min-w-0">
        <button
          onClick={onBack}
          className="p-2 rounded-lg bg-surface-muted hover:bg-surface-muted/80 text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0"
          title={t('Back to Bed Census')}
        >
          <FaArrowLeft className="text-sm" />
        </button>
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-base font-extrabold text-foreground uppercase">{admission.patientName}</h1>
            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono">
              {admission.admissionNumber}
            </span>
            <span
              className={`px-2 py-0.5 rounded text-[10px] font-black text-white ${
                admission.triageLevel === 'CRITICAL'
                  ? 'bg-rose-600'
                  : admission.triageLevel === 'URGENT'
                  ? 'bg-amber-500'
                  : 'bg-emerald-600'
              }`}
            >
              {admission.triageLevel}
            </span>
            {latestVital && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-black border ${getNews2BadgeStyle(
                  latestVital.news2Risk,
                )}`}
              >
                NEWS2: {latestVital.news2Score}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground font-medium mt-0.5">
            MRN: {admission.patientMrn || t('N/A')} • {admission.patientAgeGender || t('N/A')} • {t('Stay:')}{' '}
            <strong className="text-foreground">{t('{count} Days', { count: admission.losDays })}</strong>
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {patientId && (
          <>
            <button
              onClick={() => onOpenPatient(patientId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
              title={t('Open full Patient EMR, Lab History & Invoices')}
            >
              <FaUser className="text-xs text-indigo-500" />
              {t('Patient EMR')}
            </button>
            <button
              onClick={() => onOrderLab(patientId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
              title={t('Create a new Laboratory Order and bill to IPD Folio')}
            >
              <FaFlask className="text-xs text-violet-500" />
              {t('Order Lab')}
            </button>
            <button
              onClick={() => onOrderImaging(patientId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
              title={t('Create a new Radiology Imaging Order and bill to IPD Folio')}
            >
              <FaXRay className="text-xs text-cyan-500" />
              {t('Order Imaging')}
            </button>
            <button
              onClick={() => onOrderMeds(patientId)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
              title={t('Dispense inpatient medications in Pharmacy POS and charge to IPD Folio')}
            >
              <FaPills className="text-xs text-emerald-500" />
              {t('Order Meds')}
            </button>
          </>
        )}
        <button
          onClick={onSettleBill}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaCreditCard className="text-xs" />
          {netBalance > 0 ? t('Pay / Settle Bill') : t('Billing Settled')}
        </button>
        <button
          onClick={onPrintBill}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
        >
          <FaPrint className="text-xs text-teal-600" />
          {t('Print Bill')}
        </button>
        {admission.status === 'ADMITTED' && (
          <button
            onClick={onTransferBed}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
          >
            <FaArrowRightArrowLeft className="text-xs text-sky-600" />
            {t('Transfer Bed')}
          </button>
        )}
        <button
          onClick={onEditProfile}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
        >
          <FaPenToSquare className="text-xs text-teal-600" />
          {t('Safety & Diet')}
        </button>
        <button
          onClick={onPrintWristband}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-input bg-surface hover:bg-surface-muted text-xs font-semibold text-foreground cursor-pointer"
        >
          <FaPrint className="text-xs text-muted-foreground" />
          {t('Wristband')}
        </button>
        <button
          onClick={onDischarge}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-xs cursor-pointer"
        >
          <FaFileWaveform className="text-xs" />
          {t('Discharge')}
        </button>
      </div>
    </div>
  );
}

export interface ClinicalSafetyBannerProps {
  admission: IpdAdmission;
  creditLimitExceeded: boolean;
}

/** The persistent allergy / code status / diet strip beneath the header, with insurance and credit alerts. */
export function ClinicalSafetyBanner({ admission, creditLimitExceeded }: ClinicalSafetyBannerProps) {
  const t = useT();

  return (
    <div className="bg-surface-muted border-b border-border px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="flex items-center gap-3 flex-wrap">
        {admission.allergies ? (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold shadow-xs">
            <FaTriangleExclamation className="text-xs animate-pulse" />
            {t('ALLERGIES:')} {admission.allergies}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-semibold border border-emerald-500/30">
            <FaShieldHalved className="text-xs" />
            {t('No Known Drug Allergies (NKDA)')}
          </span>
        )}

        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg font-bold border ${
            admission.codeStatus === 'FULL_CODE'
              ? 'bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
          }`}
        >
          {t('Code:')} {(admission.codeStatus || 'FULL_CODE').replace(/_/g, ' ')}
        </span>

        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-surface border border-border text-foreground font-medium">
          <FaUtensils className="text-teal-600 text-[11px]" />
          {t('Diet:')} <strong>{admission.dietOrder || t('Regular Diet')}</strong>
        </span>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        {admission.insuranceProvider && (
          <span className="px-2.5 py-1 rounded-lg bg-purple-500/15 text-purple-700 dark:text-purple-300 border border-purple-500/30 font-semibold">
            {t('Insurance:')} {admission.insuranceProvider}
            {admission.insurancePolicyNo ? ` (${admission.insurancePolicyNo})` : ''}
          </span>
        )}
        {creditLimitExceeded && (
          <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-bold animate-pulse">
            {t('Credit Limit Exceeded (Limit: NPR {limit})', { limit: admission.creditLimit.toLocaleString() })}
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

/** The dark teal strip of allocation, consultant, diagnosis, contact, folio balance and fluid balance. */
export function AdmissionStatsBanner({ admission, netBalance, netFluidBalance }: AdmissionStatsBannerProps) {
  const t = useT();

  return (
    <div className="bg-teal-900 text-white px-4 lg:px-6 py-4 shadow-inner">
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 text-xs">
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Assigned Ward & Bed')}</span>
          <span className="text-sm font-extrabold text-white">
            {admission.wardName} - {admission.bedNumber}
          </span>
        </div>
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Attending Consultant')}</span>
          <span className="text-sm font-bold text-white">{admission.attendingDoctorName || t('Not Assigned')}</span>
        </div>
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Admission Diagnosis')}</span>
          <span className="text-sm font-medium text-teal-100 truncate block">{admission.admittingDiagnosis || t('N/A')}</span>
        </div>
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Emergency Contact')}</span>
          <span className="text-sm font-medium text-white">
            {admission.emergencyContactName || t('N/A')} ({admission.emergencyContactPhone || t('N/A')})
          </span>
        </div>
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Net Running Folio')}</span>
          <span className="text-sm font-black text-amber-300 font-mono">
            NPR {Math.abs(netBalance).toLocaleString()} {netBalance > 0 ? t('Due') : t('Credit')}
          </span>
        </div>
        <div>
          <span className="text-teal-300 block text-[10px] uppercase font-bold tracking-wider">{t('Fluid Balance')}</span>
          <span className="text-sm font-bold text-white flex items-center gap-1">
            <FaDroplet className="text-teal-400 text-xs" />
            {netFluidBalance > 0 ? `+${netFluidBalance}` : netFluidBalance} mL
          </span>
        </div>
      </div>
    </div>
  );
}
