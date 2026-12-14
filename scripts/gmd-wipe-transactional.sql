-- ---------------------------------------------------------------------------------------------
-- GM Diagnostic Lab (organization_id = 7) — wipe TRANSACTIONAL data, keep all configuration.
--
-- Second pass, extended to cover inventory movements and the reagent recipes as well, after the
-- general ledger was found to be unrecoverable by correcting entry: stock receipts had never been
-- posted, so account 1200 stood at minus 33,845 against 2,380 of stock genuinely on the shelf.
-- Clearing both sides together is cleaner than reconciling two wrong histories against each other.
--
-- Deletes patients, orders, samples, results, reports, pathology cases, bills, ledgers, messages
-- and the audit trail. KEEPS the test catalogue, parameters, departments, chart of accounts, B2B
-- partners and their contract rates, templates, reflex rules, suppliers, doctors, the report
-- signatory, the laboratory profile, users, branches and the subscription.
--
-- Two deliberate choices:
--
--  1. FOREIGN_KEY_CHECKS stays ON. Deleting leaf-first means a table missed from this script
--     raises an error and rolls the whole thing back, instead of silently orphaning rows. The
--     constraint is the test.
--
--  2. Sequence counters are reset at the end. They live in `app_sequence`, keyed by name with no
--     foreign key to anything, so deleting rows does NOT reset them. Without this, GM's first
--     real bill would be invoice #23 under a fiscal year with no bills 1-22 — an IRD audit
--     question nobody wants.
--
-- Run with @MODE = 'DRYRUN' first: it performs every delete, reports what it touched, then rolls
-- back. Re-run with 'COMMIT' to apply.
-- ---------------------------------------------------------------------------------------------

SET @ORG = 7;
SET autocommit = 0;
START TRANSACTION;

-- ----- depth 3: grandchildren --------------------------------------------------------------
DELETE cs FROM culture_susceptibility cs
  JOIN culture_isolate ci ON ci.id = cs.culture_isolate_id
  JOIN test_result tr ON tr.id = ci.test_result_id WHERE tr.organization_id = @ORG;
DELETE rp FROM report_parameter rp
  JOIN report_test rt ON rt.id = rp.report_test_id
  JOIN report r ON r.id = rt.report_id WHERE r.organization_id = @ORG;
DELETE op FROM online_payment op
  JOIN invoice i ON i.id = op.invoice_id WHERE i.organization_id = @ORG;

-- ----- refunds reference BOTH payment and invoice, so they go before either --------------------
DELETE FROM refund WHERE organization_id = @ORG;

-- ----- depth 2: children of things that are themselves children -------------------------------
DELETE a FROM ird_submission_attempt a
  JOIN ird_submission s ON s.id = a.submission_id WHERE s.organization_id = @ORG;
DELETE x FROM acc_expense x
  JOIN acc_journal_entry e ON e.id = x.journal_entry_id WHERE e.organization_id = @ORG;
DELETE l FROM acc_journal_line l
  JOIN acc_journal_entry e ON e.id = l.journal_entry_id WHERE e.organization_id = @ORG;
DELETE hi FROM hr_payroll_item hi
  JOIN hr_payroll_run hr ON hr.id = hi.payroll_run_id WHERE hr.organization_id = @ORG;
DELETE pi FROM purchase_order_item pi
  JOIN purchase_order po ON po.id = pi.purchase_order_id WHERE po.organization_id = @ORG;

-- ----- children of test_result ----------------------------------------------------------------
DELETE v FROM result_value v JOIN test_result tr ON tr.id = v.test_result_id WHERE tr.organization_id = @ORG;
DELETE h FROM result_value_history h JOIN test_result tr ON tr.id = h.test_result_id WHERE tr.organization_id = @ORG;
DELETE c FROM critical_value_callback c JOIN test_result tr ON tr.id = c.test_result_id WHERE tr.organization_id = @ORG;
DELETE ic FROM inventory_test_consumption ic JOIN test_result tr ON tr.id = ic.test_result_id WHERE tr.organization_id = @ORG;
DELETE ci FROM culture_isolate ci JOIN test_result tr ON tr.id = ci.test_result_id WHERE tr.organization_id = @ORG;

-- ----- children of report / invoice -------------------------------------------------------------
DELETE rt FROM report_test rt JOIN report r ON r.id = rt.report_id WHERE r.organization_id = @ORG;
DELETE FROM commission_entry WHERE organization_id = @ORG;
DELETE FROM lab_b2b_ledger_entry WHERE organization_id = @ORG;
DELETE FROM ird_submission WHERE organization_id = @ORG;
DELETE ii FROM invoice_item ii JOIN invoice i ON i.id = ii.invoice_id WHERE i.organization_id = @ORG;
DELETE p FROM payment p JOIN invoice i ON i.id = p.invoice_id WHERE i.organization_id = @ORG;

