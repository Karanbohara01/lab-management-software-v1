import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { useToast } from '@/components/ui/toast';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { ApiError } from '@/types/api';
import { adminApi, type AppUserListItem } from '@/features/admin/api';
import { departmentsApi, type Department } from '@/features/departments/api';
import { doctorsApi } from '@/features/doctors/api';
import type { Doctor } from '@/features/doctors/types';
import { hrApi } from './api';
import type {
  EmployeeStatus,
  EmploymentType,
  Gender,
  HrEmployee,
  MaritalStatus,
  ShiftCode,
} from './types';

interface EmployeeModalProps {
  open: boolean;
  onClose: () => void;
  editing: HrEmployee | null;
  onSaved: () => void;
}

const DEPT_COST_CENTERS = [
  { value: 'LAB', label: 'LAB — Pathology & Diagnostics' },
  { value: 'OPD', label: 'OPD — Outpatient Clinic' },
  { value: 'IPD', label: 'IPD — Inpatient & Nursing' },
  { value: 'PHARMACY', label: 'PHARMACY — Pharmacy & Dispensary' },
  { value: 'RADIOLOGY', label: 'RADIOLOGY — X-Ray / USG / Imaging' },
  { value: 'DERMATOLOGY', label: 'DERMATOLOGY — Skin & Aesthetics' },
  { value: 'DENTAL', label: 'DENTAL — Oral & Dental Surgery' },
  { value: 'ADMIN', label: 'ADMIN — Front Desk, Billing & Accounts' },
  { value: 'HR', label: 'HR — General & Management' },
];

const CUSTOM_VALUE = '__CUSTOM__';

interface DesignationPreset {
  label: string;
  group: string;
  defaultCouncil: '' | 'NMC' | 'NHPC' | 'NNC' | 'NPC';
  defaultCostCenter: string;
  defaultDept?: string;
}

