import { useMemo } from 'react';
import { useAuth } from './useAuth';
import { PERMISSIONS } from './permissions';

export interface ModuleAccess {
  hasOpd: boolean;
  hasIpd: boolean;
  hasDermatology: boolean;
  hasDental: boolean;
  hasPhysio: boolean;
  hasIvf: boolean;
  hasRadiology: boolean;
  hasPharmacy: boolean;
  hasPathology: boolean;
  /** True when the tenant is a dedicated Dental clinic (Dental enabled; OPD/IPD/Pathology/Radiology/Derm disabled). */
  isDentalOnly: boolean;
  /** True when the user has access to at least one non-pathology clinical/hospital module. */
  hasAnyHospitalModule: boolean;
  /** Check whether a hospital department/cost-center code (OPD, IPD, PHARMACY, RADIOLOGY, DERMATOLOGY, DENTAL, ...) should be shown. */
  isDepartmentEnabled: (departmentCode: string) => boolean;
  /** Check whether an SMS category (IPD, RADIOLOGY, PHARMACY, ...) should be shown. */
  isSmsCategoryEnabled: (category: string) => boolean;
  /** Check whether an SMS automation event (IPD_*, RADIOLOGY_*, PHARMACY_*, ...) should be shown. */
  isSmsEventEnabled: (eventType: string) => boolean;
}

/**
 * Single source of truth for which clinical/hospital modules are active for the current user's role.
 * Pathology-only tenants (e.g. PATHOLOGY_ADMIN) exclude OPD, IPD, Dermatology, Dental, Radiology,
 * and Pharmacy permissions, so every cross-module screen can hide those sections consistently.
 */
export function useModuleAccess(): ModuleAccess {
  const { hasPermission, hasAnyPermission } = useAuth();

  return useMemo(() => {
    const hasOpd = hasPermission(PERMISSIONS.OPD_READ);
    const hasIpd = hasPermission(PERMISSIONS.IPD_READ);
    const hasDermatology = hasPermission(PERMISSIONS.DERMATOLOGY_READ);
    const hasDental = hasPermission(PERMISSIONS.DENTAL_READ);
    const hasPhysio = hasPermission(PERMISSIONS.PHYSIO_READ);
    const hasIvf = hasPermission(PERMISSIONS.IVF_READ);
    const hasRadiology = hasAnyPermission([
      PERMISSIONS.RADIOLOGY_READ,
      PERMISSIONS.RADIOLOGY_ACQUIRE,
      PERMISSIONS.RADIOLOGY_REPORT,
      PERMISSIONS.RADIOLOGY_VERIFY,
    ]);
    const hasPharmacy = hasAnyPermission([
      PERMISSIONS.PHARMACY_READ,
      PERMISSIONS.PHARMACY_DISPENSE,
      PERMISSIONS.PHARMACY_MANAGE,
    ]);
    const hasPathology = hasAnyPermission([
      PERMISSIONS.LAB_ORDER_READ,
      PERMISSIONS.SAMPLE_READ,
      PERMISSIONS.RESULT_READ,
      PERMISSIONS.REPORT_READ,
    ]);
    const isDentalOnly =
      hasDental && !hasOpd && !hasIpd && !hasPathology && !hasRadiology && !hasDermatology;
    const hasAnyHospitalModule =
      hasOpd || hasIpd || hasDermatology || hasDental || hasPhysio || hasIvf || hasRadiology || hasPharmacy;

    const isDepartmentEnabled = (code: string): boolean => {
      switch (code.toUpperCase()) {
        case 'OPD':
          return hasOpd;
        case 'IPD':
          return hasIpd;
        case 'DERMATOLOGY':
          return hasDermatology;
        case 'DENTAL':
          return hasDental;
        case 'PHYSIOTHERAPY':
          return hasPhysio;
        case 'IVF':
          return hasIvf;
        case 'RADIOLOGY':
          return hasRadiology;
        case 'PHARMACY':
          return hasPharmacy;
        default:
          return true;
      }
    };

    const isSmsCategoryEnabled = (category: string): boolean => {
      switch (category.toUpperCase()) {
        case 'IPD':
          return hasIpd;
        case 'RADIOLOGY':
          return hasRadiology;
        case 'PHARMACY':
          return hasPharmacy;
        default:
          return true;
      }
    };

    const isSmsEventEnabled = (eventType: string): boolean => {
      const upper = eventType.toUpperCase();
      if (upper.startsWith('IPD_')) return hasIpd;
      if (upper.startsWith('RADIOLOGY_')) return hasRadiology;
      if (upper.startsWith('PHARMACY_')) return hasPharmacy;
      if (upper.startsWith('OPD_')) return hasOpd;
      if (upper.startsWith('DERMATOLOGY_')) return hasDermatology;
      if (upper.startsWith('DENTAL_')) return hasDental;
      return true;
    };

    return {
      hasOpd,
      hasIpd,
      hasDermatology,
      hasDental,
      hasPhysio,
      hasIvf,
      hasRadiology,
      hasPharmacy,
      hasPathology,
      isDentalOnly,
      hasAnyHospitalModule,
      isDepartmentEnabled,
      isSmsCategoryEnabled,
      isSmsEventEnabled,
    };
  }, [hasPermission, hasAnyPermission]);
}
