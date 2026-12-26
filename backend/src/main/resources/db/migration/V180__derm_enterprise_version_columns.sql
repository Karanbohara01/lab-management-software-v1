-- V180: Add JPA optimistic-locking version column required by BaseEntity on Dermatology enterprise tables

ALTER TABLE derm_hair_transplant
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0 AFTER id;

ALTER TABLE derm_provider_payout
    ADD COLUMN version BIGINT NOT NULL DEFAULT 0 AFTER id;
