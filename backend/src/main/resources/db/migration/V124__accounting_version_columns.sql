-- V124: Add optimistic locking version column required by BaseEntity to accounting tables
ALTER TABLE acc_fiscal_year ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE acc_account ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE acc_journal_entry ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE acc_journal_line ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
ALTER TABLE acc_expense ADD COLUMN version BIGINT NOT NULL DEFAULT 0;
