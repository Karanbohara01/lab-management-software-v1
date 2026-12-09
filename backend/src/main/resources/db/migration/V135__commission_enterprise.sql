-- V135: Enterprise Referring Doctor Commission — Tiered Rules Engine, Auto-Clawbacks,
-- Nepal IRD Section 88 TDS Withholding (15%), Bank Settlement Profile, Manual Adjustments & RBAC

-- 1. Extend doctor profile with Nepal tax (PAN, TDS %), bank details, and outsourced-test margin guard
ALTER TABLE doctor
    ADD COLUMN pan_number VARCHAR(20) NULL AFTER nmc_number,
    ADD COLUMN tds_rate DECIMAL(5, 2) NOT NULL DEFAULT 15.00 AFTER commission_rate,
    ADD COLUMN bank_name VARCHAR(120) NULL AFTER tds_rate,
    ADD COLUMN bank_account_number VARCHAR(64) NULL AFTER bank_name,
    ADD COLUMN exclude_referral_tests TINYINT(1) NOT NULL DEFAULT 1 AFTER bank_account_number;

-- 2. Upgrade commission_entry to support clawbacks, partial refund adjustments, manual bonuses/deductions,
--    and direct GL journal linkage.
--    IMPORTANT: Add non-unique index on invoice_id BEFORE dropping uq_commission_entry_invoice so
--    fk_commission_entry_invoice retains its InnoDB backing index.
ALTER TABLE commission_entry
    ADD INDEX ix_commission_entry_invoice (invoice_id);

ALTER TABLE commission_entry
    DROP INDEX uq_commission_entry_invoice;

ALTER TABLE commission_entry
    MODIFY COLUMN invoice_id BIGINT NULL,
    MODIFY COLUMN invoice_number VARCHAR(40) NULL,
    MODIFY COLUMN order_id BIGINT NULL,
    MODIFY COLUMN order_number VARCHAR(40) NULL,
    ADD COLUMN entry_type VARCHAR(24) NOT NULL DEFAULT 'EARNED' AFTER doctor_id,
    ADD COLUMN patient_name VARCHAR(160) NULL AFTER order_number,
    ADD COLUMN description VARCHAR(400) NULL AFTER commission_amount,
    ADD COLUMN reference VARCHAR(120) NULL AFTER description,
    ADD COLUMN journal_entry_id BIGINT NULL AFTER reference;

CREATE INDEX ix_commission_entry_org_earned ON commission_entry (organization_id, earned_at);
CREATE INDEX ix_commission_entry_type ON commission_entry (organization_id, entry_type);

-- 3. Upgrade commission_payout with voucher number, Nepal IRD TDS split, payment GL account, and JE link
ALTER TABLE commission_payout
    ADD COLUMN voucher_number VARCHAR(40) NULL AFTER doctor_id,
    ADD COLUMN tds_rate DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER amount,
    ADD COLUMN tds_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER tds_rate,
    ADD COLUMN net_paid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER tds_amount,
    ADD COLUMN payment_account_id BIGINT NULL AFTER method,
    ADD COLUMN payment_account_name VARCHAR(120) NULL AFTER payment_account_id,
    ADD COLUMN journal_entry_id BIGINT NULL AFTER paid_by;

-- Backfill any pre-V135 payouts so net_paid_amount equals gross amount (0% historical TDS)
UPDATE commission_payout
SET net_paid_amount = amount
WHERE net_paid_amount = 0.00 AND amount > 0.00;

CREATE INDEX ix_commission_payout_org_paid ON commission_payout (organization_id, paid_at);

-- 4. Tiered Commission Rules Engine
--    Precedence: (doctor + lab_test) -> (doctor + department) -> (org + lab_test) -> (org + department) -> doctor default rate
CREATE TABLE IF NOT EXISTS commission_rule (
    id                        BIGINT        NOT NULL AUTO_INCREMENT,
    organization_id           BIGINT        NOT NULL,
    doctor_id                 BIGINT        NULL,
    department_id             BIGINT        NULL,
    lab_test_id               BIGINT        NULL,
    calc_type                 VARCHAR(16)   NOT NULL DEFAULT 'PERCENTAGE',
    rate_value                DECIMAL(12,2) NOT NULL,
    applies_to_referral_tests TINYINT(1)    NOT NULL DEFAULT 0,
    active                    TINYINT(1)    NOT NULL DEFAULT 1,
    notes                     VARCHAR(300)  NULL,
    version                   BIGINT        NOT NULL DEFAULT 0,
    created_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at                DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by                VARCHAR(100)  NULL DEFAULT 'system',
    updated_by                VARCHAR(100)  NULL DEFAULT 'system',
    PRIMARY KEY (id),
    CONSTRAINT fk_commission_rule_doctor FOREIGN KEY (doctor_id) REFERENCES doctor (id),
    CONSTRAINT fk_commission_rule_dept FOREIGN KEY (department_id) REFERENCES department (id),
    CONSTRAINT fk_commission_rule_test FOREIGN KEY (lab_test_id) REFERENCES lab_test (id),
    INDEX ix_commission_rule_lookup (organization_id, active, doctor_id, lab_test_id, department_id)
) ENGINE = InnoDB;

-- 5. RBAC Fixes:
--    - Grant COMMISSION_READ and COMMISSION_MANAGE to ACCOUNTANT (finance team settles doctor commissions)
--    - Grant COMMISSION_READ to DOCTOR (strictly scoped to CurrentUser.doctorId() in CommissionService)
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'ACCOUNTANT'
  AND p.name IN ('COMMISSION_READ', 'COMMISSION_MANAGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'DOCTOR'
  AND p.name = 'COMMISSION_READ';
