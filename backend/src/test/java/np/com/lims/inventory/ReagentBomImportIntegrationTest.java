package np.com.lims.inventory;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.inventory.dto.InventoryDtos.BomImportResult;
import np.com.lims.inventory.dto.InventoryDtos.ItemCreateRequest;
import np.com.lims.inventory.entity.ItemCategory;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.Organization;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Loading reagent recipes from a spreadsheet.
 *
 * <p>Not {@code @Transactional}, for the reason given in {@code BomConsumptionIntegrationTest}:
 * these drive real services whose audit writes are {@code REQUIRES_NEW}.
 *
 * <p>Assertions read back by this run's own test id rather than listing every recipe. With no HTTP
 * request there is no tenant filter on the session, so a broad finder would also return the rows
 * left behind by the sibling tests above. In production the filter is on and the service's
 * catalogue lookups are scoped to the one organization.
 */
@SpringBootTest
class ReagentBomImportIntegrationTest {

    /** nanoTime alone repeated across tests in one run, colliding on the unique item code. */
    private static final java.util.concurrent.atomic.AtomicInteger SEQ =
            new java.util.concurrent.atomic.AtomicInteger();

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired OrganizationRepository organizations;
    @Autowired DepartmentRepository departments;
    @Autowired LabTestRepository labTests;
    @Autowired InventoryItemService items;
    @Autowired InventoryTestBomRepository boms;
    @Autowired ReagentBomImportService importService;
    @Autowired np.com.lims.settings.LaboratoryProfileService laboratoryProfiles;

    private String testCode;
    private String itemCode;
    private Long testId;

