import { httpClient } from '@/api/client';

export interface DashboardSummary {
  todayPatients: number;
  todayOrders: number;
  pendingCollection: number;
  samplesInLab: number;
  resultsPendingEntry: number;
  resultsPendingVerification: number;
  resultsPendingApproval: number;
  unresolvedCriticalResults: number;
  reportsToday: number;
  todayRevenue: number;
  outstandingBalance: number;
  failedIrdSubmissions: number;
  inventoryAlerts: number;
  todayAppointments: number;
}

export interface HospitalOverview {
  ipdActiveAdmissions: number;
  ipdOccupiedBeds: number;
  ipdTotalBeds: number;
  radiologyTotalOrders: number;
  radiologyPendingAcquisitions: number;
  radiologyPendingReports: number;
  radiologyCriticalReports: number;
  pharmacyTotalSales: number;
  pharmacyPendingPrescriptions: number;
  ipdTotalOutstanding: number;
  radiologyTotalOutstanding: number;
  pharmacyTotalOutstanding: number;
  labTotalOutstanding: number;
}

export const dashboardApi = {
  summary: () => httpClient.get<DashboardSummary>('/dashboard/summary').then((r) => r.data),
  hospitalOverview: () => httpClient.get<HospitalOverview>('/dashboard/hospital-overview').then((r) => r.data),
};
