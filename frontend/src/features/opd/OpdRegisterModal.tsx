import { useEffect, useState } from 'react';
import { Banknote, Building2, CreditCard, QrCode, Stethoscope } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { doctorsApi } from '@/features/doctors/api';
import { patientsApi } from '@/features/patients/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { cn } from '@/lib/cn';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT } from '@/i18n';
import { opdApi } from './api';
import { FlatCheckInIcon } from './OpdFlatIcons';
import type { OpdTriagePriority, OpdVisit, OpdVisitType } from './types';

export interface OpdRegisterModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: (visit: OpdVisit) => void;
  prefillPatientId?: number | null;
  prefillDoctorId?: number | null;
  prefillAppointmentId?: number | null;
}

const VISIT_TYPES: { value: OpdVisitType; label: string }[] = [
  { value: 'NEW', label: 'New Consult' },
  { value: 'FOLLOW_UP', label: 'Follow-Up' },
  { value: 'REVIEW', label: 'Report Review' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

const TRIAGE_LEVELS: {
  value: OpdTriagePriority;
  label: string;
  dot: string;
  activeClass: string;
}[] = [
  {
    value: 'ROUTINE',
    label: 'Routine',
    dot: 'bg-emerald-500',
    activeClass: 'border-emerald-500/50 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 ring-1 ring-emerald-500/20',
  },
  {
    value: 'URGENT',
    label: 'Urgent',
    dot: 'bg-amber-500',
    activeClass: 'border-amber-500/50 bg-amber-500/12 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500/20',
  },
  {
    value: 'EMERGENCY',
    label: 'Emergency',
    dot: 'bg-rose-500',
    activeClass: 'border-rose-500/50 bg-rose-500/12 text-rose-700 dark:text-rose-300 ring-1 ring-rose-500/25',
  },
];

const PAYMENT_METHODS = [
  { value: 'CASH', label: 'Cash', icon: Banknote },
  { value: 'DIGITAL_WALLET', label: 'FonePay / QR', icon: QrCode },
  { value: 'CARD', label: 'Card', icon: CreditCard },
  { value: 'BANK_TRANSFER', label: 'Bank', icon: Building2 },
] as const;

const COMPLAINT_CHIPS = [
  'Follow-up visit',
  'Fever & cough',
  'Routine check-up',
  'Report review',
  'Skin / laser consult',
];

export function OpdRegisterModal({
  open,
  onClose,
  onCreated,
  prefillPatientId,
  prefillDoctorId,
  prefillAppointmentId,
}: OpdRegisterModalProps) {
  const t = useT();
  const toast = useToast();
  const { data: doctorsPage } = useQuery(() => doctorsApi.list({ activeOnly: true, size: 100 }), []);
  const doctors = doctorsPage?.content ?? [];

  const [mode, setMode] = useState<'REGISTERED' | 'WALKIN'>('REGISTERED');
  const [selectedPatient, setSelectedPatient] = useState<{
    id: number;
    fullName: string;
    mrn: string;
    phone?: string | null;
    ageGender?: string;
  } | null>(null);

  const [walkinName, setWalkinName] = useState('');
  const [walkinPhone, setWalkinPhone] = useState('');
  const [walkinAgeGender, setWalkinAgeGender] = useState('');

  const [doctorId, setDoctorId] = useState<string>('');
  const [customDoctorName, setCustomDoctorName] = useState('');
  const [departmentName, setDepartmentName] = useState('General Medicine');
  const [roomNumber, setRoomNumber] = useState('OPD-101');
  const [visitType, setVisitType] = useState<OpdVisitType>('NEW');
  const [triagePriority, setTriagePriority] = useState<OpdTriagePriority>('ROUTINE');
  const [chiefComplaint, setChiefComplaint] = useState('');
  const [fee, setFee] = useState('500');
  const [discount, setDiscount] = useState('0');
  const [collectNow, setCollectNow] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('CASH');
  const [submitting, setSubmitting] = useState(false);

  // Reset transient per-visit fields whenever the modal opens fresh.
  useEffect(() => {
    if (!open) return;
    if (!prefillPatientId) {
      setSelectedPatient(null);
      setWalkinName('');
      setWalkinPhone('');
      setWalkinAgeGender('');
    }
    setVisitType('NEW');
    setTriagePriority('ROUTINE');
    setChiefComplaint('');
    setDiscount('0');
    setCollectNow(true);
    setPaymentMethod('CASH');
  }, [open, prefillPatientId]);

  // Auto-select first doctor if unset
  useEffect(() => {
    if (!open) return;
    if (prefillDoctorId) {
      setDoctorId(String(prefillDoctorId));
      const matched = doctors.find((d) => d.id === prefillDoctorId);
      if (matched?.specialization) setDepartmentName(matched.specialization);
    } else if (!doctorId && doctors.length > 0) {
      const first = doctors[0];
      if (first) {
        setDoctorId(String(first.id));
        if (first.specialization) setDepartmentName(first.specialization);
      }
    }
  }, [open, prefillDoctorId, doctors, doctorId]);

  // Auto-fill OPD consultation / follow-up fee from the selected doctor's profile
  useEffect(() => {
    if (!open || !doctorId) return;
    const doc = doctors.find((d) => String(d.id) === doctorId);
    if (!doc) return;
    if (visitType === 'FOLLOW_UP' && doc.followUpFee != null) {
      setFee(String(doc.followUpFee));
    } else if (doc.consultationFee != null) {
      setFee(String(doc.consultationFee));
    }
  }, [open, doctorId, visitType, doctors]);

  // Load prefilled patient from query params if provided
  useEffect(() => {
    if (!open || !prefillPatientId) return;
    patientsApi
      .get(prefillPatientId)
      .then((p) => {
        setMode('REGISTERED');
        setSelectedPatient({
          id: p.id,
          fullName: p.fullName,
          mrn: p.mrn,
          phone: p.phone,
          ageGender: `${p.ageYears ?? p.approximateAgeYears ?? ''}Y / ${p.gender}`,
        });
      })
      .catch(() => {});
  }, [open, prefillPatientId]);

  const handleSelectPatient = (p: PatientListItem) => {
    setSelectedPatient({
      id: p.id,
      fullName: p.fullName,
      mrn: p.mrn,
      phone: p.phone,
      ageGender: `${p.ageYears != null ? `${p.ageYears}Y` : ''} / ${p.gender}`,
    });
  };

  const handleDoctorChange = (nextId: string) => {
    setDoctorId(nextId);
    const doc = doctors.find((d) => String(d.id) === nextId);
    if (doc?.specialization) setDepartmentName(doc.specialization);
  };

  const handleVisitTypeSelect = (nextType: OpdVisitType) => {
    setVisitType(nextType);
    if (nextType === 'EMERGENCY') {
      setTriagePriority('EMERGENCY');
    } else if (triagePriority === 'EMERGENCY') {
      setTriagePriority('ROUTINE');
    }
  };

  const applyDiscountPercent = (pct: number) => {
    const base = Math.max(0, Number(fee) || 0);
    setDiscount(String(Math.round((base * pct) / 100)));
  };

  const netFee = Math.max(0, (Number(fee) || 0) - (Number(discount) || 0));
  const activePaymentLabel = PAYMENT_METHODS.find((m) => m.value === paymentMethod)?.label ?? paymentMethod;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const patientName = mode === 'REGISTERED' ? selectedPatient?.fullName : walkinName.trim();
    if (!patientName) {
      toast.error(t('Please select a patient or enter walk-in patient name'));
      return;
    }
    const chosenDoc = doctors.find((d) => String(d.id) === doctorId);
    const resolvedDocName = chosenDoc?.fullName || customDoctorName.trim();
    if (!resolvedDocName) {
      toast.error(t('Please choose a consulting doctor'));
      return;
    }

    setSubmitting(true);
    try {
      const created = await opdApi.visits.create({
        patientId: mode === 'REGISTERED' ? selectedPatient?.id ?? null : null,
        patientName,
        patientMrn: mode === 'REGISTERED' ? selectedPatient?.mrn : 'WALK-IN',
        patientPhone: mode === 'REGISTERED' ? selectedPatient?.phone ?? undefined : walkinPhone || undefined,
        patientAgeGender: mode === 'REGISTERED' ? selectedPatient?.ageGender : walkinAgeGender || undefined,
        doctorId: chosenDoc ? chosenDoc.id : null,
        doctorName: resolvedDocName,
        doctorNmc: chosenDoc?.nmcNumber ?? undefined,
        departmentName,
        roomNumber,
        appointmentId: prefillAppointmentId ?? null,
        visitType,
        triagePriority,
        chiefComplaint: chiefComplaint.trim() || undefined,
        consultationFee: Number(fee) || 0,
        discountAmount: Number(discount) || 0,
        collectPaymentNow: collectNow,
        paymentMethod,
      });
      toast.success(
        t('OPD Token {token} assigned to {patient}', {
          token: created.tokenDisplay,
          patient: created.patientName,
        }),
      );
      onCreated(created);
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Failed to register OPD visit'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Register OPD Visit & Issue Token')}
      description={t('Select patient, assign doctor & acuity, and issue a queue token with receipt.')}
      icon={<Stethoscope className="h-4 w-4 text-primary" aria-hidden />}
      size="lg"
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-xs font-medium text-muted">{t('Net Payable')}</span>
            <span className="rounded-lg bg-primary/10 px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-primary">
              {formatMoney(netFee)}
            </span>
            <span className="hidden text-xs text-muted sm:inline">
              {collectNow ? `· ${t(activePaymentLabel)}` : `· ${t('Pay later')}`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>
              {t('Cancel')}
            </Button>
            <Button type="submit" form="opd-register-form" disabled={submitting} loading={submitting}>
              <FlatCheckInIcon className="h-4 w-4" />
              {submitting ? t('Assigning Token…') : t('Issue OPD Token & Register')}
            </Button>
          </div>
        </div>
      }
    >
      <form id="opd-register-form" onSubmit={handleSubmit} className="space-y-4">
        {/* Step 1: Patient Selection */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/35 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                1
              </span>
              {t('Patient Selection')}
            </span>
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setMode('REGISTERED')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                  mode === 'REGISTERED'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('Registered Patient (MRN)')}
              </button>
              <button
                type="button"
                onClick={() => setMode('WALKIN')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                  mode === 'WALKIN'
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {t('Quick Walk-In')}
              </button>
            </div>
          </div>

          {mode === 'REGISTERED' ? (
            selectedPatient ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-primary/30 bg-surface px-3.5 py-2.5 shadow-xs">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-bold text-foreground">{selectedPatient.fullName}</p>
                    <span className="rounded bg-primary/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-primary">
                      {selectedPatient.mrn}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted">
                    {selectedPatient.ageGender || t('Demographics on file')}
                    {selectedPatient.phone ? ` · ${selectedPatient.phone}` : ''}
                  </p>
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                  {t('Change')}
                </Button>
              </div>
            ) : (
              <PatientPicker autoFocus onSelect={handleSelectPatient} />
            )
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Input
                label={t('Patient Full Name *')}
                placeholder={t('e.g., Sita Gurung')}
                value={walkinName}
                onChange={(e) => setWalkinName(e.target.value)}
                required={mode === 'WALKIN'}
              />
              <Input
                label={t('Phone')}
                placeholder="98XXXXXXXX"
                value={walkinPhone}
                onChange={(e) => setWalkinPhone(e.target.value)}
              />
              <Input
                label={t('Age / Gender')}
                placeholder={t('32Y / Female')}
                value={walkinAgeGender}
                onChange={(e) => setWalkinAgeGender(e.target.value)}
              />
            </div>
          )}
        </section>

        {/* Step 2: Clinical Assignment & Triage */}
        <section className="space-y-3.5 rounded-xl border border-border/80 bg-surface p-3.5">
          <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
              2
            </span>
            {t('Clinical Assignment & Acuity')}
          </span>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <Combobox
                label={t('Consulting Doctor *')}
                value={doctorId}
                onChange={(val) => handleDoctorChange(val)}
                placeholder={t('-- Enter Custom Doctor --')}
                options={[
                  ...doctors.map((d) => ({
                    value: String(d.id),
                    label: d.fullName,
                    badge: d.specialization || undefined,
                  })),
                  { value: '', label: t('-- Enter Custom Doctor --') },
                ]}
              />
              {doctorId === '' && (
                <Input
                  className="mt-2"
                  placeholder={t('Doctor name')}
                  value={customDoctorName}
                  onChange={(e) => setCustomDoctorName(e.target.value)}
                />
              )}
            </div>
            <Input
              label={t('OPD Department')}
              value={departmentName}
              onChange={(e) => setDepartmentName(e.target.value)}
            />
            <Input
              label={t('Consultation Room #')}
              value={roomNumber}
              onChange={(e) => setRoomNumber(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <span className="mb-1.5 block text-xs font-medium text-foreground">{t('Visit Type')}</span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {VISIT_TYPES.map((opt) => {
                  const active = visitType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleVisitTypeSelect(opt.value)}
                      aria-pressed={active}
                      className={cn(
                        'rounded-lg border px-2 py-1.5 text-center text-xs font-medium transition-all',
                        active
                          ? 'border-primary bg-primary/10 font-semibold text-primary ring-1 ring-primary/20'
                          : 'border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground',
                      )}
                    >
                      {t(opt.label)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-medium text-foreground">{t('Triage Priority')}</span>
              <div className="grid grid-cols-3 gap-1.5">
                {TRIAGE_LEVELS.map((lvl) => {
                  const active = triagePriority === lvl.value;
                  return (
                    <button
                      key={lvl.value}
                      type="button"
                      onClick={() => setTriagePriority(lvl.value)}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-all',
                        active
                          ? lvl.activeClass
                          : 'border-border bg-surface text-muted-foreground hover:bg-surface-muted/60 hover:text-foreground',
                      )}
                    >
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', lvl.dot)} aria-hidden />
                      {t(lvl.label)}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <Input
              label={t('Chief Complaint / Reason for Visit')}
              placeholder={t('e.g., Fever x 3 days, headache, skin review...')}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              {COMPLAINT_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setChiefComplaint(t(chip))}
                  className="rounded-full border border-border/80 bg-surface-muted/50 px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                >
                  + {t(chip)}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Step 3: Consultation Fee & Receipt */}
        <section className="space-y-3 rounded-xl border border-border/80 bg-surface-muted/35 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-muted">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                3
              </span>
              {t('Consultation Fee & Receipt')}
            </span>

            <button
              type="button"
              role="switch"
              aria-checked={collectNow}
              onClick={() => setCollectNow((v) => !v)}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-surface px-2.5 py-1 text-xs font-semibold text-foreground transition-colors hover:border-primary/40"
            >
              <span
                className={cn(
                  'relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors',
                  collectNow ? 'bg-primary' : 'bg-surface-muted border border-border',
                )}
              >
                <span
                  className={cn(
                    'inline-block h-3 w-3 rounded-full bg-white shadow-xs transition-transform',
                    collectNow ? 'translate-x-3.5' : 'translate-x-0.5',
                  )}
                />
              </span>
              <span>{t('Collect payment now')}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Input
              label={t('OPD Ticket Fee (NPR)')}
              type="number"
              min="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <div>
              <Input
                label={t('Discount (NPR)')}
                type="number"
                min="0"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
              />
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {[
                  { label: '0%', pct: 0 },
                  { label: '10%', pct: 10 },
                  { label: '20%', pct: 20 },
                  { label: 'Free', pct: 100 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyDiscountPercent(preset.pct)}
                    className="rounded-md border border-border bg-surface px-2 py-0.5 text-[11px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    {t(preset.label)}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {collectNow && (
            <div>
              <span className="mb-1.5 block text-xs font-medium text-foreground">{t('Payment Method')}</span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {PAYMENT_METHODS.map((pm) => {
                  const Icon = pm.icon;
                  const active = paymentMethod === pm.value;
                  return (
                    <button
                      key={pm.value}
                      type="button"
                      onClick={() => setPaymentMethod(pm.value)}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all',
                        active
                          ? 'border-primary bg-primary/10 text-primary ring-1 ring-primary/20'
                          : 'border-border bg-surface text-muted-foreground hover:border-primary/30 hover:text-foreground',
                      )}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
                      {t(pm.label)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </section>
      </form>
    </Modal>
  );
}
