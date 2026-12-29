import { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Pencil, Plus, Stethoscope, Trash2 } from 'lucide-react';
import { Modal, ModalCancelButton, ModalSection } from '@/components/ui/Modal';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Badge } from '@/components/ui/Badge';
import { pathologyOpsApi } from '@/features/pathologyOps/api';
import type { LabB2bPartner } from '@/features/pathologyOps/types';
import { testCatalogApi } from '@/features/catalog/api';
import type { TestListItem } from '@/features/catalog/types';
import { commissionApi } from '@/features/commission/api';
import type { CommissionCalcType, DoctorTestRateRow } from '@/features/commission/types';
import { hrApi } from '@/features/hr/api';
import type { EmploymentType, Gender as HrGender } from '@/features/hr/types';
import { Button } from '@/components/ui/Button';
import { Alert } from '@/components/ui/Alert';
import { ApiError } from '@/types/api';
import { formatMoney } from '@/lib/money';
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
  consultationFee: z
    .string()
    .optional()
    .refine((v) => !v || Number(v) >= 0, 'Must be 0 or greater'),
  followUpFee: z
    .string()
    .optional()
    .refine((v) => !v || Number(v) >= 0, 'Must be 0 or greater'),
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
  consultationFee: '',
  followUpFee: '',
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
  const [catalogTests, setCatalogTests] = useState<TestListItem[]>([]);
  const [doctorRates, setDoctorRates] = useState<DoctorTestRateRow[]>([]);
  // The unlabelled trash icon on a negotiated per-test rate deleted it on one click. It changes
  // what every future invoice pays this referrer, so it asks first.
  const [deleteRateTarget, setDeleteRateTarget] = useState<DoctorTestRateRow | null>(null);
  const [syncToHr, setSyncToHr] = useState(false);
  const [hrDepartment, setHrDepartment] = useState<string>('AUTO');
  const [hrEmploymentType, setHrEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [hrGender, setHrGender] = useState<HrGender>('MALE');
  const [hrBasicSalary, setHrBasicSalary] = useState<string>('0');
  const [loadingRates, setLoadingRates] = useState(false);
  const [rateTestId, setRateTestId] = useState('');
  const [rateCalcType, setRateCalcType] = useState<CommissionCalcType>('PERCENTAGE');
  const [rateValue, setRateValue] = useState('');
  const [savingRate, setSavingRate] = useState(false);

  useEffect(() => {
    if (!open) return;
    pathologyOpsApi
      .listPartners()
      .then((list) => setClients(list.filter((c) => c.active)))
      .catch(() => setClients([]));
    testCatalogApi
      .list({ activeOnly: true, page: 0, size: 500 })
      .then((page) => setCatalogTests(page.content))
      .catch(() => setCatalogTests([]));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setRateTestId('');
    setRateCalcType('PERCENTAGE');
    setRateValue('');
    if (!doctor) {
      setDoctorRates([]);
      setLoadingRates(false);
      return;
    }
    setLoadingRates(true);
    commissionApi
      .listDoctorTestRates(doctor.id)
      .then((rows) => setDoctorRates(rows))
      .catch(() => setDoctorRates([]))
      .finally(() => setLoadingRates(false));
  }, [open, doctor]);

  const testOptions = useMemo(
    () =>
      catalogTests.map((tst) => {
        const catComm =
          tst.commissionRate != null
            ? tst.commissionCalcType === 'FIXED_AMOUNT'
              ? ` · Catalog: NPR ${tst.commissionRate}`
              : ` · Catalog: ${tst.commissionRate}%`
            : '';
        return {
          value: String(tst.id),
          label: `${tst.name} (${tst.code})`,
          description: `${tst.departmentName} · ${formatMoney(tst.price)}${catComm}`,
          badge: tst.code,
        };
      }),
    [catalogTests],
  );

  const selectedCatalogTest = useMemo(
    () => catalogTests.find((tst) => String(tst.id) === rateTestId) ?? null,
    [catalogTests, rateTestId],
  );

  const ratePreview = useMemo(() => {
    if (!selectedCatalogTest || rateValue.trim() === '') return null;
    const val = Number(rateValue);
    if (!Number.isFinite(val) || val < 0) return null;
    const est =
      rateCalcType === 'FIXED_AMOUNT'
        ? Math.round(val * 100) / 100
        : Math.round(selectedCatalogTest.price * Math.min(100, val)) / 100;
    return { price: selectedCatalogTest.price, est };
  }, [selectedCatalogTest, rateCalcType, rateValue]);

  const handleSaveDoctorTestRate = async () => {
    if (!rateTestId || rateValue.trim() === '') {
      toast.error(t('Select a test and enter the commission rate or amount'));
      return;
    }
    const num = Number(rateValue);
    if (!Number.isFinite(num) || num < 0) {
      toast.error(t('Commission value must be 0 or greater'));
      return;
    }
    if (rateCalcType === 'PERCENTAGE' && num > 100) {
      toast.error(t('Percentage commission cannot exceed 100%'));
      return;
    }
    const testIdNum = Number(rateTestId);
    if (!doctor) {
      const tst = catalogTests.find((x) => x.id === testIdNum);
      if (!tst) return;
      const est =
        rateCalcType === 'FIXED_AMOUNT'
          ? Math.round(num * 100) / 100
          : Math.round(tst.price * num) / 100;
      const row: DoctorTestRateRow = {
        ruleId: -testIdNum,
        labTestId: tst.id,
        testCode: tst.code,
        testName: tst.name,
        departmentName: tst.departmentName,
        price: tst.price,
        referral: tst.referral,
        catalogCalcType: tst.commissionCalcType ?? null,
        catalogRate: tst.commissionRate ?? null,
        calcType: rateCalcType,
        rateValue: num,
        estimatedIncentive: est,
        notes: null,
      };
      setDoctorRates((prev) =>
        [...prev.filter((r) => r.labTestId !== tst.id), row].sort((a, b) =>
          (a.testName ?? '').localeCompare(b.testName ?? ''),
        ),
      );
      setRateTestId('');
      setRateValue('');
      return;
    }
    setSavingRate(true);
    try {
      await commissionApi.upsertDoctorTestRate(doctor.id, {
        labTestId: testIdNum,
        calcType: rateCalcType,
        rateValue: num,
      });
      const updated = await commissionApi.listDoctorTestRates(doctor.id);
      setDoctorRates(updated);
      setRateTestId('');
      setRateValue('');
      toast.success(t('Catalog-wise commission rate saved'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to save test commission rate'));
    } finally {
      setSavingRate(false);
    }
  };

  const handleDeleteDoctorTestRate = async (labTestId: number) => {
    if (!doctor) {
      setDoctorRates((prev) => prev.filter((r) => r.labTestId !== labTestId));
      return;
    }
    try {
      await commissionApi.deleteDoctorTestRate(doctor.id, labTestId);
      setDoctorRates((prev) => prev.filter((r) => r.labTestId !== labTestId));
      toast.success(t('Removed test commission override'));
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : t('Unable to remove test commission rate'));
      // Rethrown so ConfirmDialog stays open with the message instead of closing as though the
      // override had gone.
      throw err;
    }
  };

  useEffect(() => {
    if (!open) return;
    setSyncToHr(false);
    setHrDepartment('AUTO');
    setHrEmploymentType('FULL_TIME');
    setHrGender('MALE');
    setHrBasicSalary('0');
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
            consultationFee: doctor.consultationFee != null ? String(doctor.consultationFee) : '',
            followUpFee: doctor.followUpFee != null ? String(doctor.followUpFee) : '',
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
      consultationFee: values.consultationFee ? Number(values.consultationFee) : null,
      followUpFee: values.followUpFee ? Number(values.followUpFee) : null,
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
        if (doctorRates.length > 0) {
          await commissionApi
            .bulkUpdateDoctorTestRates(
              saved.id,
              doctorRates.map((r) => ({
                labTestId: r.labTestId,
                commissionCalcType: r.calcType,
                commissionRate: r.rateValue,
              })),
            )
            .catch(() => toast.error(t('Doctor saved, but some test commission rates could not be saved')));
        }
        if (syncToHr && values.referrerType === 'DOCTOR') {
          const specLower = (values.specialization ?? '').toLowerCase();
          const inferred =
            hrDepartment !== 'AUTO'
              ? hrDepartment
              : specLower.includes('dent') || specLower.includes('ortho') || specLower.includes('endo') || specLower.includes('prostho')
                ? 'DENTAL'
                : specLower.includes('derm') || specLower.includes('skin') || specLower.includes('hair') || specLower.includes('laser') || specLower.includes('cosmet')
                  ? 'DERMATOLOGY'
                  : specLower.includes('physio') || specLower.includes('rehab')
                    ? 'PHYSIOTHERAPY'
                    : specLower.includes('patho')
                      ? 'PATHOLOGY'
                      : specLower.includes('radio') || specLower.includes('sono')
                        ? 'RADIOLOGY'
                        : 'OPD';
          const deptLabelMap: Record<string, string> = {
            DENTAL: 'Dental',
            DERMATOLOGY: 'Dermatology',
            PHYSIOTHERAPY: 'Physiotherapy',
            PATHOLOGY: 'Pathology',
            RADIOLOGY: 'Radiology',
            OPD: 'OPD / Clinical',
          };
          const todayIso = new Date().toISOString().slice(0, 10);
          try {
            await hrApi.createEmployee({
              fullName: saved.fullName,
              gender: hrGender,
              email: values.email || undefined,
              phone: values.phone || undefined,
              departmentName: deptLabelMap[inferred] ?? inferred,
              departmentCode: inferred,
              designation: values.specialization?.trim() || 'Consultant Doctor',
              employmentType: hrEmploymentType,
              status: 'ACTIVE',
              joinDate: todayIso,
              maritalStatus: 'SINGLE',
              panNumber: values.panNumber || undefined,
              licenseCouncil: values.nmcNumber ? 'NMC' : undefined,
              licenseNumber: values.nmcNumber || undefined,
              bankName: values.bankName || undefined,
              bankAccountNumber: values.bankAccountNumber || undefined,
              basicSalary: Number(hrBasicSalary) > 0 ? Number(hrBasicSalary) : 0,
              allowances: 0,
              ssfEnrolled: false,
              pfEnrolled: false,
              citMonthly: 0,
              lifeInsuranceAnnual: 0,
              medicalInsuranceAnnual: 0,
              remoteAreaAllowance: 0,
              disabledExemption: false,
              consultantTdsRate:
                values.tdsRate !== '' && values.tdsRate != null ? Number(values.tdsRate) : 15,
              nightShiftAllowanceRate: 0,
              defaultShift: 'DAY',
              doctorId: saved.id,
            });
            toast.success(t('Doctor added and synced to HR Staff Directory'));
          } catch {
            toast.success(t('Doctor added (HR Staff Directory sync skipped — check HR permissions)'));
          }
        } else {
          toast.success(isClient ? t('Referring client added') : t('Doctor added'));
        }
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
    <>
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
        'Manage physician or referring client (clinic/hospital/center) profile, catalog-wise commission rates, IRD TDS withholding, and bank payout details.',
      )}
      size="xl"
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
            {!isClient && (
              <>
                <Input
                  label={t('OPD Consultation Fee (NPR)')}
                  type="number"
                  min="0"
                  step="50"
                  placeholder="e.g. 600"
                  error={errors.consultationFee?.message}
                  {...register('consultationFee')}
                />
                <Input
                  label={t('Follow-Up Fee (NPR)')}
                  type="number"
                  min="0"
                  step="50"
                  placeholder="e.g. 300"
                  error={errors.followUpFee?.message}
                  {...register('followUpFee')}
                />
              </>
            )}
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

        {!doctor && !isClient && (
          <ModalSection title={t('HR Staff Directory & Payroll Sync')}>
            <label className="flex items-start gap-2.5 text-sm text-foreground cursor-pointer">
              <input
                type="checkbox"
                checked={syncToHr}
                onChange={(e) => setSyncToHr(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-border accent-primary"
              />
              <span>
                <span className="font-medium">
                  {t('Also add to HR Staff Directory (Attendance, Duty Roster & Payroll)')}
                </span>
                <span className="block text-xs text-muted">
                  {t(
                    'Creates a linked employee record for in-house Dentists, Dermatologists, Physiotherapists, or Specialists so they appear in Staff Directory, Attendance, and Payroll.',
                  )}
                </span>
              </span>
            </label>

            {syncToHr && (
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Select
                  label={t('HR Department')}
                  value={hrDepartment}
                  onChange={(e) => setHrDepartment(e.target.value)}
                  options={[
                    { value: 'AUTO', label: t('Auto (from Specialization)') },
                    { value: 'DENTAL', label: t('Dental') },
                    { value: 'DERMATOLOGY', label: t('Dermatology') },
                    { value: 'PHYSIOTHERAPY', label: t('Physiotherapy') },
                    { value: 'OPD', label: t('OPD / Clinical') },
                    { value: 'PATHOLOGY', label: t('Pathology') },
                    { value: 'RADIOLOGY', label: t('Radiology') },
                  ]}
                />
                <Select
                  label={t('Employment Type')}
                  value={hrEmploymentType}
                  onChange={(e) => setHrEmploymentType(e.target.value as EmploymentType)}
                  options={[
                    { value: 'FULL_TIME', label: t('Full-Time') },
                    { value: 'CONSULTANT', label: t('Consultant') },
                    { value: 'PART_TIME', label: t('Part-Time') },
                    { value: 'CONTRACT', label: t('Contract') },
                  ]}
                />
                <Select
                  label={t('Gender')}
                  value={hrGender}
                  onChange={(e) => setHrGender(e.target.value as HrGender)}
                  options={[
                    { value: 'MALE', label: t('Male') },
                    { value: 'FEMALE', label: t('Female') },
                    { value: 'OTHER', label: t('Other') },
                  ]}
                />
                <Input
                  label={t('Monthly Basic Salary (NPR)')}
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0 for commission-only"
                  value={hrBasicSalary}
                  onChange={(e) => setHrBasicSalary(e.target.value)}
                />
              </div>
            )}
          </ModalSection>
        )}

        <ModalSection title={t('Catalog-Wise (Per-Test) Commission Rates')}>
          <p className="text-xs text-muted">
            {t(
              'Set specific % or fixed NPR incentives per test for this referrer. Precedence: Doctor + Test override → Test Catalog default → Fallback % above. Enter 0 to exclude a specific test.',
            )}
          </p>

          <div className="space-y-2 rounded-lg border border-border bg-surface p-3">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-end">
              <div className="sm:col-span-5">
                <Combobox
                  label={t('Select Test from Catalog')}
                  value={rateTestId}
                  onChange={(val) => {
                    setRateTestId(val);
                    const existing = doctorRates.find((r) => String(r.labTestId) === val);
                    if (existing) {
                      setRateCalcType(existing.calcType);
                      setRateValue(String(existing.rateValue));
                      return;
                    }
                    const tst = catalogTests.find((x) => String(x.id) === val);
                    if (tst && tst.commissionRate != null) {
                      setRateCalcType(tst.commissionCalcType ?? 'PERCENTAGE');
                      setRateValue(String(tst.commissionRate));
                    } else {
                      setRateCalcType('PERCENTAGE');
                      setRateValue(watch('commissionRate') || '');
                    }
                  }}
                  placeholder={t('Search test code or name…')}
                  options={testOptions}
                />
              </div>
              <div className="sm:col-span-3">
                <Select
                  label={t('Incentive Type')}
                  value={rateCalcType}
                  onChange={(e) => setRateCalcType(e.target.value as CommissionCalcType)}
                  options={[
                    { value: 'PERCENTAGE', label: t('Percentage (%)') },
                    { value: 'FIXED_AMOUNT', label: t('Fixed (NPR / test)') },
                  ]}
                />
              </div>
              <div className="sm:col-span-2">
                <Input
                  label={rateCalcType === 'FIXED_AMOUNT' ? t('Amount (NPR)') : t('Rate (%)')}
                  type="number"
                  step="any"
                  min={0}
                  max={rateCalcType === 'PERCENTAGE' ? 100 : undefined}
                  placeholder={rateCalcType === 'FIXED_AMOUNT' ? '100' : '15'}
                  value={rateValue}
                  onChange={(e) => setRateValue(e.target.value)}
                />
              </div>
              <div className="sm:col-span-2">
                <Button
                  type="button"
                  size="sm"
                  className="w-full"
                  loading={savingRate}
                  onClick={handleSaveDoctorTestRate}
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden />
                  {t('Set Rate')}
                </Button>
              </div>
            </div>

            {ratePreview && selectedCatalogTest && (
              <div className="text-[11px] text-muted pt-0.5">
                <strong className="font-mono text-foreground">{selectedCatalogTest.code}</strong>{' '}
                ({formatMoney(ratePreview.price)}) →{' '}
                {ratePreview.est === 0 ? (
                  <strong className="text-danger">{t('Excluded (NPR 0.00)')}</strong>
                ) : (
                  <strong className="font-mono text-emerald-700">
                    {formatMoney(ratePreview.est)} / test
                  </strong>
                )}
              </div>
            )}
          </div>

          <div className="max-h-56 overflow-x-auto overflow-y-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-surface-muted/60 uppercase text-muted">
                <tr>
                  <th className="px-3 py-2 text-left">{t('Test')}</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">{t('Price')}</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">{t('Catalog Default')}</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">{t('Doctor Rate')}</th>
                  <th className="px-3 py-2 text-right whitespace-nowrap">{t('Incentive / Test')}</th>
                  <th className="w-16 px-3 py-2 text-right" />
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loadingRates ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-muted">
                      {t('Loading test commission rates…')}
                    </td>
                  </tr>
                ) : doctorRates.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-3 py-4 text-center text-muted">
                      {t('No test-specific overrides yet. Tests use Test Catalog defaults or the fallback % above.')}
                    </td>
                  </tr>
                ) : (
                  doctorRates.map((r) => (
                    <tr key={r.labTestId}>
                      <td className="px-3 py-2">
                        <span className="font-mono font-semibold text-primary">{r.testCode}</span> — {r.testName}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-muted">{formatMoney(r.price)}</td>
                      <td className="px-3 py-2 text-right font-mono text-muted">
                        {r.catalogRate != null
                          ? r.catalogCalcType === 'FIXED_AMOUNT'
                            ? formatMoney(r.catalogRate)
                            : `${r.catalogRate}%`
                          : '—'}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-semibold text-foreground">
                        {r.rateValue === 0 ? (
                          <Badge tone="danger">{t('0% Excl.')}</Badge>
                        ) : r.calcType === 'FIXED_AMOUNT' ? (
                          formatMoney(r.rateValue)
                        ) : (
                          `${r.rateValue}%`
                        )}
                      </td>
                      <td className="px-3 py-2 text-right font-mono font-bold text-emerald-700">
                        {formatMoney(r.estimatedIncentive)}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          title={t('Edit test rate')}
                          onClick={() => {
                            setRateTestId(String(r.labTestId));
                            setRateCalcType(r.calcType);
                            setRateValue(String(r.rateValue));
                          }}
                          className="rounded p-1 text-muted hover:text-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          title={t('Remove override')}
                          aria-label={t('Remove override')}
                          onClick={() => setDeleteRateTarget(r)}
                          className="rounded p-1 text-muted hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </ModalSection>
      </form>
    </Modal>

    {/* A sibling of the Modal, not a child: see OrganizationDetailModal — two stacked Modals
        fight over the same focus trap. */}
    <ConfirmDialog
      open={!!deleteRateTarget}
      onClose={() => setDeleteRateTarget(null)}
      onConfirm={async () => {
        if (deleteRateTarget) await handleDeleteDoctorTestRate(deleteRateTarget.labTestId);
      }}
      title={t('Remove this commission override?')}
      message={
        deleteRateTarget
          ? t(
              '{test} currently pays {rate}. Removing the override falls back to the Test Catalog default or this referrer’s overall percentage, which may be a different amount on every future invoice.',
              {
                test: `${deleteRateTarget.testCode ?? ''} ${deleteRateTarget.testName ?? ''}`.trim(),
                rate:
                  deleteRateTarget.calcType === 'FIXED_AMOUNT'
                    ? `${formatMoney(deleteRateTarget.rateValue)} / test`
                    : `${deleteRateTarget.rateValue}%`,
              },
            )
          : ''
      }
      confirmLabel={t('Remove override')}
      tone="danger"
    />
    </>
  );
}
