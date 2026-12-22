-- The roles a hospital needs and a pathology lab never did.
--
-- WHY
-- The role vocabulary is still the one a lab was built with: SUPER_ADMIN, LAB_ADMINISTRATOR,
-- PATHOLOGY_ADMIN, RECEPTIONIST, LAB_TECHNICIAN, PATHOLOGIST, ACCOUNTANT, DOCTOR,
-- SAMPLE_COLLECTION_STAFF, PLATFORM_ADMIN. Nursing is the largest staff group in any hospital and
-- has no role at all; neither does pharmacy or radiology, even though PHARMACY_*, RADIOLOGY_* and
-- IPD_* permissions have existed since V90-V103 with nobody but the catch-all admins to hold them.
--
-- The practical effect is that onboarding a hospital means handing ward nurses, pharmacists and
-- radiographers either LAB_ADMINISTRATOR — which V2 grants every permission except ROLE_WRITE — or
-- nothing. The first is why a clinic admin could download a full-instance database dump until V162
-- removed BACKUP_* from non-platform roles. A vocabulary with no word for "nurse" does not prevent
-- nurses from using the system; it makes them administrators.
--
-- HOSPITAL_ADMINISTRATOR exists because calling the person who runs a hospital a "Lab
-- Administrator" is simply wrong, and the name carries an implied scope the product no longer has.
-- It is NOT more powerful than LAB_ADMINISTRATOR — deliberately slightly less, see below.
--
-- WHAT LIMITS THESE ROLES
-- Module entitlement (V161) intersects every user's role permissions with their clinic's enabled
-- modules, at both AppUserDetails and CurrentUserResponse. So granting RADIOLOGY_* to a role costs
-- a pathology-only clinic nothing: with RADIOLOGY unticked the intersection drops it, and the
-- clinic's access is unchanged. That is what makes it safe to define hospital roles once, globally,
-- rather than per clinic.
--
-- Roles remain GLOBAL reference data with no organization_id, so a hospital still cannot define
-- "Ward Nurse, 3rd Floor" for itself. Per-organization custom roles are the follow-on; this
-- migration closes the gap that stops a hospital being staffed correctly at all.

INSERT INTO role (name, description, created_at, updated_at, created_by, updated_by) VALUES
 ('HOSPITAL_ADMINISTRATOR','Hospital-wide operational administration',NOW(6),NOW(6),'system','system'),
 ('NURSE','Ward and OPD nursing: vitals, clinical notes, medication administration',NOW(6),NOW(6),'system','system'),
 ('WARD_INCHARGE','Senior nursing: ward and bed management, admission and discharge',NOW(6),NOW(6),'system','system'),
 ('PHARMACIST','Dispensing, pharmacy stock and ward indents',NOW(6),NOW(6),'system','system'),
 ('RADIOLOGIST','Reads and signs off imaging studies',NOW(6),NOW(6),'system','system'),
 ('RADIOLOGY_TECHNOLOGIST','Performs imaging studies and uploads acquisitions',NOW(6),NOW(6),'system','system');

