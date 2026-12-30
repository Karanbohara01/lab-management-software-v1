import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useParams, Link } from 'react-router-dom';
import { BedDouble, ChevronDown, CreditCard, FilePlus2, GitMerge, Link2, MoreHorizontal, Pencil, Pill, Printer, RefreshCw, ScanLine, ShieldAlert, Star, Stethoscope } from 'lucide-react';
import { SectionWorkspaceHeader } from '@/components/ui/SectionWorkspaceHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Tabs } from '@/components/ui/Tabs';
import { Badge } from '@/components/ui/Badge';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useListParams } from '@/hooks/useListParams';
import { translate, getLocale, useT } from '@/i18n';
import { useBackTarget, useNavigateFrom } from '@/lib/navigation';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS } from '@/features/auth/permissions';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { patientsApi } from './api';
import { Alert } from '@/components/ui/Alert';
import { PatientCard } from './PatientCard';
import { printPatientIdCard } from './patientIdCardPrint';
import { MergePatientModal } from './MergePatientModal';
import { PatientOrdersTab } from './PatientOrdersTab';
import { PatientResultsTab } from './PatientResultsTab';
import { PatientReportsTab } from './PatientReportsTab';
import { PatientInvoicesTab } from './PatientInvoicesTab';
import { PatientIpdTab } from './PatientIpdTab';
import { PatientOpdTab } from './PatientOpdTab';
import { PatientDermatologyTab } from './PatientDermatologyTab';
import { PatientDentalTab } from '@/features/dental/PatientDentalTab';
import { PatientPhysioTab } from './PatientPhysioTab';
import { PatientPrintAllModal } from './PatientPrintAllModal';
import { PatientRadiologyTab } from './PatientRadiologyTab';
import { PatientPharmacyTab } from './PatientPharmacyTab';
import { PatientAppointmentsTab } from './PatientAppointmentsTab';
import { PatientCommunicationTab } from './PatientCommunicationTab';
import { PatientDocumentsTab } from './PatientDocumentsTab';
import { PatientEncountersTab } from '@/features/encounters/PatientEncountersTab';
import { ipdApi } from '@/features/ipd/api';
import { formatMoney } from '@/lib/money';
import { formatAddress, formatDate, formatDateTime, formatGender, formatPreciseAge } from './format';
import { adToBs, formatBsDate } from '@/lib/nepaliDate';
import {
  bloodGroupLabel,
  categoryLabel,
  channelLabel,
  identifierTypeLabel,
  maritalStatusLabel,
  payerTypeLabel,
  referralSourceLabel,
} from './constants';

type Tab =
  | 'overview'
  | 'encounters'
  | 'opd'
  | 'dermatology'
  | 'dental'
  | 'physiotherapy'
  | 'ipd'
  | 'appointments'
  | 'orders'
  | 'results'
  | 'reports'
  | 'radiology'
  | 'pharmacy'
  | 'documents'
  | 'invoices'
  | 'communication';
const TABS: { id: Tab; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'encounters', label: 'Encounters & Episodes' },
  { id: 'opd', label: 'Outpatient (OPD)' },
  { id: 'dermatology', label: 'Dermatology & Laser' },
  { id: 'dental', label: 'Dental & Oral Surgery' },
  { id: 'physiotherapy', label: 'Physiotherapy & Rehab' },
  { id: 'ipd', label: 'Inpatient (IPD)' },
  { id: 'appointments', label: 'Appointments' },
  { id: 'orders', label: 'Lab orders' },
  { id: 'results', label: 'Results' },
  { id: 'reports', label: 'Reports' },
  { id: 'radiology', label: 'Radiology' },
  { id: 'pharmacy', label: 'Pharmacy & Rx' },
  { id: 'documents', label: 'Medical records' },
  { id: 'invoices', label: 'Invoices' },
  { id: 'communication', label: 'Communication' },
];

function Field({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div>
      <dt className="text-label uppercase text-muted">{label}</dt>
      <dd className="mt-0.5 text-sm text-foreground">{value || '—'}</dd>
    </div>
  );
}

