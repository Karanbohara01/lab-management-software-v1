-- Supports a genuine Westgard R-4s check (two different QC levels run TOGETHER exceeding a
-- combined 4 SD range) instead of the previous approximation, which only ever compared a run
-- against its own level's history and could not detect across-level imprecision at all.
ALTER TABLE qc_run ADD COLUMN run_group_id VARCHAR(40) NULL AFTER run_at;
CREATE INDEX idx_qc_run_group ON qc_run (lab_test_id, test_parameter_id, run_group_id);
