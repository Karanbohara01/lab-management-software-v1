-- Role-based Pharmacy Access: granular Pharmacy permissions + dedicated Counter Dispenser and
-- Store & Purchase Manager roles so each pharmacy staff member only sees the workspace & actions
-- matching their actual duties.
--
-- Uses explicit p.name IN (...) allow-lists (required by BackupEndpointAuthorizationTest).

INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
 ('PHARMACY_PURCHASE', 'Record supplier purchases (GRN), manage Purchase Orders, wholesalers, transfers and supplier returns', NOW(6), NOW(6), 'system', 'system'),
 ('PHARMACY_CATALOG', 'Manage pharmacy formulary medicines, pricing, rack locations and batch write-offs', NOW(6), NOW(6), 'system', 'system'),
 ('PHARMACY_NARCOTICS', 'Access and record DDA Schedule H / Narcotics statutory register', NOW(6), NOW(6), 'system', 'system'),
 ('PHARMACY_WARD_INDENT', 'Submit and manage inpatient (IPD) ward medication indents', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role (name, description, created_at, updated_at, created_by, updated_by) VALUES
 ('PHARMACY_DISPENSER', 'Counter pharmacist: POS dispensing, e-Rx fulfillment, sales, refills and ward indents', NOW(6), NOW(6), 'system', 'system'),
 ('PHARMACY_STORE_MANAGER', 'Pharmacy store & procurement: GRN purchases, formulary catalog, reorder POs, wholesalers and transfers', NOW(6), NOW(6), 'system', 'system');

-- Existing administrators and chief pharmacists receive all 4 new granular pharmacy permissions
-- so no existing full-access user loses capabilities.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR', 'PATHOLOGY_ADMIN', 'HOSPITAL_ADMINISTRATOR', 'PHARMACIST')
  AND p.name IN ('PHARMACY_PURCHASE', 'PHARMACY_CATALOG', 'PHARMACY_NARCOTICS', 'PHARMACY_WARD_INDENT');

-- Nurses & Ward Incharges can submit inpatient ward medication indents directly.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name IN ('NURSE', 'WARD_INCHARGE')
  AND p.name IN ('PHARMACY_WARD_INDENT');

-- Accountants get read + purchase/financial visibility in Pharmacy (Sales, Purchases, Returns, Wholesalers).
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('PHARMACY_READ', 'PHARMACY_PURCHASE');

-- PHARMACY_DISPENSER: focused counter dispensing role (no purchasing, catalog editing, or DDA register).
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'PHARMACY_DISPENSER'
  AND p.name IN (
    'PATIENT_READ', 'DOCTOR_READ', 'DEPARTMENT_READ', 'NOTIFICATION_READ', 'IPD_READ',
    'PHARMACY_READ', 'PHARMACY_DISPENSE', 'PHARMACY_WARD_INDENT'
  );

-- PHARMACY_STORE_MANAGER: focused store & procurement role (no counter POS or narcotics register).
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'PHARMACY_STORE_MANAGER'
  AND p.name IN (
    'DOCTOR_READ', 'DEPARTMENT_READ', 'NOTIFICATION_READ',
    'INVENTORY_READ', 'INVENTORY_WRITE',
    'PHARMACY_READ', 'PHARMACY_PURCHASE', 'PHARMACY_CATALOG'
  );
