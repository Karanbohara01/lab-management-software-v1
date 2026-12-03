-- =====================================================================
-- V113: Dermatology Digital Consent Signatures & Pluggable Photo Storage
-- =====================================================================

-- 1. Digital touch-signature capture on laser/aesthetic consent forms
ALTER TABLE derm_procedure_session
    ADD COLUMN consent_signature_data LONGTEXT NULL AFTER consent_signed,
    ADD COLUMN consent_signed_at DATETIME(6) NULL AFTER consent_signature_data,
    ADD COLUMN consent_signed_by VARCHAR(160) NULL AFTER consent_signed_at;

-- 2. Pluggable external object storage (DATABASE / LOCAL_DISK / S3-R2) for clinical photos
ALTER TABLE derm_clinical_photo
    MODIFY COLUMN file_data LONGBLOB NULL;

ALTER TABLE derm_clinical_photo
    ADD COLUMN storage_provider VARCHAR(24) NOT NULL DEFAULT 'DATABASE' AFTER file_size_bytes,
    ADD COLUMN storage_key VARCHAR(512) NULL AFTER storage_provider;

CREATE INDEX idx_derm_photo_storage ON derm_clinical_photo (storage_provider);
