-- Fixes two document-numbering gaps found in the Dec-11 follow-up audit:
--
-- 1. pharmacy_prescription.prescription_number was declared globally UNIQUE back in V93, before
--    this codebase's numbering convention matured — SequenceService now mints this number scoped
--    per organization (see np.com.lims.common.sequence.SequenceService), so a second organization's
--    very first prescription collides with organization 1's and throws a duplicate-key error.
--    Swap the global unique index for a per-organization one, same pattern as V32-V39.
--
-- 2. commission_payout.voucher_number (added nullable in V135) never got a unique constraint at
--    all; CommissionService.nextVoucherNumber() previously had a silent timestamp-based fallback
--    for the (effectively never-null-in-practice) case where SequenceService wasn't wired, with
--    nothing in the schema to catch a collision. The fallback is now a loud failure instead
--    (see CommissionService.java); this adds the missing safety net to the schema itself.
--
--    The timestamp fallback MAY already have produced duplicates in production. Same rescue as
--    V121: rename every duplicate beyond the earliest row in its group (NULLs excluded — they
--    are not duplicates of each other) before the ALTER, so a collision from the old fallback
--    can't crash startup. SELECT ... WHERE voucher_number LIKE '%-D%' finds what was renamed.

ALTER TABLE pharmacy_prescription DROP INDEX prescription_number;
ALTER TABLE pharmacy_prescription ADD CONSTRAINT uq_presc_number UNIQUE (organization_id, prescription_number);

UPDATE commission_payout p
JOIN (
    SELECT organization_id, voucher_number, MIN(id) AS keep_id
    FROM commission_payout
    WHERE voucher_number IS NOT NULL
    GROUP BY organization_id, voucher_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = p.organization_id
   AND d.voucher_number = p.voucher_number
   AND p.id <> d.keep_id
SET p.voucher_number = CONCAT(p.voucher_number, '-D', p.id);

ALTER TABLE commission_payout ADD CONSTRAINT uq_commission_payout_voucher UNIQUE (organization_id, voucher_number);
