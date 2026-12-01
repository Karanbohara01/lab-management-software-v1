-- ============================================================================
-- V104: Enterprise IPD Enhancements
-- - Clinical Safety Profile (Allergies, Diet Order, Code Status, Insurance, Credit Limit)
-- - Interim Advance Deposits & Receipts (ipd_deposit)
-- - Charge Voiding Audit Trail (ipd_charge void columns)
-- - SBAR Nurse Shift Handover Log (ipd_handover)
-- - Daily Bed Tariff Idempotency Key (last_bed_charge_date on ipd_admission)
-- ============================================================================

-- 1. Enhance ipd_admission with clinical safety, financial credit, and daily billing tracking
ALTER TABLE ipd_admission
    ADD COLUMN allergies TEXT NULL,
    ADD COLUMN diet_order VARCHAR(150) NULL DEFAULT 'Regular Diet',
    ADD COLUMN code_status VARCHAR(40) NOT NULL DEFAULT 'FULL_CODE',
    ADD COLUMN insurance_provider VARCHAR(120) NULL,
    ADD COLUMN insurance_policy_no VARCHAR(80) NULL,
    ADD COLUMN credit_limit DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN total_deposits_paid DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN last_bed_charge_date DATE NULL;

-- Backfill total_deposits_paid from initial_deposit_amount for existing admissions
UPDATE ipd_admission
SET total_deposits_paid = initial_deposit_amount,
    last_bed_charge_date = DATE(admission_date)
WHERE total_deposits_paid = 0 AND initial_deposit_amount > 0;

-- 2. Enhance ipd_charge with medico-legal voiding audit trail
ALTER TABLE ipd_charge
    ADD COLUMN is_voided BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN void_reason VARCHAR(255) NULL,
    ADD COLUMN voided_by VARCHAR(120) NULL,
    ADD COLUMN voided_at TIMESTAMP NULL;

-- 3. Interim Advance Deposits & Receipts Table
CREATE TABLE ipd_deposit (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL DEFAULT 1,
    admission_id BIGINT NOT NULL,
    receipt_number VARCHAR(60) NOT NULL,
    amount DECIMAL(12, 2) NOT NULL,
    payment_method VARCHAR(40) NOT NULL DEFAULT 'CASH',
    reference_no VARCHAR(100) NULL,
    received_by VARCHAR(120) NOT NULL,
    received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    notes TEXT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_ipd_deposit_org (organization_id),
    INDEX idx_ipd_deposit_adm (admission_id),
    UNIQUE KEY uk_ipd_deposit_receipt (organization_id, receipt_number),
    CONSTRAINT fk_ipd_deposit_admission FOREIGN KEY (admission_id) REFERENCES ipd_admission(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed initial deposit receipts for existing admissions that already have an initial_deposit_amount
INSERT INTO ipd_deposit (organization_id, admission_id, receipt_number, amount, payment_method, received_by, received_at, notes)
SELECT organization_id, id, CONCAT('IPD-RCPT-INIT-', id), initial_deposit_amount, 'CASH', 'Admission Desk', COALESCE(admission_date, NOW()), 'Initial admission advance deposit'
FROM ipd_admission
WHERE initial_deposit_amount > 0;

-- 4. SBAR Nurse Shift Handover Log Table
CREATE TABLE ipd_handover (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL DEFAULT 1,
    admission_id BIGINT NOT NULL,
    shift_name VARCHAR(30) NOT NULL DEFAULT 'MORNING',
    handed_over_by VARCHAR(120) NOT NULL,
    received_by VARCHAR(120) NOT NULL,
    situation TEXT NOT NULL,
    background TEXT NULL,
    assessment TEXT NULL,
    recommendation TEXT NOT NULL,
    pending_tasks TEXT NULL,
    handed_over_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    INDEX idx_ipd_handover_org (organization_id),
    INDEX idx_ipd_handover_adm (admission_id),
    CONSTRAINT fk_ipd_handover_admission FOREIGN KEY (admission_id) REFERENCES ipd_admission(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