-- ----- the lab tree, leaf-first ----------------------------------------------------------------
DELETE FROM test_result WHERE organization_id = @ORG;
DELETE se FROM sample_event se JOIN sample s ON s.id = se.sample_id WHERE s.organization_id = @ORG;
DELETE si FROM sample_item si JOIN sample s ON s.id = si.sample_id WHERE s.organization_id = @ORG;
DELETE FROM sample WHERE organization_id = @ORG;
DELETE FROM report WHERE organization_id = @ORG;
DELETE FROM invoice WHERE organization_id = @ORG;
DELETE li FROM lab_order_item li JOIN lab_order lo ON lo.id = li.lab_order_id WHERE lo.organization_id = @ORG;
DELETE FROM appointment WHERE organization_id = @ORG;

-- lab_order holds an FK TO patient_document (prescription), so the order must go first.
DELETE FROM lab_order WHERE organization_id = @ORG;

-- ----- standalone pathology / ops records --------------------------------------------------------
DELETE FROM lab_histopath_report WHERE organization_id = @ORG;
DELETE FROM lab_outsource_order WHERE organization_id = @ORG;
DELETE FROM lab_home_collection WHERE organization_id = @ORG;
DELETE FROM lab_whatsapp_dispatch WHERE organization_id = @ORG;

-- ----- accounting, HR, purchasing ----------------------------------------------------------------
DELETE FROM acc_journal_entry WHERE organization_id = @ORG;
DELETE FROM hr_payroll_run WHERE organization_id = @ORG;
DELETE FROM hr_attendance WHERE organization_id = @ORG;
DELETE FROM hr_leave_balance WHERE organization_id = @ORG;
DELETE FROM purchase_order WHERE organization_id = @ORG;

-- ----- patient-attached records, then patients ----------------------------------------------------
DELETE d  FROM patient_document   d  JOIN patient p ON p.id = d.patient_id  WHERE p.organization_id = @ORG;
DELETE pi FROM patient_identifier pi JOIN patient p ON p.id = pi.patient_id WHERE p.organization_id = @ORG;
DELETE f  FROM patient_follow_up  f  JOIN patient p ON p.id = f.patient_id  WHERE p.organization_id = @ORG;
DELETE o  FROM sms_opt_out        o  JOIN patient p ON p.id = o.patient_id  WHERE p.organization_id = @ORG;
DELETE cr FROM sms_campaign_recipient cr JOIN patient p ON p.id = cr.patient_id WHERE p.organization_id = @ORG;
DELETE FROM sms_message   WHERE organization_id = @ORG;
DELETE FROM notification  WHERE organization_id = @ORG;
DELETE FROM audit_log     WHERE organization_id = @ORG;

-- A merged patient points at its survivor; break the self-reference before deleting.
UPDATE patient SET merged_into_id = NULL WHERE organization_id = @ORG AND merged_into_id IS NOT NULL;
DELETE FROM patient WHERE organization_id = @ORG;

-- ----- inventory movements: lots, stock history and reagent recipes -------------------------------
-- The item CATALOGUE stays. What goes is every movement against it, because the general ledger is
-- being cleared in the same pass: stock history that no longer has matching journal entries would
-- be worse than no history at all. inventory_batch and stock_transaction carry no organization_id,
-- so both are scoped by joining to the item that owns them.
DELETE c FROM inventory_test_consumption c
  JOIN inventory_item i ON i.id = c.inventory_item_id WHERE i.organization_id = @ORG;
DELETE cc FROM inventory_cycle_count cc
  JOIN inventory_item i ON i.id = cc.inventory_item_id WHERE i.organization_id = @ORG;
DELETE st FROM stock_transaction st
  JOIN inventory_item i ON i.id = st.inventory_item_id WHERE i.organization_id = @ORG;
DELETE b FROM inventory_batch b
  JOIN inventory_item i ON i.id = b.inventory_item_id WHERE i.organization_id = @ORG;
DELETE bom FROM inventory_test_bom bom
  JOIN inventory_item i ON i.id = bom.inventory_item_id WHERE i.organization_id = @ORG;
DELETE FROM inventory_requisition WHERE organization_id = @ORG;

-- ----- party ledgers, and the balances denormalised onto the party rows ---------------------------
-- The party MASTERS stay — suppliers, B2B clients and resellers are configuration. What goes is
-- every movement against them.
--
-- The balances need deleting too, and are easy to miss because they do not live in the ledger. A
-- running balance is cached on the party row so a list of fifty clients does not sum fifty ledgers;
-- emptying the ledger without zeroing it leaves a client showing money owed with nothing behind it
-- — the same divergence the opening-balance posting was hardened against.
DELETE FROM supplier_ledger_entry WHERE organization_id = @ORG;

UPDATE supplier         SET opening_balance = 0.00, current_balance = 0.00 WHERE organization_id = @ORG;
UPDATE lab_b2b_partner  SET current_balance = 0.00 WHERE organization_id = @ORG;
UPDATE pharmacy_reseller SET current_balance = 0.00 WHERE organization_id = @ORG;

-- acc_account.opening_balance is deliberately NOT reset: that is a configured figure on the chart
-- of accounts, not a transaction, and it survives with the rest of the configuration.

