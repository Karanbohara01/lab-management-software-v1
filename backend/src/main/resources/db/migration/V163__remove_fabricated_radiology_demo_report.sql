-- Removes the fabricated signed radiology report, and the stock photographs stored as a named
-- patient's diagnostic images, that V102__radiology_imaging_and_pacs.sql seeded as demo data.
--
-- WHAT WAS WRONG
-- V102 lines 288-290 insert a radiology_report with status 'FINAL' and verified_at = NOW(),
-- attributed to 'Dr. Subash Chandra Pokhrel (MD Radiodiagnosis)' under Nepal Medical Council
-- registration 'NMC-8419', reporting on a named patient ('Karan Sharma', MRN-10492). A FINAL,
-- verified radiology report is a signed clinical document and, in any database this migration ran
-- against, it is a signed clinical document that no radiologist wrote. If that NMC number belongs
-- to a real practitioner it attributes a diagnostic opinion to them that they never gave, which is
-- not a demo-data problem but a medico-legal one.
--
-- The accompanying radiology_image rows store three Unsplash stock photographs as this patient's
-- chest radiograph and abdominal ultrasound frames, under fabricated DICOM SOP instance UIDs, and
-- the radiology_study rows carry invented exposure factors ('115 kVp', '3.2 mAs'). Opened in the
-- viewer, a stock photograph of somebody else is indistinguishable from this patient's imaging.
--
-- WHY A NEW MIGRATION RATHER THAN A FIX TO V102
-- V102 has already run everywhere, so editing it would change nothing that matters and would trip
-- check-migrations-immutable.sh — the guard that exists because a hand-edited V92 once crashed a
-- production deploy. The fabricated rows have to be removed going forward.
--
-- SCOPING
-- Every statement matches on the seeded primary identifier AND a second seeded value, so it cannot
-- reach a row a clinic has since written: a real report numbered REP-RAD-2026-0001 would not also
-- carry NMC-8419, and real imaging would not be served from images.unsplash.com. If the rows are
-- already gone, every statement is a no-op, so this is safe to re-run and safe on a database that
-- never had the seed.
--
-- The radiology_template rows V102 seeds are deliberately left in place: they are blank
-- report templates, attributed to nobody and attached to no patient, which is what a template
-- library is for.

-- Order matters. radiology_image cascades from radiology_study and radiology_order_item cascades
-- from radiology_order, but radiology_report -> study/order and radiology_study -> order do not
-- cascade, so the report goes first and the orders last.

-- 1. The forged signature. This is the row that matters.
DELETE FROM radiology_report
WHERE organization_id = 1
  AND report_number = 'REP-RAD-2026-0001'
  AND radiologist_nmc_no = 'NMC-8419';

-- 2. Stock photographs held as a named patient's diagnostic images.
DELETE ri FROM radiology_image ri
JOIN radiology_study rs ON rs.id = ri.study_id
WHERE ri.organization_id = 1
  AND rs.accession_number IN ('ACC-RAD-8819', 'ACC-RAD-8820')
  AND ri.image_url LIKE '%images.unsplash.com%';

-- 3. The studies carrying the invented exposure factors.
DELETE FROM radiology_study
WHERE organization_id = 1
  AND accession_number IN ('ACC-RAD-8819', 'ACC-RAD-8820')
  AND study_instance_uid LIKE '1.2.840.113619.2.55.3.60468832.88%';

-- 4. The demo orders. radiology_order_item cascades with them.
DELETE FROM radiology_order
WHERE organization_id = 1
  AND order_number IN ('RAD-2026-0001', 'RAD-2026-0002', 'RAD-2026-0003')
  AND patient_mrn IN ('MRN-10492', 'MRN-10518', 'MRN-10640');
