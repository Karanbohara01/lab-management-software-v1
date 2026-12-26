import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Banknote,
  CalendarCheck,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  History,
  Landmark,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Printer,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  Wallet,
} from 'lucide-react';
import { PageHeader } from '@/components/PageHeader';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { Combobox } from '@/components/ui/Combobox';
import { Modal } from '@/components/ui/Modal';
import { ErrorState, LoadingState } from '@/components/ui/PageState';
import { useToast } from '@/components/ui/toast';
import { useAuth } from '@/features/auth/useAuth';
import { PERMISSIONS } from '@/features/auth/permissions';
import { accountingApi } from '@/features/accounting/api';
import type { Account } from '@/features/accounting/types';
import { formatMoney } from '@/lib/money';
import { exportCsv } from '@/lib/exportData';
import { ApiError } from '@/types/api';
import { hrApi } from './api';
import { EmployeeModal } from './EmployeeModal';
import { BulkPayslipsPrint, PayslipModal } from './PayslipModal';
import { HrAnalyticsPanel } from './HrAnalyticsPanel';
import { HrEnterprisePanel } from './HrEnterprisePanel';
import { HrLettersModal } from './HrLettersModal';
import {
  BiometricImportModal,
  EditPayrollItemModal,
  PayrollPaymentModal,
  type RemitMode,
} from './PayrollModals';
import type {
  AttendanceStatus,
  EmployeeSelfPortal,
  EmployeeStatus,
  HrAnalytics,
  HrAttendance,
  HrComplianceAlert,
  HrEmployee,
  HrLeaveRequest,
  HrOverview,
  LeaveBalance,
  LeaveType,
  MonthlyAttendanceSummaryRow,
  PayrollItem,
  PayrollRunDetail,
  PayrollRunSummary,
  SalaryAdvance,
  SalaryRevision,
  ShiftCode,
} from './types';

type TabKey = 'directory' | 'roster' | 'attendance' | 'leaves' | 'advances' | 'payroll' | 'portal';

const LEAVE_TYPE_OPTIONS: { value: LeaveType; label: string }[] = [
  { value: 'ANNUAL', label: 'Annual Home Leave (18d/yr)' },
  { value: 'SICK', label: 'Sick Leave (12d/yr)' },
  { value: 'CASUAL', label: 'Casual Leave (6d/yr)' },
  { value: 'MATERNITY', label: 'Maternity Leave (98d)' },
  { value: 'PATERNITY', label: 'Paternity Leave (15d)' },
  { value: 'MOURNING', label: 'Mourning / Kriya Leave (13d)' },
  { value: 'UNPAID', label: 'Unpaid Leave (LOP)' },
];

const SHIFT_OPTIONS: { value: ShiftCode; label: string }[] = [
  { value: 'DAY', label: 'Day Shift' },
  { value: 'MORNING', label: 'Morning Shift' },
  { value: 'EVENING', label: 'Evening Shift' },
  { value: 'NIGHT', label: 'Night Shift' },
  { value: 'ON_CALL', label: 'On-Call' },
];