function CompletenessBar({ value }: { value: number }) {
  const tone = value >= 80 ? 'bg-success' : value >= 50 ? 'bg-warning' : 'bg-danger';
  return (
    <div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-label uppercase text-muted">{translate(getLocale(), 'Record completeness')}</span>
        <span className="font-semibold text-foreground">{value}%</span>
      </div>
      <div className="mt-1.5 h-2 rounded-full bg-surface-muted">
        <div className={`h-2 rounded-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

/** The open tab is in the URL, so it survives a refresh, a bookmark and the browser's Back button. */
const PARAMS = { tab: 'overview' };

export function PatientDetailPage() {
  const t = useT();
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigateFrom();
  const { back } = useBackTarget();
  const { hasPermission } = useAuth();
  const { hasOpd, hasIpd, hasDermatology, hasDental, hasPhysio, hasRadiology, hasPharmacy, hasPathology } = useModuleAccess();
  const toast = useToast();
  const canWrite = hasPermission(PERMISSIONS.PATIENT_WRITE);
  const canOrder = hasPermission(PERMISSIONS.LAB_ORDER_WRITE);
  const canMerge = hasPermission(PERMISSIONS.PATIENT_MERGE);
  const canStartOpd = hasOpd && hasPermission(PERMISSIONS.OPD_WRITE);
  const canAdmitIpd = hasIpd && hasPermission(PERMISSIONS.IPD_ADMIT);
  const canOrderRadiology = hasRadiology && hasPermission(PERMISSIONS.RADIOLOGY_WRITE);
  const canDispensePharmacy =
    hasPharmacy && (hasPermission(PERMISSIONS.PHARMACY_DISPENSE) || hasPermission(PERMISSIONS.PHARMACY_MANAGE));

  const visibleTabs = TABS.filter((tb) => {
    switch (tb.id) {
      case 'encounters':
        return hasOpd || hasIpd || hasDental || hasDermatology;
      case 'opd':
        return hasOpd;
      case 'dermatology':
        return hasDermatology;
      case 'dental':
        return hasDental;
      case 'physiotherapy':
        return hasPhysio;
      case 'ipd':
        return hasIpd;
      case 'radiology':
        return hasRadiology;
      case 'pharmacy':
        return hasPharmacy;
      case 'appointments':
        return hasPermission(PERMISSIONS.APPOINTMENT_READ);
      case 'orders':
        return hasPermission(PERMISSIONS.LAB_ORDER_READ);
      case 'results':
        return hasPermission(PERMISSIONS.RESULT_READ);
      case 'reports':
        return hasPermission(PERMISSIONS.REPORT_READ);
      case 'invoices':
        return hasPermission(PERMISSIONS.INVOICE_READ);
      case 'communication':
        return hasPermission(PERMISSIONS.COMMUNICATION_READ);
      default:
        return true;
    }
  });

  const { params, set } = useListParams(PARAMS);
  const tab = (visibleTabs.some((tb) => tb.id === params.tab) ? params.tab : 'overview') as Tab;
  const tabs = visibleTabs.map((tb) => ({ ...tb, label: t(tb.label) }));
  const [mergeOpen, setMergeOpen] = useState(false);
  const [printAllOpen, setPrintAllOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement>(null);
  const [linkBusy, setLinkBusy] = useState(false);

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [moreMenuOpen]);

  const [portalExpiresAt, setPortalExpiresAt] = useState<string | null>(null);

  const formatExpiry = (iso: string | null) =>
    iso ? new Date(iso).toLocaleString(getLocale(), { dateStyle: 'medium', timeStyle: 'short' }) : null;

  const copyPortalLink = async () => {
    if (!id) return;
    setLinkBusy(true);
    try {
      const { url, expiresAt } = await patientsApi.portalLink(Number(id));
      setPortalExpiresAt(expiresAt ?? null);
      await navigator.clipboard.writeText(url);
      const expiry = formatExpiry(expiresAt ?? null);
      toast.success(
        expiry
          ? `${t('Portal link copied — share it with the patient')} (${t('expires')} ${expiry})`
          : t('Portal link copied — share it with the patient'),
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to get portal link'));
    } finally {
      setLinkBusy(false);
    }
  };

  const rotatePortalLink = async () => {
    if (!id) return;
    if (!window.confirm(t('Revoke the current portal link and issue a new one? The old link will stop working immediately.'))) return;
    setLinkBusy(true);
    try {
      const { url, expiresAt } = await patientsApi.rotatePortalLink(Number(id));
      setPortalExpiresAt(expiresAt ?? null);
      await navigator.clipboard.writeText(url);
      toast.success(t('Old portal link revoked — new link copied'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to re-issue portal link'));
    } finally {
      setLinkBusy(false);
    }
  };

  const { data: patient, loading, error, refetch } = useQuery(() => patientsApi.get(Number(id)), [id]);
  const { data: ipdAdmissions } = useQuery(
    () => (hasIpd ? ipdApi.admissions.byPatient(Number(id)).catch(() => []) : Promise.resolve([])),
    [id, hasIpd],
  );

  if (loading && !patient) return <LoadingState label={t('Loading patient…')} />;
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!patient) return null;

  const merged = patient.mergedIntoId != null;
  const admissions = ipdAdmissions ?? [];
  const activeIpd = admissions.find((a) => a.status === 'ADMITTED') ?? null;
  const ipdWithDue = admissions.find((a) => {
    const paid = a.totalDepositsPaid ?? a.initialDepositAmount;
    const due = Math.max(0, a.runningChargesTotal - (a.discountAmount || 0) - paid);
    return due > 0;
  }) ?? null;
  const totalIpdDue = admissions.reduce((sum, a) => {
    const paid = a.totalDepositsPaid ?? a.initialDepositAmount;
    return sum + Math.max(0, a.runningChargesTotal - (a.discountAmount || 0) - paid);
  }, 0);
  const bannerIpd = activeIpd ?? ipdWithDue;

  const consent = patient.consent;
  const consentLine = [
    consent.store && t('Data processing'),
    consent.shareReports && t('Report delivery'),
    consent.research && t('Research use'),
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <SectionWorkspaceHeader
        section="frontDesk"
        active="patients"
        back={back}
        title={`${patient.salutation ? `${patient.salutation} ` : ''}${patient.fullName}`}
        description={`${patient.mrn} · ${formatGender(patient.gender)}${patient.ageYears != null ? ` · ${patient.ageYears}y` : ''} · ${categoryLabel(patient.category)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {patient.vip && (
              <Badge tone="warning">
                <Star className="h-3 w-3 fill-current" aria-hidden /> {t('VIP')}
              </Badge>
            )}
            {patient.confidential && (
              <Badge tone="danger">
                <ShieldAlert className="h-3 w-3" aria-hidden /> {t('Confidential')}
              </Badge>
            )}
            {patient.deceased && <Badge tone="neutral">{t('Deceased')}</Badge>}
            {!patient.deceased && (
              <Badge tone={patient.active ? 'success' : 'neutral'}>{t(patient.active ? 'Active' : 'Inactive')}</Badge>
            )}
            <Button size="sm" variant="primary" onClick={() => setPrintAllOpen(true)}>
              <Printer className="h-3.5 w-3.5" aria-hidden />
              {t('Print All')}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                void printPatientIdCard(patient, {
                  facilityBadge: hasIpd ? 'HOSPITAL' : hasDental ? 'DENTAL' : hasDermatology ? 'DERMATOLOGY' : hasPhysio ? 'PHYSIO' : hasPathology ? 'LABORATORY' : 'CLINIC',
                })
              }
            >
              <Printer className="h-3.5 w-3.5" aria-hidden />
              {t('Patient card')}
            </Button>
            {canWrite && !merged && (
              <Button size="sm" variant="secondary" onClick={() => navigate(`/app/patients/${patient.id}/edit`)}>
                <Pencil className="h-3.5 w-3.5" aria-hidden />
                {t('Edit')}
              </Button>
            )}
            {!merged && (
              <div ref={moreMenuRef} className="relative">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setMoreMenuOpen((v) => !v)}
                  aria-expanded={moreMenuOpen}
                  aria-haspopup="menu"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" aria-hidden />
                  {t('More')}
                  <ChevronDown className="h-3 w-3 opacity-70" aria-hidden />
                </Button>
                {moreMenuOpen && (
                  <div
                    role="menu"
                    className="absolute right-0 z-30 mt-1.5 w-52 rounded-xl border border-border bg-surface p-1 shadow-lg"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      disabled={linkBusy}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void copyPortalLink();
                      }}
                      title={portalExpiresAt ? `${t('Expires')} ${formatExpiry(portalExpiresAt)}` : undefined}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
                    >
                      <Link2 className="h-3.5 w-3.5 text-muted" aria-hidden />
                      {t('Copy portal link')}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      disabled={linkBusy}
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void rotatePortalLink();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-surface-muted disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-muted" aria-hidden />
                      {t('Revoke & re-issue link')}
                    </button>
                    {canOrder && (
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMoreMenuOpen(false);
                          navigate(`/app/orders/new?patientId=${patient.id}`);
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                      >
                        <FilePlus2 className="h-3.5 w-3.5 text-muted" aria-hidden />
                        {t('New lab order')}
                      </button>
                    )}
                    {canMerge && (
                      <>
                        <div className="my-1 border-t border-border/60" />
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMoreMenuOpen(false);
                            setMergeOpen(true);
                          }}
                          className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-medium text-foreground hover:bg-surface-muted cursor-pointer"
                        >
                          <GitMerge className="h-3.5 w-3.5 text-muted" aria-hidden />
                          {t('Merge duplicate patient')}
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        }
      />

      {merged && (
        <div className="mb-4">
          <Alert tone="warning">
            {t('This record was merged into')}{' '}
            <Link to={`/app/patients/${patient.mergedIntoId}`} className="font-semibold underline">
              {patient.mergedIntoMrn ?? t('patient #{id}', { id: patient.mergedIntoId ?? '' })}
            </Link>
            {patient.mergedAt ? ` ${t('on {date}', { date: formatDate(patient.mergedAt) })}` : ''}
            {patient.mergedBy ? ` ${t('by {name}', { name: patient.mergedBy })}` : ''}. {t('It is kept only as an MRN alias.')}
          </Alert>
        </div>
      )}

      {bannerIpd && (
        <div className="mb-4 rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/15 text-teal-600 dark:text-teal-400">
              <BedDouble className="h-5 w-5" aria-hidden />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold text-foreground">
                  {activeIpd ? t('Currently Admitted in IPD') : t('Outstanding IPD Balance')}
                </span>
                <Badge tone={activeIpd ? 'info' : 'warning'}>{bannerIpd.admissionNumber}</Badge>
                <span className="text-xs text-muted">
                  {bannerIpd.wardName} · {t('Bed')} {bannerIpd.bedNumber} · {bannerIpd.attendingDoctorName}
                </span>
              </div>
              {totalIpdDue > 0 && (
                <p className="mt-0.5 text-xs text-rose-600 dark:text-rose-400 font-medium">
                  {t('Inpatient (IPD) Balance Due')}: {formatMoney(totalIpdDue)}
                </p>
              )}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => navigate(`/app/ipd/patient/${bannerIpd.id}`)}>
              <BedDouble className="h-4 w-4" aria-hidden />
              {t('Open IPD Workstation')}
            </Button>
            {totalIpdDue > 0 && (
              <Button variant="primary" onClick={() => navigate(`/app/ipd/patient/${bannerIpd.id}?tab=FOLIO`)}>
                <CreditCard className="h-4 w-4" aria-hidden />
                {t('Pay IPD Bill')}
              </Button>
            )}
          </div>
        </div>
      )}

      <div className="sticky top-14 z-10 mb-4 overflow-hidden rounded-xl border border-border bg-surface/95 shadow-card backdrop-blur-md" data-print-hide>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-surface-muted/35 px-4 py-2 text-xs">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="truncate font-semibold text-foreground">
              {patient.salutation ? `${patient.salutation} ` : ''}
              {patient.fullName}
            </span>
            <span className="font-mono text-[11px] font-semibold text-primary">{patient.mrn}</span>
            <span className="text-muted">
              {formatGender(patient.gender)}
              {patient.ageYears != null ? ` · ${patient.ageYears}y` : ''}
            </span>
            {patient.bloodGroup && patient.bloodGroup !== 'UNKNOWN' && (
              <span className="rounded bg-danger/10 px-1.5 py-0.5 text-[10px] font-bold text-danger">
                {patient.bloodGroup.replace('_POSITIVE', '+').replace('_NEGATIVE', '−')}
              </span>
            )}
            {patient.phone && <span className="hidden text-muted sm:inline">· {patient.phone}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {totalIpdDue > 0 && (
              <Badge tone="danger" variant="subtle">
                {t('Due')}: {formatMoney(totalIpdDue)}
              </Badge>
            )}
            {canStartOpd && !merged && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => navigate(`/app/opd?patientId=${patient.id}`)}
              >
                <Stethoscope className="h-3.5 w-3.5 text-rose-500" aria-hidden />
                {t('Start OPD')}
              </Button>
            )}
            {canAdmitIpd && !merged && !activeIpd && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => navigate(`/app/ipd?patientId=${patient.id}`)}
              >
                <BedDouble className="h-3.5 w-3.5 text-teal-600" aria-hidden />
                {t('Admit IPD')}
              </Button>
            )}
            {canOrderRadiology && !merged && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => navigate(`/app/radiology?patientId=${patient.id}`)}
              >
                <ScanLine className="h-3.5 w-3.5 text-sky-600" aria-hidden />
                {t('Imaging')}
              </Button>
            )}
            {canDispensePharmacy && !merged && (
              <Button
                size="sm"
                variant="secondary"
                className="h-7 px-2.5 text-[11px]"
                onClick={() => navigate(`/app/pharmacy/pos?patientId=${patient.id}`)}
              >
                <Pill className="h-3.5 w-3.5 text-emerald-600" aria-hidden />
                {t('Pharmacy')}
              </Button>
            )}
            {canOrder && !merged && (
              <Button size="sm" className="h-7 px-2.5 text-[11px]" onClick={() => navigate(`/app/orders/new?patientId=${patient.id}`)}>
                <FilePlus2 className="h-3.5 w-3.5" aria-hidden />
                {t('Lab order')}
              </Button>
            )}
          </div>
        </div>
        <div className="px-3 pt-0.5">
          <Tabs tabs={tabs} value={tab} onChange={(id) => set({ tab: id })} className="border-b-0" />
        </div>
      </div>

      {tab === 'overview' && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader title={t('Demographics')} />
            <CardBody className="space-y-4">
              <CompletenessBar value={patient.dataCompleteness} />
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('MRN')} value={<span className="font-mono">{patient.mrn}</span>} />
                <Field label={t('External MRN')} value={patient.externalMrn} />
                <Field label={t('Gender')} value={formatGender(patient.gender)} />
                <Field
                  label={t('Date of birth')}
                  value={
                    patient.dateOfBirth ? (
                      <div>
                        <div>{formatDate(patient.dateOfBirth)}</div>
                        {adToBs(patient.dateOfBirth) && (
                          <div className="text-xs text-muted">
                            {formatBsDate(adToBs(patient.dateOfBirth), getLocale() === 'ne' ? 'ne' : 'en')}
                          </div>
                        )}
                      </div>
                    ) : (
                      '—'
                    )
                  }
                />
                <Field
                  label={t('Age')}
                  value={
                    patient.dateOfBirth
                      ? formatPreciseAge(patient.dateOfBirth, patient.ageYears, patient.minor)
                      : patient.approximateAgeYears != null
                        ? t('~{age} years', { age: patient.approximateAgeYears })
                        : '—'
                  }
                />
                <Field label={t('Blood group')} value={bloodGroupLabel(patient.bloodGroup)} />
                <Field label={t('Marital status')} value={maritalStatusLabel(patient.maritalStatus)} />
                <Field label={t('Occupation')} value={patient.occupation} />
                <Field label={t('Nationality')} value={patient.nationality} />
                <Field label={t('Preferred language')} value={patient.preferredLanguage} />
                {patient.deceased && <Field label={t('Date of death')} value={formatDate(patient.deceasedDate)} />}
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Contact & address')} />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('Phone')} value={patient.phone} />
                <Field label={t('Alternate phone')} value={patient.alternatePhone} />
                <Field label={t('Email')} value={patient.email} />
                <div />
                <div className="col-span-2">
                  <Field label={t('Permanent address')} value={formatAddress(patient.address)} />
                </div>
                {patient.currentAddress && (
                  <div className="col-span-2">
                    <Field label={t('Current address')} value={formatAddress(patient.currentAddress)} />
                  </div>
                )}
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Emergency contact')} />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('Name')} value={patient.emergencyContact?.name} />
                <Field label={t('Relationship')} value={patient.emergencyContact?.relationship} />
                <Field label={t('Phone')} value={patient.emergencyContact?.phone} />
                <Field label={t('Legal guardian')} value={patient.emergencyContact?.guardian ? t('Yes') : '—'} />
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Referral & registration')} />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('Category')} value={categoryLabel(patient.category)} />
                <Field label={t('Channel')} value={channelLabel(patient.registrationChannel)} />
                <Field label={t('Referral source')} value={referralSourceLabel(patient.referralSourceType)} />
                <Field
                  label={t('Referred by')}
                  value={patient.referringDoctorName || patient.referralSourceName}
                />
                <Field label={t('Branch / counter')} value={patient.registrationBranch} />
                <Field label={t('Registered')} value={formatDate(patient.createdAt)} />
                <Field label={t('Registered by')} value={patient.createdBy} />
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Identity documents')} />
            <CardBody>
              {patient.identifiers.length === 0 ? (
                <p className="text-sm text-muted">{t('None recorded.')}</p>
              ) : (
                <ul className="divide-y divide-border text-sm">
                  {patient.identifiers.map((idn) => (
                    <li key={idn.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
                      <span className="font-medium text-foreground">{identifierTypeLabel(idn.type)}</span>
                      <span className="font-mono text-muted">{idn.value}</span>
                      {idn.issuedPlace && <span className="text-muted">· {idn.issuedPlace}</span>}
                      {idn.primary && <Badge tone="info">{t('Primary')}</Badge>}
                    </li>
                  ))}
                </ul>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Billing party')} />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('Payer')} value={payerTypeLabel(patient.payer.type)} />
                {patient.payer.type !== 'SELF' && (
                  <>
                    <Field label={t('Payer name')} value={patient.payer.name} />
                    <Field label={t('Scheme / plan')} value={patient.payer.scheme} />
                    <Field label={t('Policy / member ID')} value={patient.payer.memberId} />
                    <Field label={t('Authorization')} value={patient.payer.authorization} />
                    <Field label={t('Valid until')} value={formatDate(patient.payer.validUntil)} />
                    <Field label={t('Note')} value={patient.payer.note} />
                  </>
                )}
              </dl>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title={t('Consent')} />
            <CardBody>
              <dl className="grid grid-cols-2 gap-4">
                <Field label={t('Given')} value={consentLine || t('None recorded')} />
                <Field label={t('Captured')} value={formatDateTime(patient.consentCapturedAt)} />
                <Field label={t('Captured by')} value={patient.consentCapturedBy} />
              </dl>
            </CardBody>
          </Card>

          {patient.notes && (
            <Card>
              <CardHeader title={t('Notes')} />
              <CardBody>
                <p className="whitespace-pre-wrap text-sm text-foreground">{patient.notes}</p>
              </CardBody>
            </Card>
          )}
        </div>
      )}

      {tab === 'encounters' && (hasOpd || hasIpd || hasDental || hasDermatology) && (
        <PatientEncountersTab patientId={patient.id} />
      )}
      {tab === 'opd' && hasOpd && <PatientOpdTab patientId={patient.id} />}
      {tab === 'dermatology' && hasDermatology && <PatientDermatologyTab patientId={patient.id} />}
      {tab === 'dental' && hasDental && <PatientDentalTab patientId={patient.id} />}
      {tab === 'physiotherapy' && hasPhysio && <PatientPhysioTab patientId={patient.id} />}
      {tab === 'ipd' && hasIpd && <PatientIpdTab patientId={patient.id} />}
      {tab === 'appointments' && <PatientAppointmentsTab patientId={patient.id} />}
      {tab === 'orders' && <PatientOrdersTab patientId={patient.id} />}
      {tab === 'results' && <PatientResultsTab patientId={patient.id} />}
      {tab === 'reports' && <PatientReportsTab patientId={patient.id} />}
      {tab === 'radiology' && hasRadiology && <PatientRadiologyTab patientId={patient.id} />}
      {tab === 'pharmacy' && hasPharmacy && <PatientPharmacyTab patientId={patient.id} />}
      {tab === 'documents' && <PatientDocumentsTab patientId={patient.id} />}
      {tab === 'invoices' && <PatientInvoicesTab patientId={patient.id} patient={patient} />}
      {tab === 'communication' && (
        <PatientCommunicationTab patientId={patient.id} phone={patient.phone} fullName={patient.fullName} />
      )}

      <PatientCard patient={patient} />
      <PatientPrintAllModal open={printAllOpen} onClose={() => setPrintAllOpen(false)} patient={patient} />

      <MergePatientModal
        open={mergeOpen}
        onClose={() => setMergeOpen(false)}
        survivor={patient}
        onMerged={() => {
          setMergeOpen(false);
          refetch();
        }}
      />
    </>
  );
}
