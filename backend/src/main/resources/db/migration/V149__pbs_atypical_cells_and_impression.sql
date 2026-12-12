-- Give clinics that already imported Peripheral Blood Smear the two sections it was missing.
--
-- V148 converted PBS to the narrative layout and added Atypical Cells and Impression to the
-- MASTER catalogue, but import is copy-once: a clinic's lab_test is independently owned, so an
-- existing copy kept only the four sections V54 shipped. Those two are the ones a haematologist
-- most needs — "atypical cells: not seen" is a positive clinical statement rather than an
-- omission, and the impression is the line the referring doctor reads first.
--
-- Deliberately narrow: this only ADDS. Existing section names are left exactly as the lab has
-- them ("RBC Morphology" rather than the master's shorter "RBC"), because a lab may have
-- customised them and a migration should not rewrite wording someone chose.

SET @now = NOW();

-- ---------------------------------------------------------------------------------------------
-- 1. Make room at position 4.
--
-- Clinical reading order puts atypical cells with the cell lines, before haemoparasites, and the
-- impression last. Bumping first keeps two parameters from sharing a display_order mid-migration.
-- ---------------------------------------------------------------------------------------------
UPDATE test_parameter tp
  JOIN lab_test lt ON lt.id = tp.lab_test_id
   SET tp.display_order = 5, tp.updated_at = @now
 WHERE UPPER(lt.code) = 'PBS'
   AND lt.report_layout = 'NARRATIVE'
   AND tp.code = 'HAEMOPARASITE'
   AND tp.display_order = 4;

-- ---------------------------------------------------------------------------------------------
-- 2. Add the two sections.
--
-- Guarded on report_layout so a lab that deliberately moved PBS back to the table layout is not
-- given narrative sections, and on both code and name so re-running, or a lab that already added
-- its own "Impression" by hand, cannot produce a duplicate.
-- ---------------------------------------------------------------------------------------------
INSERT INTO test_parameter (lab_test_id, code, name, data_type, display_order, created_at, updated_at)
SELECT lt.id, 'ATYPICAL-CELLS', 'Atypical Cells', 'LONG_TEXT', 4, @now, @now
  FROM lab_test lt
  LEFT JOIN test_parameter ex
         ON ex.lab_test_id = lt.id
        AND (ex.code = 'ATYPICAL-CELLS' OR LOWER(ex.name) = 'atypical cells')
 WHERE UPPER(lt.code) = 'PBS'
   AND lt.report_layout = 'NARRATIVE'
   AND ex.id IS NULL;

INSERT INTO test_parameter (lab_test_id, code, name, data_type, display_order, created_at, updated_at)
SELECT lt.id, 'IMPRESSION', 'Impression', 'LONG_TEXT', 6, @now, @now
  FROM lab_test lt
  LEFT JOIN test_parameter ex
         ON ex.lab_test_id = lt.id
        AND (ex.code = 'IMPRESSION' OR LOWER(ex.name) = 'impression')
 WHERE UPPER(lt.code) = 'PBS'
   AND lt.report_layout = 'NARRATIVE'
   AND ex.id IS NULL;
