-- =====================================================================
-- V186: Physiotherapy Enterprise Suite
-- Interactive Body Pain Map, Contraindication Safety Alerts,
-- Prepaid Package / Session-Card Billing, Home-Visit Physiotherapy,
-- Electrotherapy Machine Parameters & Therapist Commission Payouts.
-- =====================================================================

ALTER TABLE physio_visit
    ADD COLUMN body_pain_map_json TEXT NULL AFTER body_region,
    ADD COLUMN contraindications_json VARCHAR(500) NULL AFTER body_pain_map_json,
    ADD COLUMN clinical_template VARCHAR(80) NULL AFTER contraindications_json;

ALTER TABLE physio_treatment_plan
    ADD COLUMN billing_mode VARCHAR(20) NOT NULL DEFAULT 'PER_SESSION' AFTER frequency,
    ADD COLUMN package_gross_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER billing_mode,
    ADD COLUMN package_discount_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER package_gross_amount,
    ADD COLUMN package_net_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER package_discount_amount,
    ADD COLUMN package_paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER package_net_amount,
    ADD COLUMN package_payment_status VARCHAR(20) NOT NULL DEFAULT 'NA' AFTER package_paid_amount,
    ADD COLUMN package_payment_method VARCHAR(30) NULL AFTER package_payment_status,
    ADD COLUMN package_invoice_id BIGINT NULL AFTER package_payment_method,
    ADD COLUMN package_invoice_number VARCHAR(32) NULL AFTER package_invoice_id;

ALTER TABLE physio_session
    ADD COLUMN care_setting VARCHAR(20) NOT NULL DEFAULT 'CLINIC' AFTER status,
    ADD COLUMN home_visit_address VARCHAR(300) NULL AFTER care_setting,
    ADD COLUMN home_visit_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER home_visit_address,
    ADD COLUMN covered_by_package BOOLEAN NOT NULL DEFAULT FALSE AFTER home_visit_fee,
    ADD COLUMN therapist_commission_pct DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER covered_by_package,
    ADD COLUMN therapist_commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER therapist_commission_pct;

ALTER TABLE physio_session_item
    ADD COLUMN machine_params VARCHAR(250) NULL AFTER body_area;
