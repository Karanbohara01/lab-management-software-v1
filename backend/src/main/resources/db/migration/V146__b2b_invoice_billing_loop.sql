-- Closes the B2B billing loop: a client-billed order's invoice becomes a receivable on that
-- client's account instead of cash expected from the patient at reception.
--
-- Accounting rule this encodes, and the reason for invoice_id below: every rupee must be booked
-- exactly once. AccountingBridgeService.onInvoiceIssued already posts Dr AR / Cr Revenue for any
-- invoice, and onB2bChargePosted posts the identical pair for a transfer-derived charge. So an
-- invoice-linked ledger entry is a SUBSIDIARY record only — it moves the client's statement
-- balance and never posts its own journal, otherwise revenue would be counted twice. The legacy
-- transfer charges (lab_outsource_order, no invoice) keep posting through the B2B bridge as before;
-- invoice_id is what tells the two apart.

-- Who the invoice is billed to. NULL = the patient pays, exactly as before.
-- The name is snapshotted next to the id for the same reason the order snapshots it: a historical
-- invoice must still name its payer after the client record is renamed.
ALTER TABLE invoice ADD COLUMN bill_to_partner_id BIGINT NULL AFTER patient_id;
ALTER TABLE invoice ADD COLUMN bill_to_client_name VARCHAR(180) NULL AFTER bill_to_partner_id;
ALTER TABLE invoice ADD CONSTRAINT fk_invoice_bill_to_partner
    FOREIGN KEY (bill_to_partner_id) REFERENCES lab_b2b_partner (id);

-- Links a ledger line to the invoice that produced it: makes the charge idempotent (one charge per
-- invoice, however many times issue is retried), lets a statement cite the invoice number, and
-- marks the line as already-accounted-for by the invoice journal.
ALTER TABLE lab_b2b_ledger_entry ADD COLUMN invoice_id BIGINT NULL AFTER transfer_id;
ALTER TABLE lab_b2b_ledger_entry ADD CONSTRAINT fk_b2b_ledger_invoice
    FOREIGN KEY (invoice_id) REFERENCES invoice (id);

-- Hard guarantee that one invoice can be charged to a client only once, however many times issue
-- is retried — double-billing a client is the worst failure this table can have.
-- Scoped to CHARGE rows through a generated column rather than a plain unique key on
-- (invoice_id, entry_type): reversals are NOT one-per-invoice, since a part-refunded invoice can
-- legitimately produce several credit notes over time.
ALTER TABLE lab_b2b_ledger_entry
    ADD COLUMN charge_invoice_id BIGINT
    GENERATED ALWAYS AS (CASE WHEN entry_type = 'CHARGE' THEN invoice_id END) STORED;
CREATE UNIQUE INDEX uk_b2b_ledger_charge_invoice
    ON lab_b2b_ledger_entry (organization_id, charge_invoice_id);
