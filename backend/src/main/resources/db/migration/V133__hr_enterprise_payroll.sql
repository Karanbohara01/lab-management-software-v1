-- V133: Enterprise HR & Nepal Statutory Payroll Upgrade
-- Adds Nepal IRD tax exemptions (gender rebate, CIT, PF, insurance, remote/disability, consultant TDS),
-- hospital medical license tracking (NMC/NHPC/NNC/NPC), shift/night-shift attendance,
-- annual leave balance ledger, salary advances/loans with EMI recovery, salary revision audit history,
-- editable/recalculable payroll items, and SSF/IRD e-TDS remittance tracking.

-- 1. Enhance hr_employee
ALTER TABLE hr_employee
    ADD COLUMN gender VARCHAR(20) NOT NULL DEFAULT 'MALE' AFTER full_name,
    ADD COLUMN department_code VARCHAR(30) NULL AFTER department_name,
    ADD COLUMN exit_date DATE NULL AFTER join_date,
    ADD COLUMN probation_end_date DATE NULL AFTER exit_date,
    ADD COLUMN contract_end_date DATE NULL AFTER probation_end_date,
    ADD COLUMN license_council VARCHAR(30) NULL AFTER ssf_number,
    ADD COLUMN license_number VARCHAR(60) NULL AFTER license_council,
    ADD COLUMN license_expiry_date DATE NULL AFTER license_number,
    ADD COLUMN bank_branch VARCHAR(120) NULL AFTER bank_name,
    ADD COLUMN pf_enrolled BOOLEAN NOT NULL DEFAULT FALSE AFTER ssf_enrolled,
    ADD COLUMN cit_monthly DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER pf_enrolled,
    ADD COLUMN life_insurance_annual DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER cit_monthly,
    ADD COLUMN medical_insurance_annual DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER life_insurance_annual,
    ADD COLUMN remote_area_allowance DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER medical_insurance_annual,
    ADD COLUMN disabled_exemption BOOLEAN NOT NULL DEFAULT FALSE AFTER remote_area_allowance,
    ADD COLUMN consultant_tds_rate DECIMAL(5, 2) NOT NULL DEFAULT 15.00 AFTER disabled_exemption,
    ADD COLUMN night_shift_allowance_rate DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER consultant_tds_rate,
    ADD COLUMN default_shift VARCHAR(20) NOT NULL DEFAULT 'DAY' AFTER night_shift_allowance_rate;

CREATE INDEX idx_hr_emp_license_exp ON hr_employee (organization_id, license_expiry_date);
CREATE INDEX idx_hr_emp_user ON hr_employee (organization_id, user_id);

-- 2. Enhance hr_attendance
ALTER TABLE hr_attendance
    ADD COLUMN shift_code VARCHAR(20) NOT NULL DEFAULT 'DAY' AFTER status,
    ADD COLUMN night_shift BOOLEAN NOT NULL DEFAULT FALSE AFTER shift_code,
    ADD COLUMN source VARCHAR(20) NOT NULL DEFAULT 'MANUAL' AFTER overtime_hours;

-- 3. Enhance hr_payroll_run
ALTER TABLE hr_payroll_run
    ADD COLUMN is_festival_run BOOLEAN NOT NULL DEFAULT FALSE AFTER period_label,
    ADD COLUMN total_bonus DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER total_gross,
    ADD COLUMN total_pf_employee DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER total_ssf_employer,
    ADD COLUMN total_pf_employer DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER total_pf_employee,
    ADD COLUMN total_cit DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER total_pf_employer,
    ADD COLUMN total_advance_recovery DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER total_tds,
    ADD COLUMN payment_account_id BIGINT NULL AFTER journal_entry_id,
    ADD COLUMN payment_journal_entry_id BIGINT NULL AFTER payment_account_id,
    ADD COLUMN ssf_remitted BOOLEAN NOT NULL DEFAULT FALSE AFTER paid_at,
    ADD COLUMN ssf_remitted_at TIMESTAMP(6) NULL AFTER ssf_remitted,
    ADD COLUMN ssf_remitted_by VARCHAR(100) NULL AFTER ssf_remitted_at,
    ADD COLUMN ssf_voucher_ref VARCHAR(100) NULL AFTER ssf_remitted_by,
    ADD COLUMN ssf_journal_entry_id BIGINT NULL AFTER ssf_voucher_ref,
    ADD COLUMN tds_remitted BOOLEAN NOT NULL DEFAULT FALSE AFTER ssf_journal_entry_id,
    ADD COLUMN tds_remitted_at TIMESTAMP(6) NULL AFTER tds_remitted,
    ADD COLUMN tds_remitted_by VARCHAR(100) NULL AFTER tds_remitted_at,
    ADD COLUMN tds_voucher_ref VARCHAR(100) NULL AFTER tds_remitted_by,
    ADD COLUMN tds_journal_entry_id BIGINT NULL AFTER tds_voucher_ref;

