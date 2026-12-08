-- V123: Production-Grade Double-Entry Accounting Module
-- Fiscal Years, Chart of Accounts, Journal Vouchers & Lines, Expenses/Payables, RBAC & Default Hospital CoA

CREATE TABLE IF NOT EXISTS acc_fiscal_year (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(20) NOT NULL,
    name VARCHAR(100) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN NOT NULL DEFAULT FALSE,
    is_closed BOOLEAN NOT NULL DEFAULT FALSE,
    closed_at TIMESTAMP(6) NULL,
    closed_by VARCHAR(100) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_acc_fy_org_code (organization_id, code),
    INDEX idx_acc_fy_org (organization_id, is_current)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acc_account (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(30) NOT NULL,
    name VARCHAR(150) NOT NULL,
    account_type VARCHAR(20) NOT NULL, -- ASSET, LIABILITY, EQUITY, INCOME, EXPENSE
    sub_type VARCHAR(40) NOT NULL,     -- CASH, BANK, WALLET, RECEIVABLE, INVENTORY, FIXED_ASSET, PAYABLE, TAX_PAYABLE, PAYROLL_PAYABLE, CAPITAL, OPERATING_REVENUE, COGS, OPERATING_EXPENSE, PAYROLL_EXPENSE
    normal_balance VARCHAR(10) NOT NULL, -- DEBIT, CREDIT
    parent_id BIGINT NULL,
    is_system BOOLEAN NOT NULL DEFAULT FALSE,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    opening_balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    description VARCHAR(500) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_acc_account_org_code (organization_id, code),
    INDEX idx_acc_account_org_type (organization_id, account_type, active),
    CONSTRAINT fk_acc_account_parent FOREIGN KEY (parent_id) REFERENCES acc_account(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acc_journal_entry (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    fiscal_year_id BIGINT NOT NULL,
    voucher_number VARCHAR(50) NOT NULL,
    voucher_type VARCHAR(30) NOT NULL, -- JOURNAL, PAYMENT, RECEIPT, CONTRA, SALES_AUTO, PURCHASE_AUTO, EXPENSE_AUTO, PAYROLL_AUTO, REVERSAL
    entry_date DATE NOT NULL,
    reference_type VARCHAR(40) NULL,   -- INVOICE, PAYMENT, PHARMACY_SALE, EXPENSE, PAYROLL, etc.
    reference_id BIGINT NULL,
    narration VARCHAR(500) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT', -- DRAFT, POSTED, REVERSED
    total_debit DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_credit DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    reversed_entry_id BIGINT NULL,
    posted_at TIMESTAMP(6) NULL,
    posted_by VARCHAR(100) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_acc_je_org_voucher (organization_id, voucher_number),
    INDEX idx_acc_je_org_date (organization_id, entry_date, status),
    INDEX idx_acc_je_ref (organization_id, reference_type, reference_id),
    CONSTRAINT fk_acc_je_fy FOREIGN KEY (fiscal_year_id) REFERENCES acc_fiscal_year(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acc_journal_line (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    journal_entry_id BIGINT NOT NULL,
    line_no INT NOT NULL,
    account_id BIGINT NOT NULL,
    debit_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    credit_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    description VARCHAR(300) NULL,
    department_code VARCHAR(40) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_acc_jl_entry (journal_entry_id),
    INDEX idx_acc_jl_org_acc (organization_id, account_id),
    CONSTRAINT fk_acc_jl_entry FOREIGN KEY (journal_entry_id) REFERENCES acc_journal_entry(id) ON DELETE CASCADE,
    CONSTRAINT fk_acc_jl_account FOREIGN KEY (account_id) REFERENCES acc_account(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS acc_expense (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    expense_number VARCHAR(50) NOT NULL,
    expense_date DATE NOT NULL,
    vendor_name VARCHAR(200) NOT NULL,
    vendor_pan VARCHAR(30) NULL,
    category_account_id BIGINT NOT NULL,
    payment_account_id BIGINT NULL,
    subtotal DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    vat_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    tds_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    paid_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT', -- DRAFT, APPROVED, PAID, CANCELLED
    payment_method VARCHAR(30) NULL,
    bill_reference VARCHAR(100) NULL,
    notes VARCHAR(500) NULL,
    journal_entry_id BIGINT NULL,
    approved_by VARCHAR(100) NULL,
    approved_at TIMESTAMP(6) NULL,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_acc_exp_org_num (organization_id, expense_number),
    INDEX idx_acc_exp_org_date (organization_id, expense_date, status),
    CONSTRAINT fk_acc_exp_cat FOREIGN KEY (category_account_id) REFERENCES acc_account(id),
    CONSTRAINT fk_acc_exp_pay FOREIGN KEY (payment_account_id) REFERENCES acc_account(id),
    CONSTRAINT fk_acc_exp_je FOREIGN KEY (journal_entry_id) REFERENCES acc_journal_entry(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- RBAC Permissions & Role Grants
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('ACCOUNTING_READ', 'View Chart of Accounts, Journal Vouchers, Expenses, and Financial Statements', NOW(6), NOW(6), 'system', 'system'),
('ACCOUNTING_WRITE', 'Create draft journal vouchers, record expenses, and manage accounts', NOW(6), NOW(6), 'system', 'system'),
('ACCOUNTING_POST', 'Post and reverse journal vouchers, approve and settle expenses', NOW(6), NOW(6), 'system', 'system'),
('ACCOUNTING_ADMIN', 'Manage fiscal years, close accounting periods, and configure system accounts', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('ACCOUNTING_READ', 'ACCOUNTING_WRITE', 'ACCOUNTING_POST', 'ACCOUNTING_ADMIN');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('ACCOUNTING_READ', 'ACCOUNTING_WRITE', 'ACCOUNTING_POST');

-- Seed Current Nepali Fiscal Year (2083/84 BS) for existing organizations
INSERT IGNORE INTO acc_fiscal_year (organization_id, code, name, start_date, end_date, is_current, is_closed, created_by, updated_by)
SELECT o.id, '2083/84', 'FY 2083/84 BS', '2026-07-16', '2027-07-15', TRUE, FALSE, 'system', 'system'
FROM organization o;

-- Seed Standard Hospital & Laboratory Chart of Accounts for existing organizations
INSERT IGNORE INTO acc_account (organization_id, code, name, account_type, sub_type, normal_balance, is_system, active, opening_balance, description, created_by, updated_by)
SELECT o.id, a.code, a.name, a.account_type, a.sub_type, a.normal_balance, a.is_system, TRUE, 0.00, a.description, 'system', 'system'
FROM organization o
CROSS JOIN (
    SELECT '1010' AS code, 'Cash in Hand' AS name, 'ASSET' AS account_type, 'CASH' AS sub_type, 'DEBIT' AS normal_balance, TRUE AS is_system, 'Main cash counter & petty cash' AS description
    UNION ALL SELECT '1020', 'Bank Account (Operating)', 'ASSET', 'BANK', 'DEBIT', TRUE, 'Primary hospital operating bank account'
    UNION ALL SELECT '1030', 'Digital Wallets / FonePay Clearing', 'ASSET', 'WALLET', 'DEBIT', TRUE, 'FonePay, eSewa, Khalti & card settlement clearing'
    UNION ALL SELECT '1100', 'Accounts Receivable (Patients & Corporate)', 'ASSET', 'RECEIVABLE', 'DEBIT', TRUE, 'Outstanding patient & credit panel receivables'
    UNION ALL SELECT '1200', 'Pharmacy & Lab Inventory', 'ASSET', 'INVENTORY', 'DEBIT', TRUE, 'Medicines, reagents, and clinical consumables stock'
    UNION ALL SELECT '1500', 'Medical Equipment & Fixed Assets', 'ASSET', 'FIXED_ASSET', 'DEBIT', FALSE, 'Analyzers, imaging machines, dental chairs, furniture'
    UNION ALL SELECT '2010', 'Accounts Payable (Suppliers)', 'LIABILITY', 'PAYABLE', 'CREDIT', TRUE, 'Amounts owed to wholesalers & vendors'
    UNION ALL SELECT '2100', 'VAT Payable', 'LIABILITY', 'TAX_PAYABLE', 'CREDIT', TRUE, 'Net VAT collected payable to IRD'
    UNION ALL SELECT '2110', 'TDS Payable', 'LIABILITY', 'TAX_PAYABLE', 'CREDIT', TRUE, 'Tax deducted at source on vendor & payroll payments'
    UNION ALL SELECT '2200', 'Doctor Commission Payable', 'LIABILITY', 'PAYABLE', 'CREDIT', TRUE, 'Accrued referring & consultant commissions'
    UNION ALL SELECT '2300', 'Staff Salary & SSF Payable', 'LIABILITY', 'PAYROLL_PAYABLE', 'CREDIT', TRUE, 'Net salaries, SSF, and PF payable'
    UNION ALL SELECT '3010', 'Owner / Share Capital', 'EQUITY', 'CAPITAL', 'CREDIT', TRUE, 'Paid-in capital'
    UNION ALL SELECT '3020', 'Retained Earnings', 'EQUITY', 'CAPITAL', 'CREDIT', TRUE, 'Accumulated surplus / deficit'
    UNION ALL SELECT '4010', 'Pathology & Lab Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Diagnostic laboratory testing revenue'
    UNION ALL SELECT '4020', 'OPD Consultation Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Outpatient consultation & registration fees'
    UNION ALL SELECT '4030', 'IPD & Bed Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Inpatient bed tariffs, nursing & ward charges'
    UNION ALL SELECT '4040', 'Pharmacy Sales Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Counter POS & inpatient pharmacy revenue'
    UNION ALL SELECT '4050', 'Radiology & Imaging Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'X-Ray, USG, CT, MRI & imaging revenue'
    UNION ALL SELECT '4060', 'Dermatology & Aesthetics Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Dermatology consultations & procedures'
    UNION ALL SELECT '4070', 'Dental & Oral Surgery Revenue', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', TRUE, 'Dental treatments, crowns & implants'
    UNION ALL SELECT '4090', 'Other Operating Income', 'INCOME', 'OPERATING_REVENUE', 'CREDIT', FALSE, 'Miscellaneous clinical & administrative income'
    UNION ALL SELECT '5010', 'Cost of Medicines & Consumables', 'EXPENSE', 'COGS', 'DEBIT', TRUE, 'Direct pharmacy & clinical consumable costs'
    UNION ALL SELECT '5020', 'Lab Reagents & Kits Expense', 'EXPENSE', 'COGS', 'DEBIT', FALSE, 'Pathology reagents, slides & calibrators'
    UNION ALL SELECT '5030', 'Staff Salaries & Benefits', 'EXPENSE', 'PAYROLL_EXPENSE', 'DEBIT', TRUE, 'Gross salaries, allowances & employer SSF'
    UNION ALL SELECT '5040', 'Doctor Commission Expense', 'EXPENSE', 'OPERATING_EXPENSE', 'DEBIT', TRUE, 'Referral & consultant commission expenses'
    UNION ALL SELECT '5050', 'Rent, Electricity & Utilities', 'EXPENSE', 'OPERATING_EXPENSE', 'DEBIT', FALSE, 'Facility rent, water, electricity & internet'
    UNION ALL SELECT '5060', 'Equipment Maintenance & AMC', 'EXPENSE', 'OPERATING_EXPENSE', 'DEBIT', FALSE, 'Analyzer & imaging machine servicing'
    UNION ALL SELECT '5070', 'General & Administrative Expenses', 'EXPENSE', 'OPERATING_EXPENSE', 'DEBIT', FALSE, 'Stationery, cleaning, marketing & misc'
) a;
