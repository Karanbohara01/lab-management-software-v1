-- V177: 100% Enterprise Hospital HR & Payroll Suite
-- 1) 24/7 Duty Roster & Shift Planner (hr_duty_roster)
-- 2) Nepal Public & Clinic Holiday Calendar (hr_holiday)
-- 3) Full & Final (F&F) Exit Settlement with Leave Encashment & Gratuity (hr_exit_settlement)

CREATE TABLE hr_duty_roster (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    employee_id BIGINT NOT NULL,
    roster_date DATE NOT NULL,
    shift_code VARCHAR(20) NOT NULL DEFAULT 'DAY',
    ward_or_station VARCHAR(80) NULL,
    notes VARCHAR(250) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    UNIQUE KEY uk_hr_roster_org_emp_date (organization_id, employee_id, roster_date),
    INDEX idx_hr_roster_org_date (organization_id, roster_date)
);

CREATE TABLE hr_holiday (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    holiday_date DATE NOT NULL,
    name VARCHAR(150) NOT NULL,
    holiday_type VARCHAR(20) NOT NULL DEFAULT 'NATIONAL',
    paid_holiday BOOLEAN NOT NULL DEFAULT TRUE,
    notes VARCHAR(250) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    UNIQUE KEY uk_hr_holiday_org_date (organization_id, holiday_date),
    INDEX idx_hr_holiday_org_range (organization_id, holiday_date)
);

CREATE TABLE hr_exit_settlement (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    settlement_number VARCHAR(40) NOT NULL,
    employee_id BIGINT NOT NULL,
    exit_date DATE NOT NULL,
    exit_type VARCHAR(30) NOT NULL DEFAULT 'RESIGNATION',
    final_month_salary DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    unused_leave_days DECIMAL(6,2) NOT NULL DEFAULT 0.00,
    leave_encashment_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    gratuity_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    other_dues DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    advance_deduction DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    tds_deduction DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    other_deductions DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    net_payable DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    payment_method VARCHAR(30) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT',
    settled_at TIMESTAMP NULL,
    settled_by VARCHAR(100) NULL,
    journal_entry_id BIGINT NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_hr_fnf_org_emp (organization_id, employee_id),
    INDEX idx_hr_fnf_org_status (organization_id, status)
);
