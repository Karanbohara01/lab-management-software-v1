-- V125: Production-Grade HR & Payroll Module (Nepal SSF & Income Tax Ready)

CREATE TABLE IF NOT EXISTS hr_employee (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_code VARCHAR(30) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    email VARCHAR(150) NULL,
    phone VARCHAR(40) NULL,
    department_name VARCHAR(100) NULL,
    designation VARCHAR(100) NOT NULL,
    employment_type VARCHAR(30) NOT NULL DEFAULT 'FULL_TIME', -- FULL_TIME, PART_TIME, CONTRACT, CONSULTANT
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',             -- ACTIVE, ON_LEAVE, RESIGNED, TERMINATED
    join_date DATE NOT NULL,
    marital_status VARCHAR(20) NOT NULL DEFAULT 'SINGLE',     -- SINGLE, MARRIED
    pan_number VARCHAR(30) NULL,
    citizenship_number VARCHAR(50) NULL,
    ssf_number VARCHAR(50) NULL,
    bank_name VARCHAR(120) NULL,
    bank_account_number VARCHAR(60) NULL,
    basic_salary DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    allowances DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    ssf_enrolled BOOLEAN NOT NULL DEFAULT TRUE,
    user_id BIGINT NULL,
    doctor_id BIGINT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_hr_emp_org_code (organization_id, employee_code),
    INDEX idx_hr_emp_org_status (organization_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_attendance (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    attendance_date DATE NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PRESENT', -- PRESENT, ABSENT, HALF_DAY, LATE, ON_LEAVE, HOLIDAY
    check_in_time VARCHAR(10) NULL,
    check_out_time VARCHAR(10) NULL,
    overtime_hours DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    remarks VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_hr_att_emp_date (organization_id, employee_id, attendance_date),
    INDEX idx_hr_att_org_date (organization_id, attendance_date),
    CONSTRAINT fk_hr_att_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_leave_request (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    leave_type VARCHAR(20) NOT NULL, -- ANNUAL, SICK, CASUAL, MATERNITY, PATERNITY, UNPAID
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    days_count DECIMAL(5, 1) NOT NULL DEFAULT 1.0,
    reason VARCHAR(500) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, APPROVED, REJECTED, CANCELLED
    reviewed_by VARCHAR(100) NULL,
    reviewed_at TIMESTAMP(6) NULL,
    review_note VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_hr_leave_org_status (organization_id, status),
    CONSTRAINT fk_hr_leave_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_payroll_run (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    run_number VARCHAR(50) NOT NULL,
    pay_year INT NOT NULL,
    pay_month INT NOT NULL,
    period_label VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT', -- DRAFT, APPROVED, PAID, CANCELLED
    employee_count INT NOT NULL DEFAULT 0,
    total_gross DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_ssf_employee DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_ssf_employer DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_tds DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_deductions DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    total_net_pay DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    journal_entry_id BIGINT NULL,
    approved_by VARCHAR(100) NULL,
    approved_at TIMESTAMP(6) NULL,
    paid_by VARCHAR(100) NULL,
    paid_at TIMESTAMP(6) NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_hr_pay_org_period (organization_id, pay_year, pay_month),
    UNIQUE KEY uk_hr_pay_org_num (organization_id, run_number),
    INDEX idx_hr_pay_org_status (organization_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS hr_payroll_item (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    payroll_run_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    employee_code VARCHAR(30) NOT NULL,
    employee_name VARCHAR(150) NOT NULL,
    designation VARCHAR(100) NOT NULL,
    department_name VARCHAR(100) NULL,
    working_days INT NOT NULL DEFAULT 30,
    present_days DECIMAL(5, 1) NOT NULL DEFAULT 30.0,
    absent_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    leave_days DECIMAL(5, 1) NOT NULL DEFAULT 0.0,
    overtime_hours DECIMAL(6, 2) NOT NULL DEFAULT 0.00,
    basic_salary DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    allowances DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    overtime_pay DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    bonus DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    gross_salary DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    ssf_employee DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    ssf_employer DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    tds_tax DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    other_deductions DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    net_salary DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    bank_name VARCHAR(120) NULL,
    bank_account_number VARCHAR(60) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_hr_pi_run (payroll_run_id),
    INDEX idx_hr_pi_emp (employee_id),
    CONSTRAINT fk_hr_pi_run FOREIGN KEY (payroll_run_id) REFERENCES hr_payroll_run(id) ON DELETE CASCADE,
    CONSTRAINT fk_hr_pi_emp FOREIGN KEY (employee_id) REFERENCES hr_employee(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- RBAC Permissions & Role Grants
INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('HR_READ', 'View employee directory, attendance, leave requests, and payroll summaries', NOW(6), NOW(6), 'system', 'system'),
('HR_WRITE', 'Manage employee profiles, mark attendance, and approve/reject leave requests', NOW(6), NOW(6), 'system', 'system'),
('HR_PAYROLL_MANAGE', 'Generate, approve, disburse monthly payroll runs, and post payroll journals', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('HR_READ', 'HR_WRITE', 'HR_PAYROLL_MANAGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('HR_READ', 'HR_PAYROLL_MANAGE');
