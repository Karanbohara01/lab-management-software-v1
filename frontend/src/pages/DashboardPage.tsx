import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { LoadingState, ErrorState } from '@/components/ui/PageState';
import { useQuery } from '@/hooks/useQuery';
import { useAuth } from '@/features/auth/useAuth';
import { useModuleAccess } from '@/features/auth/useModuleAccess';
import { PERMISSIONS, ROLES } from '@/features/auth/permissions';
import { dashboardApi } from '@/features/dashboard/api';
import { AdminDashboard } from '@/features/dashboard/roles/AdminDashboard';
import { ReceptionistDashboard } from '@/features/dashboard/roles/ReceptionistDashboard';
import { CollectorDashboard } from '@/features/dashboard/roles/CollectorDashboard';
import { TechnicianDashboard } from '@/features/dashboard/roles/TechnicianDashboard';
import { PathologistDashboard } from '@/features/dashboard/roles/PathologistDashboard';
import { AccountantDashboard } from '@/features/dashboard/roles/AccountantDashboard';
import { DoctorDashboard } from '@/features/dashboard/roles/DoctorDashboard';
import { NurseDashboard } from '@/features/dashboard/roles/NurseDashboard';
import { PharmacistDashboard } from '@/features/dashboard/roles/PharmacistDashboard';
import { RadiologistDashboard } from '@/features/dashboard/roles/RadiologistDashboard';
import type { RoleDashboardProps } from '@/features/dashboard/roles/types';

/**
 * The dashboard is role-based: each staff role lands on a worklist shaped for their part of the
 * clinical or diagnostic workflow. Hospital / lab administrators get the unified Hospital Command
 * Center (with Pathology Lab view tab), while pathology-only tenants see the pure Lab dashboard.
 */
export function DashboardPage() {
  const { hasRole, hasPermission } = useAuth();
  const { hasAnyHospitalModule } = useModuleAccess();
  const isPlatformOperator = hasPermission(PERMISSIONS.PLATFORM_MANAGE);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const { data, loading, error, refetch } = useQuery(
    () => (isPlatformOperator ? Promise.resolve(null) : dashboardApi.summary()),
    [isPlatformOperator],
  );

  useEffect(() => {
    if (data) setLastUpdated(new Date());
  }, [data]);

  // Platform operators (SUPER_ADMIN / PLATFORM_ADMIN) manage tenants, plans and platform billing,
  // not clinic daily operations — send them straight to the Platform Command Center.
  if (isPlatformOperator) {
    return <Navigate to="/app/platform" replace />;
  }

  if (loading && !data) {
    return <LoadingState label={hasAnyHospitalModule ? 'Loading hospital overview…' : 'Loading laboratory overview…'} />;
  }
  if (error) return <ErrorState message={error} onRetry={refetch} />;
  if (!data) return null;

  const props: RoleDashboardProps = {
    summary: data,
    lastUpdated,
    refreshing: loading,
    onRefresh: refetch,
  };

  if (
    hasRole(ROLES.SUPER_ADMIN) ||
    hasRole(ROLES.HOSPITAL_ADMINISTRATOR) ||
    hasRole(ROLES.LAB_ADMINISTRATOR) ||
    hasRole(ROLES.PATHOLOGY_ADMIN)
  ) {
    return <AdminDashboard {...props} />;
  }
  if (hasRole(ROLES.NURSE) || hasRole(ROLES.WARD_INCHARGE)) return <NurseDashboard {...props} />;
  if (
    hasRole(ROLES.PHARMACIST) ||
    hasRole(ROLES.PHARMACY_DISPENSER) ||
    hasRole(ROLES.PHARMACY_STORE_MANAGER)
  ) {
    return <PharmacistDashboard {...props} />;
  }
  if (hasRole(ROLES.RADIOLOGIST) || hasRole(ROLES.RADIOLOGY_TECHNOLOGIST)) return <RadiologistDashboard {...props} />;
  if (hasRole(ROLES.PATHOLOGIST)) return <PathologistDashboard {...props} />;
  if (hasRole(ROLES.LAB_TECHNICIAN)) return <TechnicianDashboard {...props} />;
  if (hasRole(ROLES.SAMPLE_COLLECTION_STAFF)) return <CollectorDashboard {...props} />;
  if (hasRole(ROLES.RECEPTIONIST)) return <ReceptionistDashboard {...props} />;
  if (hasRole(ROLES.ACCOUNTANT)) return <AccountantDashboard {...props} />;
  if (hasRole(ROLES.DOCTOR)) return <DoctorDashboard {...props} />;

  // Unrecognised or custom role combination — fall back to the permission-gated full overview.
  return <AdminDashboard {...props} />;
}
