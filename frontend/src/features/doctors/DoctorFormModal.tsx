import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Stethoscope } from 'lucide-react';
import { Modal, ModalCancelButton, ModalSection } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import type { LabB2bPartner } from '@/features/pathologyOps/types';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { doctorsApi } from './api';
import type { Doctor, DoctorUpsertPayload, ReferrerType } from './types';
import { useT } from '@/i18n';

const schema = z.object({
  referrerType: z.enum(['DOCTOR', 'CLIENT']),
  fullName: z.string().min(1, 'Name is required').max(160),
  contactPerson: z.string().max(160).optional(),
  specialization: z.string().max(120).optional(),
  qualification: z.string().max(160).optional(),
  nmcNumber: z.string().max(40).optional(),
  panNumber: z.string().max(20).optional(),
  phone: z.string().max(32).optional(),
  email: z.string().email('Enter a valid email').max(160).or(z.literal('')).optional(),
  affiliatedOrganization: z.string().max(200).optional(),
  commissionRate: z
    .string()
    .optional()
    .refine((v) => !v || (Number(v) >= 0 && Number(v) <= 100), 'Must be between 0 and 100'),
  tdsRate: z
    .string()
    .optional()
    .refine((v) => !v || (Number(v) >= 0 && Number(v) <= 100), 'Must be between 0 and 100'),
  bankName: z.string().max(120).optional(),
  bankAccountNumber: z.string().max(64).optional(),
  excludeReferralTests: z.boolean().optional(),
  b2bPartnerId: z.string().optional(),
});
type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  referrerType: 'DOCTOR',
  fullName: '',
  contactPerson: '',
  specialization: '',
  qualification: '',
  nmcNumber: '',
  panNumber: '',
  phone: '',
  email: '',
  affiliatedOrganization: '',
  commissionRate: '',
  tdsRate: '15',
  bankName: '',
  bankAccountNumber: '',
  excludeReferralTests: true,
  b2bPartnerId: '',
};

