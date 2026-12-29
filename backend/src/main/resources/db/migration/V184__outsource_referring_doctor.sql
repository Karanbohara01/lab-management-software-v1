-- V184: Add Referring Doctor (registered doctorId + name) to Lab Outsource / B2B Sample Transfers
ALTER TABLE lab_outsource_order
    ADD COLUMN referring_doctor_id BIGINT NULL AFTER patient_phone,
    ADD COLUMN referring_doctor_name VARCHAR(160) NULL AFTER referring_doctor_id;

CREATE INDEX idx_lab_outsource_ref_doc ON lab_outsource_order (organization_id, referring_doctor_id);