-- ---------------------------------------------------------------------------------------------
-- HOSPITAL_ADMINISTRATOR
-- ---------------------------------------------------------------------------------------------
-- 92 of the 96 permissions, enumerated. Withheld: ROLE_WRITE (as for LAB_ADMINISTRATOR), plus
-- PLATFORM_MANAGE and the two backup permissions, which must never ride on a clinic role.
--
-- Written as an explicit allow-list rather than "every permission except these four", and the
-- difference matters. A blanket `JOIN permission p WHERE p.name <> ...` grant is how this product
-- got here: V2 gave LAB_ADMINISTRATOR everything but ROLE_WRITE, V126 repeated the pattern for
-- PATHOLOGY_ADMIN, and the result was that any clinic admin could run DatabaseBackupService — which
-- dumps every table of every tenant with no organization scoping — until V162 revoked it. A blanket
-- grant also silently absorbs every permission added after it is written, so the next module's
-- permissions arrive pre-granted to a role nobody re-reviewed.
--
-- BackupEndpointAuthorizationTest.noLaterMigrationReGrantsTheBackupPermissions enforces exactly
-- this: it rejects any post-V162 role_permission INSERT that selects from `permission` without a
-- `p.name IN (...)` allow-list. It caught the first draft of this migration, which used the
-- exclusion form. The test is right and the draft was wrong.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'HOSPITAL_ADMINISTRATOR' AND p.name IN (
 'PATIENT_READ', 'PATIENT_WRITE', 'PATIENT_CONFIDENTIAL', 'PATIENT_MERGE', 'DOCTOR_READ',
 'DOCTOR_WRITE', 'DEPARTMENT_READ', 'DEPARTMENT_WRITE', 'BRANCH_READ', 'BRANCH_WRITE',
 'TEST_CATALOG_READ', 'TEST_CATALOG_WRITE', 'LAB_ORDER_READ', 'LAB_ORDER_WRITE',
 'APPOINTMENT_READ', 'APPOINTMENT_WRITE', 'SAMPLE_READ', 'SAMPLE_COLLECT', 'SAMPLE_RECEIVE',
 'SAMPLE_REJECT', 'RESULT_READ', 'RESULT_ENTER', 'RESULT_VERIFY', 'RESULT_APPROVE',
 'RESULT_AMEND', 'REPORT_READ', 'REPORT_GENERATE', 'REPORT_DELIVER', 'REPORT_TEMPLATE_MANAGE',
 'INVOICE_READ', 'INVOICE_WRITE', 'INVOICE_CANCEL', 'PAYMENT_READ', 'PAYMENT_WRITE',
 'REFUND_REQUEST', 'REFUND_APPROVE', 'IRD_SUBMISSION_READ', 'IRD_SUBMISSION_MANAGE',
 'COMMISSION_READ', 'COMMISSION_MANAGE', 'INVENTORY_READ', 'INVENTORY_WRITE', 'PHARMACY_READ',
 'PHARMACY_DISPENSE', 'PHARMACY_MANAGE', 'NOTIFICATION_READ', 'AUDIT_READ', 'REPORTING_READ',
 'PATIENT_IMPORT', 'USER_READ', 'USER_WRITE', 'ROLE_READ', 'SETTINGS_READ', 'SETTINGS_WRITE',
 'INQUIRY_READ', 'INQUIRY_MANAGE', 'COMMUNICATION_READ', 'COMMUNICATION_SEND',
 'COMMUNICATION_CAMPAIGN_MANAGE', 'COMMUNICATION_TEMPLATE_MANAGE',
 'COMMUNICATION_AUTOMATION_MANAGE', 'COMMUNICATION_CONFIG_MANAGE', 'RADIOLOGY_READ',
 'RADIOLOGY_WRITE', 'RADIOLOGY_ACQUIRE', 'RADIOLOGY_REPORT', 'RADIOLOGY_VERIFY', 'IPD_READ',
 'IPD_WRITE', 'IPD_ADMIT', 'IPD_CLINICAL', 'IPD_DISCHARGE', 'IPD_BILLING', 'OPD_READ',
 'OPD_WRITE', 'OPD_TRIAGE', 'OPD_CONSULT', 'DERMATOLOGY_READ', 'DERMATOLOGY_WRITE',
 'DERMATOLOGY_CLINICAL', 'DERMATOLOGY_BILLING', 'DENTAL_READ', 'DENTAL_WRITE',
 'DENTAL_CLINICAL', 'DENTAL_BILLING', 'ACCOUNTING_READ', 'ACCOUNTING_WRITE', 'ACCOUNTING_POST',
 'ACCOUNTING_ADMIN', 'HR_READ', 'HR_WRITE', 'HR_PAYROLL_MANAGE');

-- ---------------------------------------------------------------------------------------------
-- NURSE
-- ---------------------------------------------------------------------------------------------
-- Reads the patient and records what happens at the bedside. IPD_CLINICAL is the permission that
-- guards vitals, clinical notes and the medication administration record — the nurse's actual job,
-- and until now reachable only by holding an administrator role.
--
-- Deliberately withheld: IPD_ADMIT, IPD_DISCHARGE and IPD_WRITE (bed and ward management belong to
-- the ward in-charge), IPD_BILLING and every money permission, and anything that signs off clinical
-- opinion — RESULT_VERIFY, RESULT_APPROVE, RADIOLOGY_REPORT.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'NURSE' AND p.name IN (
 'PATIENT_READ','DEPARTMENT_READ','DOCTOR_READ','APPOINTMENT_READ','NOTIFICATION_READ',
 'IPD_READ','IPD_CLINICAL',
 'OPD_READ','OPD_TRIAGE',
 'LAB_ORDER_READ','SAMPLE_READ','RESULT_READ','REPORT_READ',
 'RADIOLOGY_READ','PHARMACY_READ');

