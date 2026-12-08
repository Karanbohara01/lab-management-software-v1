-- V131: Enterprise B2B Client & Hospital Portal Upgrades
-- 1. Optional Partner Portal PIN, Credit-Limit Enforcement & Blank-Letterhead Preference
-- 2. Multi-Test Referrals, Core-Lab Accession Linkage (Patient / Order / Sample), Staff Auditing
-- 3. Per-Test Custom Contract Rate Overrides (lab_b2b_partner_rate)
-- 4. B2B Credit Ledger & Monthly Settlement Statements (lab_b2b_ledger_entry)

ALTER TABLE lab_b2b_partner
    ADD COLUMN portal_pin VARCHAR(20) NULL AFTER portal_enabled,
    ADD COLUMN enforce_credit_limit BOOLEAN NOT NULL DEFAULT FALSE AFTER portal_pin,
    ADD COLUMN allow_blank_letterhead BOOLEAN NOT NULL DEFAULT TRUE AFTER enforce_credit_limit;

ALTER TABLE lab_outsource_order
    MODIFY COLUMN test_name VARCHAR(500) NOT NULL,
    ADD COLUMN requested_test_ids_json TEXT NULL AFTER test_name,
    ADD COLUMN linked_patient_id BIGINT NULL AFTER linked_report_id,
    ADD COLUMN linked_order_id BIGINT NULL AFTER linked_patient_id,
    ADD COLUMN linked_order_number VARCHAR(32) NULL AFTER linked_order_id,
    ADD COLUMN linked_sample_id BIGINT NULL AFTER linked_order_number,
    ADD COLUMN submitted_by_name VARCHAR(120) NULL AFTER linked_sample_id,
    ADD COLUMN ledger_posted BOOLEAN NOT NULL DEFAULT FALSE AFTER submitted_by_name;

CREATE INDEX idx_lab_outsource_linked_order ON lab_outsource_order (organization_id, linked_order_id);
CREATE INDEX idx_lab_outsource_barcode ON lab_outsource_order (organization_id, sample_barcode);

CREATE TABLE IF NOT EXISTS lab_b2b_partner_rate (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    partner_id BIGINT NOT NULL,
    lab_test_id BIGINT NOT NULL,
    custom_price DECIMAL(12, 2) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_b2b_rate_partner_test (partner_id, lab_test_id),
    INDEX idx_lab_b2b_rate_org_partner (organization_id, partner_id),
    CONSTRAINT fk_lab_b2b_rate_partner FOREIGN KEY (partner_id) REFERENCES lab_b2b_partner(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_b2b_ledger_entry (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    partner_id BIGINT NOT NULL,
    entry_type VARCHAR(20) NOT NULL,
    entry_date DATE NOT NULL,
    amount DECIMAL(14, 2) NOT NULL,
    running_balance DECIMAL(14, 2) NOT NULL,
    payment_method VARCHAR(30) NULL,
    reference_no VARCHAR(80) NULL,
    transfer_id BIGINT NULL,
    description VARCHAR(300) NOT NULL,
    posted_by VARCHAR(100) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_lab_b2b_ledger_partner_date (organization_id, partner_id, entry_date, id),
    CONSTRAINT fk_lab_b2b_ledger_partner FOREIGN KEY (partner_id) REFERENCES lab_b2b_partner(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
