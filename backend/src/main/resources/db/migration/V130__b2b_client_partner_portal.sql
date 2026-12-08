-- V130: Bidirectional B2B Client & Hospital Sample Exchange Portal
-- Enables partner clinics, collection centers, client hospitals, and reference labs
-- to securely send & receive samples, track live status, and exchange reports via /partner-portal/{token}.

ALTER TABLE lab_b2b_partner
    ADD COLUMN portal_token VARCHAR(64) NULL AFTER active,
    ADD COLUMN portal_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER portal_token;

UPDATE lab_b2b_partner
SET portal_token = LOWER(REPLACE(UUID(), '-', ''))
WHERE portal_token IS NULL;

CREATE UNIQUE INDEX uq_lab_b2b_partner_portal_token ON lab_b2b_partner (portal_token);

ALTER TABLE lab_outsource_order
    ADD COLUMN direction VARCHAR(20) NOT NULL DEFAULT 'OUTBOUND' AFTER outsource_number,
    ADD COLUMN patient_age_sex VARCHAR(40) NULL AFTER patient_name,
    ADD COLUMN patient_phone VARCHAR(40) NULL AFTER patient_age_sex,
    ADD COLUMN specimen_type VARCHAR(40) NULL AFTER test_name,
    ADD COLUMN priority VARCHAR(16) NOT NULL DEFAULT 'ROUTINE' AFTER specimen_type,
    ADD COLUMN courier_name VARCHAR(120) NULL AFTER patient_price,
    ADD COLUMN report_url VARCHAR(500) NULL AFTER external_report_ref,
    ADD COLUMN report_file_name VARCHAR(180) NULL AFTER report_url,
    ADD COLUMN report_file_data_uri MEDIUMTEXT NULL AFTER report_file_name,
    ADD COLUMN report_summary TEXT NULL AFTER report_file_data_uri,
    ADD COLUMN linked_report_id BIGINT NULL AFTER report_summary,
    ADD COLUMN reported_at DATETIME(6) NULL AFTER received_at;

CREATE INDEX idx_lab_outsource_partner_dir ON lab_outsource_order (organization_id, reference_lab_id, direction);
