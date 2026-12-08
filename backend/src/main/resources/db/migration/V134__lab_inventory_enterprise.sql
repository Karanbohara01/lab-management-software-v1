-- V134: Enterprise ISO 15189 Lab Inventory, Reagent BOM, Cold-Chain, Requisitions, Cycle Count & GL Bridge

-- 1. Enhance inventory_item with ISO 15189 metadata, storage conditions, lot QC policy, and reorder automation
ALTER TABLE inventory_item
    ADD COLUMN manufacturer VARCHAR(160) NULL AFTER name,
    ADD COLUMN catalog_number VARCHAR(80) NULL AFTER manufacturer,
    ADD COLUMN storage_condition VARCHAR(32) NOT NULL DEFAULT 'AMBIENT_15_25' AFTER unit,
    ADD COLUMN open_stability_days INT NULL AFTER storage_condition,
    ADD COLUMN requires_lot_qc TINYINT(1) NOT NULL DEFAULT 0 AFTER open_stability_days,
    ADD COLUMN reorder_quantity DECIMAL(14, 3) NOT NULL DEFAULT 0.000 AFTER minimum_stock,
    ADD COLUMN preferred_supplier_id BIGINT NULL AFTER department_id,
    ADD COLUMN analyzer_name VARCHAR(120) NULL AFTER preferred_supplier_id,
    ADD COLUMN barcode VARCHAR(80) NULL AFTER analyzer_name;

ALTER TABLE inventory_item
    ADD CONSTRAINT fk_inventory_item_pref_supplier FOREIGN KEY (preferred_supplier_id) REFERENCES supplier (id);

-- 2. Enhance inventory_batch with ISO 15189 Lot QC Verification (QUARANTINE/RELEASED/REJECTED) & Open-Vial Stability
ALTER TABLE inventory_batch
    ADD COLUMN qc_status VARCHAR(20) NOT NULL DEFAULT 'RELEASED' AFTER unit_cost,
    ADD COLUMN qc_verified_by VARCHAR(100) NULL AFTER qc_status,
    ADD COLUMN qc_verified_at DATETIME(6) NULL AFTER qc_verified_by,
    ADD COLUMN qc_notes VARCHAR(300) NULL AFTER qc_verified_at,
    ADD COLUMN opened_date DATE NULL AFTER expiry_date,
    ADD COLUMN open_vial_expiry_date DATE NULL AFTER opened_date,
    ADD COLUMN storage_location VARCHAR(120) NULL AFTER qc_notes,
    ADD COLUMN manufacturer_lot VARCHAR(80) NULL AFTER batch_number;

CREATE INDEX ix_inventory_batch_qc_status ON inventory_batch (qc_status);

-- 3. Enhance stock_transaction with cost valuation & department tracking for GL/analytics
ALTER TABLE stock_transaction
    ADD COLUMN unit_cost DECIMAL(12, 2) NULL AFTER balance_after,
    ADD COLUMN total_cost DECIMAL(14, 2) NULL AFTER unit_cost,
    ADD COLUMN department_name VARCHAR(100) NULL AFTER reference;

-- 4. Enhance purchase_order with Nepal VAT, GRN number, Supplier Invoice No., totals & GL Journal Entry ID
ALTER TABLE purchase_order
    ADD COLUMN vat_rate DECIMAL(5, 2) NOT NULL DEFAULT 13.00 AFTER expected_date,
    ADD COLUMN subtotal_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER vat_rate,
    ADD COLUMN vat_amount DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount,
    ADD COLUMN grand_total DECIMAL(14, 2) NOT NULL DEFAULT 0.00 AFTER vat_amount,
    ADD COLUMN supplier_invoice_no VARCHAR(80) NULL AFTER grand_total,
    ADD COLUMN grn_number VARCHAR(40) NULL AFTER supplier_invoice_no,
    ADD COLUMN journal_entry_id BIGINT NULL AFTER grn_number;

