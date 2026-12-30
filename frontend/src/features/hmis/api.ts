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

export interface Dhis2ElementMapping {
  dataElement: string;
  categoryOptionCombo: string;
}

export interface Dhis2Config {
  enabled: boolean;
  dhis2BaseUrl: string;
  authType: 'BASIC' | 'PAT';
  username: string;
  hasSecret: boolean;
  orgUnitUid: string;
  dataSetUid: string;
  defaultAttributeOptionCombo: string;
  elementMappings: Record<string, Dhis2ElementMapping>;
  lastTestedAt: string | null;
  lastTestStatus: string | null;
  lastTestMessage: string | null;
}

export interface Dhis2TestResponse {
  ok: boolean;
  httpStatus: number;
  message: string;
  dhis2Username: string | null;
  dhis2DisplayName: string | null;
  organisationUnits: { id: string; displayName: string }[];
}

export interface Dhis2PayloadPreview {
  dataSet: string;
  orgUnit: string;
  period: string;
  completeDate: string;
  mappedCount: number;
  unmappedCount: number;
  unmappedKeys: string[];
  payload: Record<string, unknown>;
}

export interface Dhis2SubmissionRow {
  id: number;
  periodCode: string;
  fromDate: string;
  toDate: string;
  dryRun: boolean;
  status: string;
  httpStatus: number | null;
  valuesSent: number;
  importedCount: number;
  updatedCount: number;
  ignoredCount: number;
  conflictCount: number;
  errorMessage: string | null;
  responseBodyJson: string | null;
  submittedBy: string | null;
  submittedAt: string;
}

export const hmisApi = {
  monthlyReport: (from?: string, to?: string) =>
    httpClient
      .get<HmisMonthlyReport>('/hmis/monthly-report', {
        params: { from: from || undefined, to: to || undefined },
      })
      .then((r) => r.data),

  getDhis2Config: () => httpClient.get<Dhis2Config>('/hmis/dhis2/config').then((r) => r.data),

  saveDhis2Config: (payload: {
    enabled: boolean;
    dhis2BaseUrl: string;
    authType: 'BASIC' | 'PAT';
    username: string;
    secret?: string;
    orgUnitUid: string;
    dataSetUid: string;
    defaultAttributeOptionCombo?: string;
    elementMappings: Record<string, Dhis2ElementMapping>;
  }) => httpClient.put<Dhis2Config>('/hmis/dhis2/config', payload).then((r) => r.data),

  testDhis2: () => httpClient.post<Dhis2TestResponse>('/hmis/dhis2/test').then((r) => r.data),

  fetchDhis2Metadata: (dataSetUid?: string) =>
    httpClient
      .get<Record<string, unknown>>('/hmis/dhis2/metadata', {
        params: dataSetUid ? { dataSetUid } : undefined,
      })
      .then((r) => r.data),

  previewDhis2Payload: (req: {
    periodCode: string;
    fromDate: string;
    toDate: string;
    dryRun: boolean;
    metricValues: Record<string, number>;
  }) => httpClient.post<Dhis2PayloadPreview>('/hmis/dhis2/preview-payload', req).then((r) => r.data),

  submitDhis2: (req: {
    periodCode: string;
    fromDate: string;
    toDate: string;
    dryRun: boolean;
    metricValues: Record<string, number>;
  }) => httpClient.post<Dhis2SubmissionRow>('/hmis/dhis2/submit', req).then((r) => r.data),

  listDhis2Submissions: () =>
    httpClient.get<Dhis2SubmissionRow[]>('/hmis/dhis2/submissions').then((r) => r.data),
};
