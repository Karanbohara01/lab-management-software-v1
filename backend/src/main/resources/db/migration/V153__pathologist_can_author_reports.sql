-- Let a pathologist write the report they sign.
--
-- PATHOLOGIST held RESULT_READ, RESULT_VERIFY, RESULT_APPROVE and RESULT_AMEND but not
-- RESULT_ENTER, which is what POST and PUT /pathology-ops/histopathology are gated on. The result
-- was backwards: the role could FINALISE a histopathology case (RESULT_APPROVE) and could not
-- author one. A consultant could sign out a report they were not allowed to type.
--
-- It failed in the worst way, too. The route is gated on REPORT_READ, which the role does have, so
-- the module opened normally: a pathologist could write a full gross description, microscopy and
-- impression, and only discover on save that the request was refused — with the work gone.
--
-- Roles are global rather than per-organization, so this lands for every lab at once. That is
-- correct here: the gap is wrong everywhere, not just for the lab that found it.
--
-- Deliberately only RESULT_ENTER. The role also carries unrelated clinical permissions it probably
-- should not (IPD_DISCHARGE, OPD_TRIAGE, DENTAL_CLINICAL — it has been used as a general doctor
-- bucket as modules were added), but removing those could lock out people relying on it today.
-- Adding what is missing is safe; taking things away needs its own decision.

INSERT IGNORE INTO role_permission (role_id, permission_id)
SELECT r.id, p.id
FROM role r
JOIN permission p
WHERE r.name = 'PATHOLOGIST'
  AND p.name = 'RESULT_ENTER';
