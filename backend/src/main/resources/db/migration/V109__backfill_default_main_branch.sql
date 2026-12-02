-- V109: Ensure every organization has at least one active default MAIN branch
-- (Previously PlatformService.provision did not seed a default branch on clinic signup/creation,
-- causing LabOrderService & AppointmentService to fail with "No active branch is configured".)
INSERT INTO branch (
    organization_id, code, name, city, phone, email, active, version,
    created_at, updated_at, created_by, updated_by
)
SELECT o.id, 'MAIN', 'Main Branch', o.city, o.contact_phone, o.contact_email, 1, 0,
       NOW(6), NOW(6), 'system', 'system'
FROM organization o
WHERE NOT EXISTS (
    SELECT 1 FROM branch b WHERE b.organization_id = o.id AND b.active = 1
);
