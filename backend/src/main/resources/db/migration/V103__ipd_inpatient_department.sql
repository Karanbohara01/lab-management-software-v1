-- =====================================================================
-- V103: Inpatient Department (IPD) Enterprise Management Suite
-- Wards, Beds, Inpatient Admissions, Bed Transfers, Clinical Rounds,
-- Nursing Care & Vitals Chart, Medication Administration Record (MAR),
-- Daily Inpatient Billing & Folio, and Clinical Discharge Summaries.
-- =====================================================================

-- 1. IPD Wards / Units (ICU, CCU, NICU, General, Cabins, Post-Op)
CREATE TABLE IF NOT EXISTS ipd_ward (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(120) NOT NULL,
    category VARCHAR(50) NOT NULL, -- 'ICU', 'CCU', 'NICU', 'GENERAL_MALE', 'GENERAL_FEMALE', 'SEMI_PRIVATE', 'DELUXE_CABIN', 'POST_OP', 'EMERGENCY_OBSERVATION'
    floor_number VARCHAR(30) DEFAULT '1st Floor',
    in_charge_nurse VARCHAR(120),
    contact_ext VARCHAR(40),
    total_beds INT NOT NULL DEFAULT 0,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_ward_org (organization_id),
    INDEX idx_ipd_ward_code (code),
    INDEX idx_ipd_ward_cat (category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. IPD Hospital Beds & Equipment Capabilities
CREATE TABLE IF NOT EXISTS ipd_bed (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    ward_id BIGINT NOT NULL,
    bed_number VARCHAR(40) NOT NULL,
    room_number VARCHAR(50),
    bed_type VARCHAR(50) NOT NULL DEFAULT 'STANDARD', -- 'STANDARD', 'FOWLER', 'ICU_VENTILATOR', 'OXYGEN_ATTACHED', 'ELECTRIC_CABIN'
    daily_rate DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(40) NOT NULL DEFAULT 'VACANT', -- 'VACANT', 'OCCUPIED', 'CLEANING_MAINTENANCE', 'RESERVED'
    current_admission_id BIGINT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_bed_org (organization_id),
    INDEX idx_ipd_bed_ward (ward_id),
    INDEX idx_ipd_bed_status (status),
    CONSTRAINT fk_ipd_bed_ward FOREIGN KEY (ward_id) REFERENCES ipd_ward(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. IPD Inpatient Admissions (Encounters)
CREATE TABLE IF NOT EXISTS ipd_admission (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_number VARCHAR(60) NOT NULL,
    patient_id BIGINT,
    patient_name VARCHAR(150) NOT NULL,
    patient_mrn VARCHAR(60),
    patient_phone VARCHAR(50),
    patient_age_gender VARCHAR(50),
    emergency_contact_name VARCHAR(150),
    emergency_contact_phone VARCHAR(50),
    relationship VARCHAR(60),
    attending_doctor_id BIGINT,
    attending_doctor_name VARCHAR(150) NOT NULL,
    department_id BIGINT,
    department_name VARCHAR(120),
    admitting_diagnosis TEXT NOT NULL,
    initial_vitals VARCHAR(255),
    triage_level VARCHAR(30) NOT NULL DEFAULT 'ROUTINE', -- 'ROUTINE', 'URGENT', 'CRITICAL'
    ward_id BIGINT NOT NULL,
    bed_id BIGINT NOT NULL,
    admission_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    discharge_date TIMESTAMP NULL,
    initial_deposit_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    running_charges_total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(40) NOT NULL DEFAULT 'ADMITTED', -- 'ADMITTED', 'TRANSFERRED', 'DISCHARGED', 'DISCHARGED_ON_REQUEST_LAMA', 'ABSCONDED', 'DECEASED'
    discharge_type VARCHAR(40), -- 'PLANNED_RECOVERY', 'LAMA', 'DOR', 'REFERRED_HIGHER_CENTER', 'DEATH'
    notes TEXT,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_adm_org (organization_id),
    INDEX idx_ipd_adm_num (admission_number),
    INDEX idx_ipd_adm_patient (patient_id),
    INDEX idx_ipd_adm_status (status),
    INDEX idx_ipd_adm_ward (ward_id),
    INDEX idx_ipd_adm_bed (bed_id),
    CONSTRAINT fk_ipd_adm_ward FOREIGN KEY (ward_id) REFERENCES ipd_ward(id),
    CONSTRAINT fk_ipd_adm_bed FOREIGN KEY (bed_id) REFERENCES ipd_bed(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. IPD Bed Transfers Audit & Movement History
CREATE TABLE IF NOT EXISTS ipd_bed_transfer (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL,
    from_ward_id BIGINT NOT NULL,
    from_bed_id BIGINT NOT NULL,
    to_ward_id BIGINT NOT NULL,
    to_bed_id BIGINT NOT NULL,
    transfer_reason VARCHAR(255) NOT NULL,
    transferred_by VARCHAR(100) NOT NULL,
    transferred_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_tx_org (organization_id),
    INDEX idx_ipd_tx_adm (admission_id),
    CONSTRAINT fk_ipd_tx_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id) ON DELETE CASCADE,
    CONSTRAINT fk_ipd_tx_from_ward FOREIGN KEY (from_ward_id) REFERENCES ipd_ward(id),
    CONSTRAINT fk_ipd_tx_to_ward FOREIGN KEY (to_ward_id) REFERENCES ipd_ward(id),
    CONSTRAINT fk_ipd_tx_from_bed FOREIGN KEY (from_bed_id) REFERENCES ipd_bed(id),
    CONSTRAINT fk_ipd_tx_to_bed FOREIGN KEY (to_bed_id) REFERENCES ipd_bed(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. IPD Doctor Clinical Rounds & Progress Notes (SOAP format)
CREATE TABLE IF NOT EXISTS ipd_clinical_note (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL,
    note_type VARCHAR(40) NOT NULL DEFAULT 'DOCTOR_ROUND', -- 'DOCTOR_ROUND', 'CONSULTANT_REVIEW', 'NURSE_NOTE', 'ANESTHESIA_NOTE'
    doctor_name VARCHAR(150) NOT NULL,
    subjective TEXT,
    objective TEXT,
    assessment TEXT NOT NULL,
    plan TEXT NOT NULL,
    is_confidential BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_note_org (organization_id),
    INDEX idx_ipd_note_adm (admission_id),
    CONSTRAINT fk_ipd_note_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. IPD Nursing Care Chart, Vitals & Fluid Intake/Output
CREATE TABLE IF NOT EXISTS ipd_vital_sign (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL,
    temperature_c DECIMAL(4, 1), -- e.g. 37.2
    pulse_bpm INT,              -- e.g. 78
    bp_systolic INT,            -- e.g. 120
    bp_diastolic INT,           -- e.g. 80
    spo2_percent INT,           -- e.g. 98
    respiratory_rate INT,       -- e.g. 18
    blood_glucose_mgdl INT,     -- e.g. 110
    pain_score INT DEFAULT 0,   -- 0 to 10 scale
    gcs_score INT DEFAULT 15,   -- 3 to 15 Glasgow Coma Scale
    iv_intake_ml INT DEFAULT 0,
    oral_intake_ml INT DEFAULT 0,
    urine_output_ml INT DEFAULT 0,
    drain_output_ml INT DEFAULT 0,
    is_abnormal BOOLEAN NOT NULL DEFAULT FALSE,
    recorded_by VARCHAR(120) NOT NULL,
    recorded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_vital_org (organization_id),
    INDEX idx_ipd_vital_adm (admission_id),
    CONSTRAINT fk_ipd_vital_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. IPD Medication Administration Record (MAR)
CREATE TABLE IF NOT EXISTS ipd_medication_admin (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL,
    medication_name VARCHAR(200) NOT NULL,
    dose VARCHAR(60) NOT NULL, -- e.g. '1 gm', '500 mg', '40 mg'
    route VARCHAR(50) NOT NULL DEFAULT 'IV_BOLUS', -- 'ORAL', 'IV_INFUSION', 'IV_BOLUS', 'IM', 'SC', 'TOPICAL', 'NEBULIZATION'
    frequency VARCHAR(50) NOT NULL DEFAULT 'TDS', -- 'OD', 'BD', 'TDS', 'QID', 'SOS', 'STAT'
    scheduled_time TIMESTAMP NOT NULL,
    administered_time TIMESTAMP NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'SCHEDULED', -- 'SCHEDULED', 'GIVEN', 'WITHHELD', 'REFUSED', 'MISSED'
    administered_by VARCHAR(120),
    notes VARCHAR(255),
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_mar_org (organization_id),
    INDEX idx_ipd_mar_adm (admission_id),
    INDEX idx_ipd_mar_status (status),
    CONSTRAINT fk_ipd_mar_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. IPD Inpatient Billing Charges & Folio Ledger
CREATE TABLE IF NOT EXISTS ipd_charge (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL,
    charge_type VARCHAR(50) NOT NULL, -- 'BED_CHARGE', 'NURSING_CARE', 'DOCTOR_VISIT', 'OXYGEN_THERAPY', 'PROCEDURE_EQUIPMENT', 'MEDICATION', 'LAB_TEST', 'RADIOLOGY_SCAN'
    description VARCHAR(255) NOT NULL,
    quantity DECIMAL(8, 2) NOT NULL DEFAULT 1.00,
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    charge_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    is_billed BOOLEAN NOT NULL DEFAULT FALSE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_charge_org (organization_id),
    INDEX idx_ipd_charge_adm (admission_id),
    INDEX idx_ipd_charge_type (charge_type),
    CONSTRAINT fk_ipd_charge_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. IPD Clinical Discharge Summaries (Official Discharge Card)
CREATE TABLE IF NOT EXISTS ipd_discharge_summary (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    admission_id BIGINT NOT NULL UNIQUE,
    discharge_number VARCHAR(60) NOT NULL,
    discharge_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    discharge_type VARCHAR(40) NOT NULL DEFAULT 'PLANNED_RECOVERY', -- 'PLANNED_RECOVERY', 'LAMA', 'DOR', 'REFERRED_HIGHER_CENTER', 'DEATH'
    final_diagnosis TEXT NOT NULL,
    icd10_code VARCHAR(50),
    clinical_summary LONGTEXT NOT NULL,
    hospital_course LONGTEXT NOT NULL,
    procedures_performed TEXT,
    condition_at_discharge VARCHAR(255) NOT NULL,
    lab_investigations_summary TEXT,
    radiology_summary TEXT,
    discharge_medications LONGTEXT,
    follow_up_instructions TEXT,
    warning_signs TEXT,
    verified_by_doctor VARCHAR(150) NOT NULL,
    verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_ipd_dis_org (organization_id),
    INDEX idx_ipd_dis_adm (admission_id),
    INDEX idx_ipd_dis_num (discharge_number),
    CONSTRAINT fk_ipd_dis_adm FOREIGN KEY (admission_id) REFERENCES ipd_admission(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- RBAC Permissions Seeding
-- =====================================================================
INSERT INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('IPD_READ', 'View inpatient wards, bed census matrix, and admitted patient charts', NOW(6), NOW(6), 'system', 'system'),
('IPD_WRITE', 'Manage wards, beds, and inpatient admissions', NOW(6), NOW(6), 'system', 'system'),
('IPD_ADMIT', 'Register new inpatient admissions and assign beds', NOW(6), NOW(6), 'system', 'system'),
('IPD_CLINICAL', 'Record doctor progress notes, nursing vitals, and MAR drug administration', NOW(6), NOW(6), 'system', 'system'),
('IPD_DISCHARGE', 'Prepare and release clinical discharge summaries and release beds', NOW(6), NOW(6), 'system', 'system'),
('IPD_BILLING', 'Post bed charges, nursing fees, and generate IPD settlement statements', NOW(6), NOW(6), 'system', 'system');

-- Grant permissions to Roles
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR') 
  AND p.name IN ('IPD_READ', 'IPD_WRITE', 'IPD_ADMIT', 'IPD_CLINICAL', 'IPD_DISCHARGE', 'IPD_BILLING');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name IN ('PATHOLOGIST', 'DOCTOR') 
  AND p.name IN ('IPD_READ', 'IPD_CLINICAL', 'IPD_DISCHARGE');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name IN ('LAB_TECHNICIAN', 'SAMPLE_COLLECTION_STAFF') 
  AND p.name IN ('IPD_READ', 'IPD_CLINICAL');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name = 'RECEPTIONIST' 
  AND p.name IN ('IPD_READ', 'IPD_WRITE', 'IPD_ADMIT', 'IPD_BILLING');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name = 'ACCOUNTANT' 
  AND p.name IN ('IPD_READ', 'IPD_BILLING');

-- =====================================================================
-- Baseline Seed Data for Wards, Beds, and Inpatient Admissions
-- =====================================================================
INSERT INTO ipd_ward (organization_id, code, name, category, floor_number, in_charge_nurse, contact_ext, total_beds) VALUES
(1, 'ICU-MAIN', 'Intensive Care Unit (Critical Care)', 'ICU', '2nd Floor', 'Sr. Nurse Pramila Thapa', '2101', 6),
(1, 'CCU-CARD', 'Coronary Care Unit (CCU)', 'CCU', '2nd Floor', 'Sr. Nurse Sabina Maharjan', '2105', 4),
(1, 'MED-MALE', 'General Medical Ward (Male)', 'GENERAL_MALE', '3rd Floor', 'Nurse Deepa Shrestha', '3101', 8),
(1, 'SURG-FEM', 'General Surgical Ward (Female)', 'GENERAL_FEMALE', '3rd Floor', 'Nurse Rupa Adhikari', '3105', 8),
(1, 'DELUXE-CAB', 'Deluxe Private Cabin Suites', 'DELUXE_CABIN', '4th Floor', 'Nurse Anju Tamang', '4101', 4),
(1, 'EMERG-OBS', 'Emergency Observation Unit', 'EMERGENCY_OBSERVATION', 'Ground Floor', 'Nurse Bipin Karki', '1105', 6);

-- Seed Beds for each Ward
INSERT INTO ipd_bed (organization_id, ward_id, bed_number, room_number, bed_type, daily_rate, status) VALUES
-- ICU Beds (Ward 1)
(1, 1, 'ICU-B01', 'Room 201', 'ICU_VENTILATOR', 8500.00, 'OCCUPIED'),
(1, 1, 'ICU-B02', 'Room 201', 'ICU_VENTILATOR', 8500.00, 'OCCUPIED'),
(1, 1, 'ICU-B03', 'Room 202', 'ICU_VENTILATOR', 8500.00, 'VACANT'),
(1, 1, 'ICU-B04', 'Room 202', 'ICU_VENTILATOR', 8500.00, 'VACANT'),
(1, 1, 'ICU-B05', 'Room 203', 'OXYGEN_ATTACHED', 6500.00, 'CLEANING_MAINTENANCE'),
(1, 1, 'ICU-B06', 'Room 203', 'OXYGEN_ATTACHED', 6500.00, 'VACANT'),

-- CCU Beds (Ward 2)
(1, 2, 'CCU-B01', 'Room 205', 'OXYGEN_ATTACHED', 7000.00, 'OCCUPIED'),
(1, 2, 'CCU-B02', 'Room 205', 'OXYGEN_ATTACHED', 7000.00, 'VACANT'),
(1, 2, 'CCU-B03', 'Room 206', 'OXYGEN_ATTACHED', 7000.00, 'VACANT'),
(1, 2, 'CCU-B04', 'Room 206', 'OXYGEN_ATTACHED', 7000.00, 'RESERVED'),

-- Male Medical Ward (Ward 3)
(1, 3, 'MW-B01', 'Room 301', 'STANDARD', 1500.00, 'OCCUPIED'),
(1, 3, 'MW-B02', 'Room 301', 'STANDARD', 1500.00, 'OCCUPIED'),
(1, 3, 'MW-B03', 'Room 302', 'FOWLER', 1800.00, 'VACANT'),
(1, 3, 'MW-B04', 'Room 302', 'FOWLER', 1800.00, 'VACANT'),
(1, 3, 'MW-B05', 'Room 303', 'STANDARD', 1500.00, 'VACANT'),
(1, 3, 'MW-B06', 'Room 303', 'STANDARD', 1500.00, 'CLEANING_MAINTENANCE'),
(1, 3, 'MW-B07', 'Room 304', 'STANDARD', 1500.00, 'VACANT'),
(1, 3, 'MW-B08', 'Room 304', 'STANDARD', 1500.00, 'VACANT'),

-- Female Surgical Ward (Ward 4)
(1, 4, 'FW-B01', 'Room 305', 'FOWLER', 1800.00, 'OCCUPIED'),
(1, 4, 'FW-B02', 'Room 305', 'FOWLER', 1800.00, 'VACANT'),
(1, 4, 'FW-B03', 'Room 306', 'STANDARD', 1500.00, 'VACANT'),
(1, 4, 'FW-B04', 'Room 306', 'STANDARD', 1500.00, 'VACANT'),
(1, 4, 'FW-B05', 'Room 307', 'STANDARD', 1500.00, 'VACANT'),
(1, 4, 'FW-B06', 'Room 307', 'STANDARD', 1500.00, 'VACANT'),
(1, 4, 'FW-B07', 'Room 308', 'STANDARD', 1500.00, 'VACANT'),
(1, 4, 'FW-B08', 'Room 308', 'STANDARD', 1500.00, 'VACANT'),

-- Deluxe Cabins (Ward 5)
(1, 5, 'CAB-401', 'Suite 401', 'ELECTRIC_CABIN', 5500.00, 'OCCUPIED'),
(1, 5, 'CAB-402', 'Suite 402', 'ELECTRIC_CABIN', 5500.00, 'VACANT'),
(1, 5, 'CAB-403', 'Suite 403', 'ELECTRIC_CABIN', 5500.00, 'VACANT'),
(1, 5, 'CAB-404', 'Suite 404', 'ELECTRIC_CABIN', 5500.00, 'RESERVED');

-- Seed Active Inpatient Admissions
INSERT INTO ipd_admission (
    organization_id, admission_number, patient_id, patient_name, patient_mrn, patient_phone, patient_age_gender,
    emergency_contact_name, emergency_contact_phone, relationship, attending_doctor_id, attending_doctor_name,
    department_name, admitting_diagnosis, initial_vitals, triage_level, ward_id, bed_id, initial_deposit_amount, running_charges_total, status, admission_date
) VALUES
(
    1, 'IPD-2026-00101', 1, 'Karan Sharma', 'MRN-10492', '9841234567', '34Y / M',
    'Sarita Sharma', '9841998877', 'Spouse', 1, 'Dr. Ramesh Shrestha (MD Internal Medicine)',
    'Internal Medicine', 'Community-Acquired Bilateral Pneumonia with Respiratory Distress',
    'BP 125/82, HR 96, SpO2 91% (RA), Temp 101.4°F, RR 24', 'CRITICAL', 1, 1, 25000.00, 18500.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 2 DAY)
),
(
    1, 'IPD-2026-00102', 2, 'Sunita Adhikari', 'MRN-10518', '9801987654', '28Y / F',
    'Mohan Adhikari', '9801554433', 'Father', 2, 'Dr. Anita Poudel (MD Gynaecology)',
    'Gynaecology & Obstetrics', 'Acute Appendicitis with Mild Pelvic Peritonitis (Post Laparoscopic Appendectomy Day 1)',
    'BP 110/70, HR 82, SpO2 98%, Temp 98.6°F, RR 18', 'ROUTINE', 4, 19, 20000.00, 14200.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 1 DAY)
),
(
    1, 'IPD-2026-00103', 3, 'Bikram Rana', 'MRN-10640', '9851020304', '56Y / M',
    'Pooja Rana', '9851776655', 'Daughter', 3, 'Dr. P. Maharjan (MD Neurology)',
    'Neurology & Critical Care', 'Acute Ischemic Stroke with Left Hemiparesis (NIHSS 12)',
    'BP 160/95, HR 88, SpO2 95%, Temp 99.1°F, RR 20', 'CRITICAL', 1, 2, 40000.00, 32000.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 3 DAY)
),
(
    1, 'IPD-2026-00104', 4, 'Gopal Krishna Joshi', 'MRN-10702', '9841889900', '62Y / M',
    'Nabin Joshi', '9841332211', 'Son', 4, 'Dr. B. K. Acharya (MD Cardiology)',
    'Cardiology', 'Acute Anterior Wall STEMI - Post Primary PCI / Stenting',
    'BP 130/84, HR 72, SpO2 97%, Temp 98.4°F', 'URGENT', 2, 7, 50000.00, 41500.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 2 DAY)
),
(
    1, 'IPD-2026-00105', 5, 'Dinesh Rayamajhi', 'MRN-10819', '9811223344', '45Y / M',
    'Sabita Rayamajhi', '9811998877', 'Spouse', 1, 'Dr. Ramesh Shrestha (MD Internal Medicine)',
    'Internal Medicine', 'Acute Gastroenteritis with Severe Dehydration & Prerenal AKI',
    'BP 100/60, HR 102, SpO2 98%, Temp 99.8°F', 'ROUTINE', 3, 11, 15000.00, 8400.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 1 DAY)
),
(
    1, 'IPD-2026-00106', 6, 'Prashant Khadka', 'MRN-10920', '9841001122', '39Y / M',
    'Anjali Khadka', '9841990011', 'Spouse', 5, 'Dr. S. K. Shrestha (MS Orthopaedics)',
    'Orthopaedics', 'Right Femur Shaft Fracture - Closed Reduction & Interlocking Nailing',
    'BP 120/80, HR 76, SpO2 99%, Temp 98.6°F', 'ROUTINE', 5, 27, 60000.00, 52000.00, 'ADMITTED',
    DATE_SUB(NOW(), INTERVAL 4 DAY)
);

-- Update Beds to set current admission IDs
UPDATE ipd_bed SET current_admission_id = 1 WHERE id = 1;
UPDATE ipd_bed SET current_admission_id = 3 WHERE id = 2;
UPDATE ipd_bed SET current_admission_id = 4 WHERE id = 7;
UPDATE ipd_bed SET current_admission_id = 5 WHERE id = 11;
UPDATE ipd_bed SET current_admission_id = 2 WHERE id = 19;
UPDATE ipd_bed SET current_admission_id = 6 WHERE id = 27;

-- Seed Doctor Progress Notes (SOAP format)
INSERT INTO ipd_clinical_note (organization_id, admission_id, note_type, doctor_name, subjective, objective, assessment, plan) VALUES
(
    1, 1, 'DOCTOR_ROUND', 'Dr. Ramesh Shrestha (MD Internal Medicine)',
    'Patient feels less breathless today. Cough persistent with minimal whitish sputum. No chest pain.',
    'Chest: Bilateral coarse crepitations, right lower zone decreased breath sounds. SpO2 96% on 2L O2 via nasal prongs. Afebrile (98.8°F). Vitals stable.',
    'Bilateral Community Acquired Pneumonia - Improving clinical course. Resolving hypoxemia.',
    '1. Continue Inj. Ceftriaxone 1g IV BD + Inj. Azithromycin 500mg IV OD\n2. Nebulization with Duolin TDS\n3. Chest physiotherapy & incentive spirometry\n4. Repeat CBC, CRP tomorrow morning'
),
(
    1, 2, 'DOCTOR_ROUND', 'Dr. Anita Poudel (MD Gynaecology)',
    'Pain at umbilical port site reduced. Flatus passed this morning. Demanding oral liquids.',
    'Abdomen: Soft, non-tender, dressing clean and dry, bowel sounds present (+). Vitals normal.',
    'Post Laparoscopic Appendectomy POD-1. Recovery satisfactory.',
    '1. Start sips of warm water, progress to clear liquids if tolerated\n2. Continue IV analgesics and antibiotics\n3. Mobilize out of bed with assistance\n4. Anticipate discharge POD-2'
);

-- Seed Nursing Vitals & Fluid Intake/Output
INSERT INTO ipd_vital_sign (organization_id, admission_id, temperature_c, pulse_bpm, bp_systolic, bp_diastolic, spo2_percent, respiratory_rate, blood_glucose_mgdl, pain_score, gcs_score, iv_intake_ml, oral_intake_ml, urine_output_ml, drain_output_ml, is_abnormal, recorded_by) VALUES
(1, 1, 38.2, 98, 126, 82, 92, 22, 118, 3, 15, 1000, 400, 1200, 0, TRUE, 'Nurse Pramila Thapa'),
(1, 1, 37.4, 88, 122, 78, 96, 18, 112, 2, 15, 1000, 600, 1400, 0, FALSE, 'Nurse Deepa Shrestha'),
(1, 2, 36.8, 80, 114, 72, 98, 16, 95, 4, 15, 1500, 200, 1100, 30, FALSE, 'Nurse Rupa Adhikari');

-- Seed Medication Administration Record (MAR)
INSERT INTO ipd_medication_admin (organization_id, admission_id, medication_name, dose, route, frequency, scheduled_time, administered_time, status, administered_by) VALUES
(1, 1, 'Inj. Ceftriaxone', '1 gm', 'IV_BOLUS', 'BD', DATE_SUB(NOW(), INTERVAL 4 HOUR), DATE_SUB(NOW(), INTERVAL 4 HOUR), 'GIVEN', 'Nurse Pramila Thapa'),
(1, 1, 'Inj. Azithromycin', '500 mg', 'IV_INFUSION', 'OD', DATE_SUB(NOW(), INTERVAL 6 HOUR), DATE_SUB(NOW(), INTERVAL 6 HOUR), 'GIVEN', 'Nurse Pramila Thapa'),
(1, 1, 'Inj. Pantoprazole', '40 mg', 'IV_BOLUS', 'OD', DATE_SUB(NOW(), INTERVAL 8 HOUR), DATE_SUB(NOW(), INTERVAL 8 HOUR), 'GIVEN', 'Nurse Deepa Shrestha'),
(1, 1, 'Nebulization Duolin', '2.5 ml', 'NEBULIZATION', 'TDS', DATE_ADD(NOW(), INTERVAL 2 HOUR), NULL, 'SCHEDULED', NULL),
(1, 2, 'Inj. Paracetamol', '1 gm', 'IV_INFUSION', 'TDS', DATE_SUB(NOW(), INTERVAL 2 HOUR), DATE_SUB(NOW(), INTERVAL 2 HOUR), 'GIVEN', 'Nurse Rupa Adhikari');

-- Seed Daily Inpatient Folio Charges
INSERT INTO ipd_charge (organization_id, admission_id, charge_type, description, quantity, unit_price, total_amount, charge_date) VALUES
(1, 1, 'BED_CHARGE', 'ICU Bed Charges with Continuous Patient Monitor (Day 1)', 1.00, 8500.00, 8500.00, DATE_SUB(NOW(), INTERVAL 2 DAY)),
(1, 1, 'BED_CHARGE', 'ICU Bed Charges with Continuous Patient Monitor (Day 2)', 1.00, 8500.00, 8500.00, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, 1, 'NURSING_CARE', 'Critical Care 1:1 Nursing Care Charges', 2.00, 500.00, 1000.00, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, 1, 'DOCTOR_VISIT', 'Senior Consultant Critical Care Specialist Round', 2.00, 1000.00, 2000.00, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, 2, 'BED_CHARGE', 'Female Surgical Ward Bed Charges (Day 1)', 1.00, 1800.00, 1800.00, DATE_SUB(NOW(), INTERVAL 1 DAY)),
(1, 2, 'PROCEDURE_EQUIPMENT', 'Laparoscopic Appendectomy OT & Anaesthesia Package', 1.00, 12000.00, 12000.00, DATE_SUB(NOW(), INTERVAL 1 DAY));
