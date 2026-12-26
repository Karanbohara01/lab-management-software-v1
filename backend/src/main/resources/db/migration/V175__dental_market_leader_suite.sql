-- V175: Dental Market-Leader Suite
-- Adds specialist payout split rules, payout settlement ledger, patient WhatsApp/SMS recall logs,
-- and medico-legal consent template tracking on dental treatment sessions.

ALTER TABLE dental_treatment_session
    ADD COLUMN consent_template_type VARCHAR(40) NULL AFTER consent_signed_by;

CREATE TABLE dental_specialist_rule (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT       NOT NULL,
    doctor_id       BIGINT       NULL,
    doctor_name     VARCHAR(160) NOT NULL,
    specialization  VARCHAR(120) NULL,
    share_percent   DECIMAL(5,2) NOT NULL DEFAULT 40.00,
    deduct_lab_cost TINYINT(1)   NOT NULL DEFAULT 1,
    notes           VARCHAR(300) NULL,
    version         BIGINT       NOT NULL DEFAULT 0,
    created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by      VARCHAR(100) NULL,
    updated_by      VARCHAR(100) NULL,
    UNIQUE KEY uq_dental_spec_rule_org_doc (organization_id, doctor_name),
    INDEX ix_dental_spec_rule_org (organization_id)
);

CREATE TABLE dental_payout_settlement (
    id                BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id   BIGINT        NOT NULL,
    settlement_number VARCHAR(60)   NOT NULL,
    doctor_name       VARCHAR(160)  NOT NULL,
    period_from       DATE          NOT NULL,
    period_to         DATE          NOT NULL,
    sessions_count    INT           NOT NULL DEFAULT 0,
    gross_revenue     DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    lab_cost_deducted DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    net_revenue       DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    share_percent     DECIMAL(5,2)  NOT NULL DEFAULT 40.00,
    payable_amount    DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    payment_method    VARCHAR(32)   NOT NULL DEFAULT 'BANK_TRANSFER',
    reference_number  VARCHAR(80)   NULL,
    status            VARCHAR(24)   NOT NULL DEFAULT 'SETTLED',
    settled_at        TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    settled_by        VARCHAR(120)  NULL,
    notes             TEXT          NULL,
    version           BIGINT        NOT NULL DEFAULT 0,
    created_at        TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at        TIMESTAMP(6)  NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by        VARCHAR(100)  NULL,
    updated_by        VARCHAR(100)  NULL,
    UNIQUE KEY uq_dental_payout_org_num (organization_id, settlement_number),
    INDEX ix_dental_payout_org_doc (organization_id, doctor_name, settled_at)
);

CREATE TABLE dental_recall_log (
    id              BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT       NOT NULL,
    patient_id      BIGINT       NULL,
    patient_name    VARCHAR(160) NOT NULL,
    patient_phone   VARCHAR(40)  NULL,
    visit_id        BIGINT       NULL,
    lab_case_id     BIGINT       NULL,
    recall_type     VARCHAR(32)  NOT NULL DEFAULT 'FOLLOW_UP',
    channel         VARCHAR(20)  NOT NULL DEFAULT 'WHATSAPP',
    language        VARCHAR(10)  NOT NULL DEFAULT 'EN',
    message_body    TEXT         NOT NULL,
    sent_by         VARCHAR(120) NULL,
    sent_at         TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    version         BIGINT       NOT NULL DEFAULT 0,
    created_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at      TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by      VARCHAR(100) NULL,
    updated_by      VARCHAR(100) NULL,
    INDEX ix_dental_recall_org_sent (organization_id, sent_at),
    INDEX ix_dental_recall_org_patient (organization_id, patient_id)
);
