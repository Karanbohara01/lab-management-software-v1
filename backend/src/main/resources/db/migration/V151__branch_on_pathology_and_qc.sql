-- Give histopathology cases and QC runs a branch of their own.
--
-- These were the two operational tables with no branch_id AND no join path to one. Everything in
-- the lab order tree reaches a branch through lab_order.branch_id, but a histopathology case is
-- raised directly — its only link to a specimen is a free-text accession_number that labs type in
-- their own format ("G-33/83", "S000032/83"), so it frequently matches no sample at all. A QC run
-- belongs to an analyzer, which is likewise free text. Neither could be scoped without a column.
--
-- Nullable on purpose. Existing rows keep NULL, and BranchScope.allows() already treats a record
-- with no branch of its own as visible to everyone — the alternative would make live work vanish
-- from restricted users' screens at the moment this deploys. New rows are stamped at creation.
--
-- ON DELETE SET NULL rather than RESTRICT: closing a branch must not make its historical cases
-- undeletable, and a case that outlives its branch should fall back to "visible", not disappear.

ALTER TABLE lab_histopath_report
    ADD COLUMN branch_id BIGINT NULL AFTER organization_id,
    ADD CONSTRAINT fk_histopath_branch FOREIGN KEY (branch_id) REFERENCES branch (id) ON DELETE SET NULL;

CREATE INDEX ix_histopath_branch ON lab_histopath_report (organization_id, branch_id);

ALTER TABLE qc_run
    ADD COLUMN branch_id BIGINT NULL AFTER organization_id,
    ADD CONSTRAINT fk_qc_run_branch FOREIGN KEY (branch_id) REFERENCES branch (id) ON DELETE SET NULL;

CREATE INDEX ix_qc_run_branch ON qc_run (organization_id, branch_id);