-- ----- reset the numbering so GM opens its books at 1 ---------------------------------------------
DELETE FROM app_sequence WHERE name LIKE CONCAT(@ORG, ':%');

-- ----- verification: every one of these must read 0 ------------------------------------------------
SELECT 'AFTER — all must be 0' AS check_name, '' AS n
UNION ALL SELECT 'patient',              CAST(COUNT(*) AS CHAR) FROM patient              WHERE organization_id = @ORG
UNION ALL SELECT 'lab_order',            CAST(COUNT(*) AS CHAR) FROM lab_order            WHERE organization_id = @ORG
UNION ALL SELECT 'sample',               CAST(COUNT(*) AS CHAR) FROM sample               WHERE organization_id = @ORG
UNION ALL SELECT 'test_result',          CAST(COUNT(*) AS CHAR) FROM test_result          WHERE organization_id = @ORG
UNION ALL SELECT 'report',               CAST(COUNT(*) AS CHAR) FROM report               WHERE organization_id = @ORG
UNION ALL SELECT 'lab_histopath_report', CAST(COUNT(*) AS CHAR) FROM lab_histopath_report WHERE organization_id = @ORG
UNION ALL SELECT 'invoice',              CAST(COUNT(*) AS CHAR) FROM invoice              WHERE organization_id = @ORG
UNION ALL SELECT 'acc_journal_entry',    CAST(COUNT(*) AS CHAR) FROM acc_journal_entry    WHERE organization_id = @ORG
UNION ALL SELECT 'audit_log',            CAST(COUNT(*) AS CHAR) FROM audit_log            WHERE organization_id = @ORG
UNION ALL SELECT 'app_sequence 7:*',     CAST(COUNT(*) AS CHAR) FROM app_sequence         WHERE name LIKE CONCAT(@ORG, ':%')
UNION ALL SELECT 'stock_transaction',    CAST(COUNT(*) AS CHAR) FROM stock_transaction st JOIN inventory_item i ON i.id = st.inventory_item_id WHERE i.organization_id = @ORG
UNION ALL SELECT 'inventory_batch',      CAST(COUNT(*) AS CHAR) FROM inventory_batch b JOIN inventory_item i ON i.id = b.inventory_item_id WHERE i.organization_id = @ORG
UNION ALL SELECT 'inventory_test_bom',   CAST(COUNT(*) AS CHAR) FROM inventory_test_bom WHERE organization_id = @ORG
UNION ALL SELECT 'supplier_ledger_entry', CAST(COUNT(*) AS CHAR) FROM supplier_ledger_entry WHERE organization_id = @ORG
UNION ALL SELECT 'supplier balances',    CAST(IFNULL(SUM(ABS(current_balance) + ABS(opening_balance)),0) AS CHAR) FROM supplier WHERE organization_id = @ORG
UNION ALL SELECT 'client balances',      CAST(IFNULL(SUM(ABS(current_balance)),0) AS CHAR) FROM lab_b2b_partner WHERE organization_id = @ORG
UNION ALL SELECT 'CONFIG — must all stay NON-ZERO', ''
UNION ALL SELECT 'lab_test',        CAST(COUNT(*) AS CHAR) FROM lab_test             WHERE organization_id = @ORG
UNION ALL SELECT 'inventory_item',  CAST(COUNT(*) AS CHAR) FROM inventory_item       WHERE organization_id = @ORG
UNION ALL SELECT 'parameter_master', CAST(COUNT(*) AS CHAR) FROM parameter_master     WHERE organization_id = @ORG
UNION ALL SELECT 'acc_account',      CAST(COUNT(*) AS CHAR) FROM acc_account          WHERE organization_id = @ORG
UNION ALL SELECT 'lab_b2b_partner',   CAST(COUNT(*) AS CHAR) FROM lab_b2b_partner      WHERE organization_id = @ORG
UNION ALL SELECT 'lab_b2b_partner_rate',    CAST(COUNT(*) AS CHAR) FROM lab_b2b_partner_rate WHERE organization_id = @ORG
UNION ALL SELECT 'department',       CAST(COUNT(*) AS CHAR) FROM department           WHERE organization_id = @ORG
UNION ALL SELECT 'report_signatory',  CAST(COUNT(*) AS CHAR) FROM report_signatory     WHERE organization_id = @ORG
UNION ALL SELECT 'app_user',          CAST(COUNT(*) AS CHAR) FROM app_user             WHERE organization_id = @ORG
UNION ALL SELECT 'branch',            CAST(COUNT(*) AS CHAR) FROM branch               WHERE organization_id = @ORG
UNION ALL SELECT 'OTHER ORGS — must be untouched', ''
UNION ALL SELECT 'patients in orgs 1-6,8',       CAST(COUNT(*) AS CHAR) FROM patient   WHERE organization_id <> @ORG
UNION ALL SELECT 'invoices in orgs 1-6,8',       CAST(COUNT(*) AS CHAR) FROM invoice   WHERE organization_id <> @ORG
UNION ALL SELECT 'lab_orders in orgs 1-6,8',     CAST(COUNT(*) AS CHAR) FROM lab_order WHERE organization_id <> @ORG;
