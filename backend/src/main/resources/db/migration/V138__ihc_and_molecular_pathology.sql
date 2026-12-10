-- V138: Extend lab_histopath_report to support IHC (Immunohistochemistry) & Molecular Pathology reports
--       with CAP / ASCO / NABL structured fields (block ID, fixation, panel/assay, methodology,
--       structured markers/targets JSON, and controls/validity notes).

ALTER TABLE lab_histopath_report
    ADD COLUMN report_category VARCHAR(24) NOT NULL DEFAULT 'HISTOPATHOLOGY' AFTER case_number,
    ADD COLUMN block_id VARCHAR(120) NULL AFTER specimen_type,
    ADD COLUMN fixation_info VARCHAR(200) NULL AFTER block_id,
    ADD COLUMN panel_name VARCHAR(200) NULL AFTER procedure_performed,
    ADD COLUMN methodology VARCHAR(240) NULL AFTER panel_name,
    ADD COLUMN markers_json MEDIUMTEXT NULL AFTER special_stains,
    ADD COLUMN controls_note TEXT NULL AFTER markers_json;

CREATE INDEX idx_lab_histo_org_cat_created
    ON lab_histopath_report (organization_id, report_category, created_at);
