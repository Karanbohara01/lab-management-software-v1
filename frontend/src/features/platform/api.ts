import { httpClient } from '@/api/client';
import type { PageResponse } from '@/types/api';
import type {
  CrossTenantAuditItem,
  ModuleName,
  OrganizationDetail,
  OrganizationListItem,
  OrganizationModules,
  OrganizationStatus,
  OrganizationType,
  Plan,
  PlatformAnnouncement,
  PlatformDashboard,
  PlatformSummary,
  RevenueIntelligenceResponse,
  Subscription,
  SubscriptionStatus,
  SupportSessionResponse,
  SystemHealthResponse,
  TenantHealthProfile,
} from './types';

export interface PlatformRole {
  id: number;
  name: string;
  description: string | null;
  permissions: string[];
}

/** One of the leadership profiles on the public "About us" section, as the platform admin edits it. */
export interface LeadershipProfile {
  id: number;
  name: string;
  title: string;
  description: string | null;
  photoDataUri: string | null;
  linkedinUrl: string | null;
  facebookUrl: string | null;
  instagramUrl: string | null;
  threadsUrl: string | null;
  displayOrder: number;
  /** Shown on the public site — i.e. it has been given a name. */
  published: boolean;
}

export type LeadershipUpdate = Pick<
  LeadershipProfile,
  'name' | 'title' | 'description' | 'photoDataUri' | 'linkedinUrl' | 'facebookUrl' | 'instagramUrl' | 'threadsUrl'
>;

export interface WebsiteTeamContact {
  id?: number;
  name: string;
  display: string;
  digits?: string;
  leader: string | null;
  badgeLabel: string | null;
  displayOrder?: number;
}

export interface WebsiteContactsConfig {
  whatsappDisplay: string;
  whatsappDigits?: string;
  phoneDisplay: string;
  phoneDigits?: string;
  supportEmail: string;
  officeHours: string | null;
  locationLabel: string | null;
  teamContacts: WebsiteTeamContact[];
}

