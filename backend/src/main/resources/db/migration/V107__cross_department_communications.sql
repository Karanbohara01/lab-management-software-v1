-- V107: Seed default SMS templates and automation rules for IPD, Radiology, and Pharmacy events

-- 1. Seed IPD templates
INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'IPD Admission Confirmation', 'IPD',
       'Dear {patientName}, you have been admitted to {labName} ({wardName}, Bed {bedNumber}, IPD #{admissionNumber}) under {doctorName}. Wishing you a speedy recovery.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'IPD Admission Confirmation'
);

INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'IPD Deposit Receipt', 'IPD',
       'Dear {patientName}, we received NPR {amount} ({paymentMethod}) towards IPD #{admissionNumber} at {labName}. Receipt #{receiptNumber}. Thank you.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'IPD Deposit Receipt'
);

INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'IPD Discharge Summary Ready', 'IPD',
       'Dear {patientName}, your discharge from {labName} (IPD #{admissionNumber}) has been finalized. Please collect your discharge summary and final bill from the desk.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'IPD Discharge Summary Ready'
);

-- 2. Seed Radiology templates
INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'Radiology Report Ready', 'RADIOLOGY',
       'Dear {patientName}, your radiology imaging report (#{reportNumber}) for order {orderNumber} at {labName} is finalized and ready for collection.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'Radiology Report Ready'
);

INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'Radiology Critical Finding Alert', 'RADIOLOGY',
       'URGENT from {labName}: Critical imaging finding reported on order {orderNumber} (Report #{reportNumber}) for {patientName}. Please consult your doctor immediately.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'Radiology Critical Finding Alert'
);

-- 3. Seed Pharmacy templates
INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'Pharmacy E-Prescription Ready', 'PHARMACY',
       'Dear {patientName}, e-prescription #{prescriptionNumber} ({itemCount} items) by {doctorName} is ready at {labName} Pharmacy. Show this message at the counter.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'Pharmacy E-Prescription Ready'
);

INSERT INTO sms_template (organization_id, name, category, body, active, version, created_at, updated_at, created_by, updated_by)
SELECT o.id, 'Pharmacy Medicine Refill Reminder', 'PHARMACY',
       'Dear {patientName}, your medicine {medicineName} ({dosage}) from {labName} Pharmacy is due for refill on {dueDate}. Visit or contact us to refill.',
       TRUE, 0, NOW(), NOW(), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM sms_template st WHERE st.organization_id = o.id AND st.name = 'Pharmacy Medicine Refill Reminder'
);

-- 4. Link and enable automation rules for all organizations
INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'IPD_ADMITTED', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'IPD Admission Confirmation' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'IPD_DEPOSIT_RECEIVED', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'IPD Deposit Receipt' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'IPD_DISCHARGED', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'IPD Discharge Summary Ready' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'RADIOLOGY_REPORT_READY', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'Radiology Report Ready' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'RADIOLOGY_CRITICAL_ALERT', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'Radiology Critical Finding Alert' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'PHARMACY_RX_CREATED', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'Pharmacy E-Prescription Ready' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();

INSERT INTO sms_automation_rule (organization_id, event_type, enabled, template_id, version, created_at, updated_at, created_by, updated_by)
SELECT st.organization_id, 'PHARMACY_REFILL_REMINDER', TRUE, MIN(st.id), 0, NOW(), NOW(), 'system', 'system'
FROM sms_template st
WHERE st.name = 'Pharmacy Medicine Refill Reminder' AND st.active = TRUE
GROUP BY st.organization_id
ON DUPLICATE KEY UPDATE
    enabled = TRUE,
    template_id = COALESCE(sms_automation_rule.template_id, VALUES(template_id)),
    updated_at = NOW();
