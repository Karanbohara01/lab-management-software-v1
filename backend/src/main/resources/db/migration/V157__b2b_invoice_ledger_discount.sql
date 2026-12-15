-- Separate B2B wholesale discount from patient-facing billed contract price:
-- Orders and invoices bill at the full contract price (e.g. NPR 700), while the B2B client
-- ledger, credit limit, ageing, settlement, and GL AR charge the net amount after B2B discount
-- (e.g. NPR 700 - NPR 140 = NPR 560).

ALTER TABLE lab_order_item
    ADD COLUMN b2b_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER line_discount;

ALTER TABLE invoice
    ADD COLUMN b2b_discount_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00 AFTER discount_amount;
