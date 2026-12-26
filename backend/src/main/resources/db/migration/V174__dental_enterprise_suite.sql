-- ---------------------------------------------------------------------------
-- V174  Enterprise Dental Suite upgrade:
--       1) Chair/operatory assignment, scheduled slot time, 6-point periodontal
--          chart JSON, and structured multi-phase treatment plan quote JSON on
--          dental_visit.
--       2) dental_lab_case: External dental laboratory prosthetics tracker
--          (crowns, bridges, dentures, aligners, retainers, shade/material/stage).
--       3) dental_clinical_photo: Dental X-rays (IOPA/RVG, OPG, CBCT, bitewing)
--          and intraoral / before-after smile clinical photo archive.
-- ---------------------------------------------------------------------------

ALTER TABLE dental_visit
    ADD COLUMN chair_name VARCHAR(40) NULL AFTER visit_type,
    ADD COLUMN scheduled_time VARCHAR(16) NULL AFTER chair_name,
    ADD COLUMN perio_chart_json LONGTEXT NULL AFTER odontogram_json,
    ADD COLUMN treatment_quote_json LONGTEXT NULL AFTER treatment_plan;

CREATE TABLE dental_lab_case (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    case_number VARCHAR(60) NOT NULL,
    visit_id BIGINT NULL,
    treatment_session_id BIGINT NULL,
    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    doctor_name VARCHAR(160) NOT NULL,
    lab_name VARCHAR(160) NOT NULL,
    lab_contact VARCHAR(80) NULL,
    prosthesis_type VARCHAR(40) NOT NULL,
    material VARCHAR(40) NOT NULL,
    shade VARCHAR(24) NULL,
    tooth_numbers VARCHAR(120) NULL,
    arch VARCHAR(40) NULL,
    stage VARCHAR(30) NOT NULL DEFAULT 'IMPRESSION_TAKEN',
    sent_date DATE NULL,
    due_date DATE NULL,
    received_date DATE NULL,
    seated_date DATE NULL,
    lab_cost DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    notes TEXT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    UNIQUE KEY uk_dental_lab_case_org_num (organization_id, case_number),
    INDEX ix_dental_lab_case_org_stage_due (organization_id, stage, due_date),
    INDEX ix_dental_lab_case_org_patient (organization_id, patient_id),
    INDEX ix_dental_lab_case_org_visit (organization_id, visit_id)
);

CREATE TABLE dental_clinical_photo (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    visit_id BIGINT NULL,
    patient_id BIGINT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_mrn VARCHAR(60) NULL,
    tooth_number VARCHAR(24) NULL,
    modality VARCHAR(32) NOT NULL DEFAULT 'IOPA_XRAY',
    caption VARCHAR(240) NULL,
    taken_date DATE NOT NULL,
    file_name VARCHAR(200) NOT NULL,
    file_type VARCHAR(80) NOT NULL,
    file_size_bytes BIGINT NOT NULL DEFAULT 0,
    storage_provider VARCHAR(24) NOT NULL DEFAULT 'DATABASE',
    storage_key VARCHAR(400) NULL,
    image_data LONGBLOB NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX ix_dental_photo_org_visit (organization_id, visit_id),
    INDEX ix_dental_photo_org_patient (organization_id, patient_id)
);
