-- =====================================================================
-- V111: Dermatology Multi-Session Laser Packages & Cross-Dept Lab Links
-- =====================================================================

ALTER TABLE derm_prescription_link
    ADD COLUMN link_type VARCHAR(30) NOT NULL DEFAULT 'PHARMACY_RX' AFTER visit_id;

CREATE INDEX idx_derm_session_pkg ON derm_procedure_session (organization_id, package_code);
