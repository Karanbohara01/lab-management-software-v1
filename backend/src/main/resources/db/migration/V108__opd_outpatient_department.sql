-- =====================================================================
-- V108: Hospital Outpatient Department (OPD) Suite
-- Queue & Token Management, Nursing Triage Vitals, Doctor Consultation
-- Workstation (SOAP EMR), and Cross-Department Order Links.
-- =====================================================================

-- 1. OPD Visits & Live Queue Tokens
CREATE TABLE IF NOT EXISTS opd_visit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_number VARCHAR(60) NOT NULL,
    token_number INT NOT NULL,
    token_display VARCHAR(30) NOT NULL,
    visit_date DATE NOT NULL,

    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    patient_phone VARCHAR(50) NULL,
    patient_age_gender VARCHAR(60) NULL,

    doctor_id BIGINT NULL,
    doctor_name VARCHAR(160) NOT NULL,
    doctor_nmc VARCHAR(60) NULL,
    department_name VARCHAR(120) DEFAULT 'General Medicine',
    room_number VARCHAR(40) NULL,
    appointment_id BIGINT NULL,

    visit_type VARCHAR(30) NOT NULL DEFAULT 'NEW', -- NEW, FOLLOW_UP, EMERGENCY, REVIEW
    triage_priority VARCHAR(20) NOT NULL DEFAULT 'ROUTINE', -- ROUTINE, URGENT, EMERGENCY
    status VARCHAR(30) NOT NULL DEFAULT 'WAITING', -- WAITING, VITALS_DONE, IN_CONSULTATION, COMPLETED, ADMITTED_TO_IPD, CANCELLED

    chief_complaint VARCHAR(500) NULL,

    consultation_fee DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
    discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    net_fee DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
    paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    payment_status VARCHAR(20) NOT NULL DEFAULT 'UNPAID', -- UNPAID, PARTIAL, PAID
    payment_method VARCHAR(30) NULL,
    paid_at TIMESTAMP NULL,

    checked_in_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    called_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    follow_up_date DATE NULL,
    linked_ipd_admission_id BIGINT NULL,
    notes TEXT NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_opd_visit_org_date (organization_id, visit_date),
    INDEX idx_opd_visit_org_status (organization_id, status),
    INDEX idx_opd_visit_patient (patient_id),
    INDEX idx_opd_visit_doctor (doctor_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. OPD Nursing Triage & Vitals Records
CREATE TABLE IF NOT EXISTS opd_vital (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NOT NULL,
    bp_systolic INT NULL,
    bp_diastolic INT NULL,
    pulse_bpm INT NULL,
    temperature_c DECIMAL(4, 1) NULL,
    spo2_percent INT NULL,
    respiratory_rate INT NULL,
    weight_kg DECIMAL(5, 2) NULL,
    height_cm DECIMAL(5, 1) NULL,
    bmi DECIMAL(4, 1) NULL,
    blood_sugar_mgdl INT NULL,
    pain_score INT NULL,
    allergies VARCHAR(500) NULL,
    triage_notes TEXT NULL,
    recorded_by VARCHAR(120) NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_opd_vital_org (organization_id),
    INDEX idx_opd_vital_visit (visit_id),
    CONSTRAINT fk_opd_vital_visit FOREIGN KEY (visit_id) REFERENCES opd_visit(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Doctor OPD Clinical Consultation Notes (SOAP + Diagnosis + Plan)
CREATE TABLE IF NOT EXISTS opd_consultation (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NOT NULL UNIQUE,
    chief_complaint TEXT NULL,
    history_of_present_illness TEXT NULL,
    past_medical_history TEXT NULL,
    physical_examination TEXT NULL,
    provisional_diagnosis TEXT NULL,
    final_diagnosis TEXT NULL,
    icd10_code VARCHAR(60) NULL,
    clinical_plan TEXT NULL,
    diet_and_lifestyle_advice TEXT NULL,
    follow_up_date DATE NULL,
    follow_up_notes VARCHAR(255) NULL,
    referred_to_department VARCHAR(120) NULL,
    doctor_id BIGINT NULL,
    doctor_name VARCHAR(160) NULL,
    doctor_nmc VARCHAR(60) NULL,
    signed_at TIMESTAMP NULL,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_opd_consult_org (organization_id),
    INDEX idx_opd_consult_visit (visit_id),
    CONSTRAINT fk_opd_consult_visit FOREIGN KEY (visit_id) REFERENCES opd_visit(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Cross-Department Orders Initiated From OPD Consultation
CREATE TABLE IF NOT EXISTS opd_order_link (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NOT NULL,
    order_type VARCHAR(30) NOT NULL, -- LAB, RADIOLOGY, PHARMACY_RX, IPD_ADMISSION
    target_id BIGINT NULL,
    target_reference VARCHAR(80) NOT NULL,
    summary VARCHAR(500) NULL,
    ordered_by VARCHAR(120) NULL,
    ordered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,

    INDEX idx_opd_link_org (organization_id),
    INDEX idx_opd_link_visit (visit_id),
    CONSTRAINT fk_opd_link_visit FOREIGN KEY (visit_id) REFERENCES opd_visit(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- RBAC Permissions Seeding
-- =====================================================================
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('OPD_READ', 'View OPD registration queue, nursing triage vitals, and outpatient clinical visits', NOW(6), NOW(6), 'system', 'system'),
('OPD_WRITE', 'Register OPD visits, assign queue tokens, collect consultation fees, and update queue status', NOW(6), NOW(6), 'system', 'system'),
('OPD_TRIAGE', 'Capture pre-consultation OPD nursing vitals, allergies, and triage priority', NOW(6), NOW(6), 'system', 'system'),
('OPD_CONSULT', 'Record doctor OPD consultation notes, diagnoses, e-prescriptions, and cross-department orders', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('OPD_READ', 'OPD_WRITE', 'OPD_TRIAGE', 'OPD_CONSULT');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('DOCTOR', 'PATHOLOGIST')
  AND p.name IN ('OPD_READ', 'OPD_TRIAGE', 'OPD_CONSULT');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RECEPTIONIST'
  AND p.name IN ('OPD_READ', 'OPD_WRITE', 'OPD_TRIAGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('LAB_TECHNICIAN', 'SAMPLE_COLLECTION_STAFF')
  AND p.name IN ('OPD_READ', 'OPD_TRIAGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('OPD_READ');

-- =====================================================================
-- Everest Hospital Realistic OPD Demo Seed Data (Today)
-- =====================================================================
INSERT INTO opd_visit (
    organization_id, visit_number, token_number, token_display, visit_date,
    patient_id, patient_name, patient_mrn, patient_phone, patient_age_gender,
    doctor_id, doctor_name, doctor_nmc, department_name, room_number,
    visit_type, triage_priority, status, chief_complaint,
    consultation_fee, discount_amount, net_fee, paid_amount, payment_status, payment_method, paid_at,
    checked_in_at, called_at, completed_at, follow_up_date, created_by, updated_by
) VALUES
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-001'), 1, 'OPD-001', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 0),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 0), 'Karan Sharma'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 0), 'MRN-10492'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 0), '9841234567'),
    '34Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'Dr. Ramesh Shrestha'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'NMC-4821'),
    'Internal Medicine', 'OPD-101',
    'NEW', 'ROUTINE', 'COMPLETED', 'Persistent dry cough and mild evening fever x 4 days',
    600.00, 0.00, 600.00, 600.00, 'PAID', 'CASH', DATE_SUB(NOW(), INTERVAL 150 MINUTE),
    DATE_SUB(NOW(), INTERVAL 155 MINUTE), DATE_SUB(NOW(), INTERVAL 135 MINUTE), DATE_SUB(NOW(), INTERVAL 115 MINUTE), DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-002'), 2, 'OPD-002', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 1),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 1), 'Sunita Adhikari'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 1), 'MRN-10518'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 1), '9801987654'),
    '28Y / Female',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'Dr. Anita Poudel'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'NMC-5219'),
    'Gynaecology & Obstetrics', 'OPD-104',
    'FOLLOW_UP', 'ROUTINE', 'COMPLETED', 'Antenatal routine checkup at 24 weeks gestation',
    500.00, 100.00, 400.00, 400.00, 'PAID', 'DIGITAL_WALLET', DATE_SUB(NOW(), INTERVAL 120 MINUTE),
    DATE_SUB(NOW(), INTERVAL 125 MINUTE), DATE_SUB(NOW(), INTERVAL 105 MINUTE), DATE_SUB(NOW(), INTERVAL 90 MINUTE), DATE_ADD(CURDATE(), INTERVAL 14 DAY), 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-003'), 3, 'OPD-003', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 2),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 2), 'Bikram Rana'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 2), 'MRN-10640'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 2), '9851020304'),
    '56Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'Dr. Ramesh Shrestha'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'NMC-4821'),
    'Cardiology', 'OPD-102',
    'NEW', 'URGENT', 'IN_CONSULTATION', 'Exertional chest tightness and elevated blood pressure since morning',
    800.00, 0.00, 800.00, 800.00, 'PAID', 'CARD', DATE_SUB(NOW(), INTERVAL 45 MINUTE),
    DATE_SUB(NOW(), INTERVAL 50 MINUTE), DATE_SUB(NOW(), INTERVAL 15 MINUTE), NULL, NULL, 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-004'), 4, 'OPD-004', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 3),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 3), 'Gopal Krishna Joshi'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 3), 'MRN-10702'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 3), '9841889900'),
    '62Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'Dr. Anita Poudel'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'NMC-5219'),
    'Pulmonology', 'OPD-104',
    'EMERGENCY', 'EMERGENCY', 'IN_CONSULTATION', 'Acute shortness of breath with wheezing and low SpO2',
    900.00, 0.00, 900.00, 900.00, 'PAID', 'CASH', DATE_SUB(NOW(), INTERVAL 30 MINUTE),
    DATE_SUB(NOW(), INTERVAL 35 MINUTE), DATE_SUB(NOW(), INTERVAL 10 MINUTE), NULL, NULL, 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-005'), 5, 'OPD-005', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 4),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 4), 'Dinesh Rayamajhi'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 4), 'MRN-10819'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 4), '9811223344'),
    '45Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'Dr. Ramesh Shrestha'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'NMC-4821'),
    'Internal Medicine', 'OPD-101',
    'NEW', 'URGENT', 'VITALS_DONE', 'High grade fever 102.5F with body ache and chills x 2 days',
    600.00, 0.00, 600.00, 600.00, 'PAID', 'DIGITAL_WALLET', DATE_SUB(NOW(), INTERVAL 25 MINUTE),
    DATE_SUB(NOW(), INTERVAL 28 MINUTE), NULL, NULL, NULL, 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-006'), 6, 'OPD-006', CURDATE(),
    (SELECT p.id FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 5),
    COALESCE((SELECT p.full_name FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 5), 'Prashant Khadka'),
    COALESCE((SELECT p.mrn FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 5), 'MRN-10920'),
    COALESCE((SELECT p.phone FROM patient p WHERE p.organization_id = 1 ORDER BY p.id ASC LIMIT 1 OFFSET 5), '9841001122'),
    '39Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'Dr. Anita Poudel'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'NMC-5219'),
    'Orthopaedics', 'OPD-105',
    'REVIEW', 'ROUTINE', 'VITALS_DONE', 'Right knee swelling and pain after twisting injury while trekking',
    550.00, 50.00, 500.00, 500.00, 'PAID', 'CASH', DATE_SUB(NOW(), INTERVAL 20 MINUTE),
    DATE_SUB(NOW(), INTERVAL 22 MINUTE), NULL, NULL, NULL, 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-007'), 7, 'OPD-007', CURDATE(),
    NULL, 'Srijana Thapa', 'WALK-IN', '9849112233', '31Y / Female',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'Dr. Ramesh Shrestha'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 0), 'NMC-4821'),
    'General Medicine', 'OPD-101',
    'NEW', 'ROUTINE', 'WAITING', 'Epigastric burning pain and nausea after meals x 1 week',
    500.00, 0.00, 500.00, 500.00, 'PAID', 'CASH', DATE_SUB(NOW(), INTERVAL 12 MINUTE),
    DATE_SUB(NOW(), INTERVAL 14 MINUTE), NULL, NULL, NULL, 'system', 'system'
),
(
    1, CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-008'), 8, 'OPD-008', CURDATE(),
    NULL, 'Dipendra Gurung', 'WALK-IN', '9808334455', '48Y / Male',
    (SELECT d.id FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1),
    COALESCE((SELECT d.full_name FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'Dr. Anita Poudel'),
    COALESCE((SELECT d.nmc_number FROM doctor d WHERE d.organization_id = 1 ORDER BY d.id ASC LIMIT 1 OFFSET 1), 'NMC-5219'),
    'ENT & General', 'OPD-103',
    'NEW', 'ROUTINE', 'WAITING', 'Sore throat, painful swallowing and mild earache',
    500.00, 0.00, 500.00, 0.00, 'UNPAID', NULL, NULL,
    DATE_SUB(NOW(), INTERVAL 6 MINUTE), NULL, NULL, NULL, 'system', 'system'
);

-- Seed Triage Vitals for Visits 1-6
INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 122, 78, 84, 37.6, 98, 18, 68.50, 172.0, 23.2, 104, 2, 'No known drug allergies', 'Mildly febrile, airway clear', 'Nurse Pramila Thapa', DATE_SUB(NOW(), INTERVAL 145 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-001');

INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 114, 72, 82, 36.8, 99, 16, 61.00, 159.0, 24.1, 96, 0, 'NKDA', 'ANC routine vitals stable', 'Nurse Deepa Shrestha', DATE_SUB(NOW(), INTERVAL 115 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-002');

INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 162, 98, 96, 36.9, 96, 20, 76.00, 170.0, 26.3, 148, 5, 'Sulfa drugs', 'Elevated BP + chest discomfort, prioritized for cardiology consult', 'Nurse Pramila Thapa', DATE_SUB(NOW(), INTERVAL 40 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-003');

INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 138, 86, 112, 37.3, 90, 26, 69.00, 168.0, 24.4, 132, 4, 'Aspirin intolerance', 'Hypoxemia SpO2 90% on room air; immediate physician alert', 'Nurse Bipin Karki', DATE_SUB(NOW(), INTERVAL 28 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-004');

INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 118, 76, 104, 39.2, 97, 20, 72.00, 174.0, 23.8, 110, 4, 'NKDA', 'High fever 39.2C recorded at triage', 'Nurse Deepa Shrestha', DATE_SUB(NOW(), INTERVAL 20 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-005');

INSERT INTO opd_vital (
    organization_id, visit_id, bp_systolic, bp_diastolic, pulse_bpm, temperature_c, spo2_percent,
    respiratory_rate, weight_kg, height_cm, bmi, blood_sugar_mgdl, pain_score, allergies, triage_notes, recorded_by, recorded_at
)
SELECT 1, v.id, 124, 80, 78, 36.7, 99, 16, 74.50, 175.0, 24.3, 98, 6, 'NKDA', 'Mild right knee effusion noted, able to bear weight partially', 'Nurse Rupa Adhikari', DATE_SUB(NOW(), INTERVAL 15 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-006');

-- Seed Doctor Consultations for Visits 1-3
INSERT INTO opd_consultation (
    organization_id, visit_id, chief_complaint, history_of_present_illness, past_medical_history,
    physical_examination, provisional_diagnosis, final_diagnosis, icd10_code, clinical_plan,
    diet_and_lifestyle_advice, follow_up_date, follow_up_notes, doctor_id, doctor_name, doctor_nmc, signed_at
)
SELECT 1, v.id,
    'Persistent dry cough and mild evening fever x 4 days',
    'Patient reports non-productive cough worsening at night accompanied by evening rise in temperature up to 100.5F and mild sore throat. No hemoptysis or chest pain.',
    'No history of asthma, tuberculosis, hypertension, or diabetes mellitus.',
    'General: Alert, oriented. Throat: Mild pharyngeal congestion. Chest: Bilateral vesicular breath sounds, occasional scattered rhonchi, no crepitations. CVS: S1 S2 normal.',
    'Acute Upper Respiratory Tract Infection / Acute Bronchitis',
    'Acute Bronchitis (Unspecified)',
    'J20.9',
    '1. Start Tab. Azithromycin 500mg OD x 5 days\n2. Tab. Paracetamol 500mg SOS for fever\n3. Steam inhalation BD & warm saline gargles\n4. Order CBC, CRP and Chest X-Ray PA if fever persists > 72 hrs',
    'Warm fluids, avoid cold beverages and dust exposure, adequate rest.',
    DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'Review with CBC & CXR reports if symptoms persist',
    v.doctor_id, v.doctor_name, v.doctor_nmc, DATE_SUB(NOW(), INTERVAL 115 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-001');

INSERT INTO opd_consultation (
    organization_id, visit_id, chief_complaint, history_of_present_illness, past_medical_history,
    physical_examination, provisional_diagnosis, final_diagnosis, icd10_code, clinical_plan,
    diet_and_lifestyle_advice, follow_up_date, follow_up_notes, doctor_id, doctor_name, doctor_nmc, signed_at
)
SELECT 1, v.id,
    'Antenatal routine checkup at 24 weeks gestation',
    'G1P0 at 24 weeks POG attending routine ANC visit. Quickening perceived well. No vaginal bleeding, leaking, headache, or pedal edema.',
    'Hypothyroidism on Tab. Thyroxine 25mcg OD.',
    'Abdomen: Uterus corresponds to 24 weeks size, FHR 144 bpm regular. Pedal edema absent. BP 114/72 mmHg.',
    '24 Weeks Primigravida - Normal Antenatal Progress',
    'Supervision of normal pregnancy, second trimester',
    'Z34.02',
    '1. Continue Tab. Folic Acid + Iron + Calcium OD\n2. Continue Tab. Thyroxine 25mcg empty stomach\n3. Order OGTT 75g, TSH, and Anomaly/Growth Scan follow-up',
    'High protein balanced diet, iron-rich green vegetables, 8 hrs sleep, avoid heavy lifting.',
    DATE_ADD(CURDATE(), INTERVAL 14 DAY), 'Repeat TSH & OGTT review',
    v.doctor_id, v.doctor_name, v.doctor_nmc, DATE_SUB(NOW(), INTERVAL 90 MINUTE)
FROM opd_visit v WHERE v.visit_number = CONCAT('OPD-', DATE_FORMAT(CURDATE(), '%Y%m%d'), '-002');
