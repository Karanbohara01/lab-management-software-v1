-- V176: 100% Enterprise Accounting Suite
-- 1) Monthly VAT Soft-Close Period Lock on Fiscal Year
-- 2) Pharmacy Wholesaler Bill Settlement tracking
-- 3) Cashier Shift Handover & Daily Z-Report
-- 4) Fixed Asset Register & Nepal Income Tax Act Pool Depreciation (Pools A/B/C/D)
-- 5) Department & Account Budgets vs Actuals
-- 6) Recurring Monthly Expenses (Rent, Utilities, Internet, Analyzer AMC)

ALTER TABLE acc_fiscal_year
    ADD COLUMN books_locked_through DATE NULL AFTER closing_journal_entry_id;

ALTER TABLE pharmacy_purchase
    ADD COLUMN paid_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER payment_status,
    ADD COLUMN payment_method VARCHAR(30) NULL AFTER paid_amount,
    ADD COLUMN payment_reference VARCHAR(100) NULL AFTER payment_method,
    ADD COLUMN paid_at TIMESTAMP NULL AFTER payment_reference;

CREATE TABLE acc_cashier_shift (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    shift_number VARCHAR(40) NOT NULL,
    counter_name VARCHAR(80) NOT NULL,
    cashier_username VARCHAR(100) NOT NULL,
    cashier_name VARCHAR(120) NOT NULL,
    opened_at TIMESTAMP NOT NULL,
    closed_at TIMESTAMP NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    opening_float DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    expected_cash DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    expected_bank DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    expected_wallet DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    counted_cash DECIMAL(14,2) NULL,
    variance_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    denominations_json TEXT NULL,
    variance_journal_id BIGINT NULL,
    verified_by VARCHAR(100) NULL,
    verified_at TIMESTAMP NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_acc_shift_org_status (organization_id, status, opened_at),
    INDEX idx_acc_shift_org_cashier (organization_id, cashier_username)
);

CREATE TABLE acc_fixed_asset (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    asset_code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    depreciation_pool VARCHAR(20) NOT NULL DEFAULT 'POOL_D',
    depreciation_rate DECIMAL(5,2) NOT NULL DEFAULT 15.00,
    purchase_date DATE NOT NULL,
    purchase_cost DECIMAL(14,2) NOT NULL,
    salvage_value DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    accumulated_depreciation DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    net_book_value DECIMAL(14,2) NOT NULL,
    last_depreciation_date DATE NULL,
    department_code VARCHAR(40) NOT NULL DEFAULT 'ADMIN',
    vendor_name VARCHAR(160) NULL,
    serial_number VARCHAR(100) NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'ACTIVE',
    disposed_date DATE NULL,
    disposal_value DECIMAL(14,2) NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_acc_asset_org_status (organization_id, status),
    INDEX idx_acc_asset_org_pool (organization_id, depreciation_pool)
);

CREATE TABLE acc_budget (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    fiscal_year_id BIGINT NOT NULL,
    account_id BIGINT NOT NULL,
    department_code VARCHAR(40) NOT NULL DEFAULT 'ALL',
    period_month INT NOT NULL DEFAULT 0,
    budget_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    notes VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_acc_budget_org_fy (organization_id, fiscal_year_id)
);

CREATE TABLE acc_recurring_expense (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    template_name VARCHAR(160) NOT NULL,
    vendor_name VARCHAR(160) NOT NULL,
    vendor_pan VARCHAR(30) NULL,
    expense_account_id BIGINT NOT NULL,
    department_code VARCHAR(40) NOT NULL DEFAULT 'ADMIN',
    subtotal DECIMAL(14,2) NOT NULL,
    vat_applicable BOOLEAN NOT NULL DEFAULT FALSE,
    vat_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    tds_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    tds_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(14,2) NOT NULL,
    frequency VARCHAR(20) NOT NULL DEFAULT 'MONTHLY',
    day_of_month INT NOT NULL DEFAULT 1,
    next_run_date DATE NOT NULL,
    last_run_date DATE NULL,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    notes VARCHAR(400) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_acc_recurr_org_next (organization_id, active, next_run_date)
);
