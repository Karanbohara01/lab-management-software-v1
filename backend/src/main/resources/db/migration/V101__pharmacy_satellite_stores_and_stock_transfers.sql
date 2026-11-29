-- V101: Satellite Dispensaries & Inter-Store Stock Transfer Orders (STO)
CREATE TABLE IF NOT EXISTS pharmacy_store (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    store_code VARCHAR(30) NOT NULL,
    store_name VARCHAR(100) NOT NULL,
    store_type VARCHAR(30) NOT NULL DEFAULT 'SATELLITE', -- 'MAIN_STORE', 'SATELLITE', 'WARD_CABINET'
    location_description VARCHAR(255),
    in_charge_person VARCHAR(100),
    contact_number VARCHAR(50),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pharm_store_tenant (organization_id),
    INDEX idx_pharm_store_code (store_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pharmacy_stock_transfer (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    transfer_number VARCHAR(60) NOT NULL,
    source_store_id BIGINT NOT NULL,
    destination_store_id BIGINT NOT NULL,
    transfer_type VARCHAR(30) NOT NULL DEFAULT 'REPLENISHMENT', -- 'REPLENISHMENT', 'EMERGENCY_ISSUE', 'RETURN_TO_MAIN', 'WARD_SUPPLY'
    status VARCHAR(30) NOT NULL DEFAULT 'REQUESTED', -- 'REQUESTED', 'APPROVED', 'DISPATCHED_IN_TRANSIT', 'RECEIVED', 'REJECTED'
    urgency VARCHAR(30) NOT NULL DEFAULT 'ROUTINE', -- 'STAT_EMERGENCY', 'URGENT', 'ROUTINE'
    total_items_count INT NOT NULL DEFAULT 0,
    total_transfer_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    requested_by VARCHAR(100),
    dispatched_by VARCHAR(100),
    dispatched_at TIMESTAMP NULL,
    received_by VARCHAR(100),
    received_at TIMESTAMP NULL,
    notes TEXT,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100),
    updated_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pharm_st_tenant (organization_id),
    INDEX idx_pharm_st_number (transfer_number),
    INDEX idx_pharm_st_status (status),
    INDEX idx_pharm_st_source (source_store_id),
    INDEX idx_pharm_st_dest (destination_store_id),
    CONSTRAINT fk_pharm_st_source FOREIGN KEY (source_store_id) REFERENCES pharmacy_store(id),
    CONSTRAINT fk_pharm_st_dest FOREIGN KEY (destination_store_id) REFERENCES pharmacy_store(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pharmacy_stock_transfer_item (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    transfer_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    requested_qty INT NOT NULL DEFAULT 1,
    dispatched_qty INT NOT NULL DEFAULT 0,
    received_qty INT NOT NULL DEFAULT 0,
    batch_number VARCHAR(100),
    expiry_date VARCHAR(50),
    unit_cost DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    remarks VARCHAR(255),
    INDEX idx_pharm_sti_transfer (transfer_id),
    INDEX idx_pharm_sti_item (item_id),
    CONSTRAINT fk_pharm_sti_transfer FOREIGN KEY (transfer_id) REFERENCES pharmacy_stock_transfer(id) ON DELETE CASCADE,
    CONSTRAINT fk_pharm_sti_item FOREIGN KEY (item_id) REFERENCES pharmacy_item(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed default hospital pharmacy satellite locations
INSERT INTO pharmacy_store (organization_id, store_code, store_name, store_type, location_description, in_charge_person, contact_number, is_active)
SELECT 1, 'MAIN_STORE', 'Central Pharmacy Main Warehouse', 'MAIN_STORE', 'Ground Floor - Central Logistics Depot', 'Chief Pharmacist', '01-4455660 Ext 101', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pharmacy_store WHERE store_code = 'MAIN_STORE');

INSERT INTO pharmacy_store (organization_id, store_code, store_name, store_type, location_description, in_charge_person, contact_number, is_active)
SELECT 1, 'EMERGENCY_DISP', 'Emergency & Trauma 24/7 Dispensary', 'SATELLITE', 'ER Wing Ground Floor', 'ER Duty Pharmacist', '01-4455660 Ext 102', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pharmacy_store WHERE store_code = 'EMERGENCY_DISP');

INSERT INTO pharmacy_store (organization_id, store_code, store_name, store_type, location_description, in_charge_person, contact_number, is_active)
SELECT 1, 'OT_SUBSTORE', 'Operation Theatre Surgical Dispensary', 'SATELLITE', '2nd Floor OT Complex', 'OT Nurse Supervisor', '01-4455660 Ext 205', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pharmacy_store WHERE store_code = 'OT_SUBSTORE');

INSERT INTO pharmacy_store (organization_id, store_code, store_name, store_type, location_description, in_charge_person, contact_number, is_active)
SELECT 1, 'ICU_SATELLITE', 'Intensive Care Unit (ICU) Satellite', 'SATELLITE', '3rd Floor Critical Care Block', 'ICU Charge Nurse', '01-4455660 Ext 301', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pharmacy_store WHERE store_code = 'ICU_SATELLITE');

INSERT INTO pharmacy_store (organization_id, store_code, store_name, store_type, location_description, in_charge_person, contact_number, is_active)
SELECT 1, 'OPD_COUNTER', 'Outpatient Billing & Dispense Counter', 'SATELLITE', 'Main Entrance Lobby Counter 1-4', 'OPD Senior Dispenser', '01-4455660 Ext 100', TRUE
WHERE NOT EXISTS (SELECT 1 FROM pharmacy_store WHERE store_code = 'OPD_COUNTER');