-- 4. Enhance hr_payroll_item
ALTER TABLE hr_payroll_item
    ADD COLUMN department_code VARCHAR(30) NULL AFTER department_name,
    ADD COLUMN pan_number VARCHAR(30) NULL AFTER department_code,
    ADD COLUMN ssf_number VARCHAR(50) NULL AFTER pan_number,
    ADD COLUMN unpaid_leave_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0 AFTER leave_days,
    ADD COLUMN night_shifts_count INT NOT NULL DEFAULT 0 AFTER overtime_hours,
    ADD COLUMN night_shift_allowance DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER overtime_pay,
    ADD COLUMN festival_bonus DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER bonus,
    ADD COLUMN pf_employee DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER ssf_employer,
    ADD COLUMN pf_employer DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER pf_employee,
    ADD COLUMN cit_deduction DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER pf_employer,
    ADD COLUMN sst_tax DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER cit_deduction,
    ADD COLUMN income_tax_tds DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER sst_tax,
    ADD COLUMN female_tax_rebate DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER tds_tax,
    ADD COLUMN annual_taxable_income DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER female_tax_rebate,
    ADD COLUMN advance_recovery DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER annual_taxable_income,
    ADD COLUMN manual_tds_override BOOLEAN NOT NULL DEFAULT FALSE AFTER other_deductions,
    ADD COLUMN adjustment_remarks VARCHAR(300) NULL AFTER bank_account_number;

-- 5. Annual Leave Balance Ledger (Nepal Labor Act 2074)
CREATE TABLE IF NOT EXISTS hr_leave_balance (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    leave_year INT NOT NULL,
    leave_type VARCHAR(20) NOT NULL, -- ANNUAL, SICK, CASUAL, MATERNITY, PATERNITY, MOURNING
    allocated_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    carried_forward_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    used_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_hr_lb_org_emp_yr_type (organization_id, employee_id, leave_year, leave_type),
    INDEX idx_hr_lb_org_yr (organization_id, leave_year),
    CONSTRAINT fk_hr_lb_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Staff Salary Advances & Loans with Automatic Monthly EMI Recovery
CREATE TABLE IF NOT EXISTS hr_salary_advance (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    advance_number VARCHAR(40) NOT NULL,
    employee_id BIGINT NOT NULL,
    advance_date DATE NOT NULL,
    principal_amount DECIMAL(14, 2) NOT NULL,
    monthly_emi DECIMAL(14, 2) NOT NULL,
    recovered_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    remaining_amount DECIMAL(14, 2) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, DISBURSED, RECOVERING, SETTLED, CANCELLED
    reason VARCHAR(500) NULL,
    payment_account_id BIGINT NULL,
    journal_entry_id BIGINT NULL,
    disbursed_by VARCHAR(100) NULL,
    disbursed_at TIMESTAMP(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_hr_adv_org_num (organization_id, advance_number),
    INDEX idx_hr_adv_org_status (organization_id, status),
    INDEX idx_hr_adv_emp (employee_id),
    CONSTRAINT fk_hr_adv_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Salary Revision & Promotion Audit History
CREATE TABLE IF NOT EXISTS hr_salary_revision (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    effective_date DATE NOT NULL,
    old_basic DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    new_basic DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    old_allowances DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    new_allowances DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    old_designation VARCHAR(100) NULL,
    new_designation VARCHAR(100) NULL,
    reason VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_hr_rev_emp (organization_id, employee_id, effective_date),
    CONSTRAINT fk_hr_rev_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
