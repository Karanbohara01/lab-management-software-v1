-- =====================================================================
-- V112: Dermatology IRD / CBMS Tax Invoice & Unified Revenue Rollup
-- =====================================================================

-- Allow Invoice to represent non-lab department bills (e.g. DERMATOLOGY)
-- while keeping strict 1:1 lab_order_id uniqueness when lab_order_id is set.
ALTER TABLE invoice
    MODIFY COLUMN lab_order_id BIGINT NULL;

ALTER TABLE invoice
    ADD COLUMN source_module VARCHAR(24) NOT NULL DEFAULT 'LAB' AFTER lab_order_id,
    ADD COLUMN source_reference VARCHAR(64) NULL AFTER source_module;

CREATE INDEX idx_invoice_org_source ON invoice (organization_id, source_module, status, issued_at);

-- Link Dermatology consultations to formal IRD Tax Invoices
ALTER TABLE derm_visit
    ADD COLUMN invoice_id BIGINT NULL AFTER payment_method,
    ADD COLUMN invoice_number VARCHAR(32) NULL AFTER invoice_id;

ALTER TABLE derm_visit
    ADD CONSTRAINT fk_derm_visit_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL;

CREATE INDEX idx_derm_visit_invoice ON derm_visit (invoice_id);

-- Link Dermatology laser/aesthetic sessions to formal IRD Tax Invoices
ALTER TABLE derm_procedure_session
    ADD COLUMN invoice_id BIGINT NULL AFTER payment_method,
    ADD COLUMN invoice_number VARCHAR(32) NULL AFTER invoice_id;

ALTER TABLE derm_procedure_session
    ADD CONSTRAINT fk_derm_session_invoice FOREIGN KEY (invoice_id) REFERENCES invoice (id) ON DELETE SET NULL;

CREATE INDEX idx_derm_session_invoice ON derm_procedure_session (invoice_id);
