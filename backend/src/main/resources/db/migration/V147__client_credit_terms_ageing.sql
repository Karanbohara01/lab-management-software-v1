-- Credit terms, so "who owes us money and for how long" is answerable.
--
-- The billing loop (V146) can charge a client and take a settlement, but every figure it produces
-- is a single balance with no sense of time: a client 90 days late looks identical to one invoiced
-- this morning. Chasing payment is most of running a B2B lab desk, so each client gets payment
-- terms and each client-billed invoice gets the date it falls due.

-- How long a client has to pay. 30 days is the usual term for this kind of account; 0 means due
-- on receipt rather than "no terms", which is why it is NOT NULL with a default rather than
-- nullable — an absent value here would make every ageing bucket ambiguous.
ALTER TABLE lab_b2b_partner ADD COLUMN credit_days INT NOT NULL DEFAULT 30 AFTER credit_limit;

-- When a client-billed invoice falls due: stamped at issue from the client's terms as they stood
-- then, not recomputed later. Changing a client's terms must not silently re-age invoices already
-- sent to them. NULL on patient-paid invoices, which are settled at the desk and never aged.
ALTER TABLE invoice ADD COLUMN due_date DATE NULL AFTER bill_to_client_name;
CREATE INDEX idx_invoice_due_date ON invoice (bill_to_partner_id, due_date);