const DESIGNATION_PRESETS: DesignationPreset[] = [
  { label: 'Consultant Pathologist', group: 'Clinical Lab', defaultCouncil: 'NMC', defaultCostCenter: 'LAB', defaultDept: 'Pathology' },
  { label: 'Lab Director', group: 'Clinical Lab', defaultCouncil: 'NMC', defaultCostCenter: 'LAB', defaultDept: 'Pathology' },
  { label: 'Senior Lab Technologist (BMLT)', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB' },
  { label: 'Lab Technologist (BMLT)', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB' },
  { label: 'Lab Technician (CMLT)', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB' },
  { label: 'Lab Assistant', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB' },
  { label: 'Phlebotomist', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB', defaultDept: 'Phlebotomy / Sample Collection' },
  { label: 'Quality Manager', group: 'Clinical Lab', defaultCouncil: 'NHPC', defaultCostCenter: 'LAB', defaultDept: 'Quality Assurance' },
  { label: 'Receptionist / Front Desk', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'Reception / Front Desk' },
  { label: 'Billing Officer', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'Accounts & Finance' },
  { label: 'Accountant', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'Accounts & Finance' },
  { label: 'B2B / Marketing Executive', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'B2B & Marketing' },
  { label: 'Sample Runner / Courier', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'LAB', defaultDept: 'Courier / Logistics' },
  { label: 'HR & Admin Officer', group: 'Management', defaultCouncil: '', defaultCostCenter: 'HR', defaultDept: 'Administration' },
  { label: 'CEO / Managing Director', group: 'Management', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'Administration' },
  { label: 'Housekeeping / Support Staff', group: 'Operations', defaultCouncil: '', defaultCostCenter: 'ADMIN', defaultDept: 'Housekeeping' },
];

const STANDARD_DEPARTMENTS = [
  'Pathology',
  'Phlebotomy / Sample Collection',
  'Reception / Front Desk',
  'Accounts & Finance',
  'Administration',
  'B2B & Marketing',
  'Quality Assurance',
  'Courier / Logistics',
  'Housekeeping',
];

const NEPAL_BANKS = [
  'Nabil Bank',
  'NIC Asia Bank',
  'Global IME Bank',
  'NMB Bank',
  'Siddhartha Bank',
  'Himalayan Bank',
  'Prabhu Bank',
  'Sanima Bank',
  'Everest Bank',
  'Standard Chartered Bank Nepal',
  'Rastriya Banijya Bank',
  'Nepal Bank',
  'Agricultural Development Bank (ADBL)',
  'Citizens Bank International',
  'Prime Commercial Bank',
  'Machhapuchchhre Bank',
  'Laxmi Sunrise Bank',
  'Kumari Bank',
  'Nepal SBI Bank',
  'Nepal Investment Mega Bank',
];

export function EmployeeModal({ open, onClose, editing, onSaved }: EmployeeModalProps) {
  const toast = useToast();
  const { isDepartmentEnabled } = useModuleAccess();
  const costCenterOptions = useMemo(
    () => DEPT_COST_CENTERS.filter((opt) => isDepartmentEnabled(opt.value)),
    [isDepartmentEnabled],
  );
  const [fullName, setFullName] = useState('');
  const [gender, setGender] = useState<Gender>('MALE');
  const [designation, setDesignation] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [departmentCode, setDepartmentCode] = useState('LAB');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [status, setStatus] = useState<EmployeeStatus>('ACTIVE');
  const [defaultShift, setDefaultShift] = useState<ShiftCode>('DAY');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exitDate, setExitDate] = useState('');
  const [probationEndDate, setProbationEndDate] = useState('');
  const [contractEndDate, setContractEndDate] = useState('');

  // Tax & Credentials
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>('SINGLE');
  const [panNumber, setPanNumber] = useState('');
  const [citizenshipNumber, setCitizenshipNumber] = useState('');
  const [ssfNumber, setSsfNumber] = useState('');
  const [licenseCouncil, setLicenseCouncil] = useState('');
  const [licenseNumber, setLicenseNumber] = useState('');
  const [licenseExpiryDate, setLicenseExpiryDate] = useState('');

  // Compensation & Statutory
  const [basicSalary, setBasicSalary] = useState('30000');
  const [allowances, setAllowances] = useState('5000');
  const [nightShiftAllowanceRate, setNightShiftAllowanceRate] = useState('0');
  const [ssfEnrolled, setSsfEnrolled] = useState(true);
  const [pfEnrolled, setPfEnrolled] = useState(false);
  const [citMonthly, setCitMonthly] = useState('0');
  const [lifeInsuranceAnnual, setLifeInsuranceAnnual] = useState('0');
  const [medicalInsuranceAnnual, setMedicalInsuranceAnnual] = useState('0');
  const [remoteAreaAllowance, setRemoteAreaAllowance] = useState('0');
  const [disabledExemption, setDisabledExemption] = useState(false);
  const [consultantTdsRate, setConsultantTdsRate] = useState('15');

  // Bank & Linking
  const [bankName, setBankName] = useState('');
  const [bankBranch, setBankBranch] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [userId, setUserId] = useState('');
  const [doctorId, setDoctorId] = useState('');
  const [revisionReason, setRevisionReason] = useState('');

  const [users, setUsers] = useState<AppUserListItem[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [labDepartments, setLabDepartments] = useState<Department[]>([]);
  const [customDesignationMode, setCustomDesignationMode] = useState(false);
  const [customDepartmentMode, setCustomDepartmentMode] = useState(false);
  const [customBankMode, setCustomBankMode] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    Promise.allSettled([
      adminApi.users({ page: 0, size: 200 }),
      doctorsApi.list({ page: 0, size: 200 }),
      departmentsApi.list(true),
    ]).then(([uRes, dRes, deptRes]) => {
      if (uRes.status === 'fulfilled') setUsers(uRes.value.content ?? []);
      if (dRes.status === 'fulfilled') setDoctors(dRes.value.content ?? []);
      if (deptRes.status === 'fulfilled') setLabDepartments(deptRes.value ?? []);
    });
  }, [open]);

  const departmentOptions = useMemo(() => {
    const seen = new Set<string>();
    const opts: Array<{ value: string; label: string; badge?: string }> = [];
    for (const d of labDepartments) {
      const key = d.name.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      opts.push({ value: d.name.trim(), label: d.name.trim(), badge: d.code || 'Lab Dept' });
    }
    for (const name of STANDARD_DEPARTMENTS) {
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      opts.push({ value: name, label: name });
    }
    opts.push({ value: CUSTOM_VALUE, label: '+ Other / Type custom department…' });
    return opts;
  }, [labDepartments]);

  const designationOptions = useMemo(
    () => [
      ...DESIGNATION_PRESETS.map((p) => ({
        value: p.label,
        label: p.label,
        badge: p.defaultCouncil || p.group,
      })),
      { value: CUSTOM_VALUE, label: '+ Other / Type custom designation…' },
    ],
    [],
  );

  const bankOptions = useMemo(
    () => [
      { value: '', label: '— Not set —' },
      ...NEPAL_BANKS.map((b) => ({ value: b, label: b })),
      { value: CUSTOM_VALUE, label: '+ Other / Type custom bank…' },
    ],
    [],
  );

  const handleDesignationSelect = (val: string) => {
    if (val === CUSTOM_VALUE) {
      setCustomDesignationMode(true);
      setDesignation('');
      return;
    }
    setCustomDesignationMode(false);
    setDesignation(val);
    const preset = DESIGNATION_PRESETS.find((p) => p.label === val);
    if (preset) {
      setLicenseCouncil(preset.defaultCouncil);
      if (costCenterOptions.some((c) => c.value === preset.defaultCostCenter)) {
        setDepartmentCode(preset.defaultCostCenter);
      }
      if (preset.defaultDept && !departmentName.trim()) {
        setCustomDepartmentMode(false);
        setDepartmentName(preset.defaultDept);
      }
    }
  };

  const handleLinkUserChange = (val: string) => {
    setUserId(val);
    if (!val) return;
    const matched = users.find((u) => String(u.id) === val);
    if (!matched) return;
    if (!fullName.trim()) setFullName(matched.fullName);
    if (!email.trim() && matched.email) setEmail(matched.email);
  };

  useEffect(() => {
    if (editing) {
      setFullName(editing.fullName);
      setGender(editing.gender ?? 'MALE');
      setDesignation(editing.designation);
      setDepartmentName(editing.departmentName ?? '');
      setDepartmentCode(editing.departmentCode ?? 'LAB');
      setEmail(editing.email ?? '');
      setPhone(editing.phone ?? '');
      setEmploymentType(editing.employmentType);
      setStatus(editing.status);
      setDefaultShift(editing.defaultShift ?? 'DAY');
      setJoinDate(editing.joinDate);
      setExitDate(editing.exitDate ?? '');
      setProbationEndDate(editing.probationEndDate ?? '');
      setContractEndDate(editing.contractEndDate ?? '');
      setMaritalStatus(editing.maritalStatus);
      setPanNumber(editing.panNumber ?? '');
      setCitizenshipNumber(editing.citizenshipNumber ?? '');
      setSsfNumber(editing.ssfNumber ?? '');
      setLicenseCouncil(editing.licenseCouncil ?? '');
      setLicenseNumber(editing.licenseNumber ?? '');
      setLicenseExpiryDate(editing.licenseExpiryDate ?? '');
      setBankName(editing.bankName ?? '');
      setBankBranch(editing.bankBranch ?? '');
      setBankAccountNumber(editing.bankAccountNumber ?? '');
      setBasicSalary(String(editing.basicSalary));
      setAllowances(String(editing.allowances));
      setNightShiftAllowanceRate(String(editing.nightShiftAllowanceRate ?? 0));
      setSsfEnrolled(editing.ssfEnrolled);
      setPfEnrolled(editing.pfEnrolled ?? false);
      setCitMonthly(String(editing.citMonthly ?? 0));
      setLifeInsuranceAnnual(String(editing.lifeInsuranceAnnual ?? 0));
      setMedicalInsuranceAnnual(String(editing.medicalInsuranceAnnual ?? 0));
      setRemoteAreaAllowance(String(editing.remoteAreaAllowance ?? 0));
      setDisabledExemption(editing.disabledExemption ?? false);
      setConsultantTdsRate(String(editing.consultantTdsRate ?? 15));
      setUserId(editing.userId ? String(editing.userId) : '');
      setDoctorId(editing.doctorId ? String(editing.doctorId) : '');
      setRevisionReason('');
      setCustomDesignationMode(
        Boolean(editing.designation) && !DESIGNATION_PRESETS.some((p) => p.label === editing.designation),
      );
      setCustomDepartmentMode(false);
      setCustomBankMode(
        Boolean(editing.bankName) && !NEPAL_BANKS.includes(editing.bankName ?? ''),
      );
    } else {
      setFullName('');
      setGender('MALE');
      setDesignation('');
      setDepartmentName('');
      setDepartmentCode('LAB');
      setEmail('');
      setPhone('');
      setEmploymentType('FULL_TIME');
      setStatus('ACTIVE');
      setDefaultShift('DAY');
      setJoinDate(new Date().toISOString().slice(0, 10));
      setExitDate('');
      setProbationEndDate('');
      setContractEndDate('');
      setMaritalStatus('SINGLE');
      setPanNumber('');
      setCitizenshipNumber('');
      setSsfNumber('');
      setLicenseCouncil('');
      setLicenseNumber('');
      setLicenseExpiryDate('');
      setBankName('');
      setBankBranch('');
      setBankAccountNumber('');
      setBasicSalary('30000');
      setAllowances('5000');
      setNightShiftAllowanceRate('0');
      setSsfEnrolled(true);
      setPfEnrolled(false);
      setCitMonthly('0');
      setLifeInsuranceAnnual('0');
      setMedicalInsuranceAnnual('0');
      setRemoteAreaAllowance('0');
      setDisabledExemption(false);
      setConsultantTdsRate('15');
      setUserId('');
      setDoctorId('');
      setRevisionReason('');
      setCustomDesignationMode(false);
      setCustomDepartmentMode(false);
      setCustomBankMode(false);
    }
  }, [editing, open]);

  const handleSave = async () => {
    if (!fullName.trim() || !designation.trim()) {
      toast.error('Full name and designation are required');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        fullName: fullName.trim(),
        gender,
        designation: designation.trim(),
        departmentName: departmentName.trim() || undefined,
        departmentCode: departmentCode || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        employmentType,
        status,
        defaultShift,
        joinDate,
        exitDate: exitDate || undefined,
        probationEndDate: probationEndDate || undefined,
        contractEndDate: contractEndDate || undefined,
        maritalStatus,
        panNumber: panNumber.trim() || undefined,
        citizenshipNumber: citizenshipNumber.trim() || undefined,
        ssfNumber: ssfNumber.trim() || undefined,
        licenseCouncil: licenseCouncil || undefined,
        licenseNumber: licenseNumber.trim() || undefined,
        licenseExpiryDate: licenseExpiryDate || undefined,
        bankName: bankName.trim() || undefined,
        bankBranch: bankBranch.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        basicSalary: Number(basicSalary) || 0,
        allowances: Number(allowances) || 0,
        nightShiftAllowanceRate: Number(nightShiftAllowanceRate) || 0,
        ssfEnrolled,
        pfEnrolled: !ssfEnrolled && pfEnrolled,
        citMonthly: Number(citMonthly) || 0,
        lifeInsuranceAnnual: Number(lifeInsuranceAnnual) || 0,
        medicalInsuranceAnnual: Number(medicalInsuranceAnnual) || 0,
        remoteAreaAllowance: Number(remoteAreaAllowance) || 0,
        disabledExemption,
        consultantTdsRate: Number(consultantTdsRate) || 15,
        userId: userId ? Number(userId) : null,
        doctorId: doctorId ? Number(doctorId) : null,
        revisionReason: revisionReason.trim() || undefined,
      };
      if (editing) {
        await hrApi.updateEmployee(editing.id, payload);
        toast.success('Employee profile updated');
      } else {
        await hrApi.createEmployee(payload);
        toast.success('Employee onboarded with Nepal statutory leave quotas');
      }
      onSaved();
      onClose();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save employee');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${editing.fullName} (${editing.employeeCode})` : 'Onboard New Staff Member'}
      description="Configure role, GL department cost center, medical license credentials, Nepal IRD tax exemptions, and bank payout."
      size="xl"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>
            {editing ? 'Save Changes' : 'Onboard Staff'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 max-h-[72vh] overflow-y-auto pr-1">
        {/* Section 1: Profile & Role */}
        <div className="rounded-lg border border-border p-3 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-primary">1. Profile, Cost Center & Portal Linking</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Input label="Full Name *" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <Select
              label="Gender (Tax Rebate)"
              value={gender}
              onChange={(e) => setGender(e.target.value as Gender)}
              options={[
                { value: 'MALE', label: 'Male' },
                { value: 'FEMALE', label: 'Female (10% Single Rebate)' },
                { value: 'OTHER', label: 'Other' },
              ]}
            />
            <div>
              {customDesignationMode ? (
                <div className="space-y-1">
                  <Input
                    label="Designation *"
                    placeholder="Type custom designation"
                    value={designation}
                    onChange={(e) => setDesignation(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomDesignationMode(false);
                      setDesignation('');
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Choose from presets
                  </button>
                </div>
              ) : (
                <Combobox
                  label="Designation *"
                  value={designation}
                  onChange={handleDesignationSelect}
                  placeholder="Select role / designation…"
                  options={designationOptions}
                />
              )}
            </div>
            <Select
              label="GL Cost Center *"
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
              options={
                departmentCode && !costCenterOptions.some((o) => o.value === departmentCode)
                  ? [...costCenterOptions, { value: departmentCode, label: departmentCode }]
                  : costCenterOptions
              }
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              {customDepartmentMode ? (
                <div className="space-y-1">
                  <Input
                    label="Department"
                    placeholder="Type custom department"
                    value={departmentName}
                    onChange={(e) => setDepartmentName(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomDepartmentMode(false);
                      setDepartmentName('');
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Choose from list
                  </button>
                </div>
              ) : (
                <Combobox
                  label="Department"
                  value={departmentName}
                  onChange={(val) => {
                    if (val === CUSTOM_VALUE) {
                      setCustomDepartmentMode(true);
                      setDepartmentName('');
                    } else {
                      setDepartmentName(val);
                    }
                  }}
                  placeholder="Select department…"
                  options={
                    departmentName &&
                    !departmentOptions.some((o) => o.value === departmentName)
                      ? [{ value: departmentName, label: departmentName }, ...departmentOptions]
                      : departmentOptions
                  }
                />
              )}
            </div>
            <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Select
              label="Default Shift"
              value={defaultShift}
              onChange={(e) => setDefaultShift(e.target.value as ShiftCode)}
              options={[
                { value: 'DAY', label: 'Day (09:00)' },
                { value: 'MORNING', label: 'Morning (07:00)' },
                { value: 'EVENING', label: 'Evening (14:00)' },
                { value: 'NIGHT', label: 'Night (20:00)' },
                { value: 'ON_CALL', label: 'On-Call Duty' },
              ]}
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="Employment Type"
              value={employmentType}
              onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
              options={[
                { value: 'FULL_TIME', label: 'Full-Time' },
                { value: 'PART_TIME', label: 'Part-Time' },
                { value: 'CONTRACT', label: 'Contract' },
                { value: 'CONSULTANT', label: 'Consultant (Flat TDS)' },
              ]}
            />
            <Select
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EmployeeStatus)}
              options={[
                { value: 'ACTIVE', label: 'Active' },
                { value: 'ON_LEAVE', label: 'On Leave' },
                { value: 'RESIGNED', label: 'Resigned' },
                { value: 'TERMINATED', label: 'Terminated' },
              ]}
            />
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">Link Login User (ESS)</label>
              <Combobox
                value={userId}
                onChange={handleLinkUserChange}
                placeholder="Optional system login…"
                options={[
                  { value: '', label: '— Not linked —' },
                  ...users.map((u) => ({
                    value: String(u.id),
                    label: u.fullName,
                    badge: u.username,
                    description: u.email,
                  })),
                ]}
              />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-foreground">Link Doctor Profile</label>
              <Combobox
                value={doctorId}
                onChange={setDoctorId}
                placeholder="Optional doctor…"
                options={[
                  { value: '', label: '— Not linked —' },
                  ...doctors.map((d) => ({
                    value: String(d.id),
                    label: d.fullName,
                    badge: d.nmcNumber || undefined,
                    description: d.specialization || undefined,
                  })),
                ]}
              />
            </div>
          </div>
        </div>

        {/* Section 2: Lifecycle Dates & Medical Credentials */}
        <div className="rounded-lg border border-border p-3 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-primary">2. Employment Dates & Medical Council License</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Input label="Join Date *" type="date" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} />
            {(editing || status === 'RESIGNED' || status === 'TERMINATED') && (
              <Input label="Exit / Last Working Date" type="date" value={exitDate} onChange={(e) => setExitDate(e.target.value)} />
            )}
            <Input label="Probation End Date" type="date" value={probationEndDate} onChange={(e) => setProbationEndDate(e.target.value)} />
            <Input label="Contract End Date" type="date" value={contractEndDate} onChange={(e) => setContractEndDate(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="Medical Council"
              value={licenseCouncil}
              onChange={(e) => setLicenseCouncil(e.target.value)}
              options={[
                { value: '', label: 'None / Non-Clinical' },
                { value: 'NMC', label: 'NMC (Nepal Medical Council)' },
                { value: 'NHPC', label: 'NHPC (Lab / Health Prof.)' },
                { value: 'NNC', label: 'NNC (Nepal Nursing Council)' },
                { value: 'NPC', label: 'NPC (Nepal Pharmacy Council)' },
                { value: 'OTHER', label: 'Other Council' },
              ]}
            />
            {licenseCouncil && (
              <>
                <Input label="License Registration No." placeholder="e.g. NHPC-A-4512" value={licenseNumber} onChange={(e) => setLicenseNumber(e.target.value)} />
                <Input label="License Expiry Date" type="date" value={licenseExpiryDate} onChange={(e) => setLicenseExpiryDate(e.target.value)} />
              </>
            )}
            <Input label="Citizenship No." placeholder="e.g. 27-01-75-01234" value={citizenshipNumber} onChange={(e) => setCitizenshipNumber(e.target.value)} />
          </div>
        </div>

        {/* Section 3: Nepal Statutory Tax, SSF/PF/CIT & Exemptions */}
        <div className="rounded-lg border border-border p-3 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-primary">3. Nepal IRD Tax, Retirement & Insurance Exemptions</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select
              label="Tax Marital Status"
              value={maritalStatus}
              onChange={(e) => setMaritalStatus(e.target.value as MaritalStatus)}
              options={[
                { value: 'SINGLE', label: 'Single (5L Slab)' },
                { value: 'MARRIED', label: 'Married (6L Slab)' },
              ]}
            />
            <Input label="PAN Number" placeholder="9-digit IRD PAN" value={panNumber} onChange={(e) => setPanNumber(e.target.value)} />
            <Input label="SSF Number (SSID)" placeholder="Social Security ID" value={ssfNumber} onChange={(e) => setSsfNumber(e.target.value)} />
            {employmentType === 'CONSULTANT' ? (
              <Input label="Consultant Flat TDS (%)" type="number" min="0" max="50" step="0.5" value={consultantTdsRate} onChange={(e) => setConsultantTdsRate(e.target.value)} />
            ) : (
              <Input label="Monthly CIT (NPR)" type="number" min="0" value={citMonthly} onChange={(e) => setCitMonthly(e.target.value)} />
            )}
          </div>

          {employmentType !== 'CONSULTANT' && (
            <>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <Input label="Annual Life Insurance (Cap 40k)" type="number" min="0" value={lifeInsuranceAnnual} onChange={(e) => setLifeInsuranceAnnual(e.target.value)} />
                <Input label="Annual Medical Insurance (Cap 20k)" type="number" min="0" value={medicalInsuranceAnnual} onChange={(e) => setMedicalInsuranceAnnual(e.target.value)} />
                <Input label="Remote Area Exemption (Cap 50k/yr)" type="number" min="0" value={remoteAreaAllowance} onChange={(e) => setRemoteAreaAllowance(e.target.value)} />
              </div>

              <div className="flex flex-wrap gap-5 pt-1 text-xs">
                <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ssfEnrolled}
                    onChange={(e) => {
                      setSsfEnrolled(e.target.checked);
                      if (e.target.checked) setPfEnrolled(false);
                    }}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  SSF Enrolled (11% Emp + 20% Empr; waives 1% SST; 5L cap)
                </label>

                <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={pfEnrolled}
                    disabled={ssfEnrolled}
                    onChange={(e) => setPfEnrolled(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary disabled:opacity-50"
                  />
                  EPF / PF Enrolled (10% + 10%, non-SSF)
                </label>

                <label className="inline-flex items-center gap-2 font-medium text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={disabledExemption}
                    onChange={(e) => setDisabledExemption(e.target.checked)}
                    className="h-4 w-4 rounded border-border accent-primary"
                  />
                  Differently-Abled Exemption (+50% First Slab)
                </label>
              </div>
            </>
          )}
        </div>

        {/* Section 4: Salary & Bank Payout */}
        <div className="rounded-lg border border-border p-3 space-y-3">
          <div className="text-xs font-bold uppercase tracking-wide text-primary">4. Compensation & Bank Payout</div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Basic Salary (NPR) *" type="number" min="0" value={basicSalary} onChange={(e) => setBasicSalary(e.target.value)} />
            <Input label="Monthly Allowances (NPR)" type="number" min="0" value={allowances} onChange={(e) => setAllowances(e.target.value)} />
            <Input label="Night-Shift Rate (NPR / Night)" type="number" min="0" value={nightShiftAllowanceRate} onChange={(e) => setNightShiftAllowanceRate(e.target.value)} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              {customBankMode ? (
                <div className="space-y-1">
                  <Input
                    label="Bank Name"
                    placeholder="Type bank name"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCustomBankMode(false);
                      setBankName('');
                    }}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Choose from Nepal banks
                  </button>
                </div>
              ) : (
                <Combobox
                  label="Bank Name"
                  value={bankName}
                  onChange={(val) => {
                    if (val === CUSTOM_VALUE) {
                      setCustomBankMode(true);
                      setBankName('');
                    } else {
                      setBankName(val);
                    }
                  }}
                  placeholder="Select bank…"
                  options={bankOptions}
                />
              )}
            </div>
            <Input label="Bank Branch" placeholder="e.g. Durbar Marg" value={bankBranch} onChange={(e) => setBankBranch(e.target.value)} />
            <Input label="Bank Account No." value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} />
          </div>
          {editing && (
            <Input
              label="Salary / Designation Revision Reason (Audit Log)"
              placeholder="e.g. Annual appraisal FY 2083/84, Promotion to Senior Technologist"
              value={revisionReason}
              onChange={(e) => setRevisionReason(e.target.value)}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
