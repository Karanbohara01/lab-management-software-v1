export type OrganizationStatus = 'TRIAL' | 'ACTIVE' | 'SUSPENDED' | 'CANCELLED';
export type SubscriptionStatus = 'TRIALING' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';

/**
 * Mirrors the backend `ModuleName` enum exactly. `CORE` is here because the backend enum has it,
 * but it is always on and is never offered as a toggle — see `OrganizationModules.catalogue`.
 */
export type ModuleName =
  | 'CORE'
  | 'PATHOLOGY'
  | 'PHARMACY'
  | 'RADIOLOGY'
  | 'OPD'
  | 'IPD'
  | 'DENTAL'
  | 'DERMATOLOGY'
  | 'PHYSIOTHERAPY'
  | 'IVF'
  | 'BILLING'
  | 'ACCOUNTING'
  | 'INVENTORY'
  | 'HR'
  | 'COMMISSION'
  | 'COMMUNICATION'
  | 'APPOINTMENTS';

/** Mirrors the backend `OrganizationType` enum exactly. */
export type OrganizationType = 'PATHOLOGY_LAB' | 'HOSPITAL' | 'POLYCLINIC' | 'CUSTOM';

export interface Plan {
  id: number;
  code: string;
  name: string;
  priceMonthly: number;
  maxUsers: number;
  maxBranches: number;
  description: string | null;
  active: boolean;
  displayOrder: number;
}

export interface Subscription {
  id: number;
  plan: Plan;
  status: SubscriptionStatus;
  startedAt: string;
  currentPeriodEnd: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  note: string | null;
}

export interface OrganizationListItem {
  id: number;
  slug: string;
  name: string;
  contactEmail: string | null;
  city: string | null;
  status: OrganizationStatus;
  organizationType: OrganizationType | null;
  planName: string | null;
  subscriptionStatus: SubscriptionStatus | null;
  createdAt: string;
  patientCount: number;
  userCount: number;
  ordersLast30Days: number;
  lastActivityAt: string | null;
  failedIrdCount: number;
  onlineAnalyzers: number;
  totalAnalyzers: number;
}

export interface OrganizationDetail {
  id: number;
  slug: string;
  name: string;
  contactName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  city: string | null;
  pan: string | null;
  status: OrganizationStatus;
  organizationType: OrganizationType;
  notes: string | null;
  createdAt: string;
  subscriptionHistory: Subscription[];
}

/**
 * One clinic's entitlement as the platform console reads/writes it: the `type` it was last
 * assigned, the optional modules currently `enabled`, and the `catalogue` of modules the console
 * may offer as toggles. Mirrors the backend `OrganizationModulesDto` exactly — `catalogue` is
 * `ModuleName.optional()` on the backend, so it never contains `CORE`.
 */
export interface OrganizationModules {
  type: OrganizationType;
  enabled: ModuleName[];
  catalogue: ModuleName[];
}

export interface SignupPoint {
  month: string;
  count: number;
}

export interface PlanDistributionPoint {
  planCode: string;
  planName: string;
  count: number;
}

export interface UpcomingRenewal {
  organizationId: number;
  organizationName: string;
  planName: string;
  status: SubscriptionStatus;
  currentPeriodEnd: string;
}

export interface RecentClinic {
  id: number;
  name: string;
  slug: string;
  status: OrganizationStatus;
  planName: string | null;
  createdAt: string;
}

export interface IntegrationAdoption {
  totalOrganizations: number;
  paymentConfigured: number;
  irdConfigured: number;
  smsConfigured: number;
}

export interface PlatformDashboard {
  signupsByMonth: SignupPoint[];
  planDistribution: PlanDistributionPoint[];
  upcomingRenewals: UpcomingRenewal[];
  recentClinics: RecentClinic[];
  integrationAdoption: IntegrationAdoption;
}

export interface PlatformSummary {
  totalOrganizations: number;
  trialOrganizations: number;
  activeOrganizations: number;
  suspendedOrganizations: number;
  activeSubscriptions: number;
  pastDueSubscriptions: number;
  monthlyRecurringRevenue: number;
}

