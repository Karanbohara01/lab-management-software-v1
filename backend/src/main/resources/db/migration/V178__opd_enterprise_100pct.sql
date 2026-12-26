-- V178: 100% Enterprise OPD Suite
-- 1) Official IRD Tax Invoice linkage on opd_visit
-- 2) Reusable Doctor Clinical Templates / SOAP Macros (opd_clinical_template)

ALTER TABLE opd_visit
    ADD COLUMN invoice_id BIGINT NULL AFTER linked_ipd_admission_id,
    ADD COLUMN invoice_number VARCHAR(60) NULL AFTER invoice_id;

CREATE TABLE opd_clinical_template (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    name VARCHAR(160) NOT NULL,
    specialty VARCHAR(100) NOT NULL DEFAULT 'General Medicine',
    chief_complaint TEXT NULL,
    history_of_present_illness TEXT NULL,
    physical_examination TEXT NULL,
    provisional_diagnosis TEXT NULL,
    final_diagnosis TEXT NULL,
    icd10_code VARCHAR(60) NULL,
    clinical_plan TEXT NULL,
    diet_and_lifestyle_advice TEXT NULL,
    default_follow_up_days INT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_opd_tpl_org_spec (organization_id, specialty)
);
