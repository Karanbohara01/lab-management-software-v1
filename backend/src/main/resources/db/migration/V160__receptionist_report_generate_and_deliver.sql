-- Allow Receptionist to generate reports (once results are approved) and deliver/hand over
-- released reports to patients and B2B clients at the front desk.
INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'RECEPTIONIST'
  AND p.name IN ('REPORT_GENERATE', 'REPORT_DELIVER');
