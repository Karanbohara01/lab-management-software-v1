-- =====================================================================
-- V115: Dental & Oral Surgery Clinical Module
-- Interactive FDI Odontogram, Dental Treatments, Ortho & Implant Packages,
-- Digital Consent, FEFO Consumables, IRD Tax Invoices & Revenue Rollup.
-- =====================================================================

-- 1. Dental & Oral Surgery Tariff Catalog
CREATE TABLE IF NOT EXISTS dental_procedure_catalog (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'RESTORATIVE', -- RESTORATIVE, ENDODONTICS, PROSTHODONTICS, ORTHODONTICS, IMPLANTOLOGY, ORAL_SURGERY, PERIODONTICS, PEDIATRIC, RADIOLOGY_DENTAL, CONSULTATION
    default_sessions INT NOT NULL DEFAULT 1,
    duration_minutes INT NOT NULL DEFAULT 30,
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    package_price DECIMAL(10, 2) NULL,
    tooth_required BOOLEAN NOT NULL DEFAULT TRUE,
    contraindications TEXT NULL,
    consumable_item_id BIGINT NULL,
    consumable_qty DECIMAL(10, 2) NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_dental_catalog_org_code (organization_id, code),
    INDEX idx_dental_catalog_org_cat (organization_id, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Dental Consultations & Odontogram EMR Visits
CREATE TABLE IF NOT EXISTS dental_visit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_number VARCHAR(60) NOT NULL,
    visit_date DATE NOT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    patient_phone VARCHAR(50) NULL,
    patient_age_gender VARCHAR(60) NULL,

    doctor_id BIGINT NULL,
    doctor_name VARCHAR(160) NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'CHECKED_IN', -- CHECKED_IN, IN_CONSULTATION, PROCEDURE_IN_PROGRESS, COMPLETED, CANCELLED
    visit_type VARCHAR(30) NOT NULL DEFAULT 'CONSULTATION', -- CONSULTATION, FOLLOW_UP, EMERGENCY_PAIN, ORTHO_ADJUSTMENT, IMPLANT_STAGE, ORAL_SURGERY
    chief_complaint VARCHAR(500) NULL,
    medical_alerts VARCHAR(400) NULL,
    oral_hygiene_status VARCHAR(60) NULL,
    periodontal_notes TEXT NULL,
    occlusion_type VARCHAR(60) NULL,
    diagnosis VARCHAR(500) NULL,
    treatment_plan TEXT NULL,
    odontogram_json LONGTEXT NULL,
    home_care_advice TEXT NULL,
    follow_up_date DATE NULL,

    consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 600.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    payment_method VARCHAR(30) NULL,
    invoice_id BIGINT NULL,
    invoice_number VARCHAR(32) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_dental_visit_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL,
    INDEX idx_dental_visit_org_date (organization_id, visit_date),
    INDEX idx_dental_visit_org_status (organization_id, status),
    INDEX idx_dental_visit_patient (patient_id),
    INDEX idx_dental_visit_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Dental Treatments, Ortho & Implant Package Sessions
CREATE TABLE IF NOT EXISTS dental_treatment_session (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    session_number VARCHAR(60) NOT NULL,
    visit_id BIGINT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,

    procedure_id BIGINT NULL,
    procedure_name VARCHAR(180) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'RESTORATIVE',
    package_code VARCHAR(60) NULL,
    session_index INT NOT NULL DEFAULT 1,
    total_sessions INT NOT NULL DEFAULT 1,

    tooth_numbers VARCHAR(120) NULL,
    tooth_surfaces VARCHAR(60) NULL,
    arch VARCHAR(30) NULL,

    scheduled_date DATE NOT NULL,
    performed_at DATETIME(6) NULL,
    performed_by VARCHAR(160) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED, CONSENT_SIGNED, IN_PROGRESS, COMPLETED, CANCELLED

    anesthesia_used VARCHAR(140) NULL,
    clinical_notes TEXT NULL,
    post_op_instructions TEXT NULL,
    complications VARCHAR(300) NULL,

    consent_signed BOOLEAN NOT NULL DEFAULT FALSE,
    consent_signature_data LONGTEXT NULL,
    consent_signed_at DATETIME(6) NULL,
    consent_signed_by VARCHAR(160) NULL,

    consumable_item_id BIGINT NULL,
    consumable_qty DECIMAL(10, 2) NULL,
    consumable_deducted BOOLEAN NOT NULL DEFAULT FALSE,

    fee_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    payment_method VARCHAR(30) NULL,
    invoice_id BIGINT NULL,
    invoice_number VARCHAR(32) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    CONSTRAINT fk_dental_session_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL,
    INDEX idx_dental_session_org_date (organization_id, scheduled_date),
    INDEX idx_dental_session_org_status (organization_id, status),
    INDEX idx_dental_session_pkg (organization_id, package_code),
    INDEX idx_dental_session_visit (visit_id),
    INDEX idx_dental_session_patient (patient_id),
    INDEX idx_dental_session_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Links to Pharmacy E-Prescriptions & Pathology Lab Orders from Dental
CREATE TABLE IF NOT EXISTS dental_prescription_link (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NOT NULL,
    link_type VARCHAR(30) NOT NULL DEFAULT 'PHARMACY_RX',
    prescription_id BIGINT NOT NULL,
    prescription_number VARCHAR(60) NOT NULL,
    summary VARCHAR(500) NULL,
    ordered_by VARCHAR(160) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_dental_rx_visit (visit_id),
    INDEX idx_dental_rx_org (organization_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. RBAC Permissions & Role Grants
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('DENTAL_READ', 'View dental visits, odontogram charting, treatments, and ortho/implant packages', NOW(6), NOW(6), 'system', 'system'),
('DENTAL_WRITE', 'Register dental visits, schedule treatments, and manage ortho/implant packages', NOW(6), NOW(6), 'system', 'system'),
('DENTAL_CLINICAL', 'Chart FDI odontogram findings, complete dental procedures, capture consent, and issue Rx/lab orders', NOW(6), NOW(6), 'system', 'system'),
('DENTAL_BILLING', 'Manage dental procedure catalog pricing, collect fees, and issue IRD tax invoices', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('DENTAL_READ', 'DENTAL_WRITE', 'DENTAL_CLINICAL', 'DENTAL_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('DOCTOR', 'PATHOLOGIST')
  AND p.name IN ('DENTAL_READ', 'DENTAL_CLINICAL');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RECEPTIONIST'
  AND p.name IN ('DENTAL_READ', 'DENTAL_WRITE', 'DENTAL_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('DENTAL_READ', 'DENTAL_BILLING');

-- 6. Seed Starter Dental & Oral Surgery Protocols for Existing Active Clinics (Orgs 2 & 5)
INSERT IGNORE INTO dental_procedure_catalog
(organization_id, code, name, category, default_sessions, duration_minutes, unit_price, package_price, tooth_required, contraindications, active, created_by, updated_by)
SELECT o.id, p.code, p.name, p.category, p.default_sessions, p.duration_minutes, p.unit_price, p.package_price, p.tooth_required, p.contraindications, TRUE, 'system', 'system'
FROM organization o
CROSS JOIN (
    SELECT 'SCAL-POL' AS code, 'Ultrasonic Scaling & Polishing' AS name, 'PERIODONTICS' AS category, 1 AS default_sessions, 30 AS duration_minutes, 1800.00 AS unit_price, NULL AS package_price, FALSE AS tooth_required, 'Pacemaker (caution with ultrasonic scaler), severe thrombocytopenia' AS contraindications
    UNION ALL SELECT 'COMP-FILL', 'Light-Cure Composite Restoration', 'RESTORATIVE', 1, 30, 2200.00, NULL, TRUE, 'Deep subgingival margin unable to isolate moisture'
    UNION ALL SELECT 'RCT-MOL', 'Root Canal Treatment (Molar)', 'ENDODONTICS', 3, 45, 3000.00, 8000.00, TRUE, 'Non-restorable root fracture, uncontrolled bleeding'
    UNION ALL SELECT 'CRN-ZIR', 'Zirconia Ceramic Crown', 'PROSTHODONTICS', 2, 40, 6500.00, 12000.00, TRUE, 'Insufficient ferrule or untreated periapical pathology'
    UNION ALL SELECT 'EXT-SIMP', 'Simple Tooth Extraction', 'ORAL_SURGERY', 1, 25, 1500.00, NULL, TRUE, 'Uncontrolled hypertension, recent bisphosphonate IV therapy, INR > 3.0'
    UNION ALL SELECT 'EXT-IMP', 'Surgical Impacted 3rd Molar Extraction', 'ORAL_SURGERY', 1, 50, 5500.00, NULL, TRUE, 'Inferior alveolar nerve proximity risk, trismus, anticoagulant therapy'
    UNION ALL SELECT 'IMP-TITAN', 'Titanium Dental Implant (2-Stage Package)', 'IMPLANTOLOGY', 3, 60, 25000.00, 65000.00, TRUE, 'Uncontrolled HbA1c > 8%, heavy smoking, inadequate alveolar bone volume'
    UNION ALL SELECT 'ORTHO-MTL', 'Comprehensive Metal Braces (12-Visit Ortho Package)', 'ORTHODONTICS', 12, 30, 3500.00, 42000.00, FALSE, 'Active generalized periodontitis, poor oral hygiene compliance'
    UNION ALL SELECT 'ORTHO-ALN', 'Clear Aligner Therapy (10-Stage Package)', 'ORTHODONTICS', 10, 30, 9500.00, 85000.00, FALSE, 'Severe skeletal discrepancy requiring orthognathic surgery'
    UNION ALL SELECT 'IOPA-XRAY', 'Digital RVG / IOPA Tooth X-Ray', 'RADIOLOGY_DENTAL', 1, 10, 500.00, NULL, TRUE, 'First-trimester pregnancy (use lead apron & thyroid collar)'
) p
WHERE o.id IN (2, 5);
