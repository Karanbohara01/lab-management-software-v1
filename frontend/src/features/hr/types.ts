export type EmploymentType = 'FULL_TIME' | 'PART_TIME' | 'CONTRACT' | 'CONSULTANT';
export type EmployeeStatus = 'ACTIVE' | 'ON_LEAVE' | 'RESIGNED' | 'TERMINATED';
export type MaritalStatus = 'SINGLE' | 'MARRIED';
export type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'LATE' | 'ON_LEAVE' | 'HOLIDAY';
export type LeaveType = 'ANNUAL' | 'SICK' | 'CASUAL' | 'MATERNITY' | 'PATERNITY' | 'UNPAID';
export type LeaveStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED';
export type PayrollStatus = 'DRAFT' | 'APPROVED' | 'PAID' | 'CANCELLED';

export interface HrEmployee {
  id: number;
  employeeCode: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  departmentName: string | null;
  designation: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinDate: string;
  maritalStatus: MaritalStatus;
  panNumber: string | null;
  citizenshipNumber: string | null;
  ssfNumber: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  basicSalary: number;
  allowances: number;
  ssfEnrolled: boolean;
  userId: number | null;
  doctorId: number | null;
}

export interface EmployeeRequest {
  employeeCode?: string;
  fullName: string;
  email?: string;
  phone?: string;
  departmentName?: string;
  designation: string;
  employmentType: EmploymentType;
  status: EmployeeStatus;
  joinDate: string;
  maritalStatus: MaritalStatus;
  panNumber?: string;
  citizenshipNumber?: string;
  ssfNumber?: string;
  bankName?: string;
  bankAccountNumber?: string;
  basicSalary: number;
  allowances: number;
  ssfEnrolled: boolean;
}

export interface HrAttendance {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  attendanceDate: string;
  status: AttendanceStatus;
  checkInTime: string | null;
  checkOutTime: string | null;
  overtimeHours: number;
  remarks: string | null;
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

export interface PayrollItem {
  id: number;
  employeeId: number;
  employeeCode: string;
  employeeName: string;
  designation: string;
  departmentName: string | null;
  workingDays: number;
  presentDays: number;
  absentDays: number;
  leaveDays: number;
  overtimeHours: number;
  basicSalary: number;
  allowances: number;
  overtimePay: number;
  bonus: number;
  grossSalary: number;
  ssfEmployee: number;
  ssfEmployer: number;
  tdsTax: number;
  otherDeductions: number;
  netSalary: number;
  bankName: string | null;
  bankAccountNumber: string | null;
}

export interface PayrollRunSummary {
  id: number;
  runNumber: string;
  payYear: number;
  payMonth: number;
  periodLabel: string;
  status: PayrollStatus;
  employeeCount: number;
  totalGross: number;
  totalSsfEmployee: number;
  totalSsfEmployer: number;
  totalTds: number;
  totalDeductions: number;
  totalNetPay: number;
  journalEntryId: number | null;
  approvedBy: string | null;
  approvedAt: string | null;
  paidBy: string | null;
  paidAt: string | null;
}

export interface PayrollRunDetail {
  summary: PayrollRunSummary;
  items: PayrollItem[];
}

export interface HrOverview {
  activeEmployees: number;
  presentToday: number;
  pendingLeaves: number;
  monthlyPayrollCommitment: number;
  latestPayroll: PayrollRunSummary | null;
}
