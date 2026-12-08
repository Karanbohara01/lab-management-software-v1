-- V129: Production-grade LIS Analyzer Bridge Engine
-- Adds analyzer automation settings (auto-apply, bidirectional host-query, QC barcode prefix)
-- and rich message ingestion tracking (format, matched sample/patient, matched counts, unmatched codes, QC flag).

ALTER TABLE lab_analyzer
    ADD COLUMN auto_apply BOOLEAN NOT NULL DEFAULT FALSE AFTER parameter_map_json,
    ADD COLUMN bidirectional_enabled BOOLEAN NOT NULL DEFAULT TRUE AFTER auto_apply,
    ADD COLUMN qc_barcode_prefix VARCHAR(30) NULL DEFAULT 'QC' AFTER bidirectional_enabled;

ALTER TABLE lab_analyzer_message
    ADD COLUMN message_format VARCHAR(20) NOT NULL DEFAULT 'JSON' AFTER sample_barcode,
    ADD COLUMN matched_sample_id BIGINT NULL AFTER status_note,
    ADD COLUMN matched_patient_name VARCHAR(160) NULL AFTER matched_sample_id,
    ADD COLUMN matched_count INT NOT NULL DEFAULT 0 AFTER matched_patient_name,
    ADD COLUMN unmatched_codes TEXT NULL AFTER matched_count,
    ADD COLUMN is_qc BOOLEAN NOT NULL DEFAULT FALSE AFTER unmatched_codes;

CREATE INDEX idx_lab_analyzer_api_key ON lab_analyzer (api_key);
CREATE INDEX idx_lab_analyzer_msg_barcode ON lab_analyzer_message (organization_id, sample_barcode);
