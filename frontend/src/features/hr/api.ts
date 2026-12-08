import { httpClient } from '@/api/client';
import type {
  AttendanceStatus,
  EmployeeRequest,
  EmployeeStatus,
  HrAttendance,
  HrEmployee,
  HrLeaveRequest,
  HrOverview,
  LeaveStatus,
  LeaveType,
  PayrollRunDetail,
  PayrollRunSummary,
} from './types';

export const hrApi = {
  overview: () => httpClient.get<HrOverview>('/hr/overview').then((r) => r.data),

  listEmployees: (status?: EmployeeStatus) =>
    httpClient.get<HrEmployee[]>('/hr/employees', { params: { status } }).then((r) => r.data),
  createEmployee: (req: EmployeeRequest) =>
    httpClient.post<HrEmployee>('/hr/employees', req).then((r) => r.data),
  updateEmployee: (id: number, req: EmployeeRequest) =>
    httpClient.put<HrEmployee>(`/hr/employees/${id}`, req).then((r) => r.data),

  listAttendance: (date?: string) =>
    httpClient.get<HrAttendance[]>('/hr/attendance', { params: { date } }).then((r) => r.data),
  markAttendance: (req: {
    employeeId: number;
    attendanceDate: string;
    status: AttendanceStatus;
    checkInTime?: string;
    checkOutTime?: string;
    overtimeHours?: number;
    remarks?: string;
  }) => httpClient.post<HrAttendance>('/hr/attendance', req).then((r) => r.data),

  listLeaves: (status?: LeaveStatus) =>
    httpClient.get<HrLeaveRequest[]>('/hr/leaves', { params: { status } }).then((r) => r.data),
  createLeave: (req: {
    employeeId: number;
    leaveType: LeaveType;
    startDate: string;
    endDate: string;
    reason?: string;
  }) => httpClient.post<HrLeaveRequest>('/hr/leaves', req).then((r) => r.data),
  reviewLeave: (id: number, status: LeaveStatus, reviewNote?: string) =>
    httpClient.post<HrLeaveRequest>(`/hr/leaves/${id}/review`, { status, reviewNote }).then((r) => r.data),

  listPayrollRuns: () => httpClient.get<PayrollRunSummary[]>('/hr/payroll').then((r) => r.data),
  getPayrollRun: (id: number) => httpClient.get<PayrollRunDetail>(`/hr/payroll/${id}`).then((r) => r.data),
  generatePayroll: (req: { payYear: number; payMonth: number; periodLabel?: string; notes?: string }) =>
    httpClient.post<PayrollRunDetail>('/hr/payroll/generate', req).then((r) => r.data),
  approvePayroll: (id: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/approve`).then((r) => r.data),
  markPayrollPaid: (id: number, paymentAccountId?: number) =>
    httpClient.post<PayrollRunDetail>(`/hr/payroll/${id}/pay`, { paymentAccountId }).then((r) => r.data),
};