export function HrPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const canWrite = hasPermission(PERMISSIONS.HR_WRITE);
  const canPayroll = hasPermission(PERMISSIONS.HR_PAYROLL_MANAGE);
  const canReadAcc = hasPermission(PERMISSIONS.ACCOUNTING_READ);

  const derivedTab: TabKey = useMemo(() => {
    if (location.pathname.endsWith('/attendance')) return 'attendance';
    if (location.pathname.endsWith('/payroll')) return 'payroll';
    return 'directory';
  }, [location.pathname]);

  const [tab, setTab] = useState<TabKey>(derivedTab);
  useEffect(() => {
    setTab(derivedTab);
  }, [derivedTab]);

  const switchTab = (next: TabKey) => {
    setTab(next);
    if (next === 'directory' || next === 'attendance' || next === 'payroll') {
      const target = next === 'directory' ? '/app/hr' : `/app/hr/${next}`;
      if (location.pathname !== target) navigate(target);
    }
  };

  // Core state
  const [overview, setOverview] = useState<HrOverview | null>(null);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [alerts, setAlerts] = useState<HrComplianceAlert[]>([]);
  const [cashBankAccounts, setCashBankAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Directory state
  const [empSearch, setEmpSearch] = useState('');
  const [empDeptFilter, setEmpDeptFilter] = useState('');
  const [empStatusFilter, setEmpStatusFilter] = useState<'' | EmployeeStatus>('');
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<HrEmployee | null>(null);
  const [revisionEmp, setRevisionEmp] = useState<HrEmployee | null>(null);
  const [revisions, setRevisions] = useState<SalaryRevision[]>([]);

  // Attendance state
  const [attView, setAttView] = useState<'daily' | 'monthly'>('daily');
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendance, setAttendance] = useState<HrAttendance[]>([]);
  const [attMonthYear, setAttMonthYear] = useState(() => String(new Date().getFullYear()));
  const [attMonth, setAttMonth] = useState(() => String(new Date().getMonth() + 1));
  const [monthlySummary, setMonthlySummary] = useState<MonthlyAttendanceSummaryRow[]>([]);
  const [showBiometricModal, setShowBiometricModal] = useState(false);
  const [attDetailEmp, setAttDetailEmp] = useState<HrEmployee | null>(null);
  const [attDetailStatus, setAttDetailStatus] = useState<AttendanceStatus>('PRESENT');
  const [attDetailShift, setAttDetailShift] = useState<ShiftCode>('DAY');
  const [attDetailCheckIn, setAttDetailCheckIn] = useState('09:00');
  const [attDetailCheckOut, setAttDetailCheckOut] = useState('17:00');
  const [attDetailOt, setAttDetailOt] = useState('0');
  const [attDetailRemarks, setAttDetailRemarks] = useState('');

  // Leaves & Balances state
  const [leaveYear, setLeaveYear] = useState(() => String(new Date().getFullYear()));
  const [leaveBalEmpFilter, setLeaveBalEmpFilter] = useState('');
  const [leaveBalances, setLeaveBalances] = useState<LeaveBalance[]>([]);
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([]);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveEmpId, setLeaveEmpId] = useState('');
  const [leaveType, setLeaveType] = useState<LeaveType>('ANNUAL');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');
  const [editingBalance, setEditingBalance] = useState<LeaveBalance | null>(null);
  const [balAlloc, setBalAlloc] = useState('18');
  const [balCarry, setBalCarry] = useState('0');

  // Advances state
  const [advances, setAdvances] = useState<SalaryAdvance[]>([]);
  const [showAdvModal, setShowAdvModal] = useState(false);
  const [advEmpId, setAdvEmpId] = useState('');
  const [advPrincipal, setAdvPrincipal] = useState('10000');
  const [advEmi, setAdvEmi] = useState('2500');
  const [advReason, setAdvReason] = useState('');
  const [disbursingAdv, setDisbursingAdv] = useState<SalaryAdvance | null>(null);
  const [advPayAccountId, setAdvPayAccountId] = useState('');

  // Payroll state
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [selectedRun, setSelectedRun] = useState<PayrollRunDetail | null>(null);
  const [payslipItem, setPayslipItem] = useState<PayrollItem | null>(null);
  const [payslipRun, setPayslipRun] = useState<PayrollRunSummary | null>(null);
  const [bulkPrintMode, setBulkPrintMode] = useState(false);
  const [editingPayItem, setEditingPayItem] = useState<PayrollItem | null>(null);
  const [remitMode, setRemitMode] = useState<RemitMode | null>(null);
  const [showGenModal, setShowGenModal] = useState(false);
  const [genYear, setGenYear] = useState(() => String(new Date().getFullYear()));
  const [genMonth, setGenMonth] = useState(() => String(new Date().getMonth() + 1));
  const [genLabel, setGenLabel] = useState('');
  const [genFestival, setGenFestival] = useState(false);

  // Self-Service Portal state
  const [portal, setPortal] = useState<EmployeeSelfPortal | null>(null);
  const [analytics, setAnalytics] = useState<HrAnalytics | null>(null);
  const [lettersEmp, setLettersEmp] = useState<HrEmployee | null>(null);
  const [clockBusy, setClockBusy] = useState<'IN' | 'OUT' | null>(null);
  const [showMyLeaveModal, setShowMyLeaveModal] = useState(false);
  const [myLeaveType, setMyLeaveType] = useState<LeaveType>('ANNUAL');
  const [myLeaveStart, setMyLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [myLeaveEnd, setMyLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [myLeaveReason, setMyLeaveReason] = useState('');

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, emps, al, an] = await Promise.all([
        hrApi.overview(),
        hrApi.listEmployees(),
        hrApi.complianceAlerts(),
        hrApi.analytics().catch(() => null),
      ]);
      setOverview(ov);
      setEmployees(emps);
      setAlerts(al);
      if (an) setAnalytics(an);
      if (canReadAcc) {
        accountingApi
          .listAccounts({ type: 'ASSET', activeOnly: true })
          .then((accs) =>
            setCashBankAccounts(
              accs.filter((a) => ['CASH', 'BANK', 'WALLET'].includes(a.subType ?? '')),
            ),
          )
          .catch(() => undefined);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load HR module');
    } finally {
      setLoading(false);
    }
  }, [canReadAcc]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const loadAttendance = useCallback(async () => {
    try {
      if (attView === 'daily') {
        setAttendance(await hrApi.listAttendance(attDate));
      } else {
        setMonthlySummary(await hrApi.monthlyAttendance(Number(attMonthYear), Number(attMonth)));
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load attendance');
    }
  }, [attView, attDate, attMonthYear, attMonth, toast]);

  const loadLeavesAndBalances = useCallback(async () => {
    try {
      const [lv, bals] = await Promise.all([
        hrApi.listLeaves(),
        hrApi.listLeaveBalances(Number(leaveYear), leaveBalEmpFilter ? Number(leaveBalEmpFilter) : undefined),
      ]);
      setLeaves(lv);
      setLeaveBalances(bals);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load leaves & quotas');
    }
  }, [leaveYear, leaveBalEmpFilter, toast]);

  const loadAdvances = useCallback(async () => {
    try {
      setAdvances(await hrApi.listAdvances());
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load salary advances');
    }
  }, [toast]);

  const loadPayroll = useCallback(async () => {
    try {
      const list = await hrApi.listPayrollRuns();
      setRuns(list);
      const targetId = selectedRun?.summary.id;
      const match = targetId ? list.find((r) => r.id === targetId) : list[0];
      if (match) {
        setSelectedRun(await hrApi.getPayrollRun(match.id));
      } else {
        setSelectedRun(null);
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load payroll runs');
    }
  }, [selectedRun?.summary.id, toast]);

  const loadPortal = useCallback(async () => {
    try {
      setPortal(await hrApi.myPortal());
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load self-service portal');
    }
  }, [toast]);

  useEffect(() => {
    if (tab === 'attendance') void loadAttendance();
    if (tab === 'leaves') void loadLeavesAndBalances();
    if (tab === 'advances') void loadAdvances();
    if (tab === 'payroll') void loadPayroll();
    if (tab === 'portal') void loadPortal();
  }, [tab, loadAttendance, loadLeavesAndBalances, loadAdvances, loadPayroll, loadPortal]);

  // Trigger window.print() cleanly when bulkPrintMode is toggled on
  useEffect(() => {
    if (!bulkPrintMode) return;
    const t = window.setTimeout(() => {
      window.print();
      setBulkPrintMode(false);
    }, 200);
    return () => window.clearTimeout(t);
  }, [bulkPrintMode]);

  const attByEmpId = useMemo(() => {
    const m = new Map<number, HrAttendance>();
    for (const a of attendance) m.set(a.employeeId, a);
    return m;
  }, [attendance]);

  const openRevisions = async (emp: HrEmployee) => {
    setRevisionEmp(emp);
    try {
      setRevisions(await hrApi.listSalaryRevisions(emp.id));
    } catch {
      setRevisions([]);
    }
  };

  // --- Attendance Handlers ---

  const handleMarkAtt = async (emp: HrEmployee, status: AttendanceStatus) => {
    try {
      const shift = emp.defaultShift ?? 'DAY';
      await hrApi.markAttendance({
        employeeId: emp.id,
        attendanceDate: attDate,
        status,
        shiftCode: shift,
        nightShift: shift === 'NIGHT',
        checkInTime: status === 'PRESENT' ? (shift === 'NIGHT' ? '20:00' : shift === 'MORNING' ? '07:00' : '09:00') : undefined,
      });
      toast.success(`Marked ${emp.fullName} as ${status}`);
      void loadAttendance();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to mark attendance');
    }
  };

  const handleBulkMarkPresent = async () => {
    try {
      const res = await hrApi.markBulkAttendance({
        attendanceDate: attDate,
        status: 'PRESENT',
        overwriteExisting: false,
      });
      toast.success(`Bulk marked attendance for ${res.length} staff on ${attDate} (kept existing leaves/marks)`);
      void loadAttendance();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Bulk mark failed');
    }
  };

  const openAttDetailModal = (emp: HrEmployee) => {
    const rec = attByEmpId.get(emp.id);
    setAttDetailEmp(emp);
    setAttDetailStatus(rec?.status ?? 'PRESENT');
    setAttDetailShift(rec?.shiftCode ?? emp.defaultShift ?? 'DAY');
    setAttDetailCheckIn(rec?.checkInTime ?? '09:00');
    setAttDetailCheckOut(rec?.checkOutTime ?? '17:00');
    setAttDetailOt(String(rec?.overtimeHours ?? 0));
    setAttDetailRemarks(rec?.remarks ?? '');
  };

  const handleSaveAttDetail = async () => {
    if (!attDetailEmp) return;
    try {
      await hrApi.markAttendance({
        employeeId: attDetailEmp.id,
        attendanceDate: attDate,
        status: attDetailStatus,
        shiftCode: attDetailShift,
        nightShift: attDetailShift === 'NIGHT',
        checkInTime: attDetailCheckIn || undefined,
        checkOutTime: attDetailCheckOut || undefined,
        overtimeHours: Number(attDetailOt) || 0,
        remarks: attDetailRemarks.trim() || undefined,
      });
      toast.success(`Saved shift & OT details for ${attDetailEmp.fullName}`);
      setAttDetailEmp(null);
      void loadAttendance();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to save attendance details');
    }
  };

  // --- Leave Handlers ---

  const handleCreateLeave = async () => {
    if (!leaveEmpId) {
      toast.error('Select an employee');
      return;
    }
    try {
      await hrApi.createLeave({
        employeeId: Number(leaveEmpId),
        leaveType,
        startDate: leaveStart,
        endDate: leaveEnd,
        reason: leaveReason.trim() || undefined,
      });
      toast.success('Leave request submitted (balance & overlap validated)');
      setShowLeaveModal(false);
      setLeaveReason('');
      void loadLeavesAndBalances();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create leave request');
    }
  };

  const handleSaveBalance = async () => {
    if (!editingBalance) return;
    try {
      await hrApi.updateLeaveBalance(editingBalance.id, {
        allocatedDays: Number(balAlloc) || 0,
        carriedForwardDays: Number(balCarry) || 0,
      });
      toast.success('Leave quota updated');
      setEditingBalance(null);
      void loadLeavesAndBalances();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to update leave quota');
    }
  };

  // --- Advance Handlers ---

  const handleCreateAdvance = async () => {
    if (!advEmpId) {
      toast.error('Select an employee');
      return;
    }
    try {
      await hrApi.createAdvance({
        employeeId: Number(advEmpId),
        principalAmount: Number(advPrincipal) || 0,
        monthlyEmi: Number(advEmi) || 0,
        reason: advReason.trim() || undefined,
      });
      toast.success('Salary advance created — disburse to post GL & activate auto-EMI');
      setShowAdvModal(false);
      setAdvReason('');
      void loadAdvances();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create salary advance');
    }
  };

  const handleDisburseAdvance = async () => {
    if (!disbursingAdv) return;
    try {
      await hrApi.disburseAdvance(
        disbursingAdv.id,
        advPayAccountId ? Number(advPayAccountId) : undefined,
      );
      toast.success(`Advance ${disbursingAdv.advanceNumber} disbursed & posted to GL 1160`);
      setDisbursingAdv(null);
      void loadAdvances();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to disburse advance');
    }
  };

  // --- Payroll Handlers ---

  const handleGeneratePayroll = async () => {
    try {
      const detail = await hrApi.generatePayroll({
        payYear: Number(genYear),
        payMonth: Number(genMonth),
        periodLabel: genLabel.trim() || undefined,
        includeFestivalBonus: genFestival,
      });
      toast.success(`Payroll ${detail.summary.runNumber} generated for ${detail.summary.employeeCount} staff`);
      setShowGenModal(false);
      setGenLabel('');
      setGenFestival(false);
      setSelectedRun(detail);
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate payroll');
    }
  };

  const handleRecalculatePayroll = async (id: number) => {
    try {
      const updated = await hrApi.recalculatePayroll(id);
      setSelectedRun(updated);
      toast.success('Draft payroll recalculated from latest attendance, leaves & advances');
      void loadPayroll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to recalculate payroll');
    }
  };

  const handleDeleteDraftPayroll = async (id: number) => {
    if (!window.confirm('Delete this DRAFT payroll run? You can regenerate it for the same month afterward.')) return;
    try {
      await hrApi.deleteDraftPayroll(id);
      toast.success('Draft payroll run deleted');
      setSelectedRun(null);
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to delete draft payroll');
    }
  };

  const handleApplyFestivalBonus = async (id: number) => {
    try {
      const updated = await hrApi.applyFestivalBonus(id);
      setSelectedRun(updated);
      toast.success('Applied 1-month Dashain / Festival Allowance & recalculated marginal tax');
      void loadPayroll();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to apply festival allowance');
    }
  };

  const handleApprovePayroll = async (id: number) => {
    try {
      const updated = await hrApi.approvePayroll(id);
      setSelectedRun(updated);
      toast.success(`Approved & posted department-wise GL (Journal #${updated.summary.journalEntryId ?? '—'})`);
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to approve payroll');
    }
  };

  // --- Statutory CSV Exports (Nepal Bank Bulk, SSF Portal, IRD e-TDS) ---

  const handleExportBankAdvice = () => {
    if (!selectedRun) return;
    exportCsv(
      selectedRun.items.map((i) => ({ ...i })),
      [
        { key: 'employeeCode', header: 'Employee Code' },
        { key: 'employeeName', header: 'Beneficiary Name' },
        { key: 'bankName', header: 'Bank Name' },
        { key: 'bankAccountNumber', header: 'Account Number' },
        { key: 'grossSalary', header: 'Gross Salary' },
        { key: 'ssfEmployee', header: 'SSF Emp (11%)' },
        { key: 'pfEmployee', header: 'PF Emp (10%)' },
        { key: 'citDeduction', header: 'CIT' },
        { key: 'tdsTax', header: 'TDS/SST' },
        { key: 'advanceRecovery', header: 'Advance EMI' },
        { key: 'netSalary', header: 'Net Payable (NPR)' },
      ],
      `bank-salary-advice-${selectedRun.summary.runNumber}.csv`,
    );
  };

  const handleExportSsfCsv = () => {
    if (!selectedRun) return;
    const ssfRows = selectedRun.items
      .filter((i) => i.ssfEmployee > 0 || i.ssfEmployer > 0)
      .map((i) => ({
        ssfNumber: i.ssfNumber ?? '',
        panNumber: i.panNumber ?? '',
        employeeCode: i.employeeCode,
        employeeName: i.employeeName,
        period: selectedRun.summary.periodLabel,
        basicSalary: i.basicSalary,
        ssfEmployee: i.ssfEmployee,
        ssfEmployer: i.ssfEmployer,
        totalSsf: Number((i.ssfEmployee + i.ssfEmployer).toFixed(2)),
      }));
    if (ssfRows.length === 0) {
      toast.error('No SSF-enrolled staff in this payroll run');
      return;
    }
    exportCsv(
      ssfRows,
      [
        { key: 'ssfNumber', header: 'SSF SSID' },
        { key: 'panNumber', header: 'PAN' },
        { key: 'employeeCode', header: 'Staff Code' },
        { key: 'employeeName', header: 'Contributor Name' },
        { key: 'period', header: 'Period' },
        { key: 'basicSalary', header: 'Basic Salary' },
        { key: 'ssfEmployee', header: 'Employee 11%' },
        { key: 'ssfEmployer', header: 'Employer 20%' },
        { key: 'totalSsf', header: 'Total 31% (NPR)' },
      ],
      `ssf-nepal-upload-${selectedRun.summary.runNumber}.csv`,
    );
  };

  const handleExportIrdTdsCsv = () => {
    if (!selectedRun) return;
    exportCsv(
      selectedRun.items.map((i) => ({
        panNumber: i.panNumber ?? '',
        employeeCode: i.employeeCode,
        employeeName: i.employeeName,
        period: selectedRun.summary.periodLabel,
        grossSalary: i.grossSalary,
        annualTaxableIncome: i.annualTaxableIncome,
        sstTax: i.sstTax,
        incomeTaxTds: i.incomeTaxTds,
        femaleTaxRebate: i.femaleTaxRebate,
        totalTds: i.tdsTax,
      })),
      [
        { key: 'panNumber', header: 'Employee PAN' },
        { key: 'employeeCode', header: 'Code' },
        { key: 'employeeName', header: 'Employee Name' },
        { key: 'period', header: 'Period' },
        { key: 'grossSalary', header: 'Monthly Gross' },
        { key: 'annualTaxableIncome', header: 'Est. Annual Taxable' },
        { key: 'sstTax', header: '1% SST (11111)' },
        { key: 'incomeTaxTds', header: 'Income Tax TDS (11112)' },
        { key: 'femaleTaxRebate', header: 'Female 10% Rebate' },
        { key: 'totalTds', header: 'Total Tax Withheld' },
      ],
      `ird-etds-annex-${selectedRun.summary.runNumber}.csv`,
    );
  };

  // --- Filtered directory ---

  const departmentCodes = useMemo(() => {
    const s = new Set<string>();
    for (const e of employees) {
      if (e.departmentCode) s.add(e.departmentCode);
    }
    return Array.from(s).sort();
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    return employees.filter((e) => {
      if (empDeptFilter && e.departmentCode !== empDeptFilter) return false;
      if (empStatusFilter && e.status !== empStatusFilter) return false;
      if (!q) return true;
      return (
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        (e.departmentName ?? '').toLowerCase().includes(q) ||
        (e.panNumber ?? '').toLowerCase().includes(q) ||
        (e.licenseNumber ?? '').toLowerCase().includes(q)
      );
    });
  }, [employees, empSearch, empDeptFilter, empStatusFilter]);

  if (loading && !overview) return <LoadingState label="Loading Enterprise HR & Payroll…" />;
  if (error) return <ErrorState message={error} onRetry={loadCore} />;

  const selectedRunTotalSsfPfCit = selectedRun
    ? selectedRun.summary.totalSsfEmployee +
      selectedRun.summary.totalSsfEmployer +
      selectedRun.summary.totalPfEmployee +
      selectedRun.summary.totalPfEmployer +
      selectedRun.summary.totalCit
    : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        title="HR & Nepal Payroll"
        description="Enterprise hospital HRIS, NMC/NHPC credential tracking, shift & biometric attendance, Labor Act leave quotas, staff advances, and IRD/SSF payroll"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {canWrite && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => {
                  setEditingEmp(null);
                  setShowEmpModal(true);
                }}
              >
                <UserPlus className="h-4 w-4" /> Onboard Staff
              </Button>
            )}
            {canPayroll && (
              <Button size="sm" onClick={() => setShowGenModal(true)}>
                <Plus className="h-4 w-4" /> Run Monthly Payroll
              </Button>
            )}
          </div>
        }
      />

      {/* KPI Strip */}
      {overview && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Active Staff</div>
              <div className="mt-1 text-2xl font-bold text-foreground tabular-nums">{overview.activeEmployees}</div>
              <div className="text-xs text-muted">Present today: {overview.presentToday}</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Pending Leaves</div>
              <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {overview.pendingLeaves}
              </div>
              <div className="text-xs text-muted">Awaiting manager review</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Credential & Contract Alerts</div>
              <div
                className={`mt-1 text-2xl font-bold tabular-nums ${
                  overview.complianceAlertCount > 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {overview.complianceAlertCount}
              </div>
              <div className="text-xs text-muted">NMC/NHPC/NNC & renewals</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Staff Advances Out</div>
              <div className="mt-1 text-2xl font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                {formatMoney(overview.outstandingAdvances)}
              </div>
              <div className="text-xs text-muted">Recoverable via payroll EMI</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Monthly Payroll Commit</div>
              <div className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {formatMoney(overview.monthlyPayrollCommitment)}
              </div>
              <div className="text-xs text-muted truncate">
                {overview.latestPayroll
                  ? `Latest: ${overview.latestPayroll.periodLabel} (${overview.latestPayroll.status})`
                  : 'No payroll run yet'}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { key: 'directory', label: 'Staff & Analytics', icon: Users },
            { key: 'roster', label: 'Roster, Holidays & Exit', icon: CalendarClock },
            { key: 'attendance', label: 'Attendance & Shifts', icon: CalendarCheck },
            { key: 'leaves', label: 'Leaves & Quotas', icon: Clock },
            { key: 'advances', label: 'Advances & Loans', icon: Wallet },
            { key: 'payroll', label: 'Payroll & Statutory', icon: Banknote },
            { key: 'portal', label: 'My HR Portal', icon: UserCheck },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          const active = tab === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => switchTab(item.key)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                active
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'text-muted hover:bg-surface-muted hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* ════════════════ TAB 1: DIRECTORY & CREDENTIALS ════════════════ */}
      {tab === 'directory' && (
        <div className="space-y-4">
          <HrAnalyticsPanel analytics={analytics} />
          {alerts.length > 0 && (
            <Card className="border-amber-500/40 bg-amber-500/5">
              <CardHeader
                title={`Compliance & Credential Alerts (${alerts.length})`}
                description="Expiring NMC/NHPC/NNC/NPC medical licenses, probation reviews, and contract renewals"
              />
              <CardBody className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3 pt-0">
                {alerts.map((a, idx) => (
                  <div
                    key={`${a.employeeId}-${a.alertType}-${idx}`}
                    className={`flex items-start gap-2.5 rounded-lg border p-2.5 text-xs ${
                      a.severity === 'CRITICAL'
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-amber-500/40 bg-amber-500/10'
                    }`}
                  >
                    <AlertTriangle
                      className={`h-4 w-4 shrink-0 mt-0.5 ${
                        a.severity === 'CRITICAL' ? 'text-rose-600' : 'text-amber-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="font-semibold text-foreground truncate">
                        {a.employeeName} <span className="font-mono text-muted">({a.employeeCode})</span>
                      </div>
                      <div className="text-foreground/80">{a.detail}</div>
                      <div className="text-[11px] text-muted">Due: {a.dueDate}</div>
                    </div>
                  </div>
                ))}
              </CardBody>
            </Card>
          )}

          <Card>
            <CardHeader
              title="Staff Directory"
              description="Employee profiles, GL cost centers, medical licenses, Nepal IRD tax exemptions & salary structure"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    placeholder="Search name, code, PAN, license…"
                    value={empSearch}
                    onChange={(e) => setEmpSearch(e.target.value)}
                    className="h-8 w-full text-xs sm:w-52"
                  />
                  <select
                    value={empDeptFilter}
                    onChange={(e) => setEmpDeptFilter(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                  >
                    <option value="">All Cost Centers</option>
                    {departmentCodes.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                  <select
                    value={empStatusFilter}
                    onChange={(e) => setEmpStatusFilter(e.target.value as '' | EmployeeStatus)}
                    className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                  >
                    <option value="">All Statuses</option>
                    <option value="ACTIVE">Active</option>
                    <option value="ON_LEAVE">On Leave</option>
                    <option value="RESIGNED">Resigned</option>
                    <option value="TERMINATED">Terminated</option>
                  </select>
                </div>
              }
            />
            <CardBody className="p-0">
              <div className="hidden lg:block">
                <table className="w-full table-fixed text-xs">
                  <thead className="bg-surface-muted/50 text-[10px] uppercase text-muted">
                    <tr>
                      <th className="w-[21%] px-3 py-2.5 text-left">Employee &amp; Code</th>
                      <th className="w-[20%] px-3 py-2.5 text-left">Role &amp; Cost Center</th>
                      <th className="w-[23%] px-3 py-2.5 text-left">License / Statutory</th>
                      <th className="w-[14%] px-3 py-2.5 text-right">Monthly Gross</th>
                      <th className="w-[9%] px-3 py-2.5 text-center">Status</th>
                      <th className="w-[13%] px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {filteredEmployees.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-8 text-center text-muted">
                          No matching employees found.
                        </td>
                      </tr>
                    ) : (
                      filteredEmployees.map((emp) => (
                        <tr key={emp.id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2.5">
                            <div className="font-semibold text-foreground truncate">
                              {emp.fullName}{' '}
                              {emp.gender === 'FEMALE' && emp.maritalStatus === 'SINGLE' && (
                                <span className="text-[9px] rounded bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300 px-1 py-0.5">
                                  10%
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-muted truncate">
                              <span className="font-mono font-semibold">{emp.employeeCode}</span> · {emp.phone || emp.email || '—'}
                            </div>
                          </td>
                          <td className="px-3 py-2.5">
                            <div className="font-medium truncate">{emp.designation}</div>
                            <div className="text-[11px] text-muted truncate">
                              <span className="font-mono font-semibold text-primary">{emp.departmentCode || 'HR'}</span>
                              {emp.departmentName ? ` · ${emp.departmentName}` : ''} · {emp.defaultShift}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-[11px]">
                            <div className="truncate">
                              {emp.employmentType === 'CONSULTANT'
                                ? `Consultant (${emp.consultantTdsRate}% TDS)`
                                : emp.ssfEnrolled
                                  ? `${emp.maritalStatus} · SSF 31%`
                                  : emp.pfEnrolled
                                    ? `${emp.maritalStatus} · EPF 20%`
                                    : `${emp.maritalStatus} · 1% SST`}
                              {emp.citMonthly > 0 ? ` · CIT ${formatMoney(emp.citMonthly)}` : ''}
                            </div>
                            <div className="text-muted truncate">
                              {emp.panNumber ? `PAN ${emp.panNumber}` : 'No PAN'}
                              {emp.licenseNumber ? ` · ${emp.licenseCouncil ?? 'Lic'} ${emp.licenseNumber}` : ''}
                            </div>
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-semibold tabular-nums">
                            {formatMoney(emp.basicSalary + emp.allowances)}
                            {emp.nightShiftAllowanceRate > 0 && (
                              <div className="text-[10px] font-normal text-muted">
                                +{formatMoney(emp.nightShiftAllowanceRate)}/ngt
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center">
                            <Badge tone={emp.status === 'ACTIVE' ? 'success' : emp.status === 'ON_LEAVE' ? 'warning' : 'neutral'}>
                              {emp.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-0.5">
                              <Button size="sm" variant="ghost" onClick={() => setLettersEmp(emp)} title="Official HR Letters & IRD Tax Certificate">
                                <FileText className="h-3.5 w-3.5" />
                              </Button>
                              <Button size="sm" variant="ghost" onClick={() => openRevisions(emp)} title="Salary Revision History">
                                <History className="h-3.5 w-3.5" />
                              </Button>
                              {canWrite && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setEditingEmp(emp);
                                    setShowEmpModal(true);
                                  }}
                                >
                                  Edit
                                </Button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
              <div className="divide-y divide-border lg:hidden">
                {filteredEmployees.map((emp) => (
                  <div key={emp.id} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-semibold text-sm truncate">{emp.fullName}</div>
                        <div className="text-xs text-muted truncate">
                          <span className="font-mono">{emp.employeeCode}</span> · {emp.designation}
                        </div>
                      </div>
                      <Badge tone={emp.status === 'ACTIVE' ? 'success' : 'warning'}>{emp.status}</Badge>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-muted">{emp.departmentName || emp.departmentCode || 'HR'} · {emp.ssfEnrolled ? 'SSF 31%' : 'Standard'}</span>
                      <span className="font-mono font-bold">{formatMoney(emp.basicSalary + emp.allowances)}</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <Button size="sm" variant="secondary" onClick={() => setLettersEmp(emp)}>
                        <FileText className="h-3.5 w-3.5" /> Letters / Tax Cert
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => openRevisions(emp)}>
                        <History className="h-3.5 w-3.5" /> History
                      </Button>
                      {canWrite && (
                        <Button size="sm" variant="ghost" onClick={() => { setEditingEmp(emp); setShowEmpModal(true); }}>
                          Edit
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* ════════════════ TAB: 24/7 DUTY ROSTER, NEPAL HOLIDAYS & F&F EXIT ════════════════ */}
      {tab === 'roster' && (
        <HrEnterprisePanel
          employees={employees}
          canManage={canWrite}
          canPayroll={canPayroll}
          onHrChanged={() => {
            void loadCore();
          }}
        />
      )}

      {/* ════════════════ TAB 2: ATTENDANCE, SHIFTS & BIOMETRIC ════════════════ */}
      {tab === 'attendance' && (
        <Card>
          <CardHeader
            title={attView === 'daily' ? 'Daily Shift & Attendance Register' : 'Monthly Attendance & Overtime Summary'}
            description={
              attView === 'daily'
                ? 'One-click bulk mark, shift assignment (Day/Morning/Evening/Night/On-Call), overtime hours, and biometric CSV import'
                : 'Aggregated monthly workdays, absences, leaves, night shifts, and OT hours feeding payroll'
            }
            action={
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-lg border border-border p-0.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setAttView('daily')}
                    className={`rounded-md px-2.5 py-1 font-medium ${attView === 'daily' ? 'bg-primary text-primary-foreground' : 'text-muted'}`}
                  >
                    Daily Register
                  </button>
                  <button
                    type="button"
                    onClick={() => setAttView('monthly')}
                    className={`rounded-md px-2.5 py-1 font-medium ${attView === 'monthly' ? 'bg-primary text-primary-foreground' : 'text-muted'}`}
                  >
                    Monthly Matrix
                  </button>
                </div>

                {attView === 'daily' ? (
                  <>
                    <Input
                      type="date"
                      value={attDate}
                      onChange={(e) => setAttDate(e.target.value)}
                      className="h-8 w-36 text-xs"
                    />
                    {canWrite && (
                      <>
                        <Button size="sm" variant="secondary" onClick={handleBulkMarkPresent}>
                          <CheckCheck className="h-3.5 w-3.5" /> Mark All Present
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => setShowBiometricModal(true)}>
                          <Upload className="h-3.5 w-3.5" /> Biometric CSV
                        </Button>
                      </>
                    )}
                  </>
                ) : (
                  <>
                    <Input
                      type="number"
                      value={attMonthYear}
                      onChange={(e) => setAttMonthYear(e.target.value)}
                      className="h-8 w-24 text-xs"
                    />
                    <select
                      value={attMonth}
                      onChange={(e) => setAttMonth(e.target.value)}
                      className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                    >
                      {Array.from({ length: 12 }, (_, idx) => (
                        <option key={idx + 1} value={String(idx + 1)}>
                          Month {String(idx + 1).padStart(2, '0')}
                        </option>
                      ))}
                    </select>
                  </>
                )}
              </div>
            }
          />
          <CardBody className="p-0">
            {attView === 'daily' ? (
              <table className="w-full table-fixed text-xs">
                <thead className="bg-surface-muted/50 text-[10px] uppercase text-muted">
                  <tr>
                    <th className="w-[26%] px-3 py-2 text-left">Employee</th>
                    <th className="w-[12%] px-2 py-2 text-center">Shift</th>
                    <th className="w-[24%] px-2 py-2 text-center">Status &amp; Timing</th>
                    <th className="w-[8%] px-2 py-2 text-right">OT</th>
                    <th className="w-[30%] px-3 py-2 text-right">Quick Mark / Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {employees
                    .filter((e) => e.status === 'ACTIVE' || e.status === 'ON_LEAVE')
                    .map((emp) => {
                      const rec = attByEmpId.get(emp.id);
                      return (
                        <tr key={emp.id} className="hover:bg-surface-muted/20">
                          <td className="px-4 py-2.5">
                            <div className="font-medium">{emp.fullName}</div>
                            <div className="text-xs text-muted">{emp.employeeCode} · {emp.designation}</div>
                          </td>
                          <td className="px-4 py-2.5 text-center text-xs">
                            <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-0.5 font-medium">
                              {(rec?.nightShift || (!rec && emp.defaultShift === 'NIGHT')) && <Moon className="h-3 w-3 text-indigo-500" />}
                              {rec?.shiftCode ?? emp.defaultShift}
                            </span>
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            {rec ? (
                              <div className="space-y-0.5">
                                <Badge
                                  tone={
                                    rec.status === 'PRESENT'
                                      ? 'success'
                                      : rec.status === 'ABSENT'
                                        ? 'danger'
                                        : 'warning'
                                  }
                                >
                                  {rec.status}
                                </Badge>
                                {(rec.checkInTime || rec.checkOutTime) && (
                                  <div className="text-[11px] font-mono text-muted">
                                    {rec.checkInTime ?? '--:--'} → {rec.checkOutTime ?? '--:--'}
                                  </div>
                                )}
                                {rec.source !== 'MANUAL' && (
                                  <div className="text-[10px] text-primary">{rec.source}</div>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted">Not marked</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums">
                            {rec && rec.overtimeHours > 0 ? `${rec.overtimeHours}h` : '—'}
                          </td>
                          <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                            {canWrite && (
                              <>
                                <Button size="sm" variant="secondary" onClick={() => handleMarkAtt(emp, 'PRESENT')}>
                                  Present
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleMarkAtt(emp, 'HALF_DAY')}>
                                  Half
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleMarkAtt(emp, 'ABSENT')}>
                                  Absent
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => openAttDetailModal(emp)} title="Edit Shift, Timing & OT">
                                  <Edit3 className="h-3.5 w-3.5" /> OT/Shift
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Employee</th>
                    <th className="px-3 py-2.5 text-right">Present</th>
                    <th className="px-3 py-2.5 text-right">Late</th>
                    <th className="px-3 py-2.5 text-right">Half</th>
                    <th className="px-3 py-2.5 text-right">Absent</th>
                    <th className="px-3 py-2.5 text-right">Leave</th>
                    <th className="px-3 py-2.5 text-right">Night Shifts</th>
                    <th className="px-4 py-2.5 text-right">Total OT (h)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {monthlySummary.map((r) => (
                    <tr key={r.employeeId} className="hover:bg-surface-muted/20">
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{r.employeeName}</div>
                        <div className="text-xs text-muted">{r.employeeCode} · {r.designation}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-emerald-600 font-semibold">{r.presentDays}</td>
                      <td className="px-3 py-2.5 text-right text-amber-600">{r.lateDays}</td>
                      <td className="px-3 py-2.5 text-right">{r.halfDays}</td>
                      <td className="px-3 py-2.5 text-right text-rose-600 font-semibold">{r.absentDays}</td>
                      <td className="px-3 py-2.5 text-right">{r.leaveDays}</td>
                      <td className="px-3 py-2.5 text-right text-indigo-600 font-semibold">{r.nightShifts}</td>
                      <td className="px-4 py-2.5 text-right font-mono font-semibold">{r.totalOvertimeHours}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </CardBody>
        </Card>
      )}

      {/* ════════════════ TAB 3: LEAVES & NEPAL QUOTAS ════════════════ */}
      {tab === 'leaves' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Annual Leave Entitlement & Balance Ledger"
              description="Nepal Labor Act 2074 quotas (18d Home, 12d Sick, 6d Casual, 98d Maternity, 15d Paternity, 13d Mourning)"
              action={
                <div className="flex flex-wrap items-center gap-2">
                  <Input
                    type="number"
                    value={leaveYear}
                    onChange={(e) => setLeaveYear(e.target.value)}
                    className="h-8 w-24 text-xs"
                  />
                  <select
                    value={leaveBalEmpFilter}
                    onChange={(e) => setLeaveBalEmpFilter(e.target.value)}
                    className="h-8 rounded-lg border border-border bg-surface px-2 text-xs text-foreground"
                  >
                    <option value="">All Active Staff</option>
                    {employees.map((e) => (
                      <option key={e.id} value={String(e.id)}>
                        {e.employeeCode} — {e.fullName}
                      </option>
                    ))}
                  </select>
                </div>
              }
            />
            <CardBody className="p-0 max-h-[540px] overflow-y-auto">
              <table className="w-full table-fixed text-xs">
                <thead className="sticky top-0 bg-surface-muted/80 backdrop-blur text-[10px] uppercase text-muted">
                  <tr>
                    <th className="w-[30%] px-3 py-2 text-left">Employee</th>
                    <th className="w-[14%] px-2 py-2 text-left">Type</th>
                    <th className="w-[11%] px-2 py-2 text-right">Alloc</th>
                    <th className="w-[11%] px-2 py-2 text-right">Carry</th>
                    <th className="w-[11%] px-2 py-2 text-right">Used</th>
                    <th className="w-[12%] px-2 py-2 text-right">Rem</th>
                    {canWrite && <th className="w-[11%] px-3 py-2 text-right">Adjust</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border tabular-nums">
                  {leaveBalances
                    .filter((b) => b.allocatedDays > 0 || b.carriedForwardDays > 0 || b.usedDays > 0)
                    .map((b) => (
                      <tr key={b.id} className="hover:bg-surface-muted/20">
                        <td className="px-3 py-2">
                          <span className="font-medium text-foreground">{b.employeeName}</span>{' '}
                          <span className="font-mono text-muted">({b.employeeCode})</span>
                        </td>
                        <td className="px-3 py-2 font-medium">{b.leaveType}</td>
                        <td className="px-3 py-2 text-right">{b.allocatedDays}</td>
                        <td className="px-3 py-2 text-right">{b.carriedForwardDays}</td>
                        <td className="px-3 py-2 text-right text-amber-600">{b.usedDays}</td>
                        <td className="px-3 py-2 text-right font-bold text-emerald-600">{b.remainingDays}</td>
                        {canWrite && (
                          <td className="px-3 py-2 text-right">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingBalance(b);
                                setBalAlloc(String(b.allocatedDays));
                                setBalCarry(String(b.carriedForwardDays));
                              }}
                            >
                              Edit
                            </Button>
                          </td>
                        )}
                      </tr>
                    ))}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Leave Requests"
              description="Approving auto-syncs attendance & LOP"
              action={
                canWrite && (
                  <Button size="sm" variant="secondary" onClick={() => setShowLeaveModal(true)}>
                    <Plus className="h-3.5 w-3.5" /> Request
                  </Button>
                )
              }
            />
            <CardBody className="space-y-2.5 max-h-[540px] overflow-y-auto">
              {leaves.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted">No leave requests yet.</div>
              ) : (
                leaves.map((lv) => (
                  <div key={lv.id} className="rounded-lg border border-border bg-surface-muted/30 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-foreground">{lv.employeeName}</span>
                      <Badge
                        tone={
                          lv.status === 'APPROVED'
                            ? 'success'
                            : lv.status === 'REJECTED' || lv.status === 'CANCELLED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {lv.status}
                      </Badge>
                    </div>
                    <div className="text-muted">
                      <strong className={lv.leaveType === 'UNPAID' ? 'text-rose-600' : 'text-foreground'}>
                        {lv.leaveType}
                      </strong>{' '}
                      · {lv.startDate} → {lv.endDate} ({lv.daysCount}d)
                    </div>
                    {lv.reason && <div className="text-foreground/80">{lv.reason}</div>}
                    {canWrite && lv.status === 'PENDING' && (
                      <div className="flex gap-1.5 pt-1">
                        <Button
                          size="sm"
                          onClick={async () => {
                            try {
                              await hrApi.reviewLeave(lv.id, 'APPROVED');
                              toast.success('Leave approved & synced to attendance');
                              void loadLeavesAndBalances();
                              void loadCore();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : 'Approval failed');
                            }
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await hrApi.reviewLeave(lv.id, 'REJECTED');
                              toast.success('Leave rejected');
                              void loadLeavesAndBalances();
                              void loadCore();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : 'Reject failed');
                            }
                          }}
                        >
                          Reject
                        </Button>
                      </div>
                    )}
                    {canWrite && lv.status === 'APPROVED' && (
                      <div className="pt-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            try {
                              await hrApi.cancelLeave(lv.id);
                              toast.success('Leave cancelled & balance restored');
                              void loadLeavesAndBalances();
                              void loadCore();
                            } catch (err) {
                              toast.error(err instanceof ApiError ? err.message : 'Cancel failed');
                            }
                          }}
                        >
                          Cancel & Restore Balance
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardBody>
          </Card>
        </div>
      )}

      {/* ════════════════ TAB 4: SALARY ADVANCES & STAFF LOANS ════════════════ */}
      {tab === 'advances' && (
        <Card>
          <CardHeader
            title="Staff Salary Advances & Loans"
            description="Disburse advances via Accounting GL (DR 1160 / CR Bank) with automatic monthly payroll EMI recovery"
            action={
              canPayroll && (
                <Button size="sm" onClick={() => setShowAdvModal(true)}>
                  <Plus className="h-4 w-4" /> Issue Advance / Loan
                </Button>
              )
            }
          />
          <CardBody className="p-0">
            <table className="w-full table-fixed text-xs">
              <thead className="bg-surface-muted/50 text-[10px] uppercase text-muted">
                <tr>
                  <th className="w-[12%] px-3 py-2.5 text-left">Adv #</th>
                  <th className="w-[16%] px-2 py-2.5 text-left">Employee</th>
                  <th className="w-[16%] px-2 py-2.5 text-left">Date / Reason</th>
                  <th className="w-[12%] px-2 py-2.5 text-right">Principal</th>
                  <th className="w-[11%] px-2 py-2.5 text-right">EMI</th>
                  <th className="w-[14%] px-2 py-2.5 text-right">Rec / Rem</th>
                  <th className="w-[9%] px-2 py-2.5 text-center">Status</th>
                  <th className="w-[10%] px-3 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border tabular-nums">
                {advances.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-muted">
                      No staff salary advances recorded yet.
                    </td>
                  </tr>
                ) : (
                  advances.map((a) => {
                    const pct = a.principalAmount > 0 ? Math.round((a.recoveredAmount / a.principalAmount) * 100) : 0;
                    return (
                      <tr key={a.id} className="hover:bg-surface-muted/20">
                        <td className="px-4 py-2.5 font-mono text-xs font-semibold">
                          {a.advanceNumber}
                          {a.journalEntryId && <div className="text-[10px] text-muted">JE #{a.journalEntryId}</div>}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-medium">{a.employeeName}</div>
                          <div className="text-xs text-muted">{a.employeeCode} · {a.designation}</div>
                        </td>
                        <td className="px-4 py-2.5 text-xs">
                          <div>{a.advanceDate}</div>
                          {a.reason && <div className="text-muted">{a.reason}</div>}
                        </td>
                        <td className="px-4 py-2.5 text-right font-semibold">{formatMoney(a.principalAmount)}</td>
                        <td className="px-4 py-2.5 text-right">{formatMoney(a.monthlyEmi)}/mo</td>
                        <td className="px-4 py-2.5 text-right">
                          <div className="text-xs">
                            <span className="text-emerald-600">{formatMoney(a.recoveredAmount)}</span> /{' '}
                            <span className="font-bold text-foreground">{formatMoney(a.remainingAmount)}</span>
                          </div>
                          <div className="mt-1 h-1.5 w-28 ml-auto rounded-full bg-surface-muted overflow-hidden">
                            <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-center">
                          <Badge
                            tone={
                              a.status === 'SETTLED'
                                ? 'success'
                                : a.status === 'DISBURSED' || a.status === 'RECOVERING'
                                  ? 'info'
                                  : a.status === 'CANCELLED'
                                    ? 'danger'
                                    : 'warning'
                            }
                          >
                            {a.status}
                          </Badge>
                        </td>
                        <td className="px-4 py-2.5 text-right whitespace-nowrap space-x-1">
                          {canPayroll && a.status === 'PENDING' && (
                            <>
                              <Button
                                size="sm"
                                onClick={() => {
                                  setDisbursingAdv(a);
                                  const def = cashBankAccounts.find((acc) => acc.code === '1020') ?? cashBankAccounts[0];
                                  setAdvPayAccountId(def ? String(def.id) : '');
                                }}
                              >
                                Disburse & Post GL
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={async () => {
                                  await hrApi.cancelAdvance(a.id);
                                  toast.success('Advance cancelled');
                                  void loadAdvances();
                                }}
                              >
                                Cancel
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* ════════════════ TAB 5: PAYROLL, FILINGS & REMITTANCES ════════════════ */}
      {tab === 'payroll' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Monthly Payroll Runs" description="Select a run to adjust, approve, disburse & remit" />
            <CardBody className="space-y-2">
              {runs.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted">No payroll runs generated yet.</div>
              ) : (
                runs.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={async () => setSelectedRun(await hrApi.getPayrollRun(r.id))}
                    className={`w-full rounded-lg border p-3 text-left transition-colors ${
                      selectedRun?.summary.id === r.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border bg-surface hover:bg-surface-muted/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm truncate">
                        {r.periodLabel}
                        {r.festivalRun && <span className="ml-1.5 text-[10px] rounded bg-amber-500/15 text-amber-700 px-1.5 py-0.5">Dashain</span>}
                      </span>
                      <Badge tone={r.status === 'PAID' ? 'success' : r.status === 'APPROVED' ? 'info' : 'warning'}>
                        {r.status}
                      </Badge>
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
                      <span>{r.employeeCount} staff</span>
                      <span className="font-semibold text-foreground">{formatMoney(r.totalNetPay)}</span>
                    </div>
                    {(r.status === 'APPROVED' || r.status === 'PAID') && (
                      <div className="mt-1.5 flex gap-1.5 text-[10px]">
                        <span className={r.ssfRemitted ? 'text-emerald-600 font-semibold' : 'text-amber-600'}>
                          {r.ssfRemitted ? 'SSF ✓' : 'SSF Pending'}
                        </span>
                        <span>·</span>
                        <span className={r.tdsRemitted ? 'text-emerald-600 font-semibold' : 'text-amber-600'}>
                          {r.tdsRemitted ? 'e-TDS ✓' : 'e-TDS Pending'}
                        </span>
                      </div>
                    )}
                  </button>
                ))
              )}
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            {selectedRun ? (
              <>
                <CardHeader
                  title={`${selectedRun.summary.periodLabel} (${selectedRun.summary.runNumber})`}
                  description={`Gross: ${formatMoney(selectedRun.summary.totalGross)} · SSF/PF/CIT: ${formatMoney(
                    selectedRunTotalSsfPfCit,
                  )} · TDS/SST: ${formatMoney(selectedRun.summary.totalTds)} · Advance EMI: ${formatMoney(
                    selectedRun.summary.totalAdvanceRecovery,
                  )} · Net: ${formatMoney(selectedRun.summary.totalNetPay)}`}
                  action={
                    <div className="flex flex-wrap items-center gap-1.5">
                      {canPayroll && selectedRun.summary.status === 'DRAFT' && (
                        <>
                          <Button size="sm" variant="secondary" onClick={() => handleApplyFestivalBonus(selectedRun.summary.id)}>
                            <Sparkles className="h-3.5 w-3.5" /> Dashain Bonus
                          </Button>
                          <Button size="sm" variant="secondary" onClick={() => handleRecalculatePayroll(selectedRun.summary.id)}>
                            <RefreshCw className="h-3.5 w-3.5" /> Recalc
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => handleDeleteDraftPayroll(selectedRun.summary.id)} title="Delete Draft Run">
                            <Trash2 className="h-3.5 w-3.5 text-rose-600" />
                          </Button>
                          <Button size="sm" onClick={() => handleApprovePayroll(selectedRun.summary.id)}>
                            <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Post GL
                          </Button>
                        </>
                      )}
                      {canPayroll && selectedRun.summary.status === 'APPROVED' && (
                        <Button size="sm" onClick={() => setRemitMode('PAY_NET')}>
                          <Banknote className="h-3.5 w-3.5" /> Disburse Salaries
                        </Button>
                      )}
                    </div>
                  }
                />

                {/* Statutory Exports + Remittance Compliance Strip */}
                <div className="border-y border-border bg-surface-muted/30 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button size="sm" variant="secondary" onClick={handleExportBankAdvice}>
                      <Download className="h-3.5 w-3.5" /> Bank CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportSsfCsv}>
                      <FileSpreadsheet className="h-3.5 w-3.5" /> SSF Portal CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleExportIrdTdsCsv}>
                      <FileSpreadsheet className="h-3.5 w-3.5" /> IRD e-TDS CSV
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => setBulkPrintMode(true)}>
                      <Printer className="h-3.5 w-3.5" /> Print All Slips
                    </Button>
                  </div>

                  {(selectedRun.summary.status === 'APPROVED' || selectedRun.summary.status === 'PAID') && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedRun.summary.ssfRemitted ? (
                        <Badge tone="success">
                          <ShieldCheck className="h-3 w-3 mr-1 inline" />
                          SSF Remitted ({selectedRun.summary.ssfVoucherRef})
                        </Badge>
                      ) : (
                        canPayroll &&
                        selectedRunTotalSsfPfCit > 0 && (
                          <Button size="sm" variant="secondary" onClick={() => setRemitMode('REMIT_SSF')}>
                            <Landmark className="h-3.5 w-3.5" /> Remit SSF/PF ({formatMoney(selectedRunTotalSsfPfCit)})
                          </Button>
                        )
                      )}

                      {selectedRun.summary.tdsRemitted ? (
                        <Badge tone="success">
                          <ShieldCheck className="h-3 w-3 mr-1 inline" />
                          e-TDS Paid ({selectedRun.summary.tdsVoucherRef})
                        </Badge>
                      ) : (
                        canPayroll &&
                        selectedRun.summary.totalTds > 0 && (
                          <Button size="sm" variant="secondary" onClick={() => setRemitMode('REMIT_TDS')}>
                            <Landmark className="h-3.5 w-3.5" /> Deposit e-TDS ({formatMoney(selectedRun.summary.totalTds)})
                          </Button>
                        )
                      )}
                    </div>
                  )}
                </div>

                <CardBody className="p-0">
                  <table className="w-full table-fixed text-xs">
                    <thead className="bg-surface-muted/50 text-[10px] uppercase text-muted">
                      <tr>
                        <th className="w-[26%] px-3 py-2 text-left">Employee</th>
                        <th className="w-[12%] px-2 py-2 text-right">Gross</th>
                        <th className="w-[12%] px-2 py-2 text-right">SSF/PF/CIT</th>
                        <th className="w-[12%] px-2 py-2 text-right">TDS / SST</th>
                        <th className="w-[11%] px-2 py-2 text-right">Adv / Ded</th>
                        <th className="w-[13%] px-2 py-2 text-right">Net Pay</th>
                        <th className="w-[14%] px-3 py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border tabular-nums">
                      {selectedRun.items.map((item) => {
                        const empRet = item.ssfEmployee + item.pfEmployee + item.citDeduction;
                        const advAndOther = item.advanceRecovery + item.otherDeductions;
                        return (
                          <tr key={item.id} className="hover:bg-surface-muted/30">
                            <td className="px-3 py-2">
                              <div className="font-semibold text-foreground">{item.employeeName}</div>
                              <div className="text-[11px] text-muted">
                                {item.employeeCode} · {item.departmentCode || 'HR'} · {item.presentDays}/{item.workingDays}d
                                {item.unpaidLeaveDays > 0 ? ` · ${item.unpaidLeaveDays}d LOP` : ''}
                                {item.festivalBonus > 0 ? ` · +Dashain` : ''}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">{formatMoney(item.grossSalary)}</td>
                            <td className="px-3 py-2 text-right">{formatMoney(empRet)}</td>
                            <td className="px-3 py-2 text-right">
                              {formatMoney(item.tdsTax)}
                              {item.femaleTaxRebate > 0 && (
                                <div className="text-[10px] text-fuchsia-600">-10% reb</div>
                              )}
                            </td>
                            <td className="px-3 py-2 text-right">{advAndOther > 0 ? formatMoney(advAndOther) : '—'}</td>
                            <td className="px-3 py-2 text-right font-bold text-foreground">{formatMoney(item.netSalary)}</td>
                            <td className="px-3 py-2 text-right whitespace-nowrap space-x-1">
                              {canPayroll && selectedRun.summary.status === 'DRAFT' && (
                                <Button size="sm" variant="ghost" onClick={() => setEditingPayItem(item)} title="Edit Bonus / Deductions / TDS">
                                  <Edit3 className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => {
                                  setPayslipItem(item);
                                  setPayslipRun(selectedRun.summary);
                                }}
                              >
                                <FileText className="h-3.5 w-3.5" /> Slip
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </CardBody>
              </>
            ) : (
              <CardBody className="py-12 text-center text-sm text-muted">
                Select or generate a monthly payroll run to inspect payslips, statutory exports & GL remittances.
              </CardBody>
            )}
          </Card>
        </div>
      )}

      {/* ════════════════ TAB 6: EMPLOYEE SELF-SERVICE (MY HR PORTAL) ════════════════ */}
      {tab === 'portal' && (
        <div className="space-y-4">
          {!portal ? (
            <LoadingState label="Loading your personal HR portal…" />
          ) : !portal.linked || !portal.employee ? (
            <Card>
              <CardBody className="py-10 text-center space-y-2">
                <UserCheck className="mx-auto h-8 w-8 text-muted" />
                <div className="text-sm font-semibold text-foreground">Your Login Is Not Linked To An Employee Profile Yet</div>
                <div className="text-xs text-muted max-w-md mx-auto">
                  Ask HR to open your profile in <strong>Staff & Credentials → Edit</strong> and select your username under{' '}
                  <strong>Link Login User (ESS)</strong> to unlock self-service payslips and leave requests.
                </div>
              </CardBody>
            </Card>
          ) : (
            <>
              <Card>
                <CardHeader
                  title={`${portal.employee.fullName} (${portal.employee.employeeCode})`}
                  description={`${portal.employee.designation} · ${portal.employee.departmentName || portal.employee.departmentCode || 'General'} · PAN: ${portal.employee.panNumber || '—'}`}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={clockBusy !== null}
                        onClick={async () => {
                          setClockBusy('IN');
                          try {
                            const res = await hrApi.selfClock('IN');
                            toast.success(`Clocked IN at ${res.checkInTime || 'now'}`);
                          } catch (err) {
                            toast.error(err instanceof ApiError ? err.message : 'Unable to clock in');
                          } finally {
                            setClockBusy(null);
                          }
                        }}
                      >
                        <LogIn className="h-3.5 w-3.5 text-emerald-600" /> {clockBusy === 'IN' ? 'Clocking…' : 'Clock In'}
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        disabled={clockBusy !== null}
                        onClick={async () => {
                          setClockBusy('OUT');
                          try {
                            const res = await hrApi.selfClock('OUT');
                            toast.success(
                              `Clocked OUT at ${res.checkOutTime || 'now'}${res.overtimeHours > 0 ? ` (${res.overtimeHours}h OT)` : ''}`,
                            );
                          } catch (err) {
                            toast.error(err instanceof ApiError ? err.message : 'Unable to clock out');
                          } finally {
                            setClockBusy(null);
                          }
                        }}
                      >
                        <LogOut className="h-3.5 w-3.5 text-amber-600" /> {clockBusy === 'OUT' ? 'Clocking…' : 'Clock Out'}
                      </Button>
                      <Button size="sm" variant="secondary" onClick={() => setLettersEmp(portal.employee)}>
                        <FileText className="h-3.5 w-3.5" /> Tax Cert
                      </Button>
                      <Button size="sm" onClick={() => setShowMyLeaveModal(true)}>
                        <Plus className="h-4 w-4" /> Apply For Leave
                      </Button>
                    </div>
                  }
                />
                <CardBody className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6 pt-0">
                  {portal.leaveBalances
                    .filter((b) => b.allocatedDays > 0 || b.usedDays > 0)
                    .map((b) => (
                      <div key={b.id} className="rounded-lg border border-border p-3 text-xs">
                        <div className="font-semibold text-muted">{b.leaveType}</div>
                        <div className="mt-1 text-lg font-bold text-emerald-600 tabular-nums">{b.remainingDays}d</div>
                        <div className="text-[11px] text-muted">Used {b.usedDays} / {b.allocatedDays + b.carriedForwardDays}d</div>
                      </div>
                    ))}
                </CardBody>
              </Card>

              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <Card>
                  <CardHeader title="My Released Payslips" description="Approved and paid monthly salary statements" />
                  <CardBody className="space-y-2">
                    {portal.payslips.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted">No released payslips yet.</div>
                    ) : (
                      portal.payslips.map((p) => (
                        <div key={p.item.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                          <div>
                            <div className="font-semibold text-foreground">{p.run.periodLabel}</div>
                            <div className="text-muted">Gross: {formatMoney(p.item.grossSalary)} · Tax: {formatMoney(p.item.tdsTax)}</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <span className="font-bold text-primary text-sm tabular-nums">{formatMoney(p.item.netSalary)}</span>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => {
                                setPayslipItem(p.item);
                                setPayslipRun(p.run);
                              }}
                            >
                              <Printer className="h-3.5 w-3.5" /> View / Print
                            </Button>
                          </div>
                        </div>
                      ))
                    )}
                  </CardBody>
                </Card>

                <Card>
                  <CardHeader title="My Leave History" />
                  <CardBody className="space-y-2">
                    {portal.leaves.length === 0 ? (
                      <div className="py-6 text-center text-xs text-muted">No leave requests submitted yet.</div>
                    ) : (
                      portal.leaves.map((lv) => (
                        <div key={lv.id} className="flex items-center justify-between rounded-lg border border-border p-3 text-xs">
                          <div>
                            <div className="font-semibold text-foreground">{lv.leaveType} ({lv.daysCount}d)</div>
                            <div className="text-muted">{lv.startDate} → {lv.endDate}</div>
                            {lv.reason && <div className="text-foreground/80">{lv.reason}</div>}
                          </div>
                          <Badge tone={lv.status === 'APPROVED' ? 'success' : lv.status === 'PENDING' ? 'warning' : 'danger'}>
                            {lv.status}
                          </Badge>
                        </div>
                      ))
                    )}
                  </CardBody>
                </Card>
              </div>
            </>
          )}
        </div>
      )}

      {/* ════════════════ MODALS & PRINT PORTALS ════════════════ */}

      <EmployeeModal
        open={showEmpModal}
        onClose={() => setShowEmpModal(false)}
        editing={editingEmp}
        onSaved={() => void loadCore()}
      />

      <PayslipModal
        item={payslipItem}
        run={payslipRun}
        onClose={() => {
          setPayslipItem(null);
          setPayslipRun(null);
        }}
      />

      {bulkPrintMode && selectedRun && (
        <BulkPayslipsPrint items={selectedRun.items} run={selectedRun.summary} />
      )}

      <EditPayrollItemModal
        runId={selectedRun?.summary.id ?? null}
        item={editingPayItem}
        onClose={() => setEditingPayItem(null)}
        onUpdated={(detail) => {
          setSelectedRun(detail);
          void loadPayroll();
        }}
      />

      <PayrollPaymentModal
        mode={remitMode}
        run={selectedRun}
        cashBankAccounts={cashBankAccounts}
        onClose={() => setRemitMode(null)}
        onCompleted={(detail) => {
          setSelectedRun(detail);
          void loadPayroll();
          void loadCore();
        }}
      />

      <BiometricImportModal
        open={showBiometricModal}
        onClose={() => setShowBiometricModal(false)}
        onImported={() => {
          void loadAttendance();
          void loadCore();
        }}
      />

      {/* Salary Revision History Modal */}
      <Modal
        open={Boolean(revisionEmp)}
        onClose={() => setRevisionEmp(null)}
        title={`Salary & Role Revision History — ${revisionEmp?.fullName ?? ''}`}
        size="lg"
        footer={<Button variant="ghost" onClick={() => setRevisionEmp(null)}>Close</Button>}
      >
        {revisions.length === 0 ? (
          <div className="py-6 text-center text-xs text-muted">No salary or designation revisions recorded yet.</div>
        ) : (
          <table className="w-full text-xs">
            <thead className="bg-surface-muted/50 uppercase text-muted">
              <tr>
                <th className="px-3 py-2 text-left">Date</th>
                <th className="px-3 py-2 text-left">Designation</th>
                <th className="px-3 py-2 text-right">Basic Change</th>
                <th className="px-3 py-2 text-right">Allowance Change</th>
                <th className="px-3 py-2 text-left">Reason / Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border tabular-nums">
              {revisions.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">{r.effectiveDate}</td>
                  <td className="px-3 py-2">{r.oldDesignation} → <strong>{r.newDesignation}</strong></td>
                  <td className="px-3 py-2 text-right">{formatMoney(r.oldBasic)} → <strong>{formatMoney(r.newBasic)}</strong></td>
                  <td className="px-3 py-2 text-right">{formatMoney(r.oldAllowances)} → <strong>{formatMoney(r.newAllowances)}</strong></td>
                  <td className="px-3 py-2">
                    <div>{r.reason || '—'}</div>
                    <div className="text-[10px] text-muted">by {r.createdBy}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Modal>

      {/* Attendance Shift / Timing / Overtime Detail Modal */}
      <Modal
        open={Boolean(attDetailEmp)}
        onClose={() => setAttDetailEmp(null)}
        title={`Shift, Timing & Overtime — ${attDetailEmp?.fullName ?? ''}`}
        description={`Attendance Date: ${attDate}`}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAttDetailEmp(null)}>Cancel</Button>
            <Button onClick={handleSaveAttDetail}>Save Attendance</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Select
              label="Status"
              value={attDetailStatus}
              onChange={(e) => setAttDetailStatus(e.target.value as AttendanceStatus)}
              options={[
                { value: 'PRESENT', label: 'Present' },
                { value: 'LATE', label: 'Late' },
                { value: 'HALF_DAY', label: 'Half Day' },
                { value: 'ON_LEAVE', label: 'On Leave' },
                { value: 'ABSENT', label: 'Absent' },
                { value: 'HOLIDAY', label: 'Holiday' },
              ]}
            />
            <Select
              label="Duty Shift"
              value={attDetailShift}
              onChange={(e) => setAttDetailShift(e.target.value as ShiftCode)}
              options={SHIFT_OPTIONS}
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Input label="Check-In" type="time" value={attDetailCheckIn} onChange={(e) => setAttDetailCheckIn(e.target.value)} />
            <Input label="Check-Out" type="time" value={attDetailCheckOut} onChange={(e) => setAttDetailCheckOut(e.target.value)} />
            <Input label="Overtime Hours" type="number" min="0" step="0.5" value={attDetailOt} onChange={(e) => setAttDetailOt(e.target.value)} />
          </div>
          <Input label="Remarks" value={attDetailRemarks} onChange={(e) => setAttDetailRemarks(e.target.value)} />
        </div>
      </Modal>

      {/* Edit Leave Balance Modal */}
      <Modal
        open={Boolean(editingBalance)}
        onClose={() => setEditingBalance(null)}
        title={`Adjust Leave Quota — ${editingBalance?.employeeName ?? ''}`}
        description={`${editingBalance?.leaveType ?? ''} (${editingBalance?.leaveYear ?? ''})`}
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditingBalance(null)}>Cancel</Button>
            <Button onClick={handleSaveBalance}>Save Quota</Button>
          </>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Input label="Annual Allocation (days)" type="number" min="0" step="0.5" value={balAlloc} onChange={(e) => setBalAlloc(e.target.value)} />
          <Input label="Carried Forward (days)" type="number" min="0" step="0.5" value={balCarry} onChange={(e) => setBalCarry(e.target.value)} />
        </div>
      </Modal>

      {/* Submit Leave Request Modal (HR Admin) */}
      <Modal
        open={showLeaveModal}
        onClose={() => setShowLeaveModal(false)}
        title="Submit Leave Request"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowLeaveModal(false)}>Cancel</Button>
            <Button onClick={handleCreateLeave}>Submit Request</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Employee *</label>
            <Combobox
              value={leaveEmpId}
              onChange={setLeaveEmpId}
              placeholder="Search employee…"
              options={employees.map((e) => ({
                value: String(e.id),
                label: e.fullName,
                badge: e.employeeCode,
                description: e.designation,
              }))}
            />
          </div>
          <Select
            label="Leave Type"
            value={leaveType}
            onChange={(e) => setLeaveType(e.target.value as LeaveType)}
            options={LEAVE_TYPE_OPTIONS}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
            <Input label="End Date" type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
          </div>
          <Input label="Reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
        </div>
      </Modal>

      {/* Self-Service Leave Request Modal */}
      <Modal
        open={showMyLeaveModal}
        onClose={() => setShowMyLeaveModal(false)}
        title="Apply For Personal Leave"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowMyLeaveModal(false)}>Cancel</Button>
            <Button
              onClick={async () => {
                try {
                  await hrApi.createMyLeave({
                    leaveType: myLeaveType,
                    startDate: myLeaveStart,
                    endDate: myLeaveEnd,
                    reason: myLeaveReason.trim() || undefined,
                  });
                  toast.success('Leave application submitted to HR');
                  setShowMyLeaveModal(false);
                  setMyLeaveReason('');
                  void loadPortal();
                } catch (err) {
                  toast.error(err instanceof ApiError ? err.message : 'Failed to submit leave');
                }
              }}
            >
              Submit Application
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <Select
            label="Leave Type"
            value={myLeaveType}
            onChange={(e) => setMyLeaveType(e.target.value as LeaveType)}
            options={LEAVE_TYPE_OPTIONS}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" value={myLeaveStart} onChange={(e) => setMyLeaveStart(e.target.value)} />
            <Input label="End Date" type="date" value={myLeaveEnd} onChange={(e) => setMyLeaveEnd(e.target.value)} />
          </div>
          <Input label="Reason" value={myLeaveReason} onChange={(e) => setMyLeaveReason(e.target.value)} />
        </div>
      </Modal>

      {/* Create Salary Advance Modal */}
      <Modal
        open={showAdvModal}
        onClose={() => setShowAdvModal(false)}
        title="Issue Staff Salary Advance / Loan"
        description="Recovered automatically each month via payroll EMI deduction."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowAdvModal(false)}>Cancel</Button>
            <Button onClick={handleCreateAdvance}>Create Advance</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-foreground">Employee *</label>
            <Combobox
              value={advEmpId}
              onChange={setAdvEmpId}
              placeholder="Search employee…"
              options={employees
                .filter((e) => e.status === 'ACTIVE')
                .map((e) => ({
                  value: String(e.id),
                  label: e.fullName,
                  badge: e.employeeCode,
                  description: e.designation,
                }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Advance Amount (NPR) *" type="number" min="1" value={advPrincipal} onChange={(e) => setAdvPrincipal(e.target.value)} />
            <Input label="Monthly EMI Deduction (NPR) *" type="number" min="1" value={advEmi} onChange={(e) => setAdvEmi(e.target.value)} />
          </div>
          <Input label="Reason / Purpose" placeholder="e.g. Medical emergency, Festival advance" value={advReason} onChange={(e) => setAdvReason(e.target.value)} />
        </div>
      </Modal>

      {/* Disburse Advance GL Modal */}
      <Modal
        open={Boolean(disbursingAdv)}
        onClose={() => setDisbursingAdv(null)}
        title={`Disburse Advance ${disbursingAdv?.advanceNumber ?? ''}`}
        description="Posts DR 1160 Employee Salary Advances / CR Selected Bank or Cash Account"
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDisbursingAdv(null)}>Cancel</Button>
            <Button onClick={handleDisburseAdvance}>Disburse & Post GL</Button>
          </>
        }
      >
        {disbursingAdv && (
          <div className="space-y-3">
            <div className="rounded-lg border border-primary/25 bg-primary/5 p-3 flex items-center justify-between">
              <span className="text-xs font-semibold text-muted">{disbursingAdv.employeeName}</span>
              <span className="text-lg font-black text-primary tabular-nums">{formatMoney(disbursingAdv.principalAmount)}</span>
            </div>
            <Select
              label="Pay From Bank / Cash Account"
              value={advPayAccountId}
              onChange={(e) => setAdvPayAccountId(e.target.value)}
              options={
                cashBankAccounts.length > 0
                  ? cashBankAccounts.map((a) => ({ value: String(a.id), label: `${a.code} — ${a.name}` }))
                  : [{ value: '', label: '1020 — Default Operating Bank Account' }]
              }
            />
          </div>
        )}
      </Modal>

      {/* Generate Monthly Payroll Modal */}
      <Modal
        open={showGenModal}
        onClose={() => setShowGenModal(false)}
        title="Generate Monthly Payroll Run"
        description="Calculates join/exit pro-ration, approved unpaid leaves, 208h Labor Act OT, night-shift allowances, staff advance EMIs, SSF/PF/CIT & Nepal IRD tax slabs (up to 39%)."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setShowGenModal(false)}>Cancel</Button>
            <Button onClick={handleGeneratePayroll}>Generate Payroll</Button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <Input label="Year *" type="number" value={genYear} onChange={(e) => setGenYear(e.target.value)} />
            <Select
              label="Month *"
              value={genMonth}
              onChange={(e) => setGenMonth(e.target.value)}
              options={[
                { value: '1', label: '01 - January' },
                { value: '2', label: '02 - February' },
                { value: '3', label: '03 - March' },
                { value: '4', label: '04 - April' },
                { value: '5', label: '05 - May' },
                { value: '6', label: '06 - June' },
                { value: '7', label: '07 - July' },
                { value: '8', label: '08 - August' },
                { value: '9', label: '09 - September' },
                { value: '10', label: '10 - October' },
                { value: '11', label: '11 - November' },
                { value: '12', label: '12 - December' },
              ]}
            />
          </div>
          <Input
            label="Period Label (optional)"
            placeholder="e.g. Mangsir 2083 / December 2026"
            value={genLabel}
            onChange={(e) => setGenLabel(e.target.value)}
          />
          <label className="inline-flex items-center gap-2 text-xs font-medium text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={genFestival}
              onChange={(e) => setGenFestival(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-primary"
            />
            Include Dashain / Festival Allowance (1 Month Basic for regular staff — taxed marginally without 12x shock)
          </label>
        </div>
      </Modal>

      {/* Official A4 HR Letters & Annual IRD Tax Certificate Modal */}
      <HrLettersModal employee={lettersEmp} onClose={() => setLettersEmp(null)} />
    </div>
  );
}
