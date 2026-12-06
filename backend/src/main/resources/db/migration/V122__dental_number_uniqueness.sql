-- ---------------------------------------------------------------------------
-- V122  Per-organization uniqueness for dental visit and treatment-session numbers.
--
--      V115 created dental_visit.visit_number and
--      dental_treatment_session.session_number with no unique constraint at
--      all. Both are now minted gap-free per organization by SequenceService
--      so the database can enforce
--      what the service guarantees, and a regression back to a collision-prone
--      scheme fails loudly instead of producing two visits with one number.
--
--      Per (organization_id, number), NOT a global unique — sequences are per
--      organization, so DENT-2026-00001 legitimately exists once per clinic.
--      Legacy rows carry a random suffix and do not collide; the same
--      self-healing rename as V121 is applied anyway so this migration can
--      never block startup.
-- ---------------------------------------------------------------------------

UPDATE dental_visit v
JOIN (
    SELECT organization_id, visit_number, MIN(id) AS keep_id
    FROM dental_visit
    GROUP BY organization_id, visit_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = v.organization_id
   AND d.visit_number = v.visit_number
   AND v.id <> d.keep_id
SET v.visit_number = CONCAT(v.visit_number, '-D', v.id);

UPDATE dental_treatment_session s
JOIN (
    SELECT organization_id, session_number, MIN(id) AS keep_id
    FROM dental_treatment_session
    GROUP BY organization_id, session_number
    HAVING COUNT(*) > 1
) d ON d.organization_id = s.organization_id
   AND d.session_number = s.session_number
   AND s.id <> d.keep_id
SET s.session_number = CONCAT(s.session_number, '-D', s.id);

ALTER TABLE dental_visit
    ADD UNIQUE KEY uk_dental_visit_org_number (organization_id, visit_number);

ALTER TABLE dental_treatment_session
    ADD UNIQUE KEY uk_dental_session_org_number (organization_id, session_number);
