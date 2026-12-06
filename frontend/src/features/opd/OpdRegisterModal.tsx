import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useToast } from '@/components/ui/toast';
import { useQuery } from '@/hooks/useQuery';
import { doctorsApi } from '@/features/doctors/api';
import { patientsApi } from '@/features/patients/api';
import { PatientPicker } from '@/features/patients/PatientPicker';
import type { PatientListItem } from '@/features/patients/types';
import { formatMoney } from '@/lib/money';
import { ApiError } from '@/types/api';
import { useT, tOpts, type Opt } from '@/i18n';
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

const VISIT_TYPE_OPTIONS: Opt<OpdVisitType>[] = [
  { value: 'NEW', label: 'New Consultation' },
  { value: 'FOLLOW_UP', label: 'Follow-Up Visit' },
  { value: 'REVIEW', label: 'Report Review' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

const TRIAGE_PRIORITY_OPTIONS: Opt<OpdTriagePriority>[] = [
  { value: 'ROUTINE', label: 'Routine' },
  { value: 'URGENT', label: 'Urgent' },
  { value: 'EMERGENCY', label: 'Emergency' },
];

const PAYMENT_METHOD_OPTIONS: Opt<string>[] = [
  { value: 'CASH', label: 'Cash' },
  { value: 'DIGITAL_WALLET', label: 'FonePay / eSewa / Khalti' },
  { value: 'CARD', label: 'Debit / Credit Card' },
  { value: 'BANK_TRANSFER', label: 'Bank Transfer' },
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
          ageGender: `${p.approximateAgeYears ?? ''}Y / ${p.gender}`,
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

  const netFee = Math.max(0, (Number(fee) || 0) - (Number(discount) || 0));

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
      toast.success(t('OPD Token {token} assigned to {patient}', { token: created.tokenDisplay, patient: created.patientName }));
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
      size="lg"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Patient Mode Switch */}
        <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              {t('1. Patient Selection')}
            </span>
            <div className="inline-flex rounded-lg border border-border bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setMode('REGISTERED')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === 'REGISTERED'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Registered Patient (MRN)')}
              </button>
              <button
                type="button"
                onClick={() => setMode('WALKIN')}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition-colors ${
                  mode === 'WALKIN'
                    ? 'bg-primary text-primary-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t('Quick Walk-In')}
              </button>
            </div>
          </div>

          {mode === 'REGISTERED' ? (
            selectedPatient ? (
              <div className="flex items-center justify-between rounded-lg border border-primary/30 bg-primary/5 px-3 py-2.5">
                <div>
                  <p className="text-sm font-bold text-foreground">{selectedPatient.fullName}</p>
                  <p className="text-xs text-muted">
                    <span className="font-mono">{selectedPatient.mrn}</span>
                    {selectedPatient.ageGender ? ` · ${selectedPatient.ageGender}` : ''}
                    {selectedPatient.phone ? ` · ${selectedPatient.phone}` : ''}
                  </p>
                </div>
                <Button type="button" size="sm" variant="secondary" onClick={() => setSelectedPatient(null)}>
                  {t('Change')}
                </Button>
              </div>
            ) : (
              <PatientPicker onSelect={handleSelectPatient} />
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
        </div>

        {/* Doctor & Department */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">{t('Consulting Doctor *')}</label>
            <select
              value={doctorId}
              onChange={(e) => handleDoctorChange(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.fullName} {d.specialization ? `(${d.specialization})` : ''}
                </option>
              ))}
              <option value="">{t('-- Enter Custom Doctor --')}</option>
            </select>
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

        {/* Visit Type, Priority & Complaint */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">{t('Visit Type')}</label>
            <select
              value={visitType}
              onChange={(e) => setVisitType(e.target.value as OpdVisitType)}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {tOpts(VISIT_TYPE_OPTIONS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold text-foreground">{t('Triage Priority')}</label>
            <select
              value={triagePriority}
              onChange={(e) => setTriagePriority(e.target.value as OpdTriagePriority)}
              className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            >
              {tOpts(TRIAGE_PRIORITY_OPTIONS).map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <Input
              label={t('Chief Complaint / Reason for Visit')}
              placeholder={t('e.g., Fever x 3 days, headache...')}
              value={chiefComplaint}
              onChange={(e) => setChiefComplaint(e.target.value)}
            />
          </div>
        </div>

        {/* Consultation Fee & Payment */}
        <div className="rounded-xl border border-border bg-surface-muted/40 p-3.5 space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-muted">
              {t('2. Consultation Fee & Receipt')}
            </span>
            <span className="text-sm font-bold text-primary tabular-nums">
              {t('Net Payable: {amount}', { amount: formatMoney(netFee) })}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 items-end">
            <Input
              label={t('OPD Ticket Fee (NPR)')}
              type="number"
              min="0"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
            />
            <Input
              label={t('Discount')}
              type="number"
              min="0"
              value={discount}
              onChange={(e) => setDiscount(e.target.value)}
            />
            <div>
              <label className="mb-1 block text-xs font-semibold text-foreground">{t('Payment Method')}</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                disabled={!collectNow}
                className="h-9 w-full rounded-lg border border-border bg-surface px-2.5 text-sm text-foreground disabled:opacity-50"
              >
                {tOpts(PAYMENT_METHOD_OPTIONS).map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex h-9 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={collectNow}
                onChange={(e) => setCollectNow(e.target.checked)}
                className="rounded border-border text-primary"
              />
              <span>{t('Collect Payment Now')}</span>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-border">
          <Button type="button" variant="secondary" onClick={onClose}>
            {t('Cancel')}
          </Button>
          <Button type="submit" disabled={submitting}>
            <FlatCheckInIcon className="h-4 w-4" />
            {submitting ? t('Assigning Token…') : t('Issue OPD Token & Register')}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
