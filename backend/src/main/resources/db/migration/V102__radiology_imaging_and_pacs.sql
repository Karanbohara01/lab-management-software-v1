-- =====================================================================
-- V102: Radiology Information System (RIS), PACS & DICOM Imaging Suite
-- Modalities: X-Ray (DR/CR), USG, CT Scan, MRI, Mammography, DEXA, OPG
-- =====================================================================

-- 1. Radiology Modality Registry (Machines & Rooms)
CREATE TABLE IF NOT EXISTS radiology_modality (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(30) NOT NULL, -- 'XRAY', 'USG', 'CT', 'MRI', 'MAMMOGRAPHY', 'DEXA', 'OPG'
    name VARCHAR(100) NOT NULL,
    room_number VARCHAR(50),
    machine_model VARCHAR(120),
    ae_title VARCHAR(50) DEFAULT 'LIMS_PACS',
    dicom_port INT DEFAULT 11112,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_mod_org (organization_id),
    INDEX idx_rad_mod_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Radiology Procedure / Scan Formulary Catalog
CREATE TABLE IF NOT EXISTS radiology_procedure (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(50) NOT NULL,
    name VARCHAR(200) NOT NULL,
    modality_code VARCHAR(30) NOT NULL,
    body_part VARCHAR(100) NOT NULL, -- 'CHEST', 'ABDOMEN', 'PELVIS', 'BRAIN_HEAD', 'SPINE', 'EXTREMITIES', 'WHOLE_BODY'
    preparation_notes TEXT,
    is_contrast_required BOOLEAN NOT NULL DEFAULT FALSE,
    estimated_radiation_dose VARCHAR(60), -- e.g. '0.1 mSv', '2.5 mSv'
    standard_duration_minutes INT DEFAULT 15,
    price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_proc_org (organization_id),
    INDEX idx_rad_proc_mod (modality_code),
    INDEX idx_rad_proc_code (code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Radiology Clinical Orders / Imaging Requests
CREATE TABLE IF NOT EXISTS radiology_order (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    order_number VARCHAR(60) NOT NULL,
    patient_id BIGINT,
    patient_name VARCHAR(150) NOT NULL,
    patient_mrn VARCHAR(60),
    patient_phone VARCHAR(50),
    patient_age_gender VARCHAR(50),
    referring_doctor_id BIGINT,
    referring_doctor_name VARCHAR(150),
    clinical_indication TEXT,
    urgency VARCHAR(30) NOT NULL DEFAULT 'ROUTINE', -- 'ROUTINE', 'URGENT', 'STAT_EMERGENCY'
    is_pregnant BOOLEAN NOT NULL DEFAULT FALSE,
    serum_creatinine DECIMAL(4, 2),
    contrast_allergy_history VARCHAR(255),
    status VARCHAR(40) NOT NULL DEFAULT 'ORDERED', -- 'ORDERED', 'SCHEDULED', 'ACQUIRED', 'REPORTED', 'VERIFIED', 'COMPLETED', 'CANCELLED'
    total_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    notes TEXT,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_order_org (organization_id),
    INDEX idx_rad_order_num (order_number),
    INDEX idx_rad_order_status (status),
    INDEX idx_rad_order_patient (patient_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Radiology Order Items (Line Items)
CREATE TABLE IF NOT EXISTS radiology_order_item (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    order_id BIGINT NOT NULL,
    procedure_id BIGINT NOT NULL,
    procedure_code VARCHAR(50) NOT NULL,
    procedure_name VARCHAR(200) NOT NULL,
    modality_code VARCHAR(30) NOT NULL,
    price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(40) NOT NULL DEFAULT 'PENDING', -- 'PENDING', 'IN_PROGRESS', 'ACQUIRED', 'REPORTED'
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_item_org (organization_id),
    INDEX idx_rad_item_order (order_id),
    CONSTRAINT fk_rad_item_order FOREIGN KEY (order_id) REFERENCES radiology_order(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Radiology Imaging Studies (Acquired by Radiographer / Technician)
CREATE TABLE IF NOT EXISTS radiology_study (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    order_id BIGINT NOT NULL,
    order_item_id BIGINT,
    accession_number VARCHAR(60) NOT NULL,
    study_instance_uid VARCHAR(128) NOT NULL,
    modality_code VARCHAR(30) NOT NULL,
    body_part VARCHAR(100) NOT NULL,
    technique_protocol VARCHAR(200),
    kvp VARCHAR(30),
    mas VARCHAR(30),
    slices_count INT DEFAULT 1,
    contrast_agent_name VARCHAR(100),
    contrast_volume_ml DECIMAL(6, 2),
    radiation_dose_dlp VARCHAR(50), -- e.g. '350 mGy*cm'
    technologist_name VARCHAR(120),
    study_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(40) NOT NULL DEFAULT 'ACQUIRED', -- 'ACQUIRED', 'IN_REVIEW', 'REPORTED'
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_study_org (organization_id),
    INDEX idx_rad_study_acc (accession_number),
    INDEX idx_rad_study_uid (study_instance_uid),
    INDEX idx_rad_study_order (order_id),
    CONSTRAINT fk_rad_study_order FOREIGN KEY (order_id) REFERENCES radiology_order(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Radiology Scan Image Attachments / DICOM Series
CREATE TABLE IF NOT EXISTS radiology_image (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    study_id BIGINT NOT NULL,
    series_instance_uid VARCHAR(128),
    sop_instance_uid VARCHAR(128),
    image_type VARCHAR(20) NOT NULL DEFAULT 'JPEG', -- 'DICOM', 'JPEG', 'PNG'
    image_url TEXT NOT NULL,
    thumbnail_url TEXT,
    instance_number INT DEFAULT 1,
    series_description VARCHAR(150),
    file_size_bytes BIGINT DEFAULT 0,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_img_org (organization_id),
    INDEX idx_rad_img_study (study_id),
    CONSTRAINT fk_rad_img_study FOREIGN KEY (study_id) REFERENCES radiology_study(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Radiology Clinical Diagnostic Reports (Radiologist Findings & Sign-Off)
CREATE TABLE IF NOT EXISTS radiology_report (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    study_id BIGINT NOT NULL,
    order_id BIGINT NOT NULL,
    report_number VARCHAR(60) NOT NULL,
    radiologist_id BIGINT,
    radiologist_name VARCHAR(150) NOT NULL,
    radiologist_nmc_no VARCHAR(50),
    clinical_history TEXT,
    technique TEXT,
    comparison TEXT,
    findings LONGTEXT NOT NULL,
    impression LONGTEXT NOT NULL,
    recommendations TEXT,
    bi_rads_score VARCHAR(30), -- e.g. 'BI-RADS 1', 'BI-RADS 2', 'BI-RADS 4A'
    is_critical BOOLEAN NOT NULL DEFAULT FALSE,
    critical_notified_to VARCHAR(150),
    critical_notified_at TIMESTAMP NULL,
    status VARCHAR(30) NOT NULL DEFAULT 'FINAL', -- 'DRAFT', 'PRELIMINARY', 'FINAL', 'ADDENDUM'
    verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_rep_org (organization_id),
    INDEX idx_rad_rep_num (report_number),
    INDEX idx_rad_rep_study (study_id),
    INDEX idx_rad_rep_order (order_id),
    CONSTRAINT fk_rad_rep_study FOREIGN KEY (study_id) REFERENCES radiology_study(id),
    CONSTRAINT fk_rad_rep_order FOREIGN KEY (order_id) REFERENCES radiology_order(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Radiology Quick-Fill Reporting Templates
CREATE TABLE IF NOT EXISTS radiology_template (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    template_name VARCHAR(150) NOT NULL,
    modality_code VARCHAR(30) NOT NULL,
    body_part VARCHAR(100) NOT NULL,
    clinical_history_template TEXT,
    technique_template TEXT,
    findings_template LONGTEXT NOT NULL,
    impression_template LONGTEXT NOT NULL,
    recommendations_template TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_rad_tpl_org (organization_id),
    INDEX idx_rad_tpl_mod (modality_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =====================================================================
-- RBAC Permissions Seeding
-- =====================================================================
INSERT INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('RADIOLOGY_READ', 'View radiology orders, studies, DICOM images, and diagnostic reports', NOW(6), NOW(6), 'system', 'system'),
('RADIOLOGY_WRITE', 'Create and schedule radiology orders and procedures', NOW(6), NOW(6), 'system', 'system'),
('RADIOLOGY_ACQUIRE', 'Log imaging scan acquisition, parameters, and upload DICOM/PACS images', NOW(6), NOW(6), 'system', 'system'),
('RADIOLOGY_REPORT', 'Draft, dictate, and edit clinical radiologist findings and impressions', NOW(6), NOW(6), 'system', 'system'),
('RADIOLOGY_VERIFY', 'Sign off and release official verified radiology diagnostic reports', NOW(6), NOW(6), 'system', 'system');

-- Grant permissions to Roles
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR') 
  AND p.name IN ('RADIOLOGY_READ', 'RADIOLOGY_WRITE', 'RADIOLOGY_ACQUIRE', 'RADIOLOGY_REPORT', 'RADIOLOGY_VERIFY');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name = 'PATHOLOGIST' 
  AND p.name IN ('RADIOLOGY_READ', 'RADIOLOGY_REPORT', 'RADIOLOGY_VERIFY');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name = 'LAB_TECHNICIAN' 
  AND p.name IN ('RADIOLOGY_READ', 'RADIOLOGY_ACQUIRE');

INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p 
WHERE r.name = 'RECEPTIONIST' 
  AND p.name IN ('RADIOLOGY_READ', 'RADIOLOGY_WRITE');

-- =====================================================================
-- Baseline Seed Data for Modalities, Procedures, and Clinical Templates
-- =====================================================================
INSERT INTO radiology_modality (organization_id, code, name, room_number, machine_model, ae_title, dicom_port) VALUES
(1, 'XRAY', 'Digital Radiography (DR-1)', 'Room 101 (Radiology Wing)', 'Siemens Multix Impact DR', 'DR_CHEST_1', 11112),
(1, 'USG', 'High-Resolution Ultrasound & Doppler', 'Room 102 (USG Suite)', 'GE Voluson E10 Expert', 'USG_GE_VOL', 11112),
(1, 'CT', '128-Slice Multidetector CT Scan', 'Room 105 (CT Console)', 'GE Revolution EVO 128', 'CT_GE_128', 11112),
(1, 'MRI', '1.5T Superconducting MRI', 'Room 108 (MRI Suite)', 'Siemens Magnetom Altea 1.5T', 'MRI_SIEMENS', 11112),
(1, 'MAMMOGRAPHY', 'Digital Breast Tomosynthesis (DBT)', 'Room 103 (Women Wellness)', 'Hologic Selenia Dimensions', 'MAMMO_HOLOGIC', 11112);

INSERT INTO radiology_procedure (organization_id, code, name, modality_code, body_part, preparation_notes, is_contrast_required, estimated_radiation_dose, standard_duration_minutes, price) VALUES
(1, 'XR-CHEST-PA', 'Chest X-Ray PA View (Digital)', 'XRAY', 'CHEST', 'Remove all metallic jewelry and chest garments. Take deep breath and hold.', FALSE, '0.05 mSv', 10, 600.00),
(1, 'XR-KNEE-AP-LAT', 'X-Ray Knee Joint AP & Lateral (Bilateral)', 'XRAY', 'EXTREMITIES', 'Expose knee area. No metal or braces.', FALSE, '0.02 mSv', 10, 1000.00),
(1, 'USG-ABD-PELVIS', 'Ultrasound Whole Abdomen & Pelvis (USG W/A)', 'USG', 'ABDOMEN', 'Overnight fasting (6-8 hours) for gall bladder evaluation. Drink 1L water 1 hour prior for full urinary bladder.', FALSE, '0 mSv (Non-ionizing)', 20, 2200.00),
(1, 'USG-OBS-ANOMALY', 'Obstetric Level II Target Anomaly Scan (18-22 Weeks)', 'USG', 'PELVIS', 'Semi-full bladder. Carry all previous antenatal ultrasound reports.', FALSE, '0 mSv (Non-ionizing)', 30, 3500.00),
(1, 'CT-BRAIN-NC', 'Non-Contrast Computed Tomography (NCCT) Brain / Head', 'CT', 'BRAIN_HEAD', 'Remove hairpins, dental dentures, and spectacles. Motion-free head fixation.', FALSE, '1.8 mSv', 15, 6500.00),
(1, 'CT-CHEST-HRCT', 'High-Resolution CT (HRCT) Chest (Lung Parenchyma)', 'CT', 'CHEST', 'Fasting not required. Deep inspiratory breath-hold protocol.', FALSE, '3.2 mSv', 15, 8500.00),
(1, 'MRI-LUMBAR-SPINE', 'MRI Lumbar Spine with Screening Whole Spine', 'MRI', 'SPINE', 'Strict metal and pacemaker screening. Lie flat on scanner bed for 25 minutes.', FALSE, '0 mSv (Radiofrequency)', 30, 12000.00);

-- Pre-configured Clinical Reporting Templates
INSERT INTO radiology_template (organization_id, template_name, modality_code, body_part, clinical_history_template, technique_template, findings_template, impression_template, recommendations_template) VALUES
(1, 'Normal Chest X-Ray PA View', 'XRAY', 'CHEST', 'Routine health checkup / pre-employment screening / fever cough evaluation.', 'Standard posteroanterior (PA) view of the chest taken in erect position with full inspiration.', 'TRACHEA & MEDIASTINUM: Trachea is central. The mediastinum and hila appear normal in contour and size.\n\nLUNGS: Both lung fields are clear with normal vascular markings. No focal consolidation, pneumothorax, effusion, or active pulmonary parenchymal lesion.\n\nCARDIAC SILHOUETTE: Heart size is within normal limits. Cardiothoracic ratio is < 50%.\n\nPLEURA & COSTOPHRENIC ANGLES: Both CP angles and cardiophrenic angles are sharp and clear. Normal diaphragmatic domes.\n\nBONES & SOFT TISSUES: Visualized rib cage, clavicles, and thoracic spine are intact with no fracture or lytic lesion.', 'NORMAL CHEST RADIOGRAPH.\nNo active cardiopulmonary disease detected.', 'Clinical correlation recommended if respiratory symptoms persist.'),
(1, 'Normal USG Whole Abdomen & Pelvis', 'USG', 'ABDOMEN', 'Abdominal discomfort, routine checkup.', 'Real-time B-mode and color Doppler ultrasonography of abdomen and pelvis using 3.5-5.0 MHz curvilinear transducer.', 'LIVER: Normal in size (13.5 cm), shape, and echotexture. No focal space-occupying lesion (SOL), cyst, or calcification. Normal intrahepatic biliary radicles (IHBR). Portal vein caliber is normal.\n\nGALL BLADDER: Well-distended with thin, smooth wall (< 3 mm). Lumen is completely clear. No calculus, sludge, or mass lesion.\n\nCBD: Normal in caliber (3.8 mm) with no intraductal stone or stricture.\n\nPANCREAS: Normal head, body, and tail. Parenchymal echogenicity is homogeneous. Main pancreatic duct is not dilated.\n\nSPLEEN: Normal in size (9.8 cm) and homogeneous echotexture. No splenomegaly.\n\nKIDNEYS: Both kidneys are normal in size, shape, and anatomical position. Corticomedullary differentiation is well preserved. No calculus, hydronephrosis, or mass lesion. (Right: 10.2 cm, Left: 10.6 cm).\n\nURINARY BLADDER: Well distended with uniform normal wall thickness. No intravesical calculus, diverticulum, or mass.\n\nPROSTATE / UTERUS: Normal for age with homogeneous parenchyma.\n\nPERITONEUM: No free fluid (ascites) in peritoneal cavity, Morison pouch, or pelvis.', 'NORMAL ULTRASOUND STUDY OF WHOLE ABDOMEN AND PELVIS.\nNo sonographic evidence of acute intra-abdominal pathology.', 'Clinical correlation.');

-- Demo Order and Study for Instant Testing
INSERT INTO radiology_order (organization_id, order_number, patient_id, patient_name, patient_mrn, patient_phone, patient_age_gender, referring_doctor_name, clinical_indication, urgency, status, total_amount) VALUES
(1, 'RAD-2026-0001', 1, 'Karan Sharma', 'MRN-10492', '9841234567', '34Y / M', 'Dr. Ramesh Shrestha (MD Internal Medicine)', 'Chronic dry cough for 3 weeks, mild evening pyrexia', 'ROUTINE', 'REPORTED', 600.00),
(1, 'RAD-2026-0002', 2, 'Sunita Adhikari', 'MRN-10518', '9801987654', '28Y / F', 'Dr. Anita Poudel (MD Gynaecology)', 'Epigastric fullness, postprandial distress', 'ROUTINE', 'ACQUIRED', 2200.00),
(1, 'RAD-2026-0003', 3, 'Bikram Rana', 'MRN-10640', '9851020304', '56Y / M', 'Dr. P. Maharjan (MD Neurology)', 'Sudden onset severe headache, rule out bleed', 'STAT_EMERGENCY', 'ORDERED', 6500.00);

INSERT INTO radiology_order_item (organization_id, order_id, procedure_id, procedure_code, procedure_name, modality_code, price, status) VALUES
(1, 1, 1, 'XR-CHEST-PA', 'Chest X-Ray PA View (Digital)', 'XRAY', 600.00, 'REPORTED'),
(1, 2, 3, 'USG-ABD-PELVIS', 'Ultrasound Whole Abdomen & Pelvis (USG W/A)', 'USG', 2200.00, 'ACQUIRED'),
(1, 3, 5, 'CT-BRAIN-NC', 'Non-Contrast Computed Tomography (NCCT) Brain / Head', 'CT', 6500.00, 'PENDING');

INSERT INTO radiology_study (organization_id, order_id, order_item_id, accession_number, study_instance_uid, modality_code, body_part, technique_protocol, kvp, mas, slices_count, technologist_name, status) VALUES
(1, 1, 1, 'ACC-RAD-8819', '1.2.840.113619.2.55.3.60468832.8819', 'XRAY', 'CHEST', 'Digital Radiography (PA View)', '115 kVp', '3.2 mAs', 1, 'Bishal Thapa (Senior Radiographer)', 'REPORTED'),
(1, 2, 2, 'ACC-RAD-8820', '1.2.840.113619.2.55.3.60468832.8820', 'USG', 'ABDOMEN', 'Transabdominal B-Mode & Color Doppler', 'N/A', 'N/A', 8, 'Pooja Shrestha (Sonographer)', 'ACQUIRED');

INSERT INTO radiology_image (organization_id, study_id, series_instance_uid, sop_instance_uid, image_type, image_url, thumbnail_url, instance_number, series_description) VALUES
(1, 1, '1.2.840.113619.2.55.3.60468832.8819.1', '1.2.840.113619.2.55.3.60468832.8819.1.1', 'JPEG', 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=1200&q=80', 'https://images.unsplash.com/photo-1516549655169-df83a0774514?auto=format&fit=crop&w=300&q=80', 1, 'Chest PA Digital Radiograph'),
(1, 2, '1.2.840.113619.2.55.3.60468832.8820.1', '1.2.840.113619.2.55.3.60468832.8820.1.1', 'JPEG', 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=1200&q=80', 'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=300&q=80', 1, 'Liver & Hepatorenal Window'),
(1, 2, '1.2.840.113619.2.55.3.60468832.8820.1', '1.2.840.113619.2.55.3.60468832.8820.1.2', 'JPEG', 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=1200&q=80', 'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=300&q=80', 2, 'Gall Bladder & Portal Caliber');

INSERT INTO radiology_report (organization_id, study_id, order_id, report_number, radiologist_name, radiologist_nmc_no, clinical_history, technique, findings, impression, recommendations, status, verified_at) VALUES
(1, 1, 1, 'REP-RAD-2026-0001', 'Dr. Subash Chandra Pokhrel (MD Radiodiagnosis)', 'NMC-8419', 'Chronic dry cough for 3 weeks, mild evening pyrexia', 'Digital chest radiography taken in full inspiration PA view.', 'TRACHEA & MEDIASTINUM: Trachea is central in position. Mediastinum and cardiac silhouette show normal contour and configuration.\n\nLUNGS: Both lung fields are clear. No evidence of focal consolidation, parenchymal infiltrates, cavitary lesion, or active pulmonary Kochs.\n\nPLEURA: Bilateral costophrenic and cardiophrenic angles are well preserved and sharp. No pleural thickening or effusion.\n\nBONES & SOFT TISSUES: Thoracic cage and soft tissues are unremarkable.', 'NORMAL DIGITAL CHEST RADIOGRAPH.\nNo radiographical evidence of active cardiopulmonary lesion or infiltrates.', 'Clinical follow-up as indicated.', 'FINAL', NOW());
