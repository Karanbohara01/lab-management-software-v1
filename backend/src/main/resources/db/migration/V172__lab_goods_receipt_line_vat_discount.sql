-- Per-line VAT and discount (% or flat NPR) support on Lab Goods Receipts (supplier bills).
-- Keeps existing rows valid with 0.00 discount defaults and nullable per-line pricing columns.

ALTER TABLE lab_goods_receipt
    ADD COLUMN discount_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount;

ALTER TABLE stock_transaction
    ADD COLUMN discount_type VARCHAR(16) NULL AFTER total_cost,
    ADD COLUMN discount_value DECIMAL(12, 2) NULL AFTER discount_type,
    ADD COLUMN discount_amount DECIMAL(14, 2) NULL AFTER discount_value,
    ADD COLUMN vat_rate DECIMAL(5, 2) NULL AFTER discount_amount,
    ADD COLUMN vat_amount DECIMAL(14, 2) NULL AFTER vat_rate;
