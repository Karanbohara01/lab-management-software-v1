-- V183: Dermatology Phase 1 Financial & Medicolegal Hardening
-- 1) Hair Transplant IRD tax invoicing, payment tracking & encounter linkage
-- 2) Persisted Pre-Laser Safety Checklist on DermProcedureSession
-- 3) Provider Payout exact doctorId linkage + Nepal TDS withholding columns

ALTER TABLE derm_hair_transplant
    ADD COLUMN payment_status VARCHAR(24) NOT NULL DEFAULT 'UNPAID' AFTER paid_amount,
    ADD COLUMN payment_method VARCHAR(32) NULL AFTER payment_status,
    ADD COLUMN invoice_id BIGINT NULL AFTER payment_method,
    ADD COLUMN invoice_number VARCHAR(60) NULL AFTER invoice_id,
    ADD COLUMN encounter_id BIGINT NULL AFTER visit_id;

UPDATE derm_hair_transplant
SET payment_status = CASE
    WHEN paid_amount >= package_fee AND package_fee > 0 THEN 'PAID'
    WHEN paid_amount > 0 THEN 'PARTIAL'
    ELSE 'UNPAID'
END;

ALTER TABLE derm_procedure_session
    ADD COLUMN safety_checklist_json TEXT NULL AFTER injection_map_json;

ALTER TABLE derm_provider_payout
    ADD COLUMN provider_id BIGINT NULL AFTER payout_number,
    ADD COLUMN tds_pct DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER payout_amount,
    ADD COLUMN tds_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER tds_pct,
    ADD COLUMN net_payable_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER tds_amount;

UPDATE derm_provider_payout
SET net_payable_amount = payout_amount
WHERE net_payable_amount = 0 AND payout_amount > 0;