export const ORG_STATUS_LABEL: Record<OrganizationStatus, string> = {
  TRIAL: 'Trial',
  ACTIVE: 'Active',
  SUSPENDED: 'Suspended',
  CANCELLED: 'Cancelled',
};

export const ORG_STATUS_TONE: Record<OrganizationStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  TRIAL: 'info',
  ACTIVE: 'success',
  SUSPENDED: 'warning',
  CANCELLED: 'danger',
};

export const SUBSCRIPTION_STATUS_LABEL: Record<SubscriptionStatus, string> = {
  TRIALING: 'Trialing',
  ACTIVE: 'Active',
  PAST_DUE: 'Past due',
  SUSPENDED: 'Suspended',
  CANCELLED: 'Cancelled',
};

export const SUBSCRIPTION_STATUS_TONE: Record<SubscriptionStatus, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  TRIALING: 'info',
  ACTIVE: 'success',
  PAST_DUE: 'warning',
  SUSPENDED: 'warning',
  CANCELLED: 'danger',
};

/** Human labels for the module catalogue, drawn from this app's own nav/route titles (see Sidebar's NAV_SECTIONS and appRoutes.ts) rather than invented. */
export const MODULE_LABEL: Record<ModuleName, string> = {
  CORE: 'Core',
  PATHOLOGY: 'Laboratory',
  PHARMACY: 'Pharmacy',
  RADIOLOGY: 'Radiology & Medical Imaging',
  OPD: 'Outpatient Department (OPD)',
  IPD: 'Inpatient Department (IPD)',
  DENTAL: 'Dental',
  DERMATOLOGY: 'Dermatology',
  PHYSIOTHERAPY: 'Physiotherapy & Rehab',
  IVF: 'IVF & Fertility',
  BILLING: 'Billing',
  ACCOUNTING: 'Accounting & General Ledger',
  INVENTORY: 'Inventory',
  HR: 'HR & Payroll',
  COMMISSION: 'Doctor commission',
  COMMUNICATION: 'Communication',
  APPOINTMENTS: 'Appointments',
};

export const ORGANIZATION_TYPE_LABEL: Record<OrganizationType, string> = {
  PATHOLOGY_LAB: 'Pathology lab',
  HOSPITAL: 'Hospital',
  POLYCLINIC: 'Polyclinic',
  CUSTOM: 'Custom',
};

/**
 * Mirrors `OrganizationType.presetModules()` exactly
 * (`backend/src/main/java/np/com/lims/platform/entity/OrganizationType.java`). This is only the
 * *initial* selection shown the instant a type is picked — not an enforced set. An operator can
 * tick or untick anything afterwards (see `ModulePicker`), and whatever is ticked at submit time
 * is sent to the server as-is (never omitted so the server re-derives it), so this copy of the
 * preset and the backend's own can never disagree with what actually gets saved.
 */
export const TYPE_MODULE_PRESET: Record<OrganizationType, ModuleName[]> = {
  PATHOLOGY_LAB: ['PATHOLOGY', 'BILLING', 'ACCOUNTING', 'INVENTORY', 'COMMISSION', 'COMMUNICATION', 'APPOINTMENTS', 'HR'],
  HOSPITAL: [
    'PATHOLOGY', 'PHARMACY', 'RADIOLOGY', 'OPD', 'IPD', 'DENTAL', 'DERMATOLOGY', 'PHYSIOTHERAPY', 'IVF',
    'BILLING', 'ACCOUNTING', 'INVENTORY', 'HR', 'COMMISSION', 'COMMUNICATION', 'APPOINTMENTS',
  ],
  POLYCLINIC: ['PATHOLOGY', 'OPD', 'PHARMACY', 'BILLING', 'ACCOUNTING', 'INVENTORY', 'APPOINTMENTS', 'COMMUNICATION'],
  // Deliberately empty — picking Custom switches every optional module off rather than keeping
  // whatever was ticked before. ModulePicker makes that explicit in its own copy too.
  CUSTOM: [],
};

