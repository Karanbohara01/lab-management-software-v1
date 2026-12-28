-- V181: Doctor Default Consultation / Follow-Up Fees + General Clinic / Minor OPD Procedures

ALTER TABLE doctor
    ADD COLUMN consultation_fee DECIMAL(12,2) NULL AFTER commission_rate,
    ADD COLUMN follow_up_fee    DECIMAL(12,2) NULL AFTER consultation_fee;

CREATE TABLE IF NOT EXISTS opd_procedure_catalog (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    version          BIGINT NOT NULL DEFAULT 0,
    organization_id  BIGINT NOT NULL,
    code             VARCHAR(40) NOT NULL,
    name             VARCHAR(180) NOT NULL,
    category         VARCHAR(40) NOT NULL DEFAULT 'NURSING',
    department_name  VARCHAR(120) NULL,
    unit_price       DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    duration_minutes INT NOT NULL DEFAULT 15,
    active           BOOLEAN NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by       VARCHAR(100) NULL,
    updated_by       VARCHAR(100) NULL,
    CONSTRAINT uq_opd_proc_cat_org_code UNIQUE (organization_id, code)
);

CREATE INDEX idx_opd_proc_cat_org ON opd_procedure_catalog (organization_id, active);

CREATE TABLE IF NOT EXISTS opd_procedure_order (
    id               BIGINT AUTO_INCREMENT PRIMARY KEY,
    version          BIGINT NOT NULL DEFAULT 0,
    organization_id  BIGINT NOT NULL,
    order_number     VARCHAR(60) NOT NULL,
    order_date       DATE NOT NULL,
    opd_visit_id     BIGINT NULL,
    patient_id       BIGINT NULL,
    patient_name     VARCHAR(160) NOT NULL,
    patient_mrn      VARCHAR(60) NULL,
    patient_phone    VARCHAR(50) NULL,
    procedure_id     BIGINT NULL,
    procedure_code   VARCHAR(40) NULL,
    procedure_name   VARCHAR(180) NOT NULL,
    category         VARCHAR(40) NOT NULL DEFAULT 'NURSING',
    department_name  VARCHAR(120) NULL,
    doctor_id        BIGINT NULL,
    doctor_name      VARCHAR(160) NULL,
    performed_by     VARCHAR(120) NULL,
    quantity         INT NOT NULL DEFAULT 1,
    unit_price       DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    discount_amount  DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    net_amount       DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    paid_amount      DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    payment_status   VARCHAR(20) NOT NULL DEFAULT 'UNPAID',
    payment_method   VARCHAR(32) NULL,
    status           VARCHAR(24) NOT NULL DEFAULT 'ORDERED',
    invoice_id       BIGINT NULL,
    invoice_number   VARCHAR(60) NULL,
    clinical_notes   VARCHAR(600) NULL,
    created_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at       TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    created_by       VARCHAR(100) NULL,
    updated_by       VARCHAR(100) NULL,
    CONSTRAINT uq_opd_proc_ord_org_num UNIQUE (organization_id, order_number)
);

CREATE INDEX idx_opd_proc_ord_org_date ON opd_procedure_order (organization_id, order_date);
CREATE INDEX idx_opd_proc_ord_patient ON opd_procedure_order (organization_id, patient_id);
