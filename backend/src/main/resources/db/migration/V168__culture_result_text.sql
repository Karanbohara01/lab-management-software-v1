-- ---------------------------------------------------------------------------
-- V168  Culture & sensitivity written result text + structured report snapshot.
--       Lets technicians write a direct culture result statement (e.g.
--       "Escherichia coli isolated in high count (>10^5 CFU/ml)") for any
--       growth outcome, and persists a structured JSON snapshot on report_test
--       so both screen and PDF reports render a clean Result row + 3-column
--       Sensitive / Resistant / Intermediate antibiotic table.
-- ---------------------------------------------------------------------------

ALTER TABLE test_result
    ADD COLUMN culture_result_text VARCHAR(1000) NULL AFTER culture_growth;

ALTER TABLE report_test
    ADD COLUMN culture_json TEXT NULL AFTER clinical_interpretation;

INSERT IGNORE INTO antibiotic (code, name, drug_class, active, created_at, updated_at)
VALUES ('PMB', 'Polymyxin-B', 'Polymyxin', 1, NOW(6), NOW(6));
