export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'CONSULTANT';
export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
export type MaritalStatus = 'SINGLE' | 'MARRIED';
export type Gender = 'MALE' | 'FEMALE' | 'OTHER';
export type ShiftCode = 'MORNING' | 'DAY' | 'EVENING' | 'NIGHT' | 'ON_CALL';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LATE' | 'ON_LEAVE' | 'HOLIDAY';
export type AttendanceSource = 'MANUAL' | 'LEAVE_SYNC' | 'BIOMETRIC_CSV';
export type LeaveType = 'ANNUAL' | 'SICK' | 'CASUAL' | 'MATERNITY' | 'PATERNITY' | 'MOURNING' | 'UNPAID';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PayrollStatus = 'DRAFT' | 'APPROVED' | 'PAID' | 'CANCELLED';
export type AdvanceStatus = 'PENDING' | 'DISBURSED' | 'RECOVERING' | 'SETTLED' | 'CANCELLED';

export interface HrEmployee {
  id: number;
  employeeCode: string;
  fullName: string;
  gender: Gender;
  email: string | null;
  phone: string | null;
  departmentName: string | null;
  departmentCode: string | null;
  designation: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinDate: string;
  exitDate: string | null;
  probationEndDate: string | null;
  contractEndDate: string | null;
  maritalStatus: MaritalStatus;
  panNumber: string | null;
  citizenshipNumber: string | null;
  ssfNumber: string | null;
  licenseCouncil: string | null;
  licenseNumber: string | null;
  licenseExpiryDate: string | null;
  bankName: string | null;
  bankBranch: string | null;
  bankAccountNumber: string | null;
  basicSalary: number;
  allowances: number;
  ssfEnrolled: boolean;
  pfEnrolled: boolean;
  citMonthly: number;
  lifeInsuranceAnnual: number;
  medicalInsuranceAnnual: number;
  remoteAreaAllowance: number;
  disabledExemption: boolean;
  consultantTdsRate: number;
  nightShiftAllowanceRate: number;
  defaultShift: ShiftCode;
  userId: number | null;
  doctorId: number | null;
}

export interface EmployeeRequest {
  employeeCode?: string;
  fullName: string;
  gender: Gender;
  email?: string;
  phone?: string;
  departmentName?: string;
  departmentCode?: string;
  designation: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinDate: string;
  exitDate?: string;
  probationEndDate?: string;
  contractEndDate?: string;
  maritalStatus: MaritalStatus;
  panNumber?: string;
  citizenshipNumber?: string;
  ssfNumber?: string;
  licenseCouncil?: string;
  licenseNumber?: string;
  licenseExpiryDate?: string;
  bankName?: string;
  bankBranch?: string;
  bankAccountNumber?: string;
  basicSalary: number;
  allowances: number;
  ssfEnrolled: boolean;
  pfEnrolled: boolean;
  citMonthly: number;
  lifeInsuranceAnnual: number;
  medicalInsuranceAnnual: number;
  remoteAreaAllowance: number;
  disabledExemption: boolean;
  consultantTdsRate: number;
  nightShiftAllowanceRate: number;
  defaultShift: ShiftCode;
  userId?: number | null;
  doctorId?: number | null;
  revisionReason?: string;
}

export interface SalaryRevision {
  id: number;
  employeeId: number;
  effectiveDate: string;
  oldBasic: number;
  newBasic: number;
  oldAllowances: number;
  newAllowances: number;
  oldDesignation: string | null;
  newDesignation: string | null;
  reason: string | null;
  createdBy: string;
  createdAt: string;
}

export interface HrComplianceAlert {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  alertType: 'LICENSE_EXPIRED' | 'LICENSE_EXPIRING' | 'PROBATION_ENDING' | 'CONTRACT_EXPIRING';
  severity: 'CRITICAL' | 'WARNING';
  detail: string;
  dueDate: string;
  daysRemaining: number;
}

export interface HrAttendance {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  attendanceDate: string;
  status: AttendanceStatus;
  shiftCode: ShiftCode;
  nightShift: boolean;
  checkInTime: string | null;
  checkOutTime: string | null;
  overtimeHours: number;
  source: AttendanceSource;
  remarks: string | null;
}

export interface BiometricPunchRow {
  employeeCode: string;
  attendanceDate: string;
  checkInTime?: string;
  checkOutTime?: string;
  status?: AttendanceStatus;
  shiftCode?: ShiftCode;
  overtimeHours?: number;
  remarks?: string;
}

export interface BiometricImportResult {
  importedCount: number;
  skippedCount: number;
  errors: string[];
}

export interface MonthlyAttendanceSummaryRow {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  workingDays: number;
  presentDays: number;
  lateDays: number;
  halfDays: number;
  absentDays: number;
  leaveDays: number;
  holidayDays: number;
  nightShifts: number;
  totalOvertimeHours: number;
}

export interface LeaveBalance {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  leaveYear: number;
  leaveType: LeaveType;
  allocatedDays: number;
  carriedForwardDays: number;
  usedDays: number;
  remainingDays: number;
}

export interface HrLeaveRequest {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  departmentName: string | null;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string | null;
  status: LeaveStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
}

export interface SalaryAdvance {
  id: number;
  advanceNumber: string;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  advanceDate: string;
  principalAmount: number;
  monthlyEmi: number;
  recoveredAmount: number;
  remainingAmount: number;
  status: AdvanceStatus;
  reason: string | null;
  paymentAccountId: number | null;
  journalEntryId: number | null;
  disbursedBy: string | null;
  disbursedAt: string | null;
}

