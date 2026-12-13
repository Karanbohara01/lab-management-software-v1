package np.com.lims.inventory;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.TestType;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.inventory.dto.InventoryDtos.BomImportResult;
import np.com.lims.inventory.dto.InventoryDtos.BomImportRowError;
import np.com.lims.inventory.entity.InventoryItem;
import np.com.lims.inventory.entity.InventoryTestBom;
import np.com.lims.patientimport.read.CsvReader;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Loads reagent recipes from a spreadsheet.
 *
 * <p>Synchronous and row-tolerant, following {@code TestCatalogImportService}: a bad row becomes a
 * reported error and the rest of the file still lands. A 124-test catalogue at a few reagents each
 * is a few hundred rows — nowhere near the staged-rows-and-worker machinery the patient import
 * needs.
 *
 * <p>Defaults to a dry run. The commit path upserts on {@code (test, item)}, so re-uploading a
 * slightly wrong file would silently overwrite every recipe with no undo; the caller is expected
 * to preview first and only then apply.
 */
@Service
public class ReagentBomImportService {

    private static final String MODULE = "INVENTORY";

    private final LabTestRepository labTestRepository;
    private final InventoryItemRepository itemRepository;
    private final InventoryTestBomRepository bomRepository;
    private final AuditService auditService;

    public ReagentBomImportService(LabTestRepository labTestRepository,
                                   InventoryItemRepository itemRepository,
                                   InventoryTestBomRepository bomRepository,
                                   AuditService auditService) {
        this.labTestRepository = labTestRepository;
        this.itemRepository = itemRepository;
        this.bomRepository = bomRepository;
        this.auditService = auditService;
    }

