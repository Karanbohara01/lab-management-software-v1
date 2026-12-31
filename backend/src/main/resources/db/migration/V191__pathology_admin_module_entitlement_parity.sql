-- V191: Align PATHOLOGY_ADMIN optional clinical module permissions with HOSPITAL_ADMINISTRATOR.
--
-- Tenant module access is enforced dynamically on every request by ModuleEntitlementService /
-- ModuleEntitlement.effectivePermissions(), which strips permissions for any module switched off
-- in organization_module. Granting these module-scoped permissions to PATHOLOGY_ADMIN ensures that
-- toggling Pharmacy, Radiology, OPD, IPD, Dental, Dermatology, or Physiotherapy ON for a lab tenant
-- in the Platform Admin console works immediately without requiring manual role edits.

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p ON p.name IN (
    'DENTAL_READ', 'DENTAL_WRITE', 'DENTAL_CLINICAL', 'DENTAL_BILLING',
    'DERMATOLOGY_READ', 'DERMATOLOGY_WRITE', 'DERMATOLOGY_CLINICAL', 'DERMATOLOGY_BILLING',
    'IPD_READ', 'IPD_WRITE', 'IPD_ADMIT', 'IPD_CLINICAL', 'IPD_DISCHARGE', 'IPD_BILLING',
    'OPD_READ', 'OPD_WRITE', 'OPD_TRIAGE', 'OPD_CONSULT',
    'PHARMACY_READ', 'PHARMACY_DISPENSE', 'PHARMACY_MANAGE', 'PHARMACY_CATALOG', 'PHARMACY_PURCHASE', 'PHARMACY_NARCOTICS', 'PHARMACY_WARD_INDENT',
    'PHYSIO_READ', 'PHYSIO_WRITE', 'PHYSIO_CLINICAL', 'PHYSIO_BILLING',
    'RADIOLOGY_READ', 'RADIOLOGY_WRITE', 'RADIOLOGY_ACQUIRE', 'RADIOLOGY_REPORT', 'RADIOLOGY_VERIFY'
)
WHERE r.name = 'PATHOLOGY_ADMIN';
