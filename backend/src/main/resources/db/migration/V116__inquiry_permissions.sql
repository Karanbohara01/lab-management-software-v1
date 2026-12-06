-- V116: RBAC permissions for the clinic support-ticket module (ClinicInquiryController).
--
-- Why: the /inquiries API shipped with no @PreAuthorize, so any authenticated tenant user
-- could read every ticket (including attachments that often contain patient screenshots
-- and billing disputes) and open/close/reply on behalf of the clinic. The controller now
-- requires INQUIRY_READ for list/detail/unread/attachment and INQUIRY_MANAGE for
-- create/reply/attach/close; this migration seeds those permissions and grants them to the
-- roles that already handle clinic-to-platform correspondence.
--
-- Grants:
--   SUPER_ADMIN, LAB_ADMINISTRATOR -> INQUIRY_READ + INQUIRY_MANAGE (raise and work tickets)
--   RECEPTIONIST, ACCOUNTANT       -> INQUIRY_READ only (follow progress, no new tickets)
--
-- Idempotent: INSERT IGNORE on both tables, matching the shape used by V115.

INSERT IGNORE INTO permission (name, description, created_at, updated_at, created_by, updated_by) VALUES
('INQUIRY_READ', 'View clinic support tickets, replies, unread counts, and download attachments', NOW(6), NOW(6), 'system', 'system'),
('INQUIRY_MANAGE', 'Raise clinic support tickets, reply with attachments, and close tickets', NOW(6), NOW(6), 'system', 'system');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('SUPER_ADMIN', 'LAB_ADMINISTRATOR')
  AND p.name IN ('INQUIRY_READ', 'INQUIRY_MANAGE');

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name IN ('RECEPTIONIST', 'ACCOUNTANT')
  AND p.name = 'INQUIRY_READ';
