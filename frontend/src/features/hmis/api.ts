import { httpClient } from '@/api/client';

export interface HmisAgeGenderRow {
  ageGroup: string;
  newFemale: number;
  newMale: number;
  totalFemale: number;
  totalMale: number;
  emergencyFemale: number;
  emergencyMale: number;
}

export interface HmisDiagnosticServiceRow {
  code: string;
  name: string;
  unit: string;
  count: number;
}

export interface HmisImpoverishedCitizenRow {
  condition: string;
  female: number;
  male: number;
}

export interface HmisOrcFchvRow {
  category: string;
  planned: number;
  conducted: number;
  clientsServed: number;
}

export interface HmisReferralRow {
  gender: string;
  referralIn: number;
  referredOutOpd: number;
  referredOutIpd: number;
  referredOutEmergency: number;
}

export interface HmisIpdOutcomeSummary {
  currentlyAdmitted: number;
  dischargedRecovered: number;
  transferredReferred: number;
  lama: number;
  absconded: number;
  deathUnder48h: number;
  deathOver48h: number;
  bedOccupancyRatePct: number;
  averageLengthOfStayDays: number;
  mortalityRatePct: number;
}

export interface HmisLabDepartmentRow {
  departmentName: string;
  totalTests: number;
  femalePatients: number;
  malePatients: number;
  totalPatients: number;
}

export interface HmisMorbidityRow {
  diagnosis: string;
  female: number;
  male: number;
  total: number;
}

export interface HmisSpecialtyBreakdownRow {
  specialty: string;
  consultations: number;
  proceduresOrSessions: number;
  totalEncounters: number;
}

export interface HmisMonthlyReport {
  facilityName: string;
  facilityAddress: string;
  facilityType: string;
  panNumber: string;
  fiscalYear: string;
  fromDate: string;
  toDate: string;
  sanctionedBeds: number;
  operationalIpdBeds: number;
  emergencyBeds: number;
  totalPatientsAdmitted: number;
  totalInpatientDays: number;
  ageGenderRows: HmisAgeGenderRow[];
  diagnosticServices: HmisDiagnosticServiceRow[];
  impoverishedCitizenRows: HmisImpoverishedCitizenRow[];
  orcFchvRows: HmisOrcFchvRow[];
  referralRows: HmisReferralRow[];
  ipdOutcomes?: HmisIpdOutcomeSummary | null;
  labDepartments?: HmisLabDepartmentRow[];
  topMorbidity?: HmisMorbidityRow[];
  specialtyBreakdown?: HmisSpecialtyBreakdownRow[];
}

export const hmisApi = {
  monthlyReport: (from?: string, to?: string) =>
    httpClient
      .get<HmisMonthlyReport>('/hmis/monthly-report', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),
};
