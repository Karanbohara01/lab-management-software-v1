-- V126: Dedicated PATHOLOGY_ADMIN role + Nepal Pathology & Diagnostic Hospital clinic & admin account

-- 1. Create PATHOLOGY_ADMIN role
INSERT IGNORE INTO role (name, description, version, created_at, updated_at, created_by, updated_by)
VALUES (
    'PATHOLOGY_ADMIN',
    'Full administrator for Pathology & Diagnostic Laboratory hospitals (excludes OPD, IPD, Pharmacy, Radiology, Dermatology, Dental)',
    0, NOW(6), NOW(6), 'system', 'system'
);

-- 2. Grant all pathology, lab, billing, IRD, accounting, HR, inventory, SMS, analytics, and admin permissions
--    while excluding platform-level and non-pathology clinical department permissions.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'PATHOLOGY_ADMIN'
  AND p.name <> 'PLATFORM_MANAGE'
  AND p.name NOT LIKE 'OPD_%'
  AND p.name NOT LIKE 'IPD_%'
  AND p.name NOT LIKE 'PHARMACY_%'
  AND p.name NOT LIKE 'RADIOLOGY_%'
  AND p.name NOT LIKE 'DERMATOLOGY_%'
  AND p.name NOT LIKE 'DENTAL_%';

-- 3. Create dedicated Pathology Hospital tenant
INSERT IGNORE INTO organization (
    slug, name, contact_name, contact_email, contact_phone, city, status, notes,
    version, created_at, updated_at, created_by, updated_by
) VALUES (
    'nepal-pathology-hospital',
    'Nepal Pathology & Diagnostic Hospital',
    'Pathology Hospital Admin',
    'admin@nepalpathology.com',
    '+977-1-4400000',
    'Kathmandu',
    'ACTIVE',
    'Dedicated Pathology & Diagnostic Hospital tenant',
    0, NOW(6), NOW(6), 'system', 'system'
);

-- 4. Create Laboratory Profile for the new Pathology Hospital
INSERT IGNORE INTO laboratory_profile (
    organization_id, name, address_line, city, phone, email, fiscal_year, invoice_prefix,
    default_tax_rate, inventory_expiry_alert_days, require_payment_before_collection,
    print_report_letterhead, print_invoice_letterhead,
    version, created_at, updated_at, created_by, updated_by
)
SELECT
    o.id,
    'Nepal Pathology & Diagnostic Hospital',
    'Kathmandu, Nepal',
    'Kathmandu',
    '+977-1-4400000',
    'admin@nepalpathology.com',
    '2083/84',
    'NPH',
    0.000,
    30,
    0,
    1,
    1,
    0, NOW(6), NOW(6), 'system', 'system'
FROM organization o
WHERE o.slug = 'nepal-pathology-hospital';

-- 5. Create Main Branch
INSERT IGNORE INTO branch (
    organization_id, code, name, city, active,
    version, created_at, updated_at, created_by, updated_by
)
SELECT
    o.id, 'MAIN', 'Main Pathology Laboratory', 'Kathmandu', 1,
    0, NOW(6), NOW(6), 'system', 'system'
FROM organization o
WHERE o.slug = 'nepal-pathology-hospital'
  AND NOT EXISTS (SELECT 1 FROM branch b WHERE b.organization_id = o.id AND b.code = 'MAIN');

-- 6. Attach Active Enterprise Subscription
INSERT INTO subscription (
    organization_id, plan_id, status, started_at, current_period_end, note,
    version, created_at, updated_at, created_by, updated_by
)
SELECT
    o.id,
    (SELECT id FROM subscription_plan ORDER BY id DESC LIMIT 1),
    'ACTIVE',
    NOW(6),
    DATE_ADD(NOW(6), INTERVAL 1 YEAR),
    'Provisioned for Pathology Hospital',
    0, NOW(6), NOW(6), 'system', 'system'
FROM organization o
WHERE o.slug = 'nepal-pathology-hospital'
  AND NOT EXISTS (SELECT 1 FROM subscription s WHERE s.organization_id = o.id);

-- 7. Create pathologyadmin user (password: Pathology@2026!)
INSERT INTO app_user (
    organization_id, username, email, password_hash, full_name, phone, home_branch_id,
    enabled, version, created_at, updated_at, created_by, updated_by
)
SELECT
    o.id,
    'pathologyadmin',
    'admin@nepalpathology.com',
    '$2a$10$en.gzaZsGoBSRnvwmd0X2eXc.qztXRB34NNdVYpc0xCb/S57Ko28u',
    'Pathology Hospital Admin',
    '+977-1-4400000',
    (SELECT b.id FROM branch b WHERE b.organization_id = o.id AND b.code = 'MAIN' LIMIT 1),
    1,
    0, NOW(6), NOW(6), 'system', 'system'
FROM organization o
WHERE o.slug = 'nepal-pathology-hospital'
  AND NOT EXISTS (SELECT 1 FROM app_user u WHERE u.username = 'pathologyadmin');

-- 8. Assign PATHOLOGY_ADMIN role to pathologyadmin
INSERT IGNORE INTO user_role (user_id, role_id)
SELECT u.id, r.id
FROM app_user u
JOIN role r ON r.name = 'PATHOLOGY_ADMIN'
WHERE u.username = 'pathologyadmin';
