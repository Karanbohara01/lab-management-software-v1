-- V127: Pathology Commercial Suite
-- 1. Analyzer / LIS Machine Interfacing
-- 2. B2B Collection Centers & Sample Outsourcing (Send-Out)
-- 3. Home Sample Collection
-- 4. WhatsApp Automated / 1-Click Report Delivery
-- 5. Histopathology / Cytology Structured Reports & Microscopy Image Attachments

CREATE TABLE IF NOT EXISTS lab_analyzer (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    code VARCHAR(40) NOT NULL,
    name VARCHAR(150) NOT NULL,
    manufacturer VARCHAR(100) NULL,
    protocol VARCHAR(30) NOT NULL DEFAULT 'ASTM', -- ASTM, HL7, REST_JSON
    connection_info VARCHAR(200) NULL,            -- e.g. COM3 / 9600 or TCP 192.168.1.50:5000
    api_key VARCHAR(80) NOT NULL,
    parameter_map_json TEXT NULL,                 -- JSON map of analyzer host code -> LIMS parameter code
    active BOOLEAN NOT NULL DEFAULT TRUE,
    last_seen_at TIMESTAMP(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_analyzer_org_code (organization_id, code),
    INDEX idx_lab_analyzer_key (api_key)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_analyzer_message (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    analyzer_id BIGINT NOT NULL,
    sample_barcode VARCHAR(80) NOT NULL,
    raw_payload TEXT NULL,
    parsed_results_json TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'RECEIVED', -- RECEIVED, APPLIED, UNMATCHED, ERROR
    status_note VARCHAR(300) NULL,
    received_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    applied_at TIMESTAMP(6) NULL,
    applied_by VARCHAR(100) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_lab_amsg_org_status (organization_id, status),
    INDEX idx_lab_amsg_barcode (organization_id, sample_barcode),
    CONSTRAINT fk_lab_amsg_analyzer FOREIGN KEY (analyzer_id) REFERENCES lab_analyzer(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_b2b_partner (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    partner_type VARCHAR(30) NOT NULL DEFAULT 'COLLECTION_CENTER', -- COLLECTION_CENTER, REFERENCE_LAB, CORPORATE
    code VARCHAR(40) NOT NULL,
    name VARCHAR(180) NOT NULL,
    contact_person VARCHAR(120) NULL,
    phone VARCHAR(40) NULL,
    email VARCHAR(150) NULL,
    city VARCHAR(100) NULL,
    pan_number VARCHAR(30) NULL,
    discount_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
    credit_limit DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    current_balance DECIMAL(14, 2) NOT NULL DEFAULT 0.00,
    active BOOLEAN NOT NULL DEFAULT TRUE,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_b2b_org_code (organization_id, code),
    INDEX idx_lab_b2b_org_type (organization_id, partner_type, active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_outsource_order (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    outsource_number VARCHAR(50) NOT NULL,
    sample_barcode VARCHAR(80) NOT NULL,
    patient_name VARCHAR(160) NOT NULL,
    test_name VARCHAR(200) NOT NULL,
    reference_lab_id BIGINT NOT NULL,
    send_out_cost DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    patient_price DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
    courier_tracking VARCHAR(100) NULL,
    status VARCHAR(25) NOT NULL DEFAULT 'PENDING', -- PENDING, DISPATCHED, RECEIVED, REPORTED, CANCELLED
    dispatched_at TIMESTAMP(6) NULL,
    received_at TIMESTAMP(6) NULL,
    external_report_ref VARCHAR(255) NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_out_org_num (organization_id, outsource_number),
    INDEX idx_lab_out_org_status (organization_id, status),
    CONSTRAINT fk_lab_out_ref FOREIGN KEY (reference_lab_id) REFERENCES lab_b2b_partner(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_home_collection (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    booking_number VARCHAR(50) NOT NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_phone VARCHAR(40) NOT NULL,
    address VARCHAR(300) NOT NULL,
    landmark VARCHAR(150) NULL,
    scheduled_date DATE NOT NULL,
    time_slot VARCHAR(40) NOT NULL, -- e.g. 07:00 - 09:00 AM
    requested_tests VARCHAR(500) NOT NULL,
    phlebotomist_name VARCHAR(120) NULL,
    visit_fee DECIMAL(10, 2) NOT NULL DEFAULT 0.00,
    status VARCHAR(25) NOT NULL DEFAULT 'BOOKED', -- BOOKED, ASSIGNED, EN_ROUTE, COLLECTED, RECEIVED_AT_LAB, CANCELLED
    collected_at TIMESTAMP(6) NULL,
    notes VARCHAR(500) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_hc_org_num (organization_id, booking_number),
    INDEX idx_lab_hc_org_date (organization_id, scheduled_date, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_whatsapp_dispatch (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    recipient_phone VARCHAR(40) NOT NULL,
    patient_name VARCHAR(160) NOT NULL,
    report_ref VARCHAR(100) NOT NULL,
    portal_url VARCHAR(500) NULL,
    message_body TEXT NOT NULL,
    channel VARCHAR(25) NOT NULL DEFAULT 'WHATSAPP_LINK', -- WHATSAPP_LINK, CLOUD_API
    status VARCHAR(20) NOT NULL DEFAULT 'SENT',           -- SENT, QUEUED, FAILED
    sent_by VARCHAR(100) NULL,
    sent_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    INDEX idx_lab_wa_org_sent (organization_id, sent_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS lab_histopath_report (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    case_number VARCHAR(50) NOT NULL,
    accession_number VARCHAR(80) NULL,
    patient_name VARCHAR(160) NOT NULL,
    patient_age_sex VARCHAR(40) NULL,
    specimen_type VARCHAR(200) NOT NULL,
    clinical_history TEXT NULL,
    gross_examination TEXT NULL,
    microscopy TEXT NULL,
    special_stains TEXT NULL,
    impression TEXT NOT NULL,
    pathologist_name VARCHAR(140) NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'DRAFT', -- DRAFT, FINALIZED
    images_json MEDIUMTEXT NULL,                 -- JSON array of { caption, dataUri }
    finalized_at TIMESTAMP(6) NULL,
    version BIGINT NOT NULL DEFAULT 0,
    created_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by VARCHAR(100) NOT NULL DEFAULT 'system',
    UNIQUE KEY uk_lab_histo_org_case (organization_id, case_number),
    INDEX idx_lab_histo_org_status (organization_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
