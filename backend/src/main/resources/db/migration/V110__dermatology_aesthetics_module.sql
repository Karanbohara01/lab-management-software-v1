-- =====================================================================
-- V110: Dermatology & Aesthetics Clinical Module
-- Skin / Hair EMR, Laser & Aesthetic Procedure Sessions, Before / After
-- Clinical Photo Gallery, E-Prescriptions, and Billing.
-- =====================================================================

-- 1. Dermatology & Laser Procedure Catalog
CREATE TABLE IF NOT EXISTS derm_procedure_catalog (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'LASER', -- LASER, PEEL, INJECTABLE, HAIR_PRP, FACIAL, SURGICAL, CONSULTATION
    default_sessions INT NOT NULL DEFAULT 1,
    duration_minutes INT NOT NULL DEFAULT 30,
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    package_price DECIMAL(10, 2) NULL,
    device_name VARCHAR(140) NULL,
    wavelength_nm VARCHAR(60) NULL,
    contraindications TEXT NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_derm_catalog_org_code (organization_id, code),
    INDEX idx_derm_catalog_org_cat (organization_id, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Dermatology Consultations & Skin/Hair EMR Visits
CREATE TABLE IF NOT EXISTS derm_visit (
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
    visit_type VARCHAR(30) NOT NULL DEFAULT 'CONSULTATION', -- CONSULTATION, FOLLOW_UP, LASER_SESSION, AESTHETIC_PROCEDURE
    fitzpatrick_type VARCHAR(20) NULL, -- TYPE_I, TYPE_II, TYPE_III, TYPE_IV, TYPE_V, TYPE_VI
    skin_type VARCHAR(40) NULL, -- NORMAL, DRY, OILY, COMBINATION, SENSITIVE, ACNE_PRONE
    hair_scalp_type VARCHAR(60) NULL,

    chief_complaint VARCHAR(500) NULL,
    lesion_location VARCHAR(250) NULL,
    lesion_morphology VARCHAR(250) NULL,
    dermoscopy_findings TEXT NULL,
    diagnosis VARCHAR(500) NULL,
    treatment_plan TEXT NULL,
    home_care_regimen TEXT NULL,
    sunscreen_advice VARCHAR(300) NULL,
    follow_up_date DATE NULL,

    consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 800.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    payment_method VARCHAR(30) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_derm_visit_org_date (organization_id, visit_date),
    INDEX idx_derm_visit_org_status (organization_id, status),
    INDEX idx_derm_visit_patient (patient_id),
    INDEX idx_derm_visit_doctor (doctor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Laser & Aesthetic Procedure Sessions
CREATE TABLE IF NOT EXISTS derm_procedure_session (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    session_number VARCHAR(60) NOT NULL,
    visit_id BIGINT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,

    procedure_id BIGINT NULL,
    procedure_name VARCHAR(180) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'LASER',
    package_code VARCHAR(60) NULL,
    session_index INT NOT NULL DEFAULT 1,
    total_sessions INT NOT NULL DEFAULT 1,

    scheduled_date DATE NOT NULL,
    performed_at TIMESTAMP NULL,
    performed_by VARCHAR(160) NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED', -- SCHEDULED, CONSENT_SIGNED, IN_PROGRESS, COMPLETED, CANCELLED

    body_area VARCHAR(160) NULL,
    device_used VARCHAR(140) NULL,
    fluence_j_cm2 VARCHAR(60) NULL,
    pulse_width_ms VARCHAR(60) NULL,
    spot_size_mm VARCHAR(60) NULL,
    wavelength_nm VARCHAR(60) NULL,
    passes_count INT NULL,
    cooling_method VARCHAR(100) NULL,

    consent_signed BOOLEAN NOT NULL DEFAULT FALSE,
    patch_test_done BOOLEAN NOT NULL DEFAULT FALSE,
    post_care_notes TEXT NULL,
    adverse_reaction VARCHAR(300) NULL,

    fee_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    payment_method VARCHAR(30) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_derm_session_org_date (organization_id, scheduled_date),
    INDEX idx_derm_session_org_status (organization_id, status),
    INDEX idx_derm_session_visit (visit_id),
    INDEX idx_derm_session_patient (patient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Before / After & Dermoscopy Clinical Photos
CREATE TABLE IF NOT EXISTS derm_clinical_photo (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NULL,
    session_id BIGINT NULL,
    patient_id BIGINT NOT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,

    phase VARCHAR(30) NOT NULL DEFAULT 'BEFORE', -- BEFORE, AFTER, DERMOSCOPY, FOLLOW_UP
    body_area VARCHAR(160) NULL,
    caption VARCHAR(300) NULL,
    taken_date DATE NOT NULL,

    file_name VARCHAR(255) NOT NULL,
    file_type VARCHAR(120) NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    file_data LONGBLOB NOT NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_derm_photo_org_patient (organization_id, patient_id),
    INDEX idx_derm_photo_visit (visit_id),
    INDEX idx_derm_photo_phase (organization_id, phase)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Links to Pharmacy E-Prescriptions issued from Dermatology
CREATE TABLE IF NOT EXISTS derm_prescription_link (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NOT NULL,
    prescription_id BIGINT NOT NULL,
    prescription_number VARCHAR(60) NOT NULL,
    summary VARCHAR(500) NULL,
    ordered_by VARCHAR(160) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_derm_rx_visit (visit_id),
    INDEX idx_derm_rx_org (organization_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. RBAC Permissions & Role Grants
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('DERMATOLOGY_READ', 'View dermatology visits, skin/hair EMR, laser procedure schedule, and clinical photos', NOW(6), NOW(6), 'system', 'system'),
('DERMATOLOGY_WRITE', 'Register dermatology visits, schedule laser/aesthetic sessions, and upload clinical photos', NOW(6), NOW(6), 'system', 'system'),
('DERMATOLOGY_CLINICAL', 'Record skin/hair EMR findings, laser treatment parameters, post-care notes, and e-prescriptions', NOW(6), NOW(6), 'system', 'system'),
('DERMATOLOGY_BILLING', 'Manage dermatology procedure catalog pricing and collect consultation or session fees', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('DERMATOLOGY_READ', 'DERMATOLOGY_WRITE', 'DERMATOLOGY_CLINICAL', 'DERMATOLOGY_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('DOCTOR', 'PATHOLOGIST')
  AND p.name IN ('DERMATOLOGY_READ', 'DERMATOLOGY_CLINICAL');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RECEPTIONIST'
  AND p.name IN ('DERMATOLOGY_READ', 'DERMATOLOGY_WRITE', 'DERMATOLOGY_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('DERMATOLOGY_READ', 'DERMATOLOGY_BILLING');

-- 7. Seed Starter Dermatology & Laser Procedures for Existing Active Clinics (Orgs 2 & 5)
INSERT IGNORE INTO derm_procedure_catalog
(organization_id, code, name, category, default_sessions, duration_minutes, unit_price, package_price, device_name, wavelength_nm, contraindications, active, created_by, updated_by)
SELECT o.id, p.code, p.name, p.category, p.default_sessions, p.duration_minutes, p.unit_price, p.package_price, p.device_name, p.wavelength_nm, p.contraindications, TRUE, 'system', 'system'
FROM organization o
CROSS JOIN (
    SELECT 'LHR-FULL' AS code, 'Diode Laser Hair Removal (Full Face)' AS name, 'LASER' AS category, 6 AS default_sessions, 30 AS duration_minutes, 4500.00 AS unit_price, 22000.00 AS package_price, 'Triple-Wavelength Diode Laser' AS device_name, '755/808/1064 nm' AS wavelength_nm, 'Pregnancy, photosensitizing drugs, active herpes simplex, recent sunburn' AS contraindications
    UNION ALL SELECT 'QSW-TONE', 'Q-Switched Nd:YAG Laser Toning', 'LASER', 4, 25, 5000.00, 17500.00, 'Spectra Q-Switched Nd:YAG', '1064 nm', 'Recent isotretinoin (<6m), keloid tendency, active melasma flare'
    UNION ALL SELECT 'CO2-FRAC', 'CO2 Fractional Acne Scar Resurfacing', 'LASER', 3, 45, 9500.00, 25000.00, 'Fractional CO2 Laser', '10600 nm', 'Active cystic acne, isotretinoin within 6 months, Fitzpatrick VI caution'
    UNION ALL SELECT 'PRP-HAIR', 'PRP Hair Restoration Therapy', 'HAIR_PRP', 4, 45, 6500.00, 22000.00, 'Double-Spin Centrifuge + DermaPen', NULL, 'Thrombocytopenia, anticoagulant therapy, scalp infection'
    UNION ALL SELECT 'PEEL-GA', 'Glycolic / Salicylic Chemical Peel', 'PEEL', 4, 20, 2500.00, 8500.00, 'Medical Grade AHA/BHA Solution', NULL, 'Retinoid use within 5 days, aspirin allergy (SA), compromised skin barrier'
    UNION ALL SELECT 'HYDRA-MD', 'HydraFacial MD Vortex Glow', 'FACIAL', 1, 40, 5500.00, 5500.00, 'HydraFacial MD Tower', NULL, 'Active cystic pustular acne, recent resurfacing <2 weeks'
    UNION ALL SELECT 'MNRF-SCAR', 'Microneedling RF (MNRF) Rejuvenation', 'LASER', 3, 45, 11000.00, 29000.00, 'Gold-Tipped Insulated MNRF', 'RF Fractional', 'Pacemaker, pregnancy, active skin infection, metal implants in area'
    UNION ALL SELECT 'BIOPSY-EXC', 'Punch Skin Biopsy / Excision', 'SURGICAL', 1, 30, 3500.00, NULL, 'Sterile 4mm Punch + Histopathology', NULL, 'Bleeding disorder, lidocaine hypersensitivity'
) p
WHERE o.id IN (2, 5);