    @Transactional
    public BomImportResult importCsv(MultipartFile file, boolean dryRun) {
        List<String> created = new ArrayList<>();
        List<String> updated = new ArrayList<>();
        List<String> unchanged = new ArrayList<>();
        List<BomImportRowError> errors = new ArrayList<>();
        int rowsRead = 0;
        int rowsSkipped = 0;

        // Two queries rather than two per row. Safe because both sets are small (a lab catalogue,
        // not a patient list) and the tenant filter is on — this runs inside a request.
        Map<String, LabTest> testsByCode = new HashMap<>();
        for (LabTest t : labTestRepository.findAll()) {
            testsByCode.putIfAbsent(upper(t.getCode()), t);
        }
        Map<String, InventoryItem> itemsByCode = new HashMap<>();
        for (InventoryItem i : itemRepository.findAll()) {
            itemsByCode.putIfAbsent(upper(i.getCode()), i);
        }
        // Catches the worst outcome of a hand-edited file: two rows for the same pairing with
        // different quantities, where both "succeed" and the last one silently wins.
        Map<String, Integer> seen = new HashMap<>();

        try (CsvReader reader = new CsvReader(file.getInputStream())) {
            List<String> header = reader.next();
            if (header == null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "The file is empty");
            }
            Map<String, Integer> col = indexOf(header);
            for (String required : List.of("testcode", "itemcode", "quantitypertest")) {
                if (!col.containsKey(required)) {
                    throw new ApiException(ErrorCode.VALIDATION_FAILED,
                            "The file is missing a \"" + required + "\" column");
                }
            }

            List<String> row;
            while ((row = reader.next()) != null) {
                int rowNumber = reader.rowNumber();
                String testCode = cell(row, col, "testCode");
                String itemCode = cell(row, col, "itemCode");
                // The quantity is what makes a row real: without one there is no recipe to
                // create, whatever else the row carries. The worksheet this screen hands out
                // pre-fills testCode and testName for every test, and a worksheet built from a
                // lab's own methods pre-fills the likely reagent too — so a row with a test and a
                // reagent but no quantity is a suggestion the lab declined, not a mistake they
                // made. Treating those as errors buried the real ones under one row per test.
                //
                // A quantity with no reagent IS still an error (below): that is someone who meant
                // to map something and did not finish. And every skipped row is counted, so a
                // forgotten quantity shows up as a lower created-count rather than silence.
                boolean hasQuantity = StringUtils.hasText(cell(row, col, "quantityPerTest"));
                if (!hasQuantity) {
                    if (StringUtils.hasText(testCode) || StringUtils.hasText(itemCode)) {
                        rowsSkipped++;
                    }
                    continue;
                }
                rowsRead++;
                try {
                    processRow(col, row, rowNumber, testsByCode, itemsByCode, seen,
                            dryRun, created, updated, unchanged);
                } catch (ApiException e) {
                    errors.add(new BomImportRowError(rowNumber, testCode, itemCode, e.getMessage()));
                }
            }
        } catch (IOException e) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Could not read the file: " + e.getMessage());
        }

        if (!dryRun) {
            auditService.record(MODULE, "BOM_IMPORT", "InventoryTestBom", null,
                    "Imported reagent recipes: " + created.size() + " created, " + updated.size()
                            + " updated, " + errors.size() + " skipped", null, null);
        }
        return new BomImportResult(dryRun, rowsRead, rowsSkipped, created, updated, unchanged, errors);
    }

    private void processRow(Map<String, Integer> col, List<String> row, int rowNumber,
                            Map<String, LabTest> testsByCode, Map<String, InventoryItem> itemsByCode,
                            Map<String, Integer> seen, boolean dryRun,
                            List<String> created, List<String> updated, List<String> unchanged) {
        String testCode = upper(requireText(row, col, "testCode"));
        String itemCode = upper(requireText(row, col, "itemCode"));

        Integer earlier = seen.putIfAbsent(testCode + "|" + itemCode, rowNumber);
        if (earlier != null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "Duplicate row — " + testCode + " / " + itemCode + " already appears at row " + earlier);
        }

        LabTest test = testsByCode.get(testCode);
        if (test == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "No test with code " + testCode + " in this lab's catalogue");
        }
        if (test.getType() == TestType.PROFILE && !test.effectiveTests().isEmpty()
                && !test.effectiveTests().get(0).getId().equals(test.getId())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, testCode
                    + " is a profile — map the reagents to its member tests instead, as a profile"
                    + " has no result of its own and would never deduct");
        }
        InventoryItem item = itemsByCode.get(itemCode);
        if (item == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "No inventory item with code " + itemCode);
        }

        BigDecimal quantity = parseDecimal(requireText(row, col, "quantityPerTest"), "quantityPerTest");
        if (quantity.signum() <= 0) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "quantityPerTest must be greater than zero");
        }
        if (quantity.scale() > 4) {
            // DECIMAL(14,4) would round it silently, and a recipe quietly changed is worse than a
            // recipe rejected.
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "quantityPerTest supports at most 4 decimal places");
        }
        boolean autoDeduct = parseBool(cell(row, col, "autoDeductOnVerify"));
        String notes = cell(row, col, "notes");

        String label = testCode + " / " + itemCode;
        InventoryTestBom existing = bomRepository.findByLabTestIdAndItemId(test.getId(), item.getId()).orElse(null);
        if (existing == null) {
            created.add(label);
        } else if (existing.getQuantityPerTest().compareTo(quantity) == 0
                && existing.isAutoDeductOnVerify() == autoDeduct) {
            unchanged.add(label);
            return;
        } else {
            updated.add(label);
        }
        if (dryRun) {
            // Genuinely read-only: nothing is built or saved, rather than written and rolled back.
            return;
        }

        InventoryTestBom bom = existing;
        if (bom == null) {
            bom = new InventoryTestBom();
            bom.setLabTest(test);
            bom.setItem(item);
        }
        bom.setQuantityPerTest(quantity);
        bom.setAutoDeductOnVerify(autoDeduct);
        bom.setNotes(StringUtils.hasText(notes) ? notes.trim() : null);
        bomRepository.save(bom);
    }

    private static String upper(String value) {
        return value == null ? null : value.trim().toUpperCase();
    }

    private static Map<String, Integer> indexOf(List<String> header) {
        Map<String, Integer> map = new HashMap<>();
        for (int i = 0; i < header.size(); i++) {
            String key = header.get(i) == null ? "" : header.get(i).trim().toLowerCase();
            if (!key.isEmpty()) {
                map.putIfAbsent(key, i);
            }
        }
        return map;
    }

    private static String cell(List<String> row, Map<String, Integer> col, String name) {
        Integer idx = col.get(name.toLowerCase());
        if (idx == null || idx >= row.size()) {
            return null;
        }
        String v = row.get(idx);
        return v == null ? null : v.trim();
    }

    private static String requireText(List<String> row, Map<String, Integer> col, String name) {
        String v = cell(row, col, name);
        if (!StringUtils.hasText(v)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "\"" + name + "\" is required");
        }
        return v;
    }

    private static BigDecimal parseDecimal(String raw, String columnName) {
        try {
            return new BigDecimal(raw.trim());
        } catch (NumberFormatException e) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "\"" + raw + "\" is not a valid number for " + columnName);
        }
    }

    /** Blank means yes: a recipe is there to be deducted unless the lab says otherwise. */
    private static boolean parseBool(String raw) {
        if (!StringUtils.hasText(raw)) {
            return true;
        }
        String v = raw.trim().toLowerCase();
        return v.equals("true") || v.equals("yes") || v.equals("y") || v.equals("1");
    }
}
