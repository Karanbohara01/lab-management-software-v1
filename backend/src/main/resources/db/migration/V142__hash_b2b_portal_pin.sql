-- B2B partner portal PIN was stored in plaintext (VARCHAR(20)) and compared byte-for-byte.
-- PathologyOpsService now BCrypt-hashes it (same PasswordEncoder bean used for user passwords),
-- so the column needs to be wide enough for a bcrypt hash (60 chars).
--
-- Any PIN set before this migration was stored in plaintext under the old scheme and will never
-- match a bcrypt comparison — clear it rather than leave a value that silently stops working;
-- the partner (or the clinic admin on their behalf) sets a new one, which is hashed going forward.
ALTER TABLE lab_b2b_partner MODIFY COLUMN portal_pin VARCHAR(100) NULL;
UPDATE lab_b2b_partner SET portal_pin = NULL WHERE portal_pin IS NOT NULL;
