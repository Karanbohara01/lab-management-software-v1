import { describe, it, expect } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { configureStore } from '@reduxjs/toolkit';
import type { ReactNode } from 'react';
import authReducer from './authSlice';
import { PERMISSIONS } from './permissions';
import { useModuleAccess } from './useModuleAccess';

function wrapperWithPermissions(permissions: string[]) {
  const store = configureStore({
    reducer: { auth: authReducer },
    preloadedState: {
      auth: {
        status: 'authenticated' as const,
        user: {
          id: 1,
          username: 'gmdadmin',
          email: 'gmd@example.com',
          fullName: 'GM Diagnostic Lab Admin',
          roles: ['PATHOLOGY_ADMIN'],
          permissions,
          homeBranchId: null,
          homeBranchName: null,
          organizationId: 1,
          organizationSlug: 'gmd-lab',
          organizationName: 'GM Diagnostic Lab Pvt. Ltd.',
          doctorId: null,
        },
        accessToken: 'tok',
        refreshToken: 'ref',
        loginPending: false,
        loginError: null,
      },
    },
  });
  return ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;
}

describe('useModuleAccess', () => {
  it('disables all non-pathology hospital modules for pathology-only roles', () => {
    const { result } = renderHook(() => useModuleAccess(), {
      wrapper: wrapperWithPermissions([
        PERMISSIONS.PATIENT_READ,
        PERMISSIONS.LAB_ORDER_READ,
        PERMISSIONS.SAMPLE_READ,
        PERMISSIONS.RESULT_READ,
        PERMISSIONS.REPORT_READ,
        PERMISSIONS.INVOICE_READ,
        PERMISSIONS.REPORTING_READ,
        PERMISSIONS.ACCOUNTING_READ,
        PERMISSIONS.HR_READ,
        PERMISSIONS.COMMUNICATION_READ,
      ]),
    });

    expect(result.current.hasOpd).toBe(false);
    expect(result.current.hasIpd).toBe(false);
    expect(result.current.hasDermatology).toBe(false);
    expect(result.current.hasDental).toBe(false);
    expect(result.current.hasRadiology).toBe(false);
    expect(result.current.hasPharmacy).toBe(false);
    expect(result.current.hasAnyHospitalModule).toBe(false);

    expect(result.current.isDepartmentEnabled('LAB')).toBe(true);
    expect(result.current.isDepartmentEnabled('B2B')).toBe(true);
    expect(result.current.isDepartmentEnabled('OPD')).toBe(false);
    expect(result.current.isDepartmentEnabled('IPD')).toBe(false);
    expect(result.current.isDepartmentEnabled('DERMATOLOGY')).toBe(false);
    expect(result.current.isDepartmentEnabled('DENTAL')).toBe(false);
    expect(result.current.isDepartmentEnabled('RADIOLOGY')).toBe(false);
    expect(result.current.isDepartmentEnabled('PHARMACY')).toBe(false);

    expect(result.current.isSmsCategoryEnabled('LABORATORY')).toBe(true);
    expect(result.current.isSmsCategoryEnabled('REPORT_READY')).toBe(true);
    expect(result.current.isSmsCategoryEnabled('IPD')).toBe(false);
    expect(result.current.isSmsCategoryEnabled('RADIOLOGY')).toBe(false);
    expect(result.current.isSmsCategoryEnabled('PHARMACY')).toBe(false);

    expect(result.current.isSmsEventEnabled('REPORT_READY')).toBe(true);
    expect(result.current.isSmsEventEnabled('LAB_ORDER_CONFIRMED')).toBe(true);
    expect(result.current.isSmsEventEnabled('IPD_ADMITTED')).toBe(false);
    expect(result.current.isSmsEventEnabled('RADIOLOGY_REPORT_READY')).toBe(false);
    expect(result.current.isSmsEventEnabled('PHARMACY_RX_CREATED')).toBe(false);
  });

  it('enables hospital modules selectively based on granted permissions', () => {
    const { result } = renderHook(() => useModuleAccess(), {
      wrapper: wrapperWithPermissions([
        PERMISSIONS.OPD_READ,
        PERMISSIONS.PHARMACY_DISPENSE,
        PERMISSIONS.RADIOLOGY_REPORT,
      ]),
    });

    expect(result.current.hasOpd).toBe(true);
    expect(result.current.hasPharmacy).toBe(true);
    expect(result.current.hasRadiology).toBe(true);
    expect(result.current.hasIpd).toBe(false);
    expect(result.current.hasDermatology).toBe(false);
    expect(result.current.hasDental).toBe(false);
    expect(result.current.hasAnyHospitalModule).toBe(true);
    expect(result.current.isDepartmentEnabled('PHARMACY')).toBe(true);
    expect(result.current.isDepartmentEnabled('IPD')).toBe(false);
    expect(result.current.isSmsEventEnabled('PHARMACY_REFILL_REMINDER')).toBe(true);
    expect(result.current.isSmsEventEnabled('IPD_DISCHARGED')).toBe(false);
  });
});
