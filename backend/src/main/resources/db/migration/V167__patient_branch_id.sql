-- Associate each patient with the branch that registered them so multi-branch
-- organizations keep branch patient lists and dashboard counts isolated.
ALTER TABLE patient
    ADD COLUMN branch_id BIGINT NULL AFTER registration_branch;

ALTER TABLE patient
    ADD CONSTRAINT fk_patient_branch
        FOREIGN KEY (branch_id) REFERENCES branch (id) ON DELETE SET NULL;

CREATE INDEX idx_patient_org_branch ON patient (organization_id, branch_id);

-- Backfill existing patients:
-- 1. Earliest lab order's branch (most authoritative record of which desk registered/saw them).
-- 2. Creator user's home branch when the patient has no orders yet.
UPDATE patient p
SET p.branch_id = COALESCE(
        (SELECT o.branch_id
         FROM lab_order o
         WHERE o.patient_id = p.id
           AND o.branch_id IS NOT NULL
         ORDER BY o.id ASC
         LIMIT 1),
        (SELECT u.home_branch_id
         FROM app_user u
         WHERE u.organization_id = p.organization_id
           AND u.username = p.created_by
           AND u.home_branch_id IS NOT NULL
         LIMIT 1)
    )
WHERE p.branch_id IS NULL;
