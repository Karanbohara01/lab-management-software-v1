-- =====================================================================
-- V106: Hospital-wide Cross-Module Centralization (IPD Folio Posting,
-- Radiology Billing Ledger, and Lab/Pharmacy/Radiology <-> IPD Links)
-- Idempotent against existing schemas.
-- =====================================================================

-- Radiology billing & IPD linkage columns
SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'radiology_order' AND COLUMN_NAME = 'paid_amount');
SET @sql := IF(@col = 0, 'ALTER TABLE radiology_order ADD COLUMN paid_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'radiology_order' AND COLUMN_NAME = 'payment_status');
SET @sql := IF(@col = 0, 'ALTER TABLE radiology_order ADD COLUMN payment_status VARCHAR(30) NOT NULL DEFAULT ''UNPAID''', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'radiology_order' AND COLUMN_NAME = 'payment_method');
SET @sql := IF(@col = 0, 'ALTER TABLE radiology_order ADD COLUMN payment_method VARCHAR(40) NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'radiology_order' AND COLUMN_NAME = 'paid_at');
SET @sql := IF(@col = 0, 'ALTER TABLE radiology_order ADD COLUMN paid_at TIMESTAMP NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'radiology_order' AND COLUMN_NAME = 'ipd_admission_id');
SET @sql := IF(@col = 0, 'ALTER TABLE radiology_order ADD COLUMN ipd_admission_id BIGINT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Lab Order IPD linkage
SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'lab_order' AND COLUMN_NAME = 'ipd_admission_id');
SET @sql := IF(@col = 0, 'ALTER TABLE lab_order ADD COLUMN ipd_admission_id BIGINT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Pharmacy Sale IPD linkage
SET @col := (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'pharmacy_sale' AND COLUMN_NAME = 'ipd_admission_id');
SET @sql := IF(@col = 0, 'ALTER TABLE pharmacy_sale ADD COLUMN ipd_admission_id BIGINT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
