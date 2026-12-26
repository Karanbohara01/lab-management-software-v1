import { httpClient } from '@/api/client';
import type {
  AnnualTaxCertificate,
  AttendanceStatus,
  BiometricImportResult,
  BiometricPunchRow,
  DutyRosterEntry,
  EmployeeRequest,
  EmployeeSelfPortal,
  EmployeeStatus,
  ExitSettlement,
  ExitSettlementPreview,
  HrAnalytics,
  HrAttendance,
  HrComplianceAlert,
  HrEmployee,
  HrHoliday,
  HrLeaveRequest,
  HrOverview,
  LeaveBalance,
  LeaveStatus,
  LeaveType,
  MonthlyAttendanceSummaryRow,
  PayrollRunDetail,
  PayrollRunSummary,
  SalaryAdvance,
  SalaryRevision,
  ShiftCode,
} from './types';

export const hrApi = {
  overview: () => httpClient.get<HrOverview>('/hr/overview').then((r) => r.data),
  complianceAlerts: () => httpClient.get<HrComplianceAlert[]>('/hr/alerts').then((r) => r.data),

  // Employee Self-Service
  myPortal: () => httpClient.get<EmployeeSelfPortal>('/hr/my-portal').then((r) => r.data),
  createMyLeave: (req: {
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    daysCount?: number;
    reason?: string;
  }) => httpClient.post<HrLeaveRequest>('/hr/my-portal/leaves', req).then((r) => r.data),

  // Employees & Revisions
  listEmployees: (status?: EmployeeStatus) =>
    httpClient.get<HrEmployee[]>('/hr/employees', { params: { status } }).then((r) => r.data),
  createEmployee: (req: EmployeeRequest) =>
    httpClient.post<HrEmployee>('/hr/employees', req).then((r) => r.data),
  updateEmployee: (id: number, req: EmployeeRequest) =>
    httpClient.put<HrEmployee>(`/hr/employees/${id}`, req).then((r) => r.data),
  listSalaryRevisions: (employeeId: number) =>
    httpClient.get<SalaryRevision[]>(`/hr/employees/${employeeId}/revisions`).then((r) => r.data),

  // Attendance, Shifts & Biometric
  listAttendance: (date?: string) =>
    httpClient.get<HrAttendance[]>('/hr/attendance', { params: { date } }).then((r) => r.data),
  markAttendance: (req: {
    employeeId: number;
    attendanceDate: string;
    status: AttendanceStatus;
    shiftCode?: ShiftCode;
    nightShift?: boolean;
    checkInTime?: string;
    checkOutTime?: string;
    overtimeHours?: number;
    remarks?: string;
  }) => httpClient.post<HrAttendance>('/hr/attendance', req).then((r) => r.data),
  markBulkAttendance: (req: {
    attendanceDate: string;
    status: AttendanceStatus;
    shiftCode?: ShiftCode;
    checkInTime?: string;
    checkOutTime?: string;
    employeeIds?: number[];
    overwriteExisting: boolean;
  }) => httpClient.post<HrAttendance[]>('/hr/attendance/bulk', req).then((r) => r.data),
  importBiometric: (rows: BiometricPunchRow[]) =>
    httpClient.post<BiometricImportResult>('/hr/attendance/import-biometric', { rows }).then((r) => r.data),
  monthlyAttendance: (year: number, month: number) =>
    httpClient
      .get<MonthlyAttendanceSummaryRow[]>('/hr/attendance/monthly', { params: { year, month } })
      .then((r) => r.data),

  // Leave Balances & Requests
  listLeaveBalances: (year?: number, employeeId?: number) =>
    httpClient
      .get<LeaveBalance[]>('/hr/leave-balances', { params: { year, employeeId } })
      .then((r) => r.data),
  updateLeaveBalance: (id: number, req: { allocatedDays: number; carriedForwardDays: number }) =>
    httpClient.put<LeaveBalance>(`/hr/leave-balances/${id}`, req).then((r) => r.data),

  listLeaves: (status?: LeaveStatus) =>
    httpClient.get<HrLeaveRequest[]>('/hr/leaves', { params: { status } }).then((r) => r.data),
  createLeave: (req: {
    employeeId: number;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    daysCount?: number;
    reason?: string;
  }) => httpClient.post<HrLeaveRequest>('/hr/leaves', req).then((r) => r.data),
  reviewLeave: (id: number, status: LeaveStatus, reviewNote?: string) =>
    httpClient.post<HrLeaveRequest>(`/hr/leaves/${id}/review`, { status, reviewNote }).then((r) => r.data),
  cancelLeave: (id: number) =>
    httpClient.post<HrLeaveRequest>(`/hr/leaves/${id}/cancel`).then((r) => r.data),

  // Salary Advances & Loans
  listAdvances: () => httpClient.get<SalaryAdvance[]>('/hr/advances').then((r) => r.data),
  createAdvance: (req: {
    employeeId: number;
    advanceDate?: string;
    principalAmount: number;
    monthlyEmi: number;
    reason?: string;
  }) => httpClient.post<SalaryAdvance>('/hr/advances', req).then((r) => r.data),
  disburseAdvance: (id: number, paymentAccountId?: number) =>
    httpClient.post<SalaryAdvance>(`/hr/advances/${id}/disburse`, { paymentAccountId }).then((r) => r.data),
  cancelAdvance: (id: number) =>
    httpClient.post<SalaryAdvance>(`/hr/advances/${id}/cancel`).then((r) => r.data),

  // Payroll Runs, Edits & Statutory Remittances
  listPayrollRuns: () => httpClient.get<PayrollRunSummary[]>('/hr/payroll').then((r) => r.data),
  getPayrollRun: (id: number) => httpClient.get<PayrollRunDetail>(`/hr/payroll/${id}`).then((r) => r.data),
  generatePayroll: (req: {
    payYear: number;
    payMonth: number;
    periodLabel?: string;
    includeFestivalBonus?: boolean;
    notes?: string;
  }) => httpClient.post<PayrollRunDetail>('/hr/payroll/generate', req).then((r) => r.data),
  recalculatePayroll: (id: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/recalculate`).then((r) => r.data),
  deleteDraftPayroll: (id: number) =>
    httpClient.delete(`/hr/payroll/${id}`).then(() => undefined),
  applyFestivalBonus: (id: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/apply-festival-bonus`).then((r) => r.data),
  updatePayrollItem: (
    runId: number,
    itemId: number,
    req: {
      overtimeHours?: number;
      nightShiftAllowance?: number;
      bonus?: number;
      festivalBonus?: number;
      advanceRecovery?: number;
      otherDeductions?: number;
      manualTdsTax?: number;
      clearManualTds?: boolean;
      adjustmentRemarks?: string;
    },
  ) => httpClient.put<PayrollRunDetail>(`/hr/payroll/${runId}/items/${itemId}`, req).then((r) => r.data),
  approvePayroll: (id: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/approve`).then((r) => r.data),
  markPayrollPaid: (id: number, paymentAccountId?: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/pay`, { paymentAccountId }).then((r) => r.data),
  remitSsf: (id: number, req: { paymentAccountId?: number; voucherRef: string }) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/remit-ssf`, req).then((r) => r.data),
  remitTds: (id: number, req: { paymentAccountId?: number; voucherRef: string }) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/remit-tds`, req).then((r) => r.data),

  // Enterprise HR: Self Clock-In/Out, Analytics & Annual IRD Tax Certificate
  selfClock: (action: 'IN' | 'OUT', remarks?: string) =>
    httpClient.post<HrAttendance>('/hr/my-portal/clock', { action, remarks }).then((r) => r.data),
  analytics: () => httpClient.get<HrAnalytics>('/hr/analytics').then((r) => r.data),
  annualTaxCertificate: (employeeId: number, year?: number) =>
    httpClient
      .get<AnnualTaxCertificate>(`/hr/employees/${employeeId}/tax-certificate`, { params: year ? { year } : undefined })
      .then((r) => r.data),

  // 24/7 Duty Roster Planner
  listRoster: (fromDate?: string, toDate?: string) =>
    httpClient
      .get<DutyRosterEntry[]>('/hr/roster', { params: { fromDate, toDate } })
      .then((r) => r.data),
  assignRosterBatch: (
    entries: {
      employeeId: number;
      rosterDate: string;
      shiftCode: string;
      wardOrStation?: string;
      notes?: string;
    }[],
  ) => httpClient.post<DutyRosterEntry[]>('/hr/roster/assign', { entries }).then((r) => r.data),
  copyPreviousWeekRoster: (targetWeekStart: string) =>
    httpClient
      .post<DutyRosterEntry[]>('/hr/roster/copy-previous-week', null, { params: { targetWeekStart } })
      .then((r) => r.data),
  syncRosterToAttendance: (date: string) =>
    httpClient
      .post<{ date: string; syncedCount: number; skippedExisting: number }>('/hr/roster/sync-attendance', null, {
        params: { date },
      })
      .then((r) => r.data),

  // Nepal Public & Clinic Holidays
  listHolidays: (year?: number) =>
    httpClient.get<HrHoliday[]>('/hr/holidays', { params: year ? { year } : undefined }).then((r) => r.data),
  saveHoliday: (req: {
    holidayDate: string;
    name: string;
    holidayType?: string;
    paidHoliday?: boolean;
    notes?: string;
  }) => httpClient.post<HrHoliday>('/hr/holidays', req).then((r) => r.data),
  seedNepalHolidays: (year?: number) =>
    httpClient
      .post<HrHoliday[]>('/hr/holidays/seed-nepal', null, { params: year ? { year } : undefined })
      .then((r) => r.data),
  deleteHoliday: (id: number) => httpClient.delete(`/hr/holidays/${id}`).then(() => undefined),

  // Full & Final (F&F) Exit Settlements
  listExitSettlements: () =>
    httpClient.get<ExitSettlement[]>('/hr/exit-settlements').then((r) => r.data),
  previewExitSettlement: (employeeId: number, exitDate?: string) =>
    httpClient
      .get<ExitSettlementPreview>('/hr/exit-settlements/preview', { params: { employeeId, exitDate } })
      .then((r) => r.data),
  createExitSettlement: (req: {
    employeeId: number;
    exitDate: string;
    exitType?: string;
    finalMonthSalary: number;
    unusedLeaveDays: number;
    leaveEncashmentAmount: number;
    gratuityAmount: number;
    otherDues?: number;
    advanceDeduction: number;
    tdsDeduction: number;
    otherDeductions?: number;
    paymentMethod?: string;
    settleImmediately?: boolean;
    notes?: string;
  }) => httpClient.post<ExitSettlement>('/hr/exit-settlements', req).then((r) => r.data),
  settleExitSettlement: (id: number, paymentMethod?: string) =>
    httpClient
      .post<ExitSettlement>(`/hr/exit-settlements/${id}/settle`, null, {
        params: paymentMethod ? { paymentMethod } : undefined,
      })
      .then((r) => r.data),
};
