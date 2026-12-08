-- V128: Report & Receipt Enhancements
-- 1. Rich multi-signatory credentials (name, qualification, NMC/NHPC registration number)
-- 2. Histopathology / Cytology structured diagnostic metadata (referring physician, procedure, BS receipt/dispatch dates, clinical comment, credentials)
-- 3. Semi-quantitative / Line-Blot profile layout support (intensity bars, cut-off legend, clinical interpretation table, strip scan image, lot & incubation date)

ALTER TABLE report_signatory
    ADD COLUMN signatory_name VARCHAR(120) NULL AFTER title,
    ADD COLUMN qualification VARCHAR(160) NULL AFTER signatory_name,
    ADD COLUMN council_reg_no VARCHAR(80) NULL AFTER qualification;

ALTER TABLE lab_histopath_report
    ADD COLUMN referring_physician VARCHAR(140) NULL AFTER patient_age_sex,
    ADD COLUMN procedure_performed VARCHAR(200) NULL AFTER specimen_type,
    ADD COLUMN receipt_date DATE NULL AFTER procedure_performed,
    ADD COLUMN dispatch_date DATE NULL AFTER receipt_date,
    ADD COLUMN clinical_comment TEXT NULL AFTER impression,
    ADD COLUMN pathologist_qualification VARCHAR(160) NULL AFTER pathologist_name,
    ADD COLUMN pathologist_council_no VARCHAR(80) NULL AFTER pathologist_qualification;

ALTER TABLE lab_test
    ADD COLUMN report_layout VARCHAR(24) NOT NULL DEFAULT 'STANDARD' AFTER result_mode,
    ADD COLUMN cutoff_legend_json TEXT NULL AFTER report_layout,
    ADD COLUMN clinical_interpretation TEXT NULL AFTER cutoff_legend_json;

ALTER TABLE test_result
    ADD COLUMN strip_image_data_uri MEDIUMTEXT NULL AFTER comment,
    ADD COLUMN lot_number VARCHAR(64) NULL AFTER strip_image_data_uri,
    ADD COLUMN incubation_date DATE NULL AFTER lot_number;

ALTER TABLE report_test
    ADD COLUMN report_layout VARCHAR(24) NOT NULL DEFAULT 'STANDARD' AFTER method,
    ADD COLUMN cutoff_legend_json TEXT NULL AFTER report_layout,
    ADD COLUMN clinical_interpretation TEXT NULL AFTER cutoff_legend_json,
    ADD COLUMN strip_image_data_uri MEDIUMTEXT NULL AFTER clinical_interpretation,
    ADD COLUMN lot_number VARCHAR(64) NULL AFTER strip_image_data_uri,
    ADD COLUMN incubation_date DATE NULL AFTER lot_number;
