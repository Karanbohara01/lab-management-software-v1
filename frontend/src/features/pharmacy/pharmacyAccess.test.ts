import { describe, expect, it, vi, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { PERMISSIONS, ROLES } from '@/features/auth/permissions';
import { usePharmacyAccess } from './pharmacyAccess';

const mockPermissions = new Set<string>();
const mockRoles = new Set<string>();

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({
    hasPermission: (p: string) => mockPermissions.has(p),
    hasAnyPermission: (ps: string[]) => ps.some((p) => mockPermissions.has(p)),
    hasRole: (r: string) => mockRoles.has(r),
  }),
}));

function setIdentity(roles: string[], permissions: string[]) {
  mockRoles.clear();
  mockPermissions.clear();
  roles.forEach((r) => mockRoles.add(r));
  permissions.forEach((p) => mockPermissions.add(p));
}

describe('usePharmacyAccess role-based workspace filtering', () => {
  afterEach(() => {
    mockRoles.clear();
    mockPermissions.clear();
  });

  it('gives PHARMACY_DISPENSER only counter dispensing + expiry/returns (no purchasing, catalog, or narcotics)', () => {
    setIdentity(
      [ROLES.PHARMACY_DISPENSER],
      [PERMISSIONS.PHARMACY_READ, PERMISSIONS.PHARMACY_DISPENSE, PERMISSIONS.PHARMACY_WARD_INDENT],
    );

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/pos'));
    const tabIds = result.current.visibleTabs.map((t) => t.id);
    const wsIds = result.current.visibleWorkspaces.map((w) => w.id);

    expect(wsIds).toEqual(['dispensing', 'safety']);
    expect(tabIds).toEqual(['pos', 'prescriptions', 'sales', 'ward-indents', 'refills', 'expiry', 'returns']);
    expect(tabIds).not.toContain('purchases');
    expect(tabIds).not.toContain('medicines');
    expect(tabIds).not.toContain('reorder');
    expect(tabIds).not.toContain('wholesalers');
    expect(tabIds).not.toContain('transfers');
    expect(tabIds).not.toContain('narcotics');
    expect(result.current.defaultPharmacyPath).toBe('/app/pharmacy/pos');
    expect(result.current.activeWorkspace?.id).toBe('dispensing');
  });

  it('gives PHARMACY_STORE_MANAGER store & purchasing + sales/expiry/returns (no POS, e-Rx, ward indents, or narcotics)', () => {
    setIdentity(
      [ROLES.PHARMACY_STORE_MANAGER],
      [PERMISSIONS.PHARMACY_READ, PERMISSIONS.PHARMACY_PURCHASE, PERMISSIONS.PHARMACY_CATALOG],
    );

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/purchases'));
    const tabIds = result.current.visibleTabs.map((t) => t.id);

    expect(tabIds).toContain('purchases');
    expect(tabIds).toContain('medicines');
    expect(tabIds).toContain('reorder');
    expect(tabIds).toContain('wholesalers');
    expect(tabIds).toContain('transfers');
    expect(tabIds).toContain('expiry');
    expect(tabIds).toContain('returns');
    expect(tabIds).toContain('sales');
    expect(tabIds).not.toContain('pos');
    expect(tabIds).not.toContain('prescriptions');
    expect(tabIds).not.toContain('ward-indents');
    expect(tabIds).not.toContain('refills');
    expect(tabIds).not.toContain('narcotics');
    expect(result.current.defaultPharmacyPath).toBe('/app/pharmacy/purchases');
    expect(result.current.activeWorkspace?.id).toBe('store');
  });

  it('gives Chief PHARMACIST all 3 workspaces and all 13 tabs including DDA narcotics', () => {
    setIdentity(
      [ROLES.PHARMACIST],
      [
        PERMISSIONS.PHARMACY_READ,
        PERMISSIONS.PHARMACY_DISPENSE,
        PERMISSIONS.PHARMACY_PURCHASE,
        PERMISSIONS.PHARMACY_CATALOG,
        PERMISSIONS.PHARMACY_NARCOTICS,
        PERMISSIONS.PHARMACY_WARD_INDENT,
        PERMISSIONS.PHARMACY_MANAGE,
      ],
    );

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/narcotics'));
    expect(result.current.visibleWorkspaces.map((w) => w.id)).toEqual(['dispensing', 'store', 'safety']);
    expect(result.current.visibleTabs).toHaveLength(13);
    expect(result.current.activeWorkspace?.id).toBe('safety');
    expect(result.current.activeWorkspaceTabs.map((t) => t.id)).toEqual(['expiry', 'returns', 'narcotics']);
  });

  it('gives NURSE only Ward IPD indents inside Pharmacy', () => {
    setIdentity([ROLES.NURSE], [PERMISSIONS.PHARMACY_WARD_INDENT]);

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/ward-indents'));
    expect(result.current.visibleWorkspaces.map((w) => w.id)).toEqual(['dispensing']);
    expect(result.current.visibleTabs.map((t) => t.id)).toEqual(['ward-indents']);
    expect(result.current.defaultPharmacyPath).toBe('/app/pharmacy/ward-indents');
  });

  it('gives DOCTOR only Doctor Rx inside Pharmacy', () => {
    setIdentity([ROLES.DOCTOR], [PERMISSIONS.OPD_READ]);

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/prescriptions'));
    expect(result.current.visibleTabs.map((t) => t.id)).toEqual(['prescriptions']);
  });

  it('gives ACCOUNTANT purchase/sales/safety reconciliation tabs without counter POS or narcotics', () => {
    setIdentity([ROLES.ACCOUNTANT], [PERMISSIONS.PHARMACY_READ, PERMISSIONS.PHARMACY_PURCHASE]);

    const { result } = renderHook(() => usePharmacyAccess('/app/pharmacy/sales'));
    const tabIds = result.current.visibleTabs.map((t) => t.id);
    expect(tabIds).toContain('sales');
    expect(tabIds).toContain('purchases');
    expect(tabIds).toContain('returns');
    expect(tabIds).not.toContain('pos');
    expect(tabIds).not.toContain('narcotics');
  });
});
