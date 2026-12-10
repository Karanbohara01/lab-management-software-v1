-- V139: Support both Referring Doctors and Referring Clients (Clinics, Hospitals, Collection Centers, Agents)
--       on the unified referral & commission engine.

ALTER TABLE doctor
    ADD COLUMN referrer_type VARCHAR(24) NOT NULL DEFAULT 'DOCTOR' AFTER organization_id,
    ADD COLUMN contact_person VARCHAR(160) NULL AFTER full_name;

CREATE INDEX idx_doctor_org_type_active
    ON doctor (organization_id, referrer_type, active);