-- 5. Test-to-Reagent Bill of Materials (BOM) for Auto-Consumption on Test Verify & Cost-Per-Test
CREATE TABLE IF NOT EXISTS inventory_test_bom (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    lab_test_id BIGINT NOT NULL,
    inventory_item_id BIGINT NOT NULL,
    quantity_per_test DECIMAL(14, 4) NOT NULL,
    auto_deduct_on_verify TINYINT(1) NOT NULL DEFAULT 1,
    notes VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_inv_bom_org_test_item (organization_id, lab_test_id, inventory_item_id),
    INDEX ix_inv_bom_test (organization_id, lab_test_id),
    INDEX ix_inv_bom_item (organization_id, inventory_item_id),
    CONSTRAINT fk_inv_bom_test FOREIGN KEY (lab_test_id) REFERENCES lab_test (id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_bom_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_item (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Department & Branch Internal Stock Requisitions / Indents
CREATE TABLE IF NOT EXISTS inventory_requisition (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    req_number VARCHAR(40) NOT NULL,
    department_id BIGINT NULL,
    branch_id BIGINT NULL,
    inventory_item_id BIGINT NOT NULL,
    requested_qty DECIMAL(14, 3) NOT NULL,
    issued_qty DECIMAL(14, 3) NOT NULL DEFAULT 0.000,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING', -- PENDING, ISSUED, REJECTED
    priority VARCHAR(20) NOT NULL DEFAULT 'ROUTINE', -- ROUTINE, URGENT
    purpose VARCHAR(300) NULL,
    requested_by VARCHAR(100) NOT NULL,
    reviewed_by VARCHAR(100) NULL,
    reviewed_at DATETIME(6) NULL,
    issued_by VARCHAR(100) NULL,
    issued_at DATETIME(6) NULL,
    review_note VARCHAR(300) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_inv_req_org_num (organization_id, req_number),
    INDEX ix_inv_req_org_status (organization_id, status),
    CONSTRAINT fk_inv_req_dept FOREIGN KEY (department_id) REFERENCES department (id),
    CONSTRAINT fk_inv_req_branch FOREIGN KEY (branch_id) REFERENCES branch (id),
    CONSTRAINT fk_inv_req_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_item (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. ISO 15189 Cold-Chain / Refrigerator & Freezer Daily Temperature Logs
CREATE TABLE IF NOT EXISTS inventory_cold_chain_log (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    equipment_name VARCHAR(120) NOT NULL,
    storage_condition VARCHAR(32) NOT NULL DEFAULT 'COLD_2_8',
    min_temp_c DECIMAL(5, 2) NOT NULL DEFAULT 2.00,
    max_temp_c DECIMAL(5, 2) NOT NULL DEFAULT 8.00,
    recorded_temp_c DECIMAL(5, 2) NOT NULL,
    in_range TINYINT(1) NOT NULL DEFAULT 1,
    corrective_action VARCHAR(400) NULL,
    recorded_by VARCHAR(100) NOT NULL,
    recorded_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX ix_inv_cc_org_time (organization_id, recorded_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Physical Stock Audit & Cycle Count Variance History
CREATE TABLE IF NOT EXISTS inventory_cycle_count (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    audit_number VARCHAR(40) NOT NULL,
    audit_date DATE NOT NULL,
    inventory_item_id BIGINT NOT NULL,
    inventory_batch_id BIGINT NOT NULL,
    batch_number VARCHAR(80) NOT NULL,
    system_qty DECIMAL(14, 3) NOT NULL,
    counted_qty DECIMAL(14, 3) NOT NULL,
    variance_qty DECIMAL(14, 3) NOT NULL,
    variance_cost DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    reason VARCHAR(300) NULL,
    counted_by VARCHAR(100) NOT NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX ix_inv_ccount_org_date (organization_id, audit_date),
    CONSTRAINT fk_inv_ccount_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_item (id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_ccount_batch FOREIGN KEY (inventory_batch_id) REFERENCES inventory_batch (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
