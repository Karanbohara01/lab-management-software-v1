-- The Dec-5 audit found several V90+ document-number columns minted by ad-hoc generators
-- (ThreadLocalRandom, millis-based, COUNT(*)+1); those generators were already replaced with
-- SequenceService (per-organization, gap-free), but the DB-level safety net — a
-- UNIQUE(organization_id, number) constraint to actually catch a collision — was never added.
-- These four are the ones still missing it (pharmacy_prescription and commission_payout were
-- handled in V140). Each column already carries a plain, non-unique INDEX, which is left as-is.
--
-- Those old generators MAY already have produced duplicates in production, so each gets the
-- same rescue V121/V140 use: rename every duplicate beyond the earliest row in its group before
-- the ALTER, rather than let a collision from the old scheme crash startup. Only the human-facing
-- number changes; `WHERE <column> LIKE '%-D%'` finds what was renamed.

UPDATE pharmacy_sale s
JOIN (
    SELECT organization_id, invoice_number, MIN(id) AS keep_id
    FROM pharmacy_sale
    GROUP BY organization_id, invoice_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = s.organization_id
   AND d.invoice_number = s.invoice_number
   AND s.id <> d.keep_id
SET s.invoice_number = CONCAT(s.invoice_number, '-D', s.id);

ALTER TABLE pharmacy_sale ADD CONSTRAINT uq_pharm_sale_invoice UNIQUE (organization_id, invoice_number);

UPDATE pharmacy_sale_return r
JOIN (
    SELECT organization_id, credit_note_number, MIN(id) AS keep_id
    FROM pharmacy_sale_return
    GROUP BY organization_id, credit_note_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = r.organization_id
   AND d.credit_note_number = r.credit_note_number
   AND r.id <> d.keep_id
SET r.credit_note_number = CONCAT(r.credit_note_number, '-D', r.id);

ALTER TABLE pharmacy_sale_return ADD CONSTRAINT uq_sale_return_cn UNIQUE (organization_id, credit_note_number);

UPDATE pharmacy_supplier_return r
JOIN (
    SELECT organization_id, debit_note_number, MIN(id) AS keep_id
    FROM pharmacy_supplier_return
    GROUP BY organization_id, debit_note_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = r.organization_id
   AND d.debit_note_number = r.debit_note_number
   AND r.id <> d.keep_id
SET r.debit_note_number = CONCAT(r.debit_note_number, '-D', r.id);

ALTER TABLE pharmacy_supplier_return ADD CONSTRAINT uq_sup_return_dn UNIQUE (organization_id, debit_note_number);

UPDATE radiology_study t
JOIN (
    SELECT organization_id, accession_number, MIN(id) AS keep_id
    FROM radiology_study
    GROUP BY organization_id, accession_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = t.organization_id
   AND d.accession_number = t.accession_number
   AND t.id <> d.keep_id
SET t.accession_number = CONCAT(t.accession_number, '-D', t.id);

ALTER TABLE radiology_study ADD CONSTRAINT uq_rad_study_accession UNIQUE (organization_id, accession_number);
