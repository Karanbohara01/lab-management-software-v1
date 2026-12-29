-- V187: Physiotherapy Standardized Clinical Outcome Scores (ODI/WOMAC/SPADI/NDI) & Digital Patient Consent

ALTER TABLE physio_visit
    ADD COLUMN outcome_scale VARCHAR(30) NULL AFTER home_exercise_plan,
    ADD COLUMN outcome_score DECIMAL(5,2) NULL AFTER outcome_scale,
    ADD COLUMN outcome_interpretation VARCHAR(100) NULL AFTER outcome_score,
    ADD COLUMN outcome_answers_json TEXT NULL AFTER outcome_interpretation,
    ADD COLUMN consent_signed TINYINT(1) NOT NULL DEFAULT 0 AFTER outcome_answers_json,
    ADD COLUMN consent_procedure VARCHAR(160) NULL AFTER consent_signed,
    ADD COLUMN consent_signer_name VARCHAR(120) NULL AFTER consent_procedure,
    ADD COLUMN consent_signed_at TIMESTAMP NULL AFTER consent_signer_name,
    ADD COLUMN consent_signature_data MEDIUMTEXT NULL AFTER consent_signed_at;
