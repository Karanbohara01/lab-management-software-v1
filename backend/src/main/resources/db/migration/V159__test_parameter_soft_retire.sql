-- Allow retiring test parameters that already have historical patient results or QC runs
-- instead of failing with a foreign-key constraint error when editing a live test in the catalog.
ALTER TABLE test_parameter
    ADD COLUMN active BOOLEAN NOT NULL DEFAULT TRUE;
