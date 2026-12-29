-- V188: Physiotherapy Therapist Commission Payout Settlement & GL Journal Linkage

CREATE TABLE IF NOT EXISTS physio_therapist_payout (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NOT NULL,
    payout_number VARCHAR(60) NOT NULL,
    therapist_name VARCHAR(160) NOT NULL,
    from_date DATE NOT NULL,
    to_date DATE NOT NULL,
    session_count INT NOT NULL DEFAULT 0,
    gross_commission DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    tds_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    net_payable DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    payment_method VARCHAR(30) NOT NULL DEFAULT 'BANK_TRANSFER',
    reference_number VARCHAR(100) NULL,
    journal_entry_id BIGINT NULL,
    notes VARCHAR(500) NULL,
    paid_by VARCHAR(100) NULL,
    paid_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    version BIGINT DEFAULT 0,
    created_by VARCHAR(100) NULL,
    updated_by VARCHAR(100) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_physio_payout_org_date (organization_id, paid_at),
    INDEX idx_physio_payout_therapist (organization_id, therapist_name, from_date, to_date)
);
