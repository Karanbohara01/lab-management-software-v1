-- =====================================================================
-- V114: Dermatology FEFO Consumables Deduction & Aesthetic Injection Map
-- =====================================================================

ALTER TABLE derm_procedure_catalog
    ADD COLUMN consumable_item_id BIGINT NULL AFTER contraindications,
    ADD COLUMN consumable_qty DECIMAL(10, 2) NULL AFTER consumable_item_id;

ALTER TABLE derm_procedure_session
    ADD COLUMN consumable_item_id BIGINT NULL AFTER adverse_reaction,
    ADD COLUMN consumable_qty DECIMAL(10, 2) NULL AFTER consumable_item_id,
    ADD COLUMN consumable_deducted BOOLEAN NOT NULL DEFAULT FALSE AFTER consumable_qty,
    ADD COLUMN injection_map_json LONGTEXT NULL AFTER consumable_deducted;
