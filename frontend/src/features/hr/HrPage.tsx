import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Banknote,
  CalendarCheck,
  CheckCircle2,
  Download,
  FileText,
  Plus,
  UserPlus,
  Users,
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
import { formatMoney } from '@/lib/money';
import { exportCsv } from '@/lib/exportData';
import { ApiError } from '@/types/api';
import { hrApi } from './api';
import { EmployeeModal } from './EmployeeModal';
import { PayslipModal } from './PayslipModal';
import type {
  AttendanceStatus,
  HrAttendance,
  HrEmployee,
  HrLeaveRequest,
  HrOverview,
  LeaveType,
  PayrollItem,
  PayrollRunDetail,
  PayrollRunSummary,
} from './types';

type TabKey = 'directory' | 'attendance' | 'payroll';

export function HrPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const { hasPermission } = useAuth();

  const canWrite = hasPermission(PERMISSIONS.HR_WRITE);
  const canPayroll = hasPermission(PERMISSIONS.HR_PAYROLL_MANAGE);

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
    const target = next === 'directory' ? '/app/hr' : `/app/hr/${next}`;
    if (location.pathname !== target) navigate(target);
  };

  const [overview, setOverview] = useState<HrOverview | null>(null);
  const [employees, setEmployees] = useState<HrEmployee[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Directory state
  const [empSearch, setEmpSearch] = useState('');
  const [showEmpModal, setShowEmpModal] = useState(false);
  const [editingEmp, setEditingEmp] = useState<HrEmployee | null>(null);

  // Attendance & Leaves state
  const [attDate, setAttDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [attendance, setAttendance] = useState<HrAttendance[]>([]);
  const [leaves, setLeaves] = useState<HrLeaveRequest[]>([]);
  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leaveEmpId, setLeaveEmpId] = useState('');
  const [leaveType, setLeaveType] = useState<LeaveType>('CASUAL');
  const [leaveStart, setLeaveStart] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveReason, setLeaveReason] = useState('');

  // Payroll state
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [selectedRun, setSelectedRun] = useState<PayrollRunDetail | null>(null);
  const [payslipItem, setPayslipItem] = useState<PayrollItem | null>(null);
  const [showGenModal, setShowGenModal] = useState(false);
  const [genYear, setGenYear] = useState(() => String(new Date().getFullYear()));
  const [genMonth, setGenMonth] = useState(() => String(new Date().getMonth() + 1));
  const [genLabel, setGenLabel] = useState('');

  const loadCore = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [ov, emps] = await Promise.all([hrApi.overview(), hrApi.listEmployees()]);
      setOverview(ov);
      setEmployees(emps);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load HR module');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  const loadAttendanceAndLeaves = useCallback(async () => {
    try {
      const [att, lv] = await Promise.all([hrApi.listAttendance(attDate), hrApi.listLeaves()]);
      setAttendance(att);
      setLeaves(lv);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load attendance & leaves');
    }
  }, [attDate, toast]);

  const loadPayroll = useCallback(async () => {
    try {
      const list = await hrApi.listPayrollRuns();
      setRuns(list);
      const first = list[0];
      if (!selectedRun && first) {
        setSelectedRun(await hrApi.getPayrollRun(first.id));
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load payroll runs');
    }
  }, [selectedRun, toast]);

  useEffect(() => {
    if (tab === 'attendance') void loadAttendanceAndLeaves();
    if (tab === 'payroll') void loadPayroll();
  }, [tab, loadAttendanceAndLeaves, loadPayroll]);

  const attByEmpId = useMemo(() => {
    const m = new Map<number, HrAttendance>();
    for (const a of attendance) m.set(a.employeeId, a);
    return m;
  }, [attendance]);

  const handleMarkAtt = async (empId: number, status: AttendanceStatus) => {
    try {
      await hrApi.markAttendance({
        employeeId: empId,
        attendanceDate: attDate,
        status,
        checkInTime: status === 'PRESENT' ? '09:00' : undefined,
      });
      toast.success('Attendance updated');
      void loadAttendanceAndLeaves();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to mark attendance');
    }
  };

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
      toast.success('Leave request submitted');
      setShowLeaveModal(false);
      setLeaveReason('');
      void loadAttendanceAndLeaves();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to create leave request');
    }
  };

  const handleGeneratePayroll = async () => {
    try {
      const detail = await hrApi.generatePayroll({
        payYear: Number(genYear),
        payMonth: Number(genMonth),
        periodLabel: genLabel.trim() || undefined,
      });
      toast.success(`Payroll ${detail.summary.runNumber} generated for ${detail.summary.employeeCount} staff`);
      setShowGenModal(false);
      setGenLabel('');
      setSelectedRun(detail);
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to generate payroll');
    }
  };

  const handleApprovePayroll = async (id: number) => {
    try {
      const updated = await hrApi.approvePayroll(id);
      setSelectedRun(updated);
      toast.success(`Approved & posted to General Ledger (Journal #${updated.summary.journalEntryId ?? '—'})`);
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to approve payroll');
    }
  };

  const handlePayPayroll = async (id: number) => {
    try {
      const updated = await hrApi.markPayrollPaid(id);
      setSelectedRun(updated);
      toast.success('Payroll disbursed & posted to Bank Account in Accounting');
      void loadPayroll();
      void loadCore();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to disburse payroll');
    }
  };

  const handleExportBankAdvice = () => {
    if (!selectedRun) return;
    exportCsv(
      selectedRun.items.map((i) => ({ ...i })),
      [
        { key: 'employeeCode', header: 'Code' },
        { key: 'employeeName', header: 'Employee Name' },
        { key: 'bankName', header: 'Bank' },
        { key: 'bankAccountNumber', header: 'Account Number' },
        { key: 'grossSalary', header: 'Gross' },
        { key: 'ssfEmployee', header: 'SSF Emp (11%)' },
        { key: 'tdsTax', header: 'TDS/SST' },
        { key: 'netSalary', header: 'Net Payable' },
      ],
      `bank-payout-${selectedRun.summary.runNumber}.csv`,
    );
  };

  const filteredEmployees = useMemo(() => {
    const q = empSearch.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.fullName.toLowerCase().includes(q) ||
        e.employeeCode.toLowerCase().includes(q) ||
        e.designation.toLowerCase().includes(q) ||
        (e.departmentName ?? '').toLowerCase().includes(q),
    );
  }, [employees, empSearch]);

  if (loading && !overview) return <LoadingState label="Loading HR & Payroll…" />;
  if (error) return <ErrorState message={error} onRetry={loadCore} />;

  return (
    <div className="space-y-5">
      <PageHeader
        title="HR & Payroll"
        description="Staff directory, attendance, leaves, and Nepal SSF / Income Tax payroll synced with Accounting"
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
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Active Staff</div>
              <div className="mt-1 text-2xl font-bold text-foreground tabular-nums">{overview.activeEmployees}</div>
              <div className="text-xs text-muted">Onboarded hospital employees</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Present Today</div>
              <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {overview.presentToday} / {overview.activeEmployees}
              </div>
              <div className="text-xs text-muted">Daily attendance marked</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Pending Leave Requests</div>
              <div className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums">
                {overview.pendingLeaves}
              </div>
              <div className="text-xs text-muted">Awaiting manager review</div>
            </CardBody>
          </Card>
          <Card>
            <CardBody className="p-4">
              <div className="text-xs font-semibold text-muted">Monthly Payroll Commitment</div>
              <div className="mt-1 text-2xl font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">
                {formatMoney(overview.monthlyPayrollCommitment)}
              </div>
              <div className="text-xs text-muted">
                {overview.latestPayroll
                  ? `Latest: ${overview.latestPayroll.periodLabel} (${overview.latestPayroll.status})`
                  : 'No payroll run yet'}
              </div>
            </CardBody>
          </Card>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-border pb-2">
        {(
          [
            { key: 'directory', label: 'Employee Directory', icon: Users },
            { key: 'attendance', label: 'Attendance & Leaves', icon: CalendarCheck },
            { key: 'payroll', label: 'Payroll & Payslips', icon: Banknote },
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

      {/* TAB 1: DIRECTORY */}
      {tab === 'directory' && (
        <Card>
          <CardHeader
            title="Staff Directory"
            description="Employee profiles, Nepal PAN/SSF enrollment, and salary structure"
            action={
              <Input
                placeholder="Search name, code, or role…"
                value={empSearch}
                onChange={(e) => setEmpSearch(e.target.value)}
                className="h-8 w-56 text-xs"
              />
            }
          />
          <CardBody className="p-0 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-2.5 text-left">Code</th>
                  <th className="px-4 py-2.5 text-left">Employee</th>
                  <th className="px-4 py-2.5 text-left">Department / Role</th>
                  <th className="px-4 py-2.5 text-left">Tax / SSF</th>
                  <th className="px-4 py-2.5 text-right">Monthly Gross</th>
                  <th className="px-4 py-2.5 text-center">Status</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredEmployees.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted">
                      No staff members onboarded yet. Click "Onboard Staff" to add your first employee.
                    </td>
                  </tr>
                ) : (
                  filteredEmployees.map((emp) => (
                    <tr key={emp.id} className="hover:bg-surface-muted/30">
                      <td className="px-4 py-2.5 font-mono text-xs font-semibold">{emp.employeeCode}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-foreground">{emp.fullName}</div>
                        <div className="text-xs text-muted">{emp.phone || emp.email || '—'}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium">{emp.designation}</div>
                        <div className="text-xs text-muted">{emp.departmentName || 'General'} · {emp.employmentType}</div>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        <div>{emp.maritalStatus} · {emp.ssfEnrolled ? 'SSF (11%+20%)' : 'Non-SSF (1% SST)'}</div>
                        {emp.panNumber && <div className="text-muted">PAN: {emp.panNumber}</div>}
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                        {formatMoney(emp.basicSalary + emp.allowances)}
                      </td>
                      <td className="px-4 py-2.5 text-center">
                        <Badge tone={emp.status === 'ACTIVE' ? 'success' : emp.status === 'ON_LEAVE' ? 'warning' : 'neutral'}>
                          {emp.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right">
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
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardBody>
        </Card>
      )}

      {/* TAB 2: ATTENDANCE & LEAVES */}
      {tab === 'attendance' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader
              title="Daily Attendance Register"
              description="One-click daily attendance marking (feeds directly into monthly payroll pro-ration)"
              action={
                <Input
                  type="date"
                  value={attDate}
                  onChange={(e) => setAttDate(e.target.value)}
                  className="h-8 w-40 text-xs"
                />
              }
            />
            <CardBody className="p-0 overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                  <tr>
                    <th className="px-4 py-2 text-left">Employee</th>
                    <th className="px-4 py-2 text-center">Current Status</th>
                    <th className="px-4 py-2 text-right">Mark Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {employees
                    .filter((e) => e.status === 'ACTIVE')
                    .map((emp) => {
                      const rec = attByEmpId.get(emp.id);
                      return (
                        <tr key={emp.id}>
                          <td className="px-4 py-2.5">
                            <div className="font-medium">{emp.fullName}</div>
                            <div className="text-xs text-muted">{emp.employeeCode} · {emp.designation}</div>
                          </td>
                          <td className="px-4 py-2.5 text-center">
                            {rec ? (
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
                            ) : (
                              <span className="text-xs text-muted">Not marked</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-right space-x-1">
                            {canWrite && (
                              <>
                                <Button size="sm" variant="secondary" onClick={() => handleMarkAtt(emp.id, 'PRESENT')}>
                                  Present
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleMarkAtt(emp.id, 'HALF_DAY')}>
                                  Half
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleMarkAtt(emp.id, 'ON_LEAVE')}>
                                  Leave
                                </Button>
                                <Button size="sm" variant="ghost" onClick={() => handleMarkAtt(emp.id, 'ABSENT')}>
                                  Absent
                                </Button>
                              </>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
              </table>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Leave Requests"
              action={
                canWrite && (
                  <Button size="sm" variant="secondary" onClick={() => setShowLeaveModal(true)}>
                    <Plus className="h-3.5 w-3.5" /> Request
                  </Button>
                )
              }
            />
            <CardBody className="space-y-2.5">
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
                            : lv.status === 'REJECTED'
                              ? 'danger'
                              : 'warning'
                        }
                      >
                        {lv.status}
                      </Badge>
                    </div>
                    <div className="text-muted">
                      {lv.leaveType} · {lv.startDate} → {lv.endDate} ({lv.daysCount}d)
                    </div>
                    {lv.reason && <div className="text-foreground/80">{lv.reason}</div>}
                    {canWrite && lv.status === 'PENDING' && (
                      <div className="flex gap-1.5 pt-1">
                        <Button
                          size="sm"
                          onClick={async () => {
                            await hrApi.reviewLeave(lv.id, 'APPROVED');
                            void loadAttendanceAndLeaves();
                            void loadCore();
                          }}
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            await hrApi.reviewLeave(lv.id, 'REJECTED');
                            void loadAttendanceAndLeaves();
                            void loadCore();
                          }}
                        >
                          Reject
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

      {/* TAB 3: PAYROLL & PAYSLIPS */}
      {tab === 'payroll' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader title="Monthly Payroll Runs" description="Select a run to inspect payslips" />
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
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-sm">{r.periodLabel}</span>
                      <Badge
                        tone={r.status === 'PAID' ? 'success' : r.status === 'APPROVED' ? 'info' : 'warning'}
                      >
                        {r.status}
                      </Badge>
                    </div>
                    <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
                      <span>{r.employeeCount} staff</span>
                      <span className="font-semibold text-foreground">{formatMoney(r.totalNetPay)}</span>
                    </div>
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
                  description={`Gross: ${formatMoney(selectedRun.summary.totalGross)} · SSF: ${formatMoney(
                    selectedRun.summary.totalSsfEmployee + selectedRun.summary.totalSsfEmployer,
                  )} · TDS: ${formatMoney(selectedRun.summary.totalTds)} · Net: ${formatMoney(
                    selectedRun.summary.totalNetPay,
                  )}`}
                  action={
                    <div className="flex flex-wrap items-center gap-2">
                      <Button size="sm" variant="secondary" onClick={handleExportBankAdvice}>
                        <Download className="h-3.5 w-3.5" /> Bank CSV
                      </Button>
                      {canPayroll && selectedRun.summary.status === 'DRAFT' && (
                        <Button size="sm" onClick={() => handleApprovePayroll(selectedRun.summary.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Approve & Post GL
                        </Button>
                      )}
                      {canPayroll && selectedRun.summary.status === 'APPROVED' && (
                        <Button size="sm" onClick={() => handlePayPayroll(selectedRun.summary.id)}>
                          <Banknote className="h-3.5 w-3.5" /> Mark Paid
                        </Button>
                      )}
                    </div>
                  }
                />
                <CardBody className="p-0 overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-surface-muted/50 text-xs uppercase text-muted">
                      <tr>
                        <th className="px-3 py-2 text-left">Employee</th>
                        <th className="px-3 py-2 text-right">Gross</th>
                        <th className="px-3 py-2 text-right">SSF (11%)</th>
                        <th className="px-3 py-2 text-right">TDS/SST</th>
                        <th className="px-3 py-2 text-right">Net Pay</th>
                        <th className="px-3 py-2 text-right">Payslip</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {selectedRun.items.map((item) => (
                        <tr key={item.id} className="hover:bg-surface-muted/30">
                          <td className="px-3 py-2">
                            <div className="font-medium">{item.employeeName}</div>
                            <div className="text-[11px] text-muted">
                              {item.employeeCode} · {item.presentDays}/{item.workingDays}d
                            </div>
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.grossSalary)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.ssfEmployee)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatMoney(item.tdsTax)}</td>
                          <td className="px-3 py-2 text-right font-bold tabular-nums">{formatMoney(item.netSalary)}</td>
                          <td className="px-3 py-2 text-right">
                            <Button size="sm" variant="ghost" onClick={() => setPayslipItem(item)}>
                              <FileText className="h-3.5 w-3.5" /> Slip
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </CardBody>
              </>
            ) : (
              <CardBody className="py-12 text-center text-sm text-muted">
                Select or generate a monthly payroll run to inspect employee payslips.
              </CardBody>
            )}
          </Card>
        </div>
      )}

      {/* Modals */}
      <EmployeeModal
        open={showEmpModal}
        onClose={() => setShowEmpModal(false)}
        editing={editingEmp}
        onSaved={() => void loadCore()}
      />

      <PayslipModal
        item={payslipItem}
        run={selectedRun?.summary ?? null}
        onClose={() => setPayslipItem(null)}
      />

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
            options={[
              { value: 'CASUAL', label: 'Casual Leave' },
              { value: 'SICK', label: 'Sick Leave' },
              { value: 'ANNUAL', label: 'Annual Home Leave' },
              { value: 'MATERNITY', label: 'Maternity Leave' },
              { value: 'PATERNITY', label: 'Paternity Leave' },
              { value: 'UNPAID', label: 'Unpaid Leave' },
            ]}
          />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Start Date" type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} />
            <Input label="End Date" type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} />
          </div>
          <Input label="Reason" value={leaveReason} onChange={(e) => setLeaveReason(e.target.value)} />
        </div>
      </Modal>

      <Modal
        open={showGenModal}
        onClose={() => setShowGenModal(false)}
        title="Generate Monthly Payroll Run"
        description="Calculates attendance pro-ration, SSF (11% + 20%), and Nepal progressive income tax / 1% SST."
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
            label="Period Label (Optional)"
            placeholder="e.g. Mangsir 2083 / Dec 2026"
            value={genLabel}
            onChange={(e) => setGenLabel(e.target.value)}
          />
        </div>
      </Modal>
    </div>
  );
}