    @BeforeEach
    void setUp() {
        String suffix = Long.toString(System.nanoTime(), 36) + SEQ.incrementAndGet();
        Long orgId = organizations.save(Organization.create("imp-" + System.nanoTime(), "Import Test Lab")).getId();
        TenantContext.set(orgId);
        laboratoryProfiles.ensureProvisioned(orgId, "Import Test Lab");

        Department dept = departments.save(Department.create("HAEM" + suffix, "Haematology"));
        testCode = "IMP" + suffix;
        LabTest test = LabTest.create(testCode, "Imported Test", dept);
        test.updateDetails("Imported Test", dept, null, null, null, null, new BigDecimal("300.00"), null);
        testId = labTests.save(test).getId();

        itemCode = "RIMP" + suffix;
        items.create(new ItemCreateRequest(itemCode, "Reagent", ItemCategory.REAGENT, "mL",
                BigDecimal.ZERO, null, null, null, null, null, null, null, null, null, null, null));
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private BomImportResult upload(String body, boolean dryRun) {
        MockMultipartFile file = new MockMultipartFile("file", "bom.csv", "text/csv",
                body.getBytes(StandardCharsets.UTF_8));
        return importService.importCsv(file, dryRun);
    }

    private String row(String test, String item, String qty) {
        return test + "," + item + "," + qty + "\n";
    }

    private static final String HEADER = "testCode,itemCode,quantityPerTest\n";

    /**
     * The worksheet this screen hands out lists every test with testCode and testName already
     * filled in, so a lab mapping a handful of reagents uploads a file that is mostly unfilled
     * rows. Those are tests they chose not to map, not mistakes — reporting one error per unmapped
     * test produced a preview of 117 errors and 0 of everything else, which told the lab nothing
     * and buried the rows that did need attention.
     */
    @Test
    void anUnfilledWorksheetRowIsSkippedRatherThanReportedAsAnError() {
        String body = HEADER
                + row(testCode, "", "")
                + row("ANOTHER", "", "");

        BomImportResult result = upload(body, true);

        assertThat(result.errors()).isEmpty();
        assertThat(result.created()).isEmpty();
        assertThat(result.rowsRead()).isZero();
        assertThat(result.rowsSkipped()).isEqualTo(2);
    }

    /** The filled rows of a mostly-unfilled worksheet still import. */
    @Test
    void theFilledRowsOfAWorksheetStillImport() {
        String body = HEADER
                + row("SKIPME", "", "")
                + row(testCode, itemCode, "0.0150")
                + row("SKIPTOO", "", "");

        BomImportResult result = upload(body, false);

        assertThat(result.created()).hasSize(1);
        assertThat(result.errors()).isEmpty();
        assertThat(result.rowsSkipped()).isEqualTo(2);
    }

    /**
     * The skip must not swallow a genuine mistake. A row naming a quantity but no reagent is
     * half-filled — the lab meant to map something and did not finish.
     */
    @Test
    void aRowWithAQuantityButNoReagentIsStillAnError() {
        BomImportResult result = upload(HEADER + row(testCode, "", "0.0150"), true);

        assertThat(result.rowsSkipped()).isZero();
        assertThat(result.errors()).singleElement()
                .satisfies(e -> assertThat(e.message()).contains("itemCode"));
    }

    /**
     * A worksheet generated from the lab's own methods pre-fills the likely reagent as a
     * suggestion, so a row carrying a test and a reagent but no quantity is a suggestion the lab
     * declined. Erroring on those put 147 errors in front of a lab whose file was exactly as
     * intended.
     */
    @Test
    void aSuggestedReagentWithNoQuantityIsSkippedNotReported() {
        BomImportResult result = upload(HEADER + row(testCode, itemCode, ""), true);

        assertThat(result.errors()).isEmpty();
        assertThat(result.created()).isEmpty();
        assertThat(result.rowsSkipped()).isEqualTo(1);
    }

    @Test
    void importsAValidRecipe() {
        BomImportResult result = upload(HEADER + row(testCode, itemCode, "0.0150"), false);

        assertThat(result.created()).hasSize(1);
        assertThat(result.errors()).isEmpty();
        assertThat(boms.findByLabTestId(testId))
                .singleElement()
                .satisfies(b -> assertThat(b.getQuantityPerTest()).isEqualByComparingTo("0.0150"));
    }

    /** The preview must not touch anything — it is the only guard before an upsert overwrites. */
    @Test
    void aDryRunReportsWhatWouldHappenAndSavesNothing() {
        BomImportResult result = upload(HEADER + row(testCode, itemCode, "0.0150"), true);

        assertThat(result.dryRun()).isTrue();
        assertThat(result.created()).hasSize(1);
        assertThat(boms.findByLabTestId(testId)).isEmpty();
    }

    @Test
    void reportsAnUnknownTestOrItemPerRowAndKeepsGoing() {
        BomImportResult result = upload(HEADER
                + row("NOSUCHTEST", itemCode, "1")
                + row(testCode, "NOSUCHITEM", "1")
                + row(testCode, itemCode, "2"), false);

        assertThat(result.created()).hasSize(1);
        assertThat(result.errors()).hasSize(2);
        assertThat(result.errors().get(0).message()).contains("No test with code");
        assertThat(result.errors().get(1).message()).contains("No inventory item with code");
    }

    @Test
    void rejectsAQuantityThatIsNotAPositiveNumber() {
        BomImportResult result = upload(HEADER
                + row(testCode, itemCode, "abc")
                + row(testCode + "X", itemCode, "0"), false);

        assertThat(result.created()).isEmpty();
        assertThat(result.errors()).hasSize(2);
        assertThat(result.errors().get(0).message()).contains("not a valid number");
    }

    /**
     * DECIMAL(14,4) would round a fifth decimal away in silence. A recipe quietly changed is worse
     * than a recipe rejected, so it is rejected.
     */
    @Test
    void rejectsMorePrecisionThanTheColumnCanHold() {
        BomImportResult result = upload(HEADER + row(testCode, itemCode, "0.00001"), false);

        assertThat(result.errors()).hasSize(1);
        assertThat(result.errors().get(0).message()).contains("4 decimal places");
    }

    /** Two rows for the same pairing would both "succeed" and the last would silently win. */
    @Test
    void reportsADuplicatePairingAndNamesTheEarlierRow() {
        BomImportResult result = upload(HEADER
                + row(testCode, itemCode, "1")
                + row(testCode, itemCode, "9"), false);

        assertThat(result.created()).hasSize(1);
        assertThat(result.errors()).hasSize(1);
        assertThat(result.errors().get(0).message()).contains("already appears at row");
    }

    @Test
    void secondUploadOfTheSameFileChangesNothing() {
        upload(HEADER + row(testCode, itemCode, "0.0150"), false);
        BomImportResult again = upload(HEADER + row(testCode, itemCode, "0.0150"), false);

        assertThat(again.created()).isEmpty();
        assertThat(again.updated()).isEmpty();
        assertThat(again.unchanged()).hasSize(1);
    }

    @Test
    void changingAQuantityCountsAsAnUpdate() {
        upload(HEADER + row(testCode, itemCode, "0.0150"), false);
        BomImportResult changed = upload(HEADER + row(testCode, itemCode, "0.0200"), false);

        assertThat(changed.updated()).hasSize(1);
        assertThat(boms.findByLabTestId(testId).get(0).getQuantityPerTest())
                .isEqualByComparingTo("0.0200");
    }

    /** A worksheet comes back with a row per test; the ones the lab left blank are not errors. */
    @Test
    void ignoresBlankWorksheetRows() {
        BomImportResult result = upload(HEADER + ",,\n" + row(testCode, itemCode, "1"), false);

        assertThat(result.rowsRead()).isEqualTo(1);
        assertThat(result.errors()).isEmpty();
        assertThat(result.created()).hasSize(1);
    }

    /** Proves the CsvReader reuse: semicolons and a UTF-8 BOM are handled without extra code. */
    @Test
    void readsASemicolonFileWithAByteOrderMark() {
        String body = "﻿testCode;itemCode;quantityPerTest\n" + testCode + ";" + itemCode + ";1.5\n";
        BomImportResult result = upload(body, false);

        assertThat(result.errors()).isEmpty();
        assertThat(result.created()).hasSize(1);
    }
}
