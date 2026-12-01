-- ============================================================================
-- V105: IPD Centralized Billing Settlement, Discounts & Final Bill Numbering
-- ============================================================================

ALTER TABLE ipd_admission
    ADD COLUMN discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    ADD COLUMN discount_reason VARCHAR(255) NULL,
    ADD COLUMN billing_status VARCHAR(30) NOT NULL DEFAULT 'OPEN',
    ADD COLUMN final_bill_number VARCHAR(60) NULL,
    ADD COLUMN settled_at TIMESTAMP NULL,
    ADD COLUMN settled_by VARCHAR(120) NULL;
