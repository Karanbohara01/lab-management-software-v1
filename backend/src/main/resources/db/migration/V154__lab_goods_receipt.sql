-- Receive a supplier's bill in one go: several items, one invoice, one posting.
--
-- Lab inventory could previously only be received one item at a time, from that item's own detail
-- screen — there was no way to enter "this delivery note has 6 reagents on it" as a single
-- action, the way pharmacy's GRN screen already works. Each item receipt also posted its own
-- separate line to the supplier ledger, so a six-item delivery against one invoice would have
-- shown up as six unrelated charges instead of the one bill the supplier actually sent.
--
-- No line-items table: the stock_transaction rows this receipt creates — one per item, each
-- carrying batch, quantity and cost — are tagged with reference_type/reference_id pointing back
-- here, and ARE the line items. Duplicating that into a second table would just be a second place
-- for the same numbers to drift out of sync with the stock they describe.
CREATE TABLE lab_goods_receipt (
    id                    BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id       BIGINT NOT NULL,
    grn_number            VARCHAR(40) NOT NULL,
    supplier_id           BIGINT NOT NULL,
    supplier_invoice_no   VARCHAR(120) NOT NULL,
    invoice_date          DATE NOT NULL,
    received_date         DATE NOT NULL,
    vat_rate              DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    subtotal_amount       DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    vat_amount            DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    grand_total           DECIMAL(14,2) NOT NULL DEFAULT 0.00,
    journal_entry_id      BIGINT NULL,
    notes                 VARCHAR(500) NULL,

    created_at            DATETIME(6) NOT NULL,
    updated_at            DATETIME(6) NOT NULL,
    created_by            VARCHAR(100) NULL,
    updated_by            VARCHAR(100) NULL,
    version               BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT fk_lab_goods_receipt_supplier FOREIGN KEY (supplier_id) REFERENCES supplier (id),

    INDEX ix_lab_goods_receipt_supplier (organization_id, supplier_id, received_date),

    -- The same supplier invoice entered twice is almost always a double-submitted form, not a
    -- second delivery — the usual way a bulk receive screen does real damage is a retried click
    -- that quietly doubles the stock and the payable. A second genuine delivery on the same paper
    -- invoice gets its own line, so this can be worked around with a suffix when it's truly needed.
    UNIQUE KEY uk_lab_goods_receipt_invoice (organization_id, supplier_id, supplier_invoice_no)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
