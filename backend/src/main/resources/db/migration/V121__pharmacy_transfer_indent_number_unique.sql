-- ---------------------------------------------------------------------------
-- V121  Per-organization uniqueness for pharmacy transfer and ward-indent numbers.
--
--      transfer_number and indent_number are now minted from the per-tenant
--      SequenceService (gap-free per organization) instead of a
--      timestamp plus four random hex characters. V99 and V101 only gave them
--      non-unique lookup indexes (idx_pharm_ward_number / idx_pharm_st_number),
--      so a replayed request or a regression to a collision-prone scheme could
--      silently mint two documents with the same number. The database now
--      refuses that.
--
--      Per (organization_id, number), NOT a global unique: sequences are per
--      organization, so the same number legitimately exists once per clinic.
--
--      The legacy random suffix MAY already have produced duplicates. Rather
--      than let the ALTER fail and block startup, every duplicate beyond the
--      earliest row in its group is renamed by appending "-D<id>" — the row,
--      its lines and its stock movements are untouched, only the human-facing
--      number changes, and the suffix makes the renamed rows easy to find
--      afterwards: SELECT ... WHERE transfer_number LIKE '%-D%'.
-- ---------------------------------------------------------------------------

UPDATE pharmacy_stock_transfer t
JOIN (
    SELECT organization_id, transfer_number, MIN(id) AS keep_id
    FROM pharmacy_stock_transfer
    GROUP BY organization_id, transfer_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = t.organization_id
   AND d.transfer_number = t.transfer_number
   AND t.id <> d.keep_id
SET t.transfer_number = CONCAT(t.transfer_number, '-D', t.id);

UPDATE pharmacy_ward_indent i
JOIN (
    SELECT organization_id, indent_number, MIN(id) AS keep_id
    FROM pharmacy_ward_indent
    GROUP BY organization_id, indent_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = i.organization_id
   AND d.indent_number = i.indent_number
   AND i.id <> d.keep_id
SET i.indent_number = CONCAT(i.indent_number, '-D', i.id);

ALTER TABLE pharmacy_stock_transfer
    ADD UNIQUE INDEX uk_pharm_st_org_number (organization_id, transfer_number);

ALTER TABLE pharmacy_ward_indent
    ADD UNIQUE INDEX uk_pharm_ward_org_number (organization_id, indent_number);