-- ---------------------------------------------------------------------------------------------
-- WARD_INCHARGE
-- ---------------------------------------------------------------------------------------------
-- Everything a nurse can do, plus running the ward: beds, transfers, admitting and discharging.
-- Still no money — IPD_BILLING stays with accounts, because the person who decides a bed is free
-- should not also be the person who prices the stay.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'WARD_INCHARGE' AND p.name IN (
 'PATIENT_READ','PATIENT_WRITE','DEPARTMENT_READ','DOCTOR_READ','APPOINTMENT_READ','NOTIFICATION_READ',
 'IPD_READ','IPD_WRITE','IPD_ADMIT','IPD_CLINICAL','IPD_DISCHARGE',
 'OPD_READ','OPD_TRIAGE','OPD_WRITE',
 'LAB_ORDER_READ','LAB_ORDER_WRITE','SAMPLE_READ','RESULT_READ','REPORT_READ',
 'RADIOLOGY_READ','PHARMACY_READ','INVENTORY_READ',
 'USER_READ');

-- ---------------------------------------------------------------------------------------------
-- PHARMACIST
-- ---------------------------------------------------------------------------------------------
-- PHARMACY_DISPENSE is what guards dispensing, sale returns AND collect-payment, so a pharmacist
-- taking cash at the counter needs no separate PAYMENT_WRITE — which is worth stating, because
-- PAYMENT_WRITE is the permission that currently also lets its holder rewrite B2B contract pricing.
-- IPD_READ is needed to see ward indents against an admission.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'PHARMACIST' AND p.name IN (
 'PATIENT_READ','DOCTOR_READ','DEPARTMENT_READ','NOTIFICATION_READ',
 'PHARMACY_READ','PHARMACY_DISPENSE','PHARMACY_MANAGE',
 'INVENTORY_READ','INVENTORY_WRITE',
 'IPD_READ','INVOICE_READ');

-- ---------------------------------------------------------------------------------------------
-- RADIOLOGIST
-- ---------------------------------------------------------------------------------------------
-- Reads studies and signs them off. RADIOLOGY_REPORT and RADIOLOGY_VERIFY are the two permissions
-- that put a named clinician's opinion on the record — the same authority PATHOLOGIST holds over a
-- lab report, and which no role could hold for imaging until now. IPD_READ and OPD_READ give the
-- clinical context a report is read against.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RADIOLOGIST' AND p.name IN (
 'PATIENT_READ','DOCTOR_READ','DEPARTMENT_READ','NOTIFICATION_READ',
 'RADIOLOGY_READ','RADIOLOGY_REPORT','RADIOLOGY_VERIFY',
 'IPD_READ','OPD_READ','LAB_ORDER_READ','RESULT_READ','REPORT_READ');

-- ---------------------------------------------------------------------------------------------
-- RADIOLOGY_TECHNOLOGIST
-- ---------------------------------------------------------------------------------------------
-- Performs the study and uploads the acquisition. RADIOLOGY_ACQUIRE, not RADIOLOGY_REPORT: the
-- radiographer who positions the patient does not interpret the image, and the split matters —
-- V102 shipped a seeded FINAL report attributed to a named radiologist under an NMC number, which
-- is what it looks like when authorship of a signed study is not taken seriously.
INSERT INTO role_permission (role_id, permission_id)
SELECT r.id, p.id FROM role r JOIN permission p
WHERE r.name = 'RADIOLOGY_TECHNOLOGIST' AND p.name IN (
 'PATIENT_READ','DOCTOR_READ','DEPARTMENT_READ','NOTIFICATION_READ',
 'RADIOLOGY_READ','RADIOLOGY_WRITE','RADIOLOGY_ACQUIRE',
 'IPD_READ','OPD_READ');
