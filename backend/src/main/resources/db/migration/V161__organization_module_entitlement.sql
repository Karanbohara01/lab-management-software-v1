-- Organization-level module entitlement: which product modules each clinic is entitled to.
--
-- Two pieces. `organization.organization_type` is a named preset (PATHOLOGY_LAB, HOSPITAL,
-- POLYCLINIC, CUSTOM) and records intent only — it seeds module rows at assignment time and is
-- never read by an authorization check. `organization_module` carries one row per optional module
-- per clinic and IS the enforcement source, so "hospital minus dental" is a HOSPITAL clinic with
-- DENTAL unticked rather than a new type.
--
-- `enabled` is an explicit flag and rows are never deleted. Row-presence as the signal would make
-- "the operator unticked everything" byte-identical to "this clinic was never provisioned", and
-- since the latter fails open (no rows at all => every module enabled, with a WARN), a CUSTOM
-- clinic with nothing ticked would have been granted everything — the exact inversion of intent.
--
-- WHY THE BACKFILL GRANTS EVERY OPTIONAL MODULE TO EVERY EXISTING CLINIC
--
-- This looks alarming and is in fact the safest possible backfill, because enforcement is an
-- INTERSECTION of the clinic's enabled modules with the permissions the user's role already
-- carries — a module being enabled never adds a permission a role does not hold. A clinic whose
-- users hold a restricted role such as PATHOLOGY_ADMIN carries no pharmacy, radiology, OPD, IPD,
-- dental or dermatology permission at all, so enabling those modules changes nothing about what
-- that clinic can reach: the role is still the gate. The backfill is therefore a no-op for every
-- existing clinic — each keeps precisely the access it has today — and this deploy carries no
-- behavioural change. Narrowing a clinic (e.g. to PATHOLOGY_LAB) is then a deliberate decision a
-- super admin makes in the console, not a guess made by this migration.

ALTER TABLE organization
    ADD COLUMN organization_type VARCHAR(32) NOT NULL DEFAULT 'HOSPITAL';

-- MySQL's ADD COLUMN ... NOT NULL DEFAULT populates every existing row with 'HOSPITAL', which is
-- the type whose preset is "all optional modules" and therefore matches the backfill below. No
-- separate UPDATE is needed.

CREATE TABLE organization_module (
    id              BIGINT       AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT       NOT NULL,
    module          VARCHAR(40)  NOT NULL,
    enabled         BOOLEAN      NOT NULL DEFAULT TRUE,
    version         BIGINT       NOT NULL DEFAULT 0,
    created_at      DATETIME(6)  NOT NULL,
    updated_at      DATETIME(6)  NOT NULL,
    created_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by      VARCHAR(100) NOT NULL DEFAULT 'system',
    CONSTRAINT uq_organization_module UNIQUE (organization_id, module),
    CONSTRAINT fk_organization_module_org FOREIGN KEY (organization_id) REFERENCES organization (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Backfill: one enabled row per OPTIONAL module for every organization that exists today.
-- CORE is deliberately absent — it is always on, is never presented as a toggle, and so never
-- gets a row. The literal list below is ModuleName.optional(), i.e. every ModuleName value but
-- CORE; a module added to that enum later is provisioned by its own migration, not by this one.
INSERT INTO organization_module (organization_id, module, enabled,
                                 version, created_at, updated_at, created_by, updated_by)
SELECT o.id, m.module, TRUE,
       0, NOW(6), NOW(6), 'system', 'system'
FROM organization o
CROSS JOIN (
              SELECT 'PATHOLOGY' AS module
    UNION ALL SELECT 'PHARMACY'
    UNION ALL SELECT 'RADIOLOGY'
    UNION ALL SELECT 'OPD'
    UNION ALL SELECT 'IPD'
    UNION ALL SELECT 'DENTAL'
    UNION ALL SELECT 'DERMATOLOGY'
    UNION ALL SELECT 'BILLING'
    UNION ALL SELECT 'ACCOUNTING'
    UNION ALL SELECT 'INVENTORY'
    UNION ALL SELECT 'HR'
    UNION ALL SELECT 'COMMISSION'
    UNION ALL SELECT 'COMMUNICATION'
    UNION ALL SELECT 'APPOINTMENTS'
) m;
