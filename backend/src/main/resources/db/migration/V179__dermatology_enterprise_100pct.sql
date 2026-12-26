-- V179: Dermatology, Hair Transplant & Aesthetic Enterprise 100% Suite
-- 1) FUE / DHI Hair Transplant Operative Sheet & Scalp Zone Graft Registry
-- 2) Visiting Dermatologist / Transplant Surgeon / Laser Therapist Commission Payout Ledger

CREATE TABLE IF NOT EXISTS derm_hair_transplant (
    id                      BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id         BIGINT NOT NULL,
    case_number             VARCHAR(60) NOT NULL,
    patient_id              BIGINT NULL,
    patient_name            VARCHAR(160) NOT NULL,
    patient_mrn             VARCHAR(60) NULL,
    patient_phone           VARCHAR(50) NULL,
    visit_id                BIGINT NULL,
    procedure_date          DATE NOT NULL,
    technique               VARCHAR(40) NOT NULL DEFAULT 'FUE',
    norwood_stage           VARCHAR(40) NULL,
    lead_surgeon            VARCHAR(160) NOT NULL,
    assistant_team          VARCHAR(300) NULL,
    donor_area              VARCHAR(80) NOT NULL DEFAULT 'OCCIPITAL_PARIETAL',
    punch_size_mm           DECIMAL(4,2) NULL,
    anesthesia_type         VARCHAR(80) NULL DEFAULT 'LOCAL_TUMESCENT',
    grafts_single           INT NOT NULL DEFAULT 0,
    grafts_double           INT NOT NULL DEFAULT 0,
    grafts_triple           INT NOT NULL DEFAULT 0,
    grafts_quad             INT NOT NULL DEFAULT 0,
    total_grafts            INT NOT NULL DEFAULT 0,
    total_hairs             INT NOT NULL DEFAULT 0,
    transection_rate_pct    DECIMAL(5,2) NULL,
    zone_breakdown_json     TEXT NULL,
    extraction_start_time   VARCHAR(16) NULL,
    extraction_end_time     VARCHAR(16) NULL,
    implantation_start_time VARCHAR(16) NULL,
    implantation_end_time   VARCHAR(16) NULL,
    prp_adjunct             BOOLEAN NOT NULL DEFAULT TRUE,
    graft_price_per_unit    DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    package_fee             DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    paid_amount             DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status                  VARCHAR(30) NOT NULL DEFAULT 'PLANNED',
    operative_notes         TEXT NULL,
    post_op_instructions    TEXT NULL,
    created_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by              VARCHAR(100) NULL,
    updated_by              VARCHAR(100) NULL,
    CONSTRAINT uq_derm_ht_org_case UNIQUE (organization_id, case_number)
);

CREATE INDEX idx_derm_ht_org_date ON derm_hair_transplant (organization_id, procedure_date);
CREATE INDEX idx_derm_ht_patient ON derm_hair_transplant (organization_id, patient_id);

CREATE TABLE IF NOT EXISTS derm_provider_payout (
    id                      BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id         BIGINT NOT NULL,
    payout_number           VARCHAR(60) NOT NULL,
    provider_name           VARCHAR(160) NOT NULL,
    provider_role           VARCHAR(40) NOT NULL DEFAULT 'DERMATOLOGIST',
    period_from             DATE NOT NULL,
    period_to               DATE NOT NULL,
    sessions_count          INT NOT NULL DEFAULT 0,
    gross_procedure_revenue DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    consumable_deduction    DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    net_commissionable_base DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    commission_pct          DECIMAL(6,2) NOT NULL DEFAULT 30.00,
    payout_amount           DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    status                  VARCHAR(24) NOT NULL DEFAULT 'APPROVED',
    payment_method          VARCHAR(32) NULL,
    paid_at                 TIMESTAMP NULL,
    journal_entry_id        BIGINT NULL,
    notes                   VARCHAR(500) NULL,
    created_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at              TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by              VARCHAR(100) NULL,
    updated_by              VARCHAR(100) NULL,
    CONSTRAINT uq_derm_payout_org_num UNIQUE (organization_id, payout_number)
);

CREATE INDEX idx_derm_payout_org_period ON derm_provider_payout (organization_id, period_from, period_to);
