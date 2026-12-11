-- Contract pricing for institutional clients (hospitals, clinics, collection centres, corporates)
-- in the main order pipeline.
--
-- The rate card itself already exists: lab_b2b_partner + lab_b2b_partner_rate (per-partner,
-- per-test custom_price) have been powering the partner portal since V130. What was missing is
-- that a normal lab order never consulted it — LabOrderItem always took lab_test.price — so a
-- client's negotiated rate only ever reached a side ledger, never the patient-facing order.
-- These three columns connect the existing rate card to the real order pipeline.
--
-- "Who is billed" and "who earns commission" stay deliberately separate (this is how comparable
-- lab systems model it, and the two genuinely vary independently): a walk-in self-payer can still
-- have a referring doctor earning commission, and a client-billed order may carry no doctor at all.

-- A referrer may belong to an institutional client. Commission still accrues to the doctor
-- personally via commission_rule/doctor_id; this link only tells the order builder which client's
-- rate card to offer when that doctor is selected.
ALTER TABLE doctor ADD COLUMN b2b_partner_id BIGINT NULL AFTER affiliated_organization;
ALTER TABLE doctor ADD CONSTRAINT fk_doctor_b2b_partner
    FOREIGN KEY (b2b_partner_id) REFERENCES lab_b2b_partner (id);

-- Which client this order is billed to. NULL = self-pay/walk-in, charged the catalogue price.
-- The name is snapshotted next to the id for the same reason lab_order_item snapshots test
-- code/name/price: a historical order must still say who was billed after a client is renamed.
ALTER TABLE lab_order ADD COLUMN bill_to_partner_id BIGINT NULL AFTER referring_doctor_id;
ALTER TABLE lab_order ADD COLUMN bill_to_client_name VARCHAR(180) NULL AFTER bill_to_partner_id;
ALTER TABLE lab_order ADD CONSTRAINT fk_lab_order_bill_to_partner
    FOREIGN KEY (bill_to_partner_id) REFERENCES lab_b2b_partner (id);

-- The catalogue (walk-in) price at order time, kept beside the contracted unit_price actually
-- charged, so an invoice, report or audit can show list-vs-contract without re-reading today's
-- catalogue — which would be wrong anyway, since catalogue prices change.
-- Existing rows were all charged at catalogue by definition, hence the backfill before NOT NULL.
ALTER TABLE lab_order_item ADD COLUMN catalog_price DECIMAL(12,2) NULL AFTER unit_price;
UPDATE lab_order_item SET catalog_price = unit_price WHERE catalog_price IS NULL;
ALTER TABLE lab_order_item MODIFY COLUMN catalog_price DECIMAL(12,2) NOT NULL;
