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
}

export const hmisApi = {
  monthlyReport: (from?: string, to?: string) =>
    httpClient
      .get<HmisMonthlyReport>('/hmis/monthly-report', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),
};
