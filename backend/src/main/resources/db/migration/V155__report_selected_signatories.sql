ALTER TABLE lab_report
    ADD COLUMN selected_signatory_ids VARCHAR(255) NULL AFTER signer_credentials;
