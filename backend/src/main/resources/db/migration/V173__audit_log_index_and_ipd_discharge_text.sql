-- ---------------------------------------------------------------------------
-- V173  1) Composite index on audit_log (organization_id, created_at, id) so
--          tenant-scoped paginated audit queries use a backward index scan
--          instead of filesorting into MySQL's 256 KB sort_buffer_size.
--       2) Widen ipd_discharge_summary.condition_at_discharge from VARCHAR(255)
--          to TEXT so multi-vital clinical discharge summaries never truncate.
-- ---------------------------------------------------------------------------

CREATE INDEX ix_audit_log_org_created
    ON audit_log (organization_id, created_at, id);

ALTER TABLE ipd_discharge_summary
    MODIFY COLUMN condition_at_discharge TEXT NOT NULL;
