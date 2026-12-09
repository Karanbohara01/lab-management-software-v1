import { useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Modal, ModalCancelButton, ModalSection } from '@/components/ui/Modal';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { useToast } from '@/components/ui/toast';
import { doctorsApi } from './api';
import type { Doctor, DoctorUpsertPayload } from './types';
import { useT } from '@/i18n';

const schema = z.object({
  fullName: z.string().min(1, 'Name is required').max(160),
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
});
type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = {
  fullName: '',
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
};

export function DoctorFormModal({
  open,
  onClose,
  doctor,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  doctor: Doctor | null;
  onSaved: () => void;
}) {
  const t = useT();
  const toast = useToast();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });

  useEffect(() => {
    if (!open) return;
    reset(
      doctor
        ? {
            fullName: doctor.fullName,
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
          }
        : EMPTY,
    );
  }, [open, doctor, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const payload: DoctorUpsertPayload = {
      fullName: values.fullName.trim(),
      specialization: values.specialization || undefined,
      qualification: values.qualification || undefined,
      nmcNumber: values.nmcNumber || undefined,
      panNumber: values.panNumber || undefined,
      phone: values.phone || undefined,
      email: values.email || undefined,
      affiliatedOrganization: values.affiliatedOrganization || undefined,
      commissionRate: values.commissionRate ? Number(values.commissionRate) : null,
      tdsRate: values.tdsRate !== '' && values.tdsRate != null ? Number(values.tdsRate) : 15,
      bankName: values.bankName || undefined,
      bankAccountNumber: values.bankAccountNumber || undefined,
      excludeReferralTests: values.excludeReferralTests ?? true,
    };
    try {
      if (doctor) {
        await doctorsApi.update(doctor.id, payload);
        toast.success(t('Doctor updated'));
      } else {
        await doctorsApi.create(payload);
        toast.success(t('Doctor added'));
      }
      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        err.fieldErrors.forEach((fe) => setError(fe.field as keyof FormValues, { message: fe.message }));
        if (err.fieldErrors.length === 0) setError('root', { message: err.message });
      } else {
        setError('root', { message: t('Unable to save doctor') });
      }
    }
  });

  return (
      <Modal
        open={open}
        onClose={onClose}
        title={doctor ? t('Edit referring doctor') : t('Add referring doctor')}
        description={t('Manage physician contact details, commission rate, IRD TDS withholding profile, and bank payout account.')}
        size="lg"
        confirmClose={isDirty && !isSubmitting}
        footer={
          <>
            <ModalCancelButton />
            <Button type="submit" form="doctor-form" loading={isSubmitting}>
              {doctor ? t('Save changes') : t('Add doctor')}
            </Button>
          </>
        }
      >
        <form id="doctor-form" onSubmit={onSubmit} className="space-y-4" noValidate>
          {errors.root && <Alert tone="danger">{errors.root.message}</Alert>}
          <ModalSection title={t('Physician Profile')}>
            <Input label={t('Full name')} error={errors.fullName?.message} {...register('fullName')} />
            <div className="grid gap-3.5 sm:grid-cols-2">
              <Input label={t('Specialization')} error={errors.specialization?.message} {...register('specialization')} />
              <Input label={t('Qualification')} error={errors.qualification?.message} {...register('qualification')} />
              <Input label={t('NMC number')} error={errors.nmcNumber?.message} {...register('nmcNumber')} />
              <Input label={t('Phone')} error={errors.phone?.message} {...register('phone')} />
              <Input label={t('Email')} type="email" error={errors.email?.message} {...register('email')} />
              <Input
                label={t('Affiliated organization')}
                error={errors.affiliatedOrganization?.message}
                {...register('affiliatedOrganization')}
              />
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
