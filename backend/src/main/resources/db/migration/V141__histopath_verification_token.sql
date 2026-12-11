-- The public "QR case verify" endpoint (/public/pathology-cases/{token}) was keyed by the report's
-- sequential case_number (HISTO-00001, IHC-00001, ...), which is both unauthenticated and
-- enumerable: a script looping over a few thousand case numbers could scrape every organization's
-- histopathology/IHC/molecular diagnoses with zero credentials. Switch it to the same
-- random-token pattern already used for signed lab reports (see report.verification_token /
-- ReportService) — a token is only minted when a report is finalized, so a DRAFT report
-- (possibly containing an unconfirmed diagnosis) is never reachable through this endpoint at all.

ALTER TABLE lab_histopath_report ADD COLUMN verification_token VARCHAR(64) NULL AFTER finalized_at;
ALTER TABLE lab_histopath_report ADD CONSTRAINT uq_histopath_verification_token UNIQUE (verification_token);
