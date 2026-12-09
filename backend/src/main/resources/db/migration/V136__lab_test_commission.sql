-- V136: Native Test-Catalog Referral Commission (% or Fixed NPR per Test)
-- Allows laboratories to define test-wise commission directly in the Test Catalog
-- and via the Bulk Test Commission Rate Sheet without creating individual override rules.

ALTER TABLE lab_test
    ADD COLUMN commission_calc_type VARCHAR(16) NULL AFTER price,
    ADD COLUMN commission_rate DECIMAL(12, 2) NULL AFTER commission_calc_type;
