-- Which configured signatories actually sign THIS report. Before this, every report printed every
-- signatory's name and image regardless of who actually reviewed the case — a report signed only
-- by Dr. A would also show Dr. B's signature. Nullable, and null means "nothing curated": every
-- report released before this column existed defaults to showing everyone, exactly as it always
-- did, with no backfill needed.
ALTER TABLE report
    ADD COLUMN selected_signatory_ids VARCHAR(255) NULL AFTER signer_credentials;
