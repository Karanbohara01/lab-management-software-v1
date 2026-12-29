-- =====================================================================
-- V185: Physiotherapy & Rehabilitation Clinical Module
-- Tiered P1-P6 Modality Rate Card, Physio OPD Assessments (VAS/ROM/MMT),
-- Multi-Session Rehab Plans, Daily Therapy Sessions, Senior Citizen (15%)
-- & Indigent/Disabled (100%) Concessions, Billing Counter & GL 4080.
-- =====================================================================

-- 1. Physiotherapy Modality & Tiered Rate Card (P1-P6)
CREATE TABLE IF NOT EXISTS physio_modality_catalog (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    category VARCHAR(40) NOT NULL DEFAULT 'ELECTROTHERAPY', -- ELECTROTHERAPY, HEAT_COLD, MANUAL_THERAPY, EXERCISE_REHAB, SPECIAL_THERAPY, PACKAGE
    description VARCHAR(500) NULL,
    has_tiers BOOLEAN NOT NULL DEFAULT FALSE,
    price_p1 DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    price_p2 DECIMAL(10, 2) NULL,
    price_p3 DECIMAL(10, 2) NULL,
    price_p4 DECIMAL(10, 2) NULL,
    price_p5 DECIMAL(10, 2) NULL,
    price_p6 DECIMAL(10, 2) NULL,
    default_duration_min INT NOT NULL DEFAULT 20,
    sort_order INT NOT NULL DEFAULT 100,
    active BOOLEAN NOT NULL DEFAULT TRUE,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_physio_catalog_org_code (organization_id, code),
    INDEX idx_physio_catalog_org_cat (organization_id, category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Physiotherapy Consultation & Assessment Visits
CREATE TABLE IF NOT EXISTS physio_visit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_number VARCHAR(60) NOT NULL,
    visit_date DATE NOT NULL,
    token_number INT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    patient_phone VARCHAR(50) NULL,
    patient_age_gender VARCHAR(60) NULL,

    doctor_id BIGINT NULL,
    doctor_name VARCHAR(160) NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'WAITING', -- WAITING, IN_ASSESSMENT, COMPLETED, CANCELLED
    visit_type VARCHAR(30) NOT NULL DEFAULT 'NEW_CONSULTATION', -- NEW_CONSULTATION, FOLLOW_UP, THERAPY_ONLY
    concession_type VARCHAR(30) NOT NULL DEFAULT 'NONE', -- NONE, SENIOR_CITIZEN, INDIGENT_FREE, STAFF
    concession_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,

    chief_complaint VARCHAR(500) NULL,
    body_region VARCHAR(160) NULL,
    diagnosis VARCHAR(500) NULL,
    vas_pain_score INT NULL, -- 0-10 Visual Analog Scale
    rom_notes TEXT NULL, -- Range of Motion / Goniometry
    mmt_grade VARCHAR(120) NULL, -- Manual Muscle Testing (0/5 to 5/5)
    clinical_notes TEXT NULL,
    home_exercise_plan TEXT NULL,
    follow_up_date DATE NULL,

    consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 600.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    net_fee DECIMAL(10, 2) NOT NULL DEFAULT 600.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID, WAIVED
    payment_method VARCHAR(30) NULL,
    invoice_id BIGINT NULL,
    invoice_number VARCHAR(32) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_physio_visit_org_num (organization_id, visit_number),
    CONSTRAINT fk_physio_visit_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL,
    INDEX idx_physio_visit_org_date (organization_id, visit_date),
    INDEX idx_physio_visit_org_status (organization_id, status),
    INDEX idx_physio_visit_patient (patient_id),
    INDEX idx_physio_visit_invoice (invoice_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Multi-Session Physiotherapy Treatment / Rehab Plans
CREATE TABLE IF NOT EXISTS physio_treatment_plan (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    plan_number VARCHAR(60) NOT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    patient_phone VARCHAR(50) NULL,

    visit_id BIGINT NULL,
    therapist_id BIGINT NULL,
    therapist_name VARCHAR(160) NOT NULL,

    diagnosis VARCHAR(500) NOT NULL,
    body_region VARCHAR(160) NULL,
    recommended_modalities VARCHAR(500) NULL,
    planned_sessions INT NOT NULL DEFAULT 10,
    completed_sessions INT NOT NULL DEFAULT 0,
    frequency VARCHAR(40) NOT NULL DEFAULT 'DAILY', -- DAILY, ALTERNATE_DAYS, THRICE_WEEKLY, WEEKLY
    concession_type VARCHAR(30) NOT NULL DEFAULT 'NONE',
    concession_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    baseline_vas_pain INT NULL,
    latest_vas_pain INT NULL,
    start_date DATE NOT NULL,
    end_date DATE NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'ACTIVE', -- ACTIVE, COMPLETED, DISCONTINUED
    notes TEXT NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_physio_plan_org_num (organization_id, plan_number),
    CONSTRAINT fk_physio_plan_visit FOREIGN KEY (visit_id) REFERENCES physio_visit (id) ON DELETE SET NULL,
    INDEX idx_physio_plan_org_status (organization_id, status),
    INDEX idx_physio_plan_patient (patient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Individual Daily Physiotherapy Sessions
CREATE TABLE IF NOT EXISTS physio_session (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    session_number VARCHAR(60) NOT NULL,
    session_date DATE NOT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    patient_phone VARCHAR(50) NULL,

    plan_id BIGINT NULL,
    visit_id BIGINT NULL,
    session_index INT NULL,

    therapist_id BIGINT NULL,
    therapist_name VARCHAR(160) NOT NULL,

    status VARCHAR(30) NOT NULL DEFAULT 'COMPLETED', -- SCHEDULED, IN_PROGRESS, COMPLETED, CANCELLED
    pre_vas_pain INT NULL,
    post_vas_pain INT NULL,
    rom_progress VARCHAR(400) NULL,
    session_notes TEXT NULL,

    concession_type VARCHAR(30) NOT NULL DEFAULT 'NONE',
    concession_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    gross_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    net_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID, WAIVED
    payment_method VARCHAR(30) NULL,
    invoice_id BIGINT NULL,
    invoice_number VARCHAR(32) NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    UNIQUE KEY uk_physio_session_org_num (organization_id, session_number),
    CONSTRAINT fk_physio_session_plan FOREIGN KEY (plan_id) REFERENCES physio_treatment_plan (id) ON DELETE SET NULL,
    CONSTRAINT fk_physio_session_visit FOREIGN KEY (visit_id) REFERENCES physio_visit (id) ON DELETE SET NULL,
    CONSTRAINT fk_physio_session_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL,
    INDEX idx_physio_session_org_date (organization_id, session_date),
    INDEX idx_physio_session_org_status (organization_id, status),
    INDEX idx_physio_session_patient (patient_id),
    INDEX idx_physio_session_plan (plan_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Individual Modality Lines Applied in a Physiotherapy Session
CREATE TABLE IF NOT EXISTS physio_session_item (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    session_id BIGINT NOT NULL,
    modality_id BIGINT NULL,
    modality_code VARCHAR(40) NOT NULL,
    modality_name VARCHAR(180) NOT NULL,
    tier_code VARCHAR(10) NOT NULL DEFAULT 'P1', -- P1, P2, P3, P4, P5, P6
    body_area VARCHAR(120) NULL,
    duration_min INT NOT NULL DEFAULT 20,
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    quantity INT NOT NULL DEFAULT 1,
    line_total DECIMAL(10, 2) NOT NULL DEFAULT 0.00,

    CONSTRAINT fk_physio_sitem_session FOREIGN KEY (session_id) REFERENCES physio_session (id) ON DELETE CASCADE,
    INDEX idx_physio_sitem_session (session_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. RBAC Permissions & Role Grants
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('PHYSIO_READ', 'View physiotherapy visits, rehab plans, daily therapy sessions, and P1-P6 rate card', NOW(6), NOW(6), 'system', 'system'),
('PHYSIO_WRITE', 'Register physiotherapy visits, create rehab plans, and log daily therapy sessions', NOW(6), NOW(6), 'system', 'system'),
('PHYSIO_CLINICAL', 'Record VAS pain scores, ROM/MMT clinical assessments, and home exercise plans', NOW(6), NOW(6), 'system', 'system'),
('PHYSIO_BILLING', 'Manage physiotherapy P1-P6 rate card pricing, collect fees, and issue IRD invoices', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('PHYSIO_READ', 'PHYSIO_WRITE', 'PHYSIO_CLINICAL', 'PHYSIO_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('DOCTOR', 'PATHOLOGIST')
  AND p.name IN ('PHYSIO_READ', 'PHYSIO_CLINICAL', 'PHYSIO_WRITE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RECEPTIONIST'
  AND p.name IN ('PHYSIO_READ', 'PHYSIO_WRITE', 'PHYSIO_BILLING');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('PHYSIO_READ', 'PHYSIO_BILLING');