export interface PayrollItem {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  departmentCode: string | null;
  panNumber: string | null;
  ssfNumber: string | null;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  unpaidLeaveDays: number;
  overtimeHours: number;
  nightShiftsCount: number;
  basicSalary: number;
  allowances: number;
  overtimePay: number;
  nightShiftAllowance: number;
  bonus: number;
  festivalBonus: number;
  grossSalary: number;
  ssfEmployee: number;
  ssfEmployer: number;
  pfEmployee: number;
  pfEmployer: number;
  citDeduction: number;
  sstTax: number;
  incomeTaxTds: number;
  tdsTax: number;
  femaleTaxRebate: number;
  annualTaxableIncome: number;
  advanceRecovery: number;
  otherDeductions: number;
  manualTdsOverride: boolean;
  netSalary: number;
  bankName: string | null;
  bankAccountNumber: string | null;
  adjustmentRemarks: string | null;
}

export interface PayrollRunSummary {
  id: number;
  runNumber: string;
  payYear: number;
  payMonth: number;
  periodLabel: string;
  festivalRun: boolean;
  status: PayrollStatus;
  employeeCount: number;
  totalGross: number;
  totalBonus: number;
  totalSsfEmployee: number;
  totalSsfEmployer: number;
  totalPfEmployee: number;
  totalPfEmployer: number;
  totalCit: number;
  totalTds: number;
  totalAdvanceRecovery: number;
  totalDeductions: number;
  totalNetPay: number;
  journalEntryId: number | null;
  paymentAccountId: number | null;
  paymentJournalEntryId: number | null;
  approvedBy: string | null;
  approvedAt: string | null;
  paidBy: string | null;
  paidAt: string | null;
  ssfRemitted: boolean;
  ssfRemittedAt: string | null;
  ssfRemittedBy: string | null;
  ssfVoucherRef: string | null;
  ssfJournalEntryId: number | null;
  tdsRemitted: boolean;
  tdsRemittedAt: string | null;
  tdsRemittedBy: string | null;
  tdsVoucherRef: string | null;
  tdsJournalEntryId: number | null;
}

export interface PayrollRunDetail {
  summary: PayrollRunSummary;
  items: PayrollItem[];
}

export interface MyPayslipEntry {
  run: PayrollRunSummary;
  item: PayrollItem;
}

export interface EmployeeSelfPortal {
  linked: boolean;
  employee: HrEmployee | null;
  leaveBalances: LeaveBalance[];
  leaves: HrLeaveRequest[];
  payslips: MyPayslipEntry[];
}

export interface HrOverview {
  activeEmployees: number;
  presentToday: number;
  pendingLeaves: number;
  complianceAlertCount: number;
  outstandingAdvances: number;
  monthlyPayrollCommitment: number;
  latestPayroll: PayrollRunSummary | null;
}

export type RosterShiftCode = 'MORNING' | 'DAY' | 'EVENING' | 'NIGHT' | 'ON_CALL' | 'WEEK_OFF';

export interface DutyRosterEntry {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  rosterDate: string;
  shiftCode: RosterShiftCode | string;
  wardOrStation: string | null;
  notes: string | null;
}

export interface HrHoliday {
  id: number;
  holidayDate: string;
  name: string;
  holidayType: 'NATIONAL' | 'FESTIVAL' | 'CLINIC' | string;
  paidHoliday: boolean;
  notes: string | null;
}

export interface ExitSettlementPreview {
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  joinDate: string;
  exitDate: string;
  completedMonths: number;
  ssfEnrolled: boolean;
  finalMonthSalary: number;
  unusedLeaveDays: number;
  leaveEncashmentAmount: number;
  gratuityAmount: number;
  outstandingAdvance: number;
  suggestedTds: number;
  netPayable: number;
}

export interface ExitSettlement {
  id: number;
  settlementNumber: string;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  exitDate: string;
  exitType: string;
  finalMonthSalary: number;
  unusedLeaveDays: number;
  leaveEncashmentAmount: number;
  gratuityAmount: number;
  otherDues: number;
  advanceDeduction: number;
  tdsDeduction: number;
  otherDeductions: number;
  netPayable: number;
  paymentMethod: string | null;
  status: 'DRAFT' | 'SETTLED' | string;
  settledAt: string | null;
  settledBy: string | null;
  journalEntryId: number | null;
  notes: string | null;
}

export interface HrAnalytics {
  activeHeadcount: number;
  totalHeadcount: number;
  monthlyBasicTotal: number;
  monthlyAllowanceTotal: number;
  averageSalary: number;
  departmentBreakdown: {
    department: string;
    headcount: number;
    monthlyPayroll: number;
    percent: number;
  }[];
  payrollTrend: {
    periodLabel: string;
    headcount: number;
    grossSalary: number;
    netSalary: number;
    employerStatutory: number;
    totalCost: number;
  }[];
  employmentMix: {
    employmentType: string;
    count: number;
  }[];
}

export interface AnnualTaxCertificate {
  year: number;
  employee: HrEmployee;
  monthsPaid: number;
  totalBasic: number;
  totalAllowances: number;
  totalBonusAndOt: number;
  totalGross: number;
  totalSsfEmployee: number;
  totalSsfEmployer: number;
  totalPfEmployee: number;
  totalCit: number;
  totalSst: number;
  totalIncomeTax: number;
  totalTaxWithheld: number;
  totalNetPaid: number;
  monthlyBreakdown: {
    periodLabel: string;
    grossSalary: number;
    ssfOrPfEmployee: number;
    citDeduction: number;
    sstTax: number;
    incomeTaxTds: number;
    netSalary: number;
  }[];
}
