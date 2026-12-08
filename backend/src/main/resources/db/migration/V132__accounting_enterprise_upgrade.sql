-- V132: Enterprise CA & IRD-Grade Accounting Upgrade
-- 1. System accounts for IRD Input VAT Credit (1150), Patient Advance Deposits (2400), Opening Balance Equity (3090)
-- 2. Seed FY 2082/83 BS alongside 2083/84 BS so historical/current calendar dates resolve cleanly
-- 3. Year-end closing journal reference on acc_fiscal_year
-- 4. Bank reconciliation columns on acc_journal_line
-- 5. Input VAT recoverability, AP due dates, partial payment ref & scanned bill attachment on acc_expense
-- 6. GL auto-posting bridge failure queue (acc_bridge_failure) so posting failures are never silently lost

-- Seed missing standard accounts for all existing organizations
INSERT IGNORE INTO acc_account (organization_id, code, name, account_type, sub_type, normal_balance, is_system, active, opening_balance, description, version, created_by, updated_by)
SELECT o.id, a.code, a.name, a.account_type, a.sub_type, a.normal_balance, TRUE, TRUE, 0.00, a.description, 0, 'system', 'system'
FROM organization o
CROSS JOIN (
    SELECT '1150' AS code, 'VAT Input Credit / Receivable' AS name, 'ASSET' AS account_type, 'TAX_RECEIVABLE' AS sub_type, 'DEBIT' AS normal_balance, 'Recoverable input VAT on vendor bills & pharmacy purchases (IRD offset)' AS description
    UNION ALL SELECT '2400', 'Patient Advance Deposits', 'LIABILITY', 'ADVANCE_DEPOSIT', 'CREDIT', 'IPD admission advances and unapplied patient deposits'
    UNION ALL SELECT '3090', 'Opening Balance Equity', 'EQUITY', 'CAPITAL', 'CREDIT', 'Offset account for balancing opening Chart of Accounts balances'
) a;

-- Seed FY 2082/83 BS (2025-07-16 to 2026-07-15) for existing organizations if absent
INSERT IGNORE INTO acc_fiscal_year (organization_id, code, name, start_date, end_date, is_current, is_closed, version, created_by, updated_by)
SELECT o.id, '2082/83', 'FY 2082/83 BS', '2025-07-16', '2026-07-15', FALSE, FALSE, 0, 'system', 'system'
FROM organization o;

ALTER TABLE acc_fiscal_year
    ADD COLUMN closing_journal_entry_id BIGINT NULL AFTER closed_by;

ALTER TABLE acc_journal_line
    ADD COLUMN reconciled BOOLEAN NOT NULL DEFAULT FALSE AFTER department_code,
    ADD COLUMN reconciled_date DATE NULL AFTER reconciled,
    ADD COLUMN reconciled_by VARCHAR(100) NULL AFTER reconciled_date,
    ADD COLUMN bank_statement_ref VARCHAR(80) NULL AFTER reconciled_by;

CREATE INDEX idx_acc_jl_recon ON acc_journal_line (organization_id, account_id, reconciled);

ALTER TABLE acc_expense
    ADD COLUMN vat_recoverable BOOLEAN NOT NULL DEFAULT TRUE AFTER vat_amount,
    ADD COLUMN due_date DATE NULL AFTER expense_date,
    ADD COLUMN payment_reference VARCHAR(100) NULL AFTER payment_method,
    ADD COLUMN attachment_file_name VARCHAR(180) NULL AFTER notes,
    ADD COLUMN attachment_data_uri MEDIUMTEXT NULL AFTER attachment_file_name;

UPDATE acc_expense SET due_date = expense_date WHERE due_date IS NULL;

CREATE TABLE IF NOT EXISTS acc_bridge_failure (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    source_module VARCHAR(40) NOT NULL,
    reference_type VARCHAR(40) NOT NULL,
    reference_id BIGINT NULL,
    reference_label VARCHAR(120) NULL,
    amount DECIMAL(14, 2) NULL,
    error_message VARCHAR(500) NOT NULL,
    resolved BOOLEAN NOT NULL DEFAULT FALSE,
    resolved_by VARCHAR(100) NULL,
    resolved_at TIMESTAMP(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_acc_bf_org_resolved (organization_id, resolved, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
