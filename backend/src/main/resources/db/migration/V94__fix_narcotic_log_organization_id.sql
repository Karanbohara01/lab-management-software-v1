-- V94: Fix pharmacy_narcotic_log organization_id column mapping
--
-- Idempotent on purpose: V92 was edited after it first shipped so that it now creates
-- organization_id directly, which makes this migration a no-op on any database that only
-- ever saw the current V92. It still backfills the column on a database that ran an older
-- copy of V92 (back when it used tenant_id instead), without erroring either way.
SET @column_exists = (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = 'pharmacy_narcotic_log'
      AND COLUMN_NAME = 'organization_id'
);

SET @sql = IF(@column_exists = 0,
    'ALTER TABLE `pharmacy_narcotic_log` ADD COLUMN `organization_id` BIGINT NOT NULL DEFAULT 1',
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
