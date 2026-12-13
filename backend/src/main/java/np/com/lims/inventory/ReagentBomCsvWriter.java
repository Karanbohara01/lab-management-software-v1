package np.com.lims.inventory;

import np.com.lims.catalog.entity.LabTest;
import np.com.lims.inventory.entity.InventoryTestBom;

import java.util.List;

/**
 * Writes reagent recipes as CSV — the blank template, the current recipes, and the worksheet.
 *
 * <p>The worksheet is the one that matters for a lab starting from nothing: one row per analyte
 * test with the quantity left blank, so the lab manager fills it in in Excel and uploads it back.
 * Mapping a 124-test catalogue through a one-at-a-time modal is not a thing anyone will finish.
 *
 * <p>{@link #HEADER} is the single source of truth shared with {@link ReagentBomImportService}, so
 * a file exported from here always reads back in.
 */
public final class ReagentBomCsvWriter {

    private static final String BOM = "﻿";

    static final List<String> HEADER = List.of(
            "testCode", "testName", "itemCode", "itemName", "unit", "quantityPerTest",
            "autoDeductOnVerify", "notes"
    );

    private ReagentBomCsvWriter() {
    }

    public static String export(List<InventoryTestBom> boms) {
        StringBuilder out = new StringBuilder(BOM);
        appendRow(out, HEADER);
        for (InventoryTestBom b : boms) {
            appendRow(out, List.of(
                    blank(b.getLabTest() == null ? null : b.getLabTest().getCode()),
                    blank(b.getLabTest() == null ? null : b.getLabTest().getName()),
                    blank(b.getItem() == null ? null : b.getItem().getCode()),
                    blank(b.getItem() == null ? null : b.getItem().getName()),
                    blank(b.getItem() == null ? null : b.getItem().getUnit()),
                    b.getQuantityPerTest() == null ? "" : b.getQuantityPerTest().toPlainString(),
                    String.valueOf(b.isAutoDeductOnVerify()),
                    blank(b.getNotes())
            ));
        }
        return out.toString();
    }

    /**
     * One row per test that has no recipe yet, quantity blank, ready to be filled in and uploaded.
     * Existing recipes come first so the file doubles as a record of what is already mapped.
     */
    public static String worksheet(List<InventoryTestBom> existing, List<LabTest> unmappedTests) {
        StringBuilder out = new StringBuilder(export(existing));
        for (LabTest t : unmappedTests) {
            appendRow(out, List.of(
                    blank(t.getCode()), blank(t.getName()), "", "", "", "", "true", ""
            ));
        }
        return out.toString();
    }

    public static String template() {
        StringBuilder out = new StringBuilder(BOM);
        appendRow(out, HEADER);
        appendRow(out, List.of("CBC", "Complete Blood Count", "REA-001", "Diluent", "mL",
                "0.0150", "true", "per run on the haematology analyser"));
        return out.toString();
    }

    private static String blank(String value) {
        return value == null ? "" : value;
    }

    private static void appendRow(StringBuilder out, List<String> cells) {
        for (int i = 0; i < cells.size(); i++) {
            if (i > 0) {
                out.append(',');
            }
            out.append(escape(cells.get(i)));
        }
        out.append("\r\n");
    }

    /**
     * Quotes a cell where CSV requires it, and defuses a leading {@code =}, {@code +}, {@code -} or
     * {@code @} so Excel reads it as text rather than a formula. Same rule as
     * {@code TestCatalogCsvWriter}, for the same reason.
     */
    private static String escape(String value) {
        if (value == null || value.isEmpty()) {
            return "";
        }
        String safe = value;
        char first = safe.charAt(0);
        if (first == '=' || first == '+' || first == '-' || first == '@' || first == '\t' || first == '\r') {
            safe = "'" + safe;
        }
        if (safe.indexOf('"') >= 0 || safe.indexOf(',') >= 0 || safe.indexOf('\n') >= 0 || safe.indexOf('\r') >= 0) {
            return '"' + safe.replace("\"", "\"\"") + '"';
        }
        return safe;
    }
}
