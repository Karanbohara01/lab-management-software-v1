-- V100: Add BaseEntity audit columns to pharmacy_ward_indent
ALTER TABLE pharmacy_ward_indent ADD COLUMN version BIGINT DEFAULT 0;
ALTER TABLE pharmacy_ward_indent ADD COLUMN created_by VARCHAR(100);
ALTER TABLE pharmacy_ward_indent ADD COLUMN updated_by VARCHAR(100);
