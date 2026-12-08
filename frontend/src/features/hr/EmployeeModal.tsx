import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/toast';
import { ApiError } from '@/types/api';
import { hrApi } from './api';
import type { EmployeeStatus, EmploymentType, HrEmployee, MaritalStatus } from './types';

interface EmployeeModalProps {
  open: boolean;
  onClose: () => void;
  editing: HrEmployee | null;
  onSaved: () => void;
}

export function EmployeeModal({ open, onClose, editing, onSaved }: EmployeeModalProps) {
  const toast = useToast();
  const [fullName, setFullName] = useState('');
  const [designation, setDesignation] = useState('');
  const [departmentName, setDepartmentName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [employmentType, setEmploymentType] = useState<EmploymentType>('FULL_TIME');
  const [status, setStatus] = useState<EmployeeStatus>('ACTIVE');
  const [joinDate, setJoinDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [maritalStatus, setMaritalStatus] = useState<MaritalStatus>('SINGLE');
  const [panNumber, setPanNumber] = useState('');
  const [ssfNumber, setSsfNumber] = useState('');
  const [bankName, setBankName] = useState('');
  const [bankAccountNumber, setBankAccountNumber] = useState('');
  const [basicSalary, setBasicSalary] = useState('30000');
  const [allowances, setAllowances] = useState('5000');
  const [ssfEnrolled, setSsfEnrolled] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (editing) {
      setFullName(editing.fullName);
      setDesignation(editing.designation);
      setDepartmentName(editing.departmentName ?? '');
      setEmail(editing.email ?? '');
      setPhone(editing.phone ?? '');
      setEmploymentType(editing.employmentType);
      setStatus(editing.status);
      setJoinDate(editing.joinDate);
      setMaritalStatus(editing.maritalStatus);
      setPanNumber(editing.panNumber ?? '');
      setSsfNumber(editing.ssfNumber ?? '');
      setBankName(editing.bankName ?? '');
      setBankAccountNumber(editing.bankAccountNumber ?? '');
      setBasicSalary(String(editing.basicSalary));
      setAllowances(String(editing.allowances));
      setSsfEnrolled(editing.ssfEnrolled);
    } else {
      setFullName('');
      setDesignation('');
      setDepartmentName('');
      setEmail('');
      setPhone('');
      setEmploymentType('FULL_TIME');
      setStatus('ACTIVE');
      setJoinDate(new Date().toISOString().slice(0, 10));
      setMaritalStatus('SINGLE');
      setPanNumber('');
      setSsfNumber('');
      setBankName('');
      setBankAccountNumber('');
      setBasicSalary('30000');
      setAllowances('5000');
      setSsfEnrolled(true);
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
        designation: designation.trim(),
        departmentName: departmentName.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        employmentType,
        status,
        joinDate,
        maritalStatus,
        panNumber: panNumber.trim() || undefined,
        ssfNumber: ssfNumber.trim() || undefined,
        bankName: bankName.trim() || undefined,
        bankAccountNumber: bankAccountNumber.trim() || undefined,
        basicSalary: Number(basicSalary) || 0,
        allowances: Number(allowances) || 0,
        ssfEnrolled,
      };
      if (editing) {
        await hrApi.updateEmployee(editing.id, payload);
        toast.success('Employee updated');
      } else {
        await hrApi.createEmployee(payload);
        toast.success('Employee onboarded');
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
      description="Configure role, Nepal tax/SSF status, monthly salary structure, and bank payout details."
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button onClick={handleSave} loading={saving}>
            {editing ? 'Save Changes' : 'Onboard Staff'}
          </Button>
        </>
      }
    >
      <div className="space-y-3.5">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Input label="Full Name *" value={fullName} onChange={(e) => setFullName(e.target.value)} />
          <Input label="Designation *" placeholder="e.g. Lab Technologist" value={designation} onChange={(e) => setDesignation(e.target.value)} />
          <Input label="Department" placeholder="e.g. Pathology / OPD" value={departmentName} onChange={(e) => setDepartmentName(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input label="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Input label="Join Date *" type="date" value={joinDate} onChange={(e) => setJoinDate(e.target.value)} />
          <Select
            label="Employment Type"
            value={employmentType}
            onChange={(e) => setEmploymentType(e.target.value as EmploymentType)}
            options={[
              { value: 'FULL_TIME', label: 'Full-Time' },
              { value: 'PART_TIME', label: 'Part-Time' },
              { value: 'CONTRACT', label: 'Contract' },
              { value: 'CONSULTANT', label: 'Consultant' },
            ]}
          />
        </div>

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
          <Input label="PAN Number" placeholder="9-digit PAN" value={panNumber} onChange={(e) => setPanNumber(e.target.value)} />
          <Input label="SSF Number" placeholder="Social Security ID" value={ssfNumber} onChange={(e) => setSsfNumber(e.target.value)} />
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <Input label="Basic Salary (NPR) *" type="number" min="0" value={basicSalary} onChange={(e) => setBasicSalary(e.target.value)} />
          <Input label="Allowances (NPR)" type="number" min="0" value={allowances} onChange={(e) => setAllowances(e.target.value)} />
          <Input label="Bank Name" placeholder="e.g. Nabil Bank" value={bankName} onChange={(e) => setBankName(e.target.value)} />
          <Input label="Bank Account No." value={bankAccountNumber} onChange={(e) => setBankAccountNumber(e.target.value)} />
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
          <input
            type="checkbox"
            checked={ssfEnrolled}
            onChange={(e) => setSsfEnrolled(e.target.checked)}
            className="h-4 w-4 rounded border-border accent-primary"
          />
          Enrolled in Nepal Social Security Fund (SSF: 11% employee + 20% employer on basic; waives 1% SST)
        </label>
      </div>
    </Modal>
  );
}
