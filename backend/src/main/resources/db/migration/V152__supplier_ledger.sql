-- A running account per supplier, and the balance each one was already owed at go-live.
--
-- A payable was being raised, but only against the one org-wide control account 2010, so the books
-- knew the lab owed 400,000 and could not say to whom. "What do I owe Sahil Surgical Suppliers?"
-- had no answer. This is the standard shape for that: a subsidiary ledger per party, with the
-- general ledger left exactly as it is. The control account and the sum of this table should agree,
-- which is itself the reconciliation.
--
-- Modelled on lab_b2b_ledger_entry, which does the same job for receivables, so the two sides of
-- the business read the same way.
--
-- Lab suppliers and pharmacy wholesalers are two unrelated masters in this schema. Rather than
-- force a merge here, a row carries one or the other and a check constraint keeps it to exactly
-- one. Unifying them later stays possible; doing it now would mean migrating pharmacy data that
-- has nothing to do with this request.

ALTER TABLE supplier
    ADD COLUMN opening_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER pan_number,
    ADD COLUMN current_balance DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER opening_balance,
    ADD COLUMN credit_days INT NULL AFTER current_balance;

CREATE TABLE supplier_ledger_entry (
    id                      BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id         BIGINT NOT NULL,
    supplier_id             BIGINT NULL,
    pharmacy_wholesaler_id  BIGINT NULL,

    -- OPENING | BILL | PAYMENT | DEBIT_NOTE | ADJUSTMENT
    entry_type              VARCHAR(20) NOT NULL,
    entry_date              DATE NOT NULL,

    -- Positive increases what is owed, negative reduces it; running_balance is what was owed
    -- after this row, so a statement needs no recomputation to print.
    amount                  DECIMAL(14,2) NOT NULL,
    running_balance         DECIMAL(14,2) NOT NULL,

    reference_type          VARCHAR(40) NULL,
    reference_id            BIGINT NULL,
    reference_no            VARCHAR(120) NULL,
    description             VARCHAR(500) NULL,
    journal_entry_id        BIGINT NULL,

    posted_by               VARCHAR(100) NULL,
    created_at              DATETIME(6) NOT NULL,
    updated_at              DATETIME(6) NOT NULL,
    created_by              VARCHAR(100) NULL,
    updated_by              VARCHAR(100) NULL,
    version                 BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT fk_supplier_ledger_supplier FOREIGN KEY (supplier_id)
        REFERENCES supplier (id),
    CONSTRAINT fk_supplier_ledger_wholesaler FOREIGN KEY (pharmacy_wholesaler_id)
        REFERENCES pharmacy_wholesaler (id),

    -- Exactly one party per row. Without this a row could name both and be counted twice, or
    -- name neither and belong to nobody.
    CONSTRAINT ck_supplier_ledger_one_party CHECK (
        (supplier_id IS NOT NULL AND pharmacy_wholesaler_id IS NULL)
     OR (supplier_id IS NULL AND pharmacy_wholesaler_id IS NOT NULL)
    ),

    INDEX ix_supplier_ledger_supplier (organization_id, supplier_id, entry_date),
    INDEX ix_supplier_ledger_wholesaler (organization_id, pharmacy_wholesaler_id, entry_date),

    -- One ledger row per source document, so a retried stock receipt cannot bill the supplier
    -- twice. Rows with no source document (a manual adjustment) are unconstrained, which MySQL
    -- permits many of because NULLs do not collide in a unique index.
    UNIQUE KEY uk_supplier_ledger_source (organization_id, reference_type, reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
