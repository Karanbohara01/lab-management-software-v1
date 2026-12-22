-- The encounter spine: one row per episode of care, for a product that began as a pathology LIMS
-- and now sells as hospital management software.
--
-- WHY
-- In a lab, `patient + order` is the whole model: someone walks in, leaves a sample, collects a
-- report. A hospital organises its clinical and financial record around the encounter, and this
-- schema had no such row. The consequences, all visible in the tables below:
--
--   * Four parallel visit-like concepts sharing nothing: opd_visit, ipd_admission, dental_visit,
--     derm_visit. Three of them are near-identical tables (visit_number, visit_date, patient_id,
--     doctor_id, status, payment_status) written out three separate times.
--   * Ad-hoc point-to-point links where departments needed to refer to each other:
--     opd_visit.linked_ipd_admission_id, radiology_order.ipd_admission_id. A mesh that grows a new
--     nullable column per pairing.
--   * pharmacy_prescription carries only patient_id, so a drug dispensed to an inpatient cannot be
--     attributed to the admission it was dispensed for.
--   * invoice is lab_order_id (nullable) + patient_id, so one admission's bed charges, drugs,
--     imaging and labs have nothing in common to hang off. A consolidated hospital bill could only
--     be reconstructed by guessing from patient id and dates.
--
-- THIS IS NOT THE FIRST ATTEMPT
-- V106__hospital_centralization.sql ("Hospital-wide Cross-Module Centralization") already tried to
-- solve exactly this, and solved it the mesh way: it added an `ipd_admission_id` column to
-- lab_order, pharmacy_sale and radiology_order so each department could say which admission its
-- work belonged to. That instinct was right and the columns are genuinely useful — this migration
-- reads all three during backfill rather than leaving what they know behind.
--
-- What V106 could not do is generalize. Its links point at an *admission*, so outpatient,
-- emergency, dental and dermatology episodes have no equivalent, and `invoice` got no link at all,
-- which is why a consolidated hospital bill is still not expressible. Each new pairing costs
-- another nullable column. An encounter is the same idea with the admission-shaped assumption
-- removed.
--
-- This migration is deliberately ADDITIVE. It adds a table and nullable columns and backfills
-- them; it changes no existing column and deletes nothing, so the 143 live organizations — and in
-- particular the pathology-only clinics, which are the business that pays for this — see no
-- behavioural change at all.

