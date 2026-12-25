import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ROLES } from '@/features/auth/permissions';
import { DashboardPage } from './DashboardPage';

const mockHasRole = vi.fn<(role: string) => boolean>(() => false);
const mockHasPermission = vi.fn<(perm: string) => boolean>(() => false);
const mockHasAnyPermission = vi.fn<(perms: string[]) => boolean>(() => false);

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    hasRole: mockHasRole,
    hasPermission: mockHasPermission,
    hasAnyPermission: mockHasAnyPermission,
  }),
}));

const MOCK_SUMMARY = {
  todayPatients: 10,
  todayOrders: 5,
  pendingCollection: 2,
  samplesInLab: 3,
  resultsPendingEntry: 1,
  resultsPendingVerification: 1,
  resultsPendingApproval: 0,
  unresolvedCriticalResults: 0,
  reportsToday: 4,
  todayRevenue: 15000,
  outstandingBalance: 2000,
  failedIrdSubmissions: 0,
  inventoryAlerts: 0,
  todayAppointments: 6,
};
const MOCK_REFETCH = vi.fn();

vi.mock('@/hooks/useQuery', () => ({
  useQuery: () => ({
    data: MOCK_SUMMARY,
    loading: false,
    error: undefined,
    refetch: MOCK_REFETCH,
  }),
}));

vi.mock('@/features/dashboard/roles/AdminDashboard', () => ({
  AdminDashboard: () => <div>MOCK_ADMIN_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/NurseDashboard', () => ({
  NurseDashboard: () => <div>MOCK_NURSE_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/PharmacistDashboard', () => ({
  PharmacistDashboard: () => <div>MOCK_PHARMACIST_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/RadiologistDashboard', () => ({
  RadiologistDashboard: () => <div>MOCK_RADIOLOGIST_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/ReceptionistDashboard', () => ({
  ReceptionistDashboard: () => <div>MOCK_RECEPTIONIST_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/DoctorDashboard', () => ({
  DoctorDashboard: () => <div>MOCK_DOCTOR_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/PathologistDashboard', () => ({
  PathologistDashboard: () => <div>MOCK_PATHOLOGIST_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/TechnicianDashboard', () => ({
  TechnicianDashboard: () => <div>MOCK_TECHNICIAN_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/CollectorDashboard', () => ({
  CollectorDashboard: () => <div>MOCK_COLLECTOR_DASHBOARD</div>,
}));
vi.mock('@/features/dashboard/roles/AccountantDashboard', () => ({
  AccountantDashboard: () => <div>MOCK_ACCOUNTANT_DASHBOARD</div>,
}));

function renderWithRoles(roles: string[]) {
  mockHasRole.mockImplementation((r) => roles.includes(r));
  return render(
    <MemoryRouter>
      <DashboardPage />
    </MemoryRouter>,
  );
}

describe('DashboardPage hospital role routing', () => {
  afterEach(() => {
    cleanup();
    mockHasRole.mockReset().mockReturnValue(false);
    mockHasPermission.mockReset().mockReturnValue(false);
    mockHasAnyPermission.mockReset().mockReturnValue(false);
  });

  it('routes NURSE and WARD_INCHARGE to NurseDashboard', () => {
    renderWithRoles([ROLES.NURSE]);
    expect(screen.getByText('MOCK_NURSE_DASHBOARD')).toBeInTheDocument();

    cleanup();
    renderWithRoles([ROLES.WARD_INCHARGE]);
    expect(screen.getByText('MOCK_NURSE_DASHBOARD')).toBeInTheDocument();
  });

  it('routes PHARMACIST, PHARMACY_DISPENSER, and PHARMACY_STORE_MANAGER to PharmacistDashboard', () => {
    renderWithRoles([ROLES.PHARMACIST]);
    expect(screen.getByText('MOCK_PHARMACIST_DASHBOARD')).toBeInTheDocument();

    cleanup();
    renderWithRoles([ROLES.PHARMACY_DISPENSER]);
    expect(screen.getByText('MOCK_PHARMACIST_DASHBOARD')).toBeInTheDocument();

    cleanup();
    renderWithRoles([ROLES.PHARMACY_STORE_MANAGER]);
    expect(screen.getByText('MOCK_PHARMACIST_DASHBOARD')).toBeInTheDocument();
  });

  it('routes RADIOLOGIST and RADIOLOGY_TECHNOLOGIST to RadiologistDashboard', () => {
    renderWithRoles([ROLES.RADIOLOGIST]);
    expect(screen.getByText('MOCK_RADIOLOGIST_DASHBOARD')).toBeInTheDocument();

    cleanup();
    renderWithRoles([ROLES.RADIOLOGY_TECHNOLOGIST]);
    expect(screen.getByText('MOCK_RADIOLOGIST_DASHBOARD')).toBeInTheDocument();
  });

  it('routes HOSPITAL_ADMINISTRATOR to AdminDashboard', () => {
    renderWithRoles([ROLES.HOSPITAL_ADMINISTRATOR]);
    expect(screen.getByText('MOCK_ADMIN_DASHBOARD')).toBeInTheDocument();
  });

  it('routes RECEPTIONIST and DOCTOR to their respective dashboards', () => {
    renderWithRoles([ROLES.RECEPTIONIST]);
    expect(screen.getByText('MOCK_RECEPTIONIST_DASHBOARD')).toBeInTheDocument();

    cleanup();
    renderWithRoles([ROLES.DOCTOR]);
    expect(screen.getByText('MOCK_DOCTOR_DASHBOARD')).toBeInTheDocument();
  });
});