export const platformApi = {
  leadership: () => httpClient.get<LeadershipProfile[]>('/platform/leadership').then((r) => r.data),
  createLeadership: (payload: LeadershipUpdate) =>
    httpClient.post<LeadershipProfile>('/platform/leadership', payload).then((r) => r.data),
  updateLeadership: (id: LeadershipProfile['id'], payload: LeadershipUpdate) =>
    httpClient.put<LeadershipProfile>(`/platform/leadership/${id}`, payload).then((r) => r.data),
  deleteLeadership: (id: LeadershipProfile['id']) => httpClient.delete(`/platform/leadership/${id}`).then(() => undefined),

  contacts: () => httpClient.get<WebsiteContactsConfig>('/platform/contacts').then((r) => r.data),
  updateContacts: (payload: WebsiteContactsConfig) =>
    httpClient.put<WebsiteContactsConfig>('/platform/contacts', payload).then((r) => r.data),

  summary: () => httpClient.get<PlatformSummary>('/platform/summary').then((r) => r.data),
  dashboard: () => httpClient.get<PlatformDashboard>('/platform/dashboard').then((r) => r.data),

  plans: () => httpClient.get<Plan[]>('/platform/plans').then((r) => r.data),
  upsertPlan: (payload: {
    code: string;
    name: string;
    priceMonthly: number;
    maxUsers: number;
    maxBranches: number;
    description?: string;
    active: boolean;
    displayOrder: number;
  }) => httpClient.post<Plan>('/platform/plans', payload).then((r) => r.data),

  organizations: (params: {
    query?: string;
    /** Clinic status; omit for every status. */
    status?: OrganizationStatus;
    /** Clinic type preset; omit for every type. */
    type?: OrganizationType;
    /** Only clinics whose current subscription is past due — cuts across clinic status. */
    pastDue?: boolean;
    page?: number;
    size?: number;
    sort?: string;
  }) => httpClient.get<PageResponse<OrganizationListItem>>('/platform/organizations', { params }).then((r) => r.data),
  organization: (id: number) =>
    httpClient.get<OrganizationDetail>(`/platform/organizations/${id}`).then((r) => r.data),
  createOrganization: (payload: {
    slug: string;
    name: string;
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
    city?: string;
    pan?: string;
    notes?: string;
    planCode: string;
    adminUsername: string;
    adminEmail: string;
    adminFullName: string;
    adminPassword: string;
    organizationType: OrganizationType;
    /** Omit to use `organizationType`'s preset; an empty array means every optional module off. */
    modules?: ModuleName[];
  }) => httpClient.post<OrganizationDetail>('/platform/organizations', payload).then((r) => r.data),
  updateOrganization: (
    id: number,
    payload: {
      name: string;
      contactName?: string;
      contactEmail?: string;
      contactPhone?: string;
      city?: string;
      pan?: string;
      notes?: string;
    },
  ) => httpClient.put<OrganizationDetail>(`/platform/organizations/${id}`, payload).then((r) => r.data),
  changeStatus: (id: number, status: OrganizationStatus) =>
    httpClient.post<OrganizationDetail>(`/platform/organizations/${id}/status`, { status }).then((r) => r.data),

  // ===== module entitlement — what this clinic is allowed to reach at all =================
  modules: (id: number) => httpClient.get<OrganizationModules>(`/platform/organizations/${id}/modules`).then((r) => r.data),
  /** Full replace of the optional module set; the clinic's type is left exactly as it was. */
  setModules: (id: number, modules: ModuleName[]) =>
    httpClient.put<OrganizationModules>(`/platform/organizations/${id}/modules`, { modules }).then((r) => r.data),
  /** Changes the clinic's type and RE-APPLIES that type's module preset — confirm with the operator first. */
  setOrganizationType: (id: number, type: OrganizationType) =>
    httpClient.put<OrganizationModules>(`/platform/organizations/${id}/type`, { type }).then((r) => r.data),

  changeSubscription: (
    id: number,
    payload: { planCode: string; status: SubscriptionStatus; currentPeriodEnd?: string; note?: string },
  ) => httpClient.post<Subscription>(`/platform/organizations/${id}/subscription`, payload).then((r) => r.data),
  cancelSubscription: (id: number, reason: string) =>
    httpClient.post<Subscription>(`/platform/organizations/${id}/subscription/cancel`, { reason }).then((r) => r.data),

  roles: () => httpClient.get<PlatformRole[]>('/platform/roles').then((r) => r.data),
  permissions: () => httpClient.get<string[]>('/platform/permissions').then((r) => r.data),
  updateRolePermissions: (roleId: number, permissionNames: string[]) =>
    httpClient
      .put<PlatformRole>(`/platform/roles/${roleId}/permissions`, { permissionNames })
      .then((r) => r.data),

  // ===== System Health & Ops =====
  opsHealth: () => httpClient.get<SystemHealthResponse>('/platform/ops/health').then((r) => r.data),
  revenueIntelligence: () =>
    httpClient.get<RevenueIntelligenceResponse>('/platform/ops/revenue').then((r) => r.data),
  tenantHealth: (id: number) =>
    httpClient.get<TenantHealthProfile>(`/platform/ops/organizations/${id}/health`).then((r) => r.data),
  revokeUserSessions: (orgId: number, userId: number) =>
    httpClient.post(`/platform/ops/organizations/${orgId}/users/${userId}/revoke-sessions`).then(() => undefined),
  startSupportSession: (orgId: number, reason: string) =>
    httpClient
      .post<SupportSessionResponse>(`/platform/ops/organizations/${orgId}/support-session`, { reason })
      .then((r) => r.data),
  globalAudit: (params: {
    organizationId?: number;
    module?: string;
    action?: string;
    query?: string;
    page?: number;
    size?: number;
  }) => httpClient.get<PageResponse<CrossTenantAuditItem>>('/platform/ops/audit', { params }).then((r) => r.data),
  runBillingSweep: () => httpClient.post<Record<string, unknown>>('/platform/billing/run-sweep').then((r) => r.data),
  runBackup: () => httpClient.post<Record<string, unknown>>('/backups/run').then((r) => r.data),

  // ===== Announcements =====
  activeAnnouncements: () => httpClient.get<PlatformAnnouncement[]>('/announcements/active').then((r) => r.data),
  announcements: () => httpClient.get<PlatformAnnouncement[]>('/platform/announcements').then((r) => r.data),
  createAnnouncement: (payload: {
    title: string;
    message: string;
    severity: 'INFO' | 'WARNING' | 'CRITICAL';
    targetType?: OrganizationType | null;
    startsAt?: string | null;
    endsAt?: string | null;
  }) => httpClient.post<PlatformAnnouncement>('/platform/announcements', payload).then((r) => r.data),
  toggleAnnouncement: (id: number) =>
    httpClient.post<PlatformAnnouncement>(`/platform/announcements/${id}/toggle`).then((r) => r.data),
  deleteAnnouncement: (id: number) =>
    httpClient.delete(`/platform/announcements/${id}`).then(() => undefined),
};
