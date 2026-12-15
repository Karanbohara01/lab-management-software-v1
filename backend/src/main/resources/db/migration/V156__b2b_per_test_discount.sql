-- Per-test B2B discount support:
-- 1) Optional default B2B discount on each test in the catalog (PERCENT or AMOUNT off the contract/billed rate).
-- 2) Per-client, per-test discount on lab_b2b_partner_rate alongside custom_price (the contract/billed price).
--    Pre-existing partner rate rows are backfilled to NONE (0%) so previously negotiated flat rates keep
--    their exact net amount with zero silent price drift.

ALTER TABLE lab_test
    ADD COLUMN b2b_discount_type VARCHAR(16) NULL AFTER commission_rate;

ALTER TABLE lab_test
    ADD COLUMN b2b_discount_value DECIMAL(12, 2) NULL AFTER b2b_discount_type;

ALTER TABLE lab_b2b_partner_rate
    ADD COLUMN discount_type VARCHAR(16) NULL AFTER custom_price;

ALTER TABLE lab_b2b_partner_rate
    ADD COLUMN discount_value DECIMAL(12, 2) NULL AFTER discount_type;

UPDATE lab_b2b_partner_rate
SET discount_type = 'NONE', discount_value = 0.00
WHERE discount_type IS NULL;
