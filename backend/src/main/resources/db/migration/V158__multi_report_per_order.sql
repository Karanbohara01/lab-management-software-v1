-- V158: Allow multiple selective/partial reports per lab order (standalone partial reports + cumulative reports)
-- Add replacement non-unique index FIRST so InnoDB keeps fk_report_order satisfied when dropping uq_report_order.
ALTER TABLE report
    ADD INDEX ix_report_order (lab_order_id);

ALTER TABLE report
    DROP INDEX uq_report_order;

ALTER TABLE report
    ADD COLUMN pending_tests_note VARCHAR(1000) NULL AFTER report_type;

ALTER TABLE report_test
    ADD COLUMN source_result_id BIGINT NULL AFTER report_id,
    ADD INDEX ix_report_test_source_result (source_result_id);