// ===== System Health & Ops telemetry =====

export interface DiskTelemetry {
  path: string;
  totalGb: number;
  usedGb: number;
  freeGb: number;
  usedPercent: number;
  status: 'OK' | 'WARNING' | 'CRITICAL';
}

export interface RuntimeTelemetry {
  jvmHeapUsedMb: number;
  jvmHeapMaxMb: number;
  jvmHeapUsagePercent: number;
  availableProcessors: number;
  uptimeSeconds: number;
  javaVersion: string;
  activeProfiles: string[];
}

export interface TableSizeRow {
  tableName: string;
  rowCount: number;
  dataMb: number;
  indexMb: number;
  totalMb: number;
}

export interface DatabaseTelemetry {
  databaseVersion: string;
  totalDatabaseMb: number;
  activeConnections: number;
  hikariActive: number | null;
  hikariIdle: number | null;
  hikariMax: number | null;
  largestTables: TableSizeRow[];
}

export interface AnalyzerPulse {
  id: number;
  organizationId: number;
  organizationName: string;
  code: string;
  name: string;
  protocol: string;
  lastSeenAt: string | null;
  online: boolean;
}

export interface IrdPlatformHealth {
  submittedCount: number;
  pendingCount: number;
  failedCount: number;
  creditNoteNeededCount: number;
  creditNoteFailedCount: number;
}

export interface BackupRunSummary {
  id: number;
  startedAt: string;
  finishedAt: string | null;
  status: string;
  sizeBytes: number | null;
  triggeredBy: string | null;
  errorMessage: string | null;
}

export interface CrossTenantAuditItem {
  id: number;
  organizationId: number | null;
  organizationName: string;
  actor: string;
  module: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  summary: string | null;
  ipAddress: string | null;
  createdAt: string | null;
}

export interface SystemHealthResponse {
  capturedAt: string;
  runtime: RuntimeTelemetry;
  disks: DiskTelemetry[];
  database: DatabaseTelemetry;
  organizationsByType: Record<string, number>;
  analyzers: AnalyzerPulse[];
  irdHealth: IrdPlatformHealth;
  recentBackups: BackupRunSummary[];
  recentSecurityEvents: CrossTenantAuditItem[];
}

export interface RevenueByTypeRow {
  organizationType: OrganizationType;
  clinicCount: number;
  payingCount: number;
  mrr: number;
}

export interface OverdueAgingSummary {
  overdueInvoiceCount: number;
  totalOverdueAmount: number;
  bucket0To30: number;
  bucket31To60: number;
  bucket61Plus: number;
}

export interface RevenueIntelligenceResponse {
  mrr: number;
  arr: number;
  arpu: number;
  totalClinics: number;
  activePayingClinics: number;
  trialClinics: number;
  trialToPaidRatePercent: number;
  revenueByType: RevenueByTypeRow[];
  overdueAging: OverdueAgingSummary;
}

export interface OnboardingCheckItem {
  key: string;
  label: string;
  completed: boolean;
  detail: string;
}

export interface TenantUserRow {
  id: number;
  username: string;
  fullName: string;
  email: string | null;
  active: boolean;
  roles: string[];
}

export interface TenantHealthProfile {
  organizationId: number;
  organizationName: string;
  activeUsers: number;
  maxUsers: number | null;
  activeBranches: number;
  maxBranches: number | null;
  totalPatients: number;
  ordersLast30Days: number;
  totalInvoices: number;
  onboardingCompleted: number;
  onboardingTotal: number;
  onboardingChecklist: OnboardingCheckItem[];
  users: TenantUserRow[];
}

export interface SupportSessionResponse {
  accessToken: string;
  expiresInSeconds: number;
  organizationId: number;
  organizationName: string;
  actingAsUserId: number;
  actingAsUsername: string;
  impersonatedBy: string;
  readOnly: boolean;
}

export interface PlatformAnnouncement {
  id: number;
  title: string;
  message: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  targetType: OrganizationType | null;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  liveNow: boolean;
  createdBy: string;
  createdAt: string;
}
