-- V99: Inpatient (IPD) Ward Drug Requisitions & Nurse Indenting
CREATE TABLE IF NOT EXISTS pharmacy_ward_indent (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    indent_number VARCHAR(60) NOT NULL,
    ward_name VARCHAR(100) NOT NULL,
    bed_number VARCHAR(50),
    patient_name VARCHAR(255) NOT NULL,
    patient_mrn VARCHAR(100),
    urgency VARCHAR(30) NOT NULL DEFAULT 'ROUTINE', -- 'STAT_EMERGENCY', 'URGENT', 'ROUTINE'
    status VARCHAR(30) NOT NULL DEFAULT 'PENDING',  -- 'PENDING', 'IN_PROGRESS', 'DISPENSED', 'CANCELLED'
    requested_by VARCHAR(100),
    doctor_name VARCHAR(100),
    clinical_notes TEXT,
    total_cost_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    total_bill_amount DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    dispensed_at TIMESTAMP NULL,
    dispensed_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_pharm_ward_tenant (organization_id),
    INDEX idx_pharm_ward_number (indent_number),
    INDEX idx_pharm_ward_name (ward_name),
    INDEX idx_pharm_ward_status (status),
    INDEX idx_pharm_ward_mrn (patient_mrn)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pharmacy_ward_indent_item (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    indent_id BIGINT NOT NULL,
    item_id BIGINT NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    generic_name VARCHAR(255),
    requested_qty INT NOT NULL DEFAULT 1,
    dispensed_qty INT NOT NULL DEFAULT 0,
    dosage_instruction VARCHAR(255),
    route VARCHAR(50) DEFAULT 'ORAL', -- 'ORAL', 'IV_INFUSION', 'IV_BOLUS', 'IM', 'SC', 'TOPICAL', 'NEBULIZATION', 'EYE_DROPS'
    batch_number VARCHAR(100),
    unit_price DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    total_price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    INDEX idx_pharm_ward_item_indent (indent_id),
    INDEX idx_pharm_ward_item_drug (item_id),
    CONSTRAINT fk_pharm_wii_indent FOREIGN KEY (indent_id) REFERENCES pharmacy_ward_indent(id) ON DELETE CASCADE,
    CONSTRAINT fk_pharm_wii_item FOREIGN KEY (item_id) REFERENCES pharmacy_item(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