-- ---------------------------------------------------------------------------------------------
-- The spine
-- ---------------------------------------------------------------------------------------------
CREATE TABLE encounter (
    id                  BIGINT       AUTO_INCREMENT PRIMARY KEY,
    organization_id     BIGINT       NOT NULL,
    branch_id           BIGINT       NULL,
    encounter_number    VARCHAR(60)  NOT NULL,
    patient_id          BIGINT       NULL,

    -- OPD, IPD, EMERGENCY, DAY_CARE, DENTAL, DERMATOLOGY, LAB_ONLY.
    -- LAB_ONLY is what a walk-in pathology order gets. It exists so a pathology-only clinic is
    -- describable in the same vocabulary without pretending it runs an outpatient department.
    type                VARCHAR(32)  NOT NULL,
    -- OPEN, CLOSED, CANCELLED. Deliberately coarse: the department tables keep their own detailed
    -- status vocabularies (ADMITTED/TRANSFERRED/DISCHARGED_ON_REQUEST_LAMA, WAITING/VITALS_DONE/
    -- IN_CONSULTATION, ...) and this is not an attempt to unify them. It answers only the question
    -- every department asks of every other: is this episode still open?
    status              VARCHAR(20)  NOT NULL,

    started_at          DATETIME(6)  NULL,
    ended_at            DATETIME(6)  NULL,

    attending_doctor_id BIGINT       NULL,
    department_id       BIGINT       NULL,

    -- Which existing row this encounter was created from. These earn their place by making the
    -- backfill IDEMPOTENT: the inserts below add a row only where none exists for that source,
    -- and uq_encounter_origin makes a double-backfill impossible rather than merely unlikely.
    -- Worth a column given this migration cannot be executed before it ships — no database was
    -- reachable when it was written.
    origin_type         VARCHAR(32)  NULL,
    origin_id           BIGINT       NULL,

    version             BIGINT       NOT NULL DEFAULT 0,
    created_at          DATETIME(6)  NOT NULL,
    updated_at          DATETIME(6)  NOT NULL,
    created_by          VARCHAR(100) NOT NULL DEFAULT 'system',
    updated_by          VARCHAR(100) NOT NULL DEFAULT 'system',

    CONSTRAINT uq_encounter_number UNIQUE (organization_id, encounter_number),
    CONSTRAINT uq_encounter_origin UNIQUE (organization_id, origin_type, origin_id),
    CONSTRAINT fk_encounter_org FOREIGN KEY (organization_id) REFERENCES organization (id),
    INDEX idx_encounter_patient (organization_id, patient_id, started_at),
    INDEX idx_encounter_open (organization_id, status, type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- ---------------------------------------------------------------------------------------------
-- What points at it
-- ---------------------------------------------------------------------------------------------
-- Nullable throughout: the column has to exist before anything populates it, and a walk-in lab
-- order genuinely may not belong to an episode of care.
--
-- Indexed but WITHOUT a foreign key to encounter(id), which is a deliberate exception to this
-- schema's usual practice. ADD FOREIGN KEY forces a table copy under MySQL 8 while
-- foreign_key_checks is on; lab_order and invoice are the highest-volume tables here and no
-- database was reachable to measure them. A locking table copy during deploy is a worse outcome
-- than deferred referential integrity, which the application layer enforces in the meantime.
-- Adding these constraints belongs in a maintenance window, as a later migration, once row counts
-- are known.
ALTER TABLE opd_visit             ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_opd_visit_encounter (encounter_id);
ALTER TABLE ipd_admission         ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_ipd_adm_encounter (encounter_id);
ALTER TABLE dental_visit          ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_dental_visit_encounter (encounter_id);
ALTER TABLE derm_visit            ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_derm_visit_encounter (encounter_id);
ALTER TABLE lab_order             ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_lab_order_encounter (encounter_id);
ALTER TABLE radiology_order       ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_rad_order_encounter (encounter_id);
ALTER TABLE pharmacy_prescription ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_pharm_presc_encounter (encounter_id);
-- Both pharmacy tables, because they are two different acts: the prescription is the clinical
-- decision, the sale is the dispense-and-charge. Only pharmacy_sale carries V106's ipd_admission_id,
-- so only it can be backfilled — but a prescription written during an admission belongs to that
-- episode just as much, and the column has to exist before the application can start setting it.
ALTER TABLE pharmacy_sale         ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_pharm_sale_encounter (encounter_id);
ALTER TABLE invoice               ADD COLUMN encounter_id BIGINT NULL, ADD INDEX idx_invoice_encounter (encounter_id);

-- ---------------------------------------------------------------------------------------------
-- Backfill: one encounter per existing visit or admission
-- ---------------------------------------------------------------------------------------------
-- encounter_number is derived from origin_type + the source row's own id, NOT from its
-- visit_number or admission_number. The audit found that 17 document-number columns created from
-- V90 onward have no UNIQUE (organization_id, number) — so visit_number may legitimately contain
-- duplicates within one organization, and deriving from it could fail uq_encounter_number and
-- abort the deploy. A primary key cannot. The ENC- prefix also makes a backfilled encounter
-- visibly distinguishable from one the application later numbers through SequenceService.

INSERT INTO encounter (organization_id, encounter_number, patient_id, type, status,
                       started_at, ended_at, attending_doctor_id, department_id,
                       origin_type, origin_id, created_at, updated_at)
SELECT a.organization_id,
       CONCAT('ENC-IPD-', a.id),
       a.patient_id,
       'IPD',
       CASE WHEN a.status IN ('ADMITTED', 'TRANSFERRED') THEN 'OPEN' ELSE 'CLOSED' END,
       a.admission_date,
       a.discharge_date,
       a.attending_doctor_id,
       a.department_id,
       'IPD_ADMISSION',
       a.id,
       COALESCE(a.created_at, NOW(6)),
       COALESCE(a.updated_at, NOW(6))
FROM ipd_admission a
WHERE NOT EXISTS (SELECT 1 FROM encounter e
                  WHERE e.organization_id = a.organization_id
                    AND e.origin_type = 'IPD_ADMISSION' AND e.origin_id = a.id);

INSERT INTO encounter (organization_id, encounter_number, patient_id, type, status,
                       started_at, ended_at, attending_doctor_id,
                       origin_type, origin_id, created_at, updated_at)
SELECT v.organization_id,
       CONCAT('ENC-OPD-', v.id),
       v.patient_id,
       'OPD',
       CASE WHEN v.status = 'CANCELLED' THEN 'CANCELLED'
            WHEN v.status IN ('COMPLETED', 'ADMITTED_TO_IPD') THEN 'CLOSED'
            ELSE 'OPEN' END,
       COALESCE(v.checked_in_at, v.visit_date),
       v.completed_at,
       v.doctor_id,
       'OPD_VISIT',
       v.id,
       COALESCE(v.created_at, NOW(6)),
       COALESCE(v.updated_at, NOW(6))
FROM opd_visit v
WHERE NOT EXISTS (SELECT 1 FROM encounter e
                  WHERE e.organization_id = v.organization_id
                    AND e.origin_type = 'OPD_VISIT' AND e.origin_id = v.id);

INSERT INTO encounter (organization_id, encounter_number, patient_id, type, status,
                       started_at, attending_doctor_id,
                       origin_type, origin_id, created_at, updated_at)
SELECT v.organization_id,
       CONCAT('ENC-DEN-', v.id),
       v.patient_id,
       'DENTAL',
       CASE WHEN v.status = 'CANCELLED' THEN 'CANCELLED'
            WHEN v.status = 'COMPLETED' THEN 'CLOSED'
            ELSE 'OPEN' END,
       v.visit_date,
       v.doctor_id,
       'DENTAL_VISIT',
       v.id,
       COALESCE(v.created_at, NOW(6)),
       COALESCE(v.updated_at, NOW(6))
FROM dental_visit v
WHERE NOT EXISTS (SELECT 1 FROM encounter e
                  WHERE e.organization_id = v.organization_id
                    AND e.origin_type = 'DENTAL_VISIT' AND e.origin_id = v.id);

INSERT INTO encounter (organization_id, encounter_number, patient_id, type, status,
                       started_at, attending_doctor_id,
                       origin_type, origin_id, created_at, updated_at)
SELECT v.organization_id,
       CONCAT('ENC-DRM-', v.id),
       v.patient_id,
       'DERMATOLOGY',
       CASE WHEN v.status = 'CANCELLED' THEN 'CANCELLED'
            WHEN v.status = 'COMPLETED' THEN 'CLOSED'
            ELSE 'OPEN' END,
       v.visit_date,
       v.doctor_id,
       'DERM_VISIT',
       v.id,
       COALESCE(v.created_at, NOW(6)),
       COALESCE(v.updated_at, NOW(6))
FROM derm_visit v
WHERE NOT EXISTS (SELECT 1 FROM encounter e
                  WHERE e.organization_id = v.organization_id
                    AND e.origin_type = 'DERM_VISIT' AND e.origin_id = v.id);

-- ---------------------------------------------------------------------------------------------
-- Point the source rows back at their new encounter
-- ---------------------------------------------------------------------------------------------
UPDATE ipd_admission a JOIN encounter e
    ON e.organization_id = a.organization_id AND e.origin_type = 'IPD_ADMISSION' AND e.origin_id = a.id
SET a.encounter_id = e.id WHERE a.encounter_id IS NULL;

UPDATE opd_visit v JOIN encounter e
    ON e.organization_id = v.organization_id AND e.origin_type = 'OPD_VISIT' AND e.origin_id = v.id
SET v.encounter_id = e.id WHERE v.encounter_id IS NULL;

UPDATE dental_visit v JOIN encounter e
    ON e.organization_id = v.organization_id AND e.origin_type = 'DENTAL_VISIT' AND e.origin_id = v.id
SET v.encounter_id = e.id WHERE v.encounter_id IS NULL;

UPDATE derm_visit v JOIN encounter e
    ON e.organization_id = v.organization_id AND e.origin_type = 'DERM_VISIT' AND e.origin_id = v.id
SET v.encounter_id = e.id WHERE v.encounter_id IS NULL;

-- ---------------------------------------------------------------------------------------------
-- Adopt the ad-hoc cross-links that already exist
-- ---------------------------------------------------------------------------------------------
-- These two columns are the mesh this spine replaces. Reading them here is what makes the
-- backfill clinically correct rather than merely structurally complete: imaging ordered for an
-- inpatient, and an OPD visit that became an admission, both already know which admission they
-- belong to, and that knowledge would otherwise be left behind in a column nothing new reads.
--
-- An OPD visit admitted to IPD keeps its own OPD encounter — the outpatient consultation did
-- happen and has its own charges. No attempt is made to merge the two here; relating them is a
-- clinical question (is this one episode or two?) that belongs in the follow-on work, not in a
-- migration that cannot be tested.
UPDATE radiology_order r JOIN encounter e
    ON e.organization_id = r.organization_id AND e.origin_type = 'IPD_ADMISSION'
   AND e.origin_id = r.ipd_admission_id
SET r.encounter_id = e.id
WHERE r.encounter_id IS NULL AND r.ipd_admission_id IS NOT NULL;

UPDATE lab_order l JOIN encounter e
    ON e.organization_id = l.organization_id AND e.origin_type = 'IPD_ADMISSION'
   AND e.origin_id = l.ipd_admission_id
SET l.encounter_id = e.id
WHERE l.encounter_id IS NULL AND l.ipd_admission_id IS NOT NULL;

UPDATE pharmacy_sale s JOIN encounter e
    ON e.organization_id = s.organization_id AND e.origin_type = 'IPD_ADMISSION'
   AND e.origin_id = s.ipd_admission_id
SET s.encounter_id = e.id
WHERE s.encounter_id IS NULL AND s.ipd_admission_id IS NOT NULL;
