-- Reagent auto-consumption: a once-only ledger, and a record of what could not be issued.
--
-- Stock has been deducted automatically on result verify since V134, but nothing recorded that a
-- given result had already consumed its recipe. ResultStatus allows VERIFIED -> ENTERED, so a
-- result sent back for correction and re-verified deducted the whole recipe a second time, with a
-- second COGS journal behind it. The reference written on the stock movement was the ACCESSION
-- number, which covers every test on the specimen, so it could never identify one result.
--
-- This cannot live on stock_transaction. One logical consumption draws from N batches and so
-- writes N rows, and a consumption that finds no usable stock at all writes none — leaving no
-- evidence that it was ever attempted. The ledger row below is the only thing that can carry both
-- the once-only key and the shortfall.

CREATE TABLE IF NOT EXISTS inventory_test_consumption (
    id                     BIGINT        NOT NULL AUTO_INCREMENT,
    organization_id        BIGINT        NOT NULL,
    test_result_id         BIGINT        NOT NULL,
    lab_test_id            BIGINT        NOT NULL,
    inventory_item_id      BIGINT        NOT NULL,
    -- Kept nullable with ON DELETE SET NULL: removing a recipe must not erase the history of what
    -- it once consumed.
    inventory_test_bom_id  BIGINT        NULL,
    requested_qty          DECIMAL(14,4) NOT NULL,
    issued_qty             DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
    shortfall_qty          DECIMAL(14,4) NOT NULL DEFAULT 0.0000,
    status                 VARCHAR(16)   NOT NULL,
    cost_amount            DECIMAL(14,2) NULL,
    stock_transaction_id   BIGINT        NULL,
    accession_number       VARCHAR(40)   NULL,
    test_code              VARCHAR(40)   NULL,
    department_name        VARCHAR(100)  NULL,
    message                VARCHAR(300)  NULL,
    consumed_at            DATETIME(6)   NOT NULL,
    version                BIGINT        NOT NULL DEFAULT 0,
    created_at             DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
    updated_at             DATETIME(6)   NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6),
    created_by             VARCHAR(100)  NOT NULL DEFAULT 'system',
    updated_by             VARCHAR(100)  NOT NULL DEFAULT 'system',
    PRIMARY KEY (id),
    -- The backstop behind the read-then-write guard in ReagentConsumptionService. That guard now
    -- runs in its own transaction AFTER the verify transaction has committed, where nothing
    -- serialises two invocations: test_result's optimistic lock was released at that commit, and
    -- the result status machine only stops a second EVENT being published, not a second LISTENER
    -- running. An at-least-once retry from the LIS bridge walks straight through it.
    UNIQUE KEY uk_inv_consume_result_item (organization_id, test_result_id, inventory_item_id),
    INDEX ix_inv_consume_status (organization_id, status, consumed_at),
    INDEX ix_inv_consume_item (organization_id, inventory_item_id, consumed_at),
    CONSTRAINT fk_inv_consume_result FOREIGN KEY (test_result_id) REFERENCES test_result (id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_consume_test FOREIGN KEY (lab_test_id) REFERENCES lab_test (id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_consume_item FOREIGN KEY (inventory_item_id) REFERENCES inventory_item (id) ON DELETE CASCADE,
    CONSTRAINT fk_inv_consume_bom FOREIGN KEY (inventory_test_bom_id) REFERENCES inventory_test_bom (id) ON DELETE SET NULL
) ENGINE = InnoDB DEFAULT CHARSET = utf8mb4 COLLATE = utf8mb4_unicode_ci;

-- A typed reference on the movement itself: traceability now ("what did this result consume?"),
-- and the prerequisite for reversing a consumption when an order is cancelled. The existing
-- free-text `reference` column keeps carrying the accession for humans to read.
-- StockTransactionType.RETURN stays deliberately unconstrained for that later work.
ALTER TABLE stock_transaction
    ADD COLUMN reference_type VARCHAR(32) NULL AFTER reference,
    ADD COLUMN reference_id   BIGINT      NULL AFTER reference_type;

CREATE INDEX ix_stock_txn_reference ON stock_transaction (reference_type, reference_id);

-- No backfill. Results verified before today are long past re-verification, so there is nothing
-- a once-only key would protect, and inventing ledger rows for them would misreport history.