export function DoctorFormModal({
  open,
  onClose,
  doctor,
  defaultType = 'DOCTOR',
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  doctor: Doctor | null;
  defaultType?: ReferrerType;
  onSaved: (saved?: Doctor) => void;
}) {
  const t = useT();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  const referrerType = watch('referrerType');
  const isClient = referrerType === 'CLIENT';

  // Institutional clients available to bill through. Non-fatal if unavailable: the field simply
  // offers "None", leaving this referrer's orders on catalogue pricing.
  const [clients, setClients] = useState<LabB2bPartner[]>([]);
  useEffect(() => {
    if (!open) return;
    pathologyOpsApi
      .listPartners()
      .then((list) => setClients(list.filter((c) => c.active)))
      .catch(() => setClients([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    reset(
      doctor
        ? {
            referrerType: doctor.referrerType ?? 'DOCTOR',
            fullName: doctor.fullName,
            contactPerson: doctor.contactPerson ?? '',
            specialization: doctor.specialization ?? '',
            qualification: doctor.qualification ?? '',
            nmcNumber: doctor.nmcNumber ?? '',
            panNumber: doctor.panNumber ?? '',
            phone: doctor.phone ?? '',
            email: doctor.email ?? '',
            affiliatedOrganization: doctor.affiliatedOrganization ?? '',
            commissionRate: doctor.commissionRate != null ? String(doctor.commissionRate) : '',
            tdsRate: doctor.tdsRate != null ? String(doctor.tdsRate) : '15',
            bankName: doctor.bankName ?? '',
            bankAccountNumber: doctor.bankAccountNumber ?? '',
            excludeReferralTests: doctor.excludeReferralTests ?? true,
            b2bPartnerId: doctor.b2bPartnerId != null ? String(doctor.b2bPartnerId) : '',
          }
        : {
            ...EMPTY,
            referrerType: defaultType,
            tdsRate: defaultType === 'CLIENT' ? '1.5' : '15',
          },
    );
  }, [open, doctor, defaultType, reset]);

  const switchType = (next: ReferrerType) => {
    setValue('referrerType', next, { shouldDirty: true });
    // When creating a new referrer, auto-suggest Nepal IRD Sec 88 default TDS rate
    if (!doctor) {
      const currentTds = watch('tdsRate');
      if (next === 'CLIENT' && (currentTds === '15' || !currentTds)) {
        setValue('tdsRate', '1.5', { shouldDirty: true });
      } else if (next === 'DOCTOR' && (currentTds === '1.5' || !currentTds)) {
        setValue('tdsRate', '15', { shouldDirty: true });
      }
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    const payload: DoctorUpsertPayload = {
      referrerType: values.referrerType,
      fullName: values.fullName.trim(),
      contactPerson: values.contactPerson || undefined,
      specialization: values.specialization || undefined,
      qualification: values.qualification || undefined,
      nmcNumber: values.nmcNumber || undefined,
      panNumber: values.panNumber || undefined,
      phone: values.phone || undefined,
      email: values.email || undefined,
      affiliatedOrganization: values.affiliatedOrganization || undefined,
      commissionRate: values.commissionRate ? Number(values.commissionRate) : null,
      tdsRate:
        values.tdsRate !== '' && values.tdsRate != null
          ? Number(values.tdsRate)
          : values.referrerType === 'CLIENT'
            ? 1.5
            : 15,
      bankName: values.bankName || undefined,
      bankAccountNumber: values.bankAccountNumber || undefined,
      excludeReferralTests: values.excludeReferralTests ?? true,
      b2bPartnerId: values.b2bPartnerId ? Number(values.b2bPartnerId) : null,
    };
    try {
      let saved: Doctor;
      if (doctor) {
        saved = await doctorsApi.update(doctor.id, payload);
        toast.success(isClient ? t('Referring client updated') : t('Doctor updated'));
      } else {
        saved = await doctorsApi.create(payload);
        toast.success(isClient ? t('Referring client added') : t('Doctor added'));
      }
      onSaved(saved);
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        err.fieldErrors.forEach((fe) => setError(fe.field as keyof FormValues, { message: fe.message }));
        if (err.fieldErrors.length === 0) setError('root', { message: err.message });
      } else {
        setError('root', { message: t('Unable to save referrer') });
      }
    }
  });

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        doctor
          ? isClient
            ? t('Edit referring client')
            : t('Edit referring doctor')
          : isClient
            ? t('Add referring client')
            : t('Add referring doctor')
      }
      description={t(
        'Manage physician or referring client (clinic/hospital/center) profile, commission rate, IRD TDS withholding, and bank payout details.',
      )}
      size="lg"
      confirmClose={isDirty && !isSubmitting}
      footer={
        <>
          <ModalCancelButton />
          <Button type="submit" form="doctor-form" loading={isSubmitting}>
            {doctor ? t('Save changes') : isClient ? t('Add referring client') : t('Add doctor')}
          </Button>
        </>
      }
    >
      <form id="doctor-form" onSubmit={onSubmit} className="space-y-4" noValidate>
        {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}

        {/* Referrer Type Switcher */}
        <div className="grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface-muted/40 p-1.5">
          <button
            type="button"
            onClick={() => switchType('DOCTOR')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
              !isClient
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <Stethoscope className="h-4 w-4" aria-hidden />
            <span>{t('Referring Doctor')}</span>
          </button>
          <button
            type="button"
            onClick={() => switchType('CLIENT')}
            className={`flex items-center justify-center gap-2 rounded-md px-3 py-2 text-xs font-semibold transition-colors ${
              isClient
                ? 'bg-primary text-white shadow-sm'
                : 'text-muted hover:text-foreground'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden />
            <span>{t('Referring Client (Clinic / Center)')}</span>
          </button>
        </div>

        <ModalSection title={isClient ? t('Referring Client Profile') : t('Physician Profile')}>
          <Input
            label={isClient ? t('Client / Clinic / Organization name *') : t('Full name *')}
            placeholder={isClient ? t('e.g. Chitwan Polyclinic / Narayani Medical Hall') : t('e.g. Dr. Rajesh Sharma')}
            error={errors.fullName?.message}
            {...register('fullName')}
          />
          <div className="grid gap-3.5 sm:grid-cols-2">
            {isClient && (
              <Input
                label={t('Contact person')}
                placeholder={t('e.g. Manager / Coordinator name')}
                error={errors.contactPerson?.message}
                {...register('contactPerson')}
              />
            )}
            <Input
              label={isClient ? t('Client category / type') : t('Specialization')}
              placeholder={isClient ? t('e.g. Polyclinic / Hospital / Collection Center / Agent') : undefined}
              error={errors.specialization?.message}
              {...register('specialization')}
            />
            {!isClient && (
              <Input label={t('Qualification')} error={errors.qualification?.message} {...register('qualification')} />
            )}
            <Input
              label={isClient ? t('Registration / License no. (optional)') : t('NMC number')}
              error={errors.nmcNumber?.message}
              {...register('nmcNumber')}
            />
            <Input label={t('Phone')} error={errors.phone?.message} {...register('phone')} />
            <Input label={t('Email')} type="email" error={errors.email?.message} {...register('email')} />
            <Input
              label={isClient ? t('Address / Location') : t('Affiliated organization')}
              placeholder={isClient ? t('e.g. Bharatpur-10, Chitwan') : undefined}
              error={errors.affiliatedOrganization?.message}
              {...register('affiliatedOrganization')}
            />
            <div className="space-y-1">
              <Select
                label={t('Bills through client (contract rates)')}
                options={[
                  { value: '', label: t('None — catalogue price') },
                  ...clients.map((c) => ({ value: String(c.id), label: `${c.name} (${c.code})` })),
                ]}
                error={errors.b2bPartnerId?.message}
                {...register('b2bPartnerId')}
              />
              <p className="text-xs text-muted">
                {t(
                  'Orders from this referrer propose that client’s agreed rates. Commission is unaffected — it still goes to this referrer.',
                )}
              </p>
            </div>
          </div>
        </ModalSection>

        <ModalSection title={t('Commission, IRD Tax (TDS) & Bank Settlement Profile')}>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Input
              label={t('Default commission rate %')}
              type="number"
              step="any"
              min={0}
              max={100}
              hint={t('Fallback % on taxable invoice value when no test/department rule overrides.')}
              error={errors.commissionRate?.message}
              {...register('commissionRate')}
            />
            <Input
              label={t('IRD TDS rate % (Sec 88)')}
              type="number"
              step="any"
              min={0}
              max={100}
              hint={t('Default 15% for individuals, 1.5% for VAT-registered medical firms, or 0% if exempt.')}
              error={errors.tdsRate?.message}
              {...register('tdsRate')}
            />
            <Input
              label={t('PAN number (IRD)')}
              placeholder="e.g. 601234567"
              error={errors.panNumber?.message}
              {...register('panNumber')}
            />
            <Input
              label={t('Bank name')}
              placeholder="e.g. Nabil Bank / NIC Asia"
              error={errors.bankName?.message}
              {...register('bankName')}
            />
            <Input
              label={t('Bank account number')}
              placeholder="Account no. for ConnectIPS / Bank transfer"
              error={errors.bankAccountNumber?.message}
              {...register('bankAccountNumber')}
            />
          </div>
          <label className="flex items-start gap-2.5 pt-1 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              {...register('excludeReferralTests')}
            />
            <span>
              <span className="font-medium">{t('Exclude outsourced / referral tests from default commission')}</span>
              <span className="block text-xs text-muted">
                {t('Prevents paying commission on high-cost tests sent to reference labs unless an explicit rule is configured.')}
              </span>
            </span>
          </label>
        </ModalSection>
      </form>
    </Modal>
  );
}
