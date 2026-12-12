-- Narrative report layout: descriptive tests that read as prose, not as an analyte table.
--
-- A peripheral blood smear, a bone-marrow report, a semen analysis comment — these are written as
-- a paragraph under a section heading, with no result/unit/reference/status columns at all. Until
-- now every test rendered as the five-column clinical table, so a smear description was squeezed
-- into a 15%-wide centred monospace cell with its newlines collapsed, and — because a TEXT value
-- that differs from its reference normal_text is flagged ABNORMAL — every real finding printed
-- with an abnormal marker and was repeated in the "out-of-range findings" banner.
--
-- Three parts: widen the value columns so a paragraph fits, teach the master catalogue to carry a
-- layout, and convert the Peripheral Blood Smear test that V54 seeded.

SET @now = NOW();

-- ---------------------------------------------------------------------------------------------
-- 1. Value columns wide enough for a paragraph.
--
-- NOTE: spring.jpa.hibernate.ddl-auto is `validate`, so these ALTERs are paired with
-- columnDefinition = "TEXT" on ResultValue, ReportParameter and ResultValueHistory. Shipping
-- either half alone stops the application booting. None of these columns is indexed.
-- ---------------------------------------------------------------------------------------------
ALTER TABLE result_value     MODIFY value_text    TEXT NULL;
ALTER TABLE report_parameter MODIFY value_display TEXT NULL;

-- The audit trail copies the value verbatim, so it needs the same width. Without this the FIRST
-- correction of a long narrative section fails with "Data too long for column 'new_value'".
-- `reason` stays VARCHAR(500): it is operator-typed and capped at 500 by the DTO.
ALTER TABLE result_value_history MODIFY old_value TEXT NULL;
ALTER TABLE result_value_history MODIFY new_value TEXT NULL;

-- ---------------------------------------------------------------------------------------------
-- 2. The master catalogue can now express a layout.
--
-- lab_test has had report_layout since V128; master_lab_test never did, so MasterCatalogService
-- hardcoded 'STANDARD' on import and a narrative master test arrived in every clinic as a table.
-- ---------------------------------------------------------------------------------------------
ALTER TABLE master_lab_test
    ADD COLUMN report_layout VARCHAR(24) NOT NULL DEFAULT 'STANDARD' AFTER clinical_interpretation;

-- ---------------------------------------------------------------------------------------------
-- 3. Convert Peripheral Blood Smear (seeded by V54) to the narrative layout.
--
-- V54 gave it four single-line TEXT parameters. The client-facing format has six sections, and
-- the two it was missing — Atypical Cells and Impression — are the ones a haematologist most
-- needs: "atypical cells: not seen" is a positive clinical statement, and the impression is the
-- conclusion the referring doctor reads first.
-- ---------------------------------------------------------------------------------------------
-- MIN(id) rather than a bare SELECT ... INTO: an aggregate always yields exactly one row, so a
-- deployment whose master catalogue predates V54 sets @pbs to NULL and every statement below
-- simply matches nothing, instead of raising "no data" on the way past.
SELECT MIN(id) INTO @pbs FROM master_lab_test WHERE UPPER(code) = 'PBS';

UPDATE master_lab_test SET report_layout = 'NARRATIVE', updated_at = @now WHERE id = @pbs;

UPDATE master_test_parameter SET data_type = 'LONG_TEXT', updated_at = @now
 WHERE master_lab_test_id = @pbs;

-- Reference ranges on prose are meaningless and are what made every finding read as abnormal.
-- The resolver now short-circuits LONG_TEXT, but leaving the rows would resurface the bug if a
-- lab ever switched the test back to a table layout.
DELETE r FROM master_reference_range r
  JOIN master_test_parameter p ON p.id = r.master_test_parameter_id
 WHERE p.master_lab_test_id = @pbs;

-- Rename to the section headings the report prints, and add the two missing sections.
UPDATE master_test_parameter SET name = 'RBC',            updated_at = @now WHERE master_lab_test_id = @pbs AND code = 'RBC-MORPH';
UPDATE master_test_parameter SET name = 'WBC',            updated_at = @now WHERE master_lab_test_id = @pbs AND code = 'WBC-MORPH';
UPDATE master_test_parameter SET name = 'Platelet',       updated_at = @now WHERE master_lab_test_id = @pbs AND code = 'PLT-MORPH';
UPDATE master_test_parameter SET name = 'Hemoparasites',  display_order = 5, updated_at = @now WHERE master_lab_test_id = @pbs AND code = 'HAEMOPARASITE';

INSERT INTO master_test_parameter (master_lab_test_id, code, name, data_type, display_order, group_heading, created_at, updated_at)
SELECT @pbs, 'ATYPICAL-CELLS', 'Atypical Cells', 'LONG_TEXT', 4, NULL, @now, @now
 WHERE NOT EXISTS (SELECT 1 FROM master_test_parameter WHERE master_lab_test_id = @pbs AND code = 'ATYPICAL-CELLS');

INSERT INTO master_test_parameter (master_lab_test_id, code, name, data_type, display_order, group_heading, created_at, updated_at)
SELECT @pbs, 'IMPRESSION', 'Impression', 'LONG_TEXT', 6, NULL, @now, @now
 WHERE NOT EXISTS (SELECT 1 FROM master_test_parameter WHERE master_lab_test_id = @pbs AND code = 'IMPRESSION');

-- ---------------------------------------------------------------------------------------------
-- 4. Back-fill clinics that already imported PBS.
--
-- Import is copy-once (MasterCatalogService skips a code the clinic already has), so reseeding
-- the master alone would leave existing labs on the broken table layout. Same approach as V137.
-- Guarded on report_layout = 'STANDARD' so a lab that deliberately chose another layout keeps it.
-- lab_test is tenant-scoped (V39), so this intentionally covers every organization.
-- ---------------------------------------------------------------------------------------------
UPDATE lab_test SET report_layout = 'NARRATIVE', updated_at = @now
 WHERE UPPER(code) = 'PBS' AND report_layout = 'STANDARD';

UPDATE test_parameter tp
  JOIN lab_test lt ON lt.id = tp.lab_test_id
   SET tp.data_type = 'LONG_TEXT', tp.updated_at = @now
 WHERE UPPER(lt.code) = 'PBS' AND tp.data_type = 'TEXT';

DELETE rr FROM reference_range rr
  JOIN test_parameter tp ON tp.id = rr.test_parameter_id
  JOIN lab_test lt ON lt.id = tp.lab_test_id
 WHERE UPPER(lt.code) = 'PBS' AND tp.data_type = 'LONG_TEXT';
