package np.com.lims.inventory;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.inventory.dto.InventoryDtos.ItemCreateRequest;
import np.com.lims.inventory.dto.InventoryDtos.ReceiveStockRequest;
import np.com.lims.inventory.dto.InventoryDtos.TestBomUpsertRequest;
import np.com.lims.inventory.entity.ItemCategory;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.dto.OrderDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.Organization;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.dto.ResultDtos;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.SampleService;
import np.com.lims.sample.dto.SampleDtos;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Automatic reagent consumption when a lab result is verified.
 *
 * <p>Not {@code @Transactional}: these drive real service calls, and {@code AuditService.record} is
 * {@code REQUIRES_NEW}, so an audit write on a second connection blocks on setup rows an outer test
 * transaction would still hold uncommitted. Each run builds its own throwaway organization and
 * leaves its rows in the disposable test schema — the same approach as
 * {@code IpdFolioCreditIntegrationTest}.
 */
@SpringBootTest
class BomConsumptionIntegrationTest {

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
    @Autowired PatientRepository patients;
    @Autowired LabOrderService orders;
    @Autowired SampleService samples;
    @Autowired SampleRepository sampleRepository;
    @Autowired TestResultService results;
    @Autowired TestResultRepository resultRepository;
    @Autowired InventoryItemService items;
    @Autowired InventoryEnterpriseService enterprise;
    @Autowired np.com.lims.settings.LaboratoryProfileService laboratoryProfiles;

    private Long testId;
    private Long itemId;
    private Long patientId;
    private String suffix;

    @BeforeEach
    void setUp() {
        suffix = Long.toString(System.nanoTime(), 36) + SEQ.incrementAndGet();
        Long orgId = organizations.save(Organization.create("bom-" + System.nanoTime(), "BOM Test Lab")).getId();
        TenantContext.set(orgId);
        laboratoryProfiles.ensureProvisioned(orgId, "BOM Test Lab");

        Department dept = departments.save(Department.create("HAEM" + suffix, "Haematology"));
        LabTest test = LabTest.create("BOMT" + suffix, "Reagent Test", dept);
        test.updateDetails("Reagent Test", dept, null, null, null, null, new BigDecimal("500.00"), null);
        test.addParameter("P1", "Analyte", "g/dL", ParameterDataType.NUMERIC, 1);
        testId = labTests.save(test).getId();

        patientId = patients.save(Patient.register("P" + suffix, "Stock Test", Gender.OTHER)).getId();

        itemId = items.create(new ItemCreateRequest("REA" + suffix, "Reagent", ItemCategory.REAGENT,
                "mL", new BigDecimal("0"), null, null, null, null, null, null, null, null, null, null, null)).id();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private void mapBom(String quantityPerTest) {
        enterprise.upsertBom(new TestBomUpsertRequest(testId, itemId, new BigDecimal(quantityPerTest), true, null));
    }

    private void receiveStock(String quantity) {
        items.receiveStock(itemId, new ReceiveStockRequest("LOT" + suffix, null, LocalDate.now(),
                LocalDate.now().plusYears(1), new BigDecimal(quantity), new BigDecimal("10.00"),
                null, null, null, null));
    }

    /** Orders the test, walks the sample to RECEIVED so a result row exists, and returns its id. */
    private Long resultAwaitingEntry() {
        var order = orders.create(new OrderDtos.SaveRequest(patientId, null, null, null, null, null,
                List.of(new OrderDtos.ItemRequest(testId, 1, null)),
                DiscountType.NONE, null, null, true, null, null));
        var sample = sampleRepository.findByOrderIdOrderByIdAsc(order.id()).get(0);
        samples.collect(sample.getId(), new SampleDtos.CollectRequest("In-Lab", null, null, null));
        samples.receive(sample.getId(), null, null);
        return resultRepository.findBySampleIdOrderByIdAsc(sample.getId()).get(0).getId();
    }

    private Long enterAndVerify() {
        Long resultId = resultAwaitingEntry();
        var detail = results.get(resultId);
        Long paramId = detail.values().get(0).parameterId();
        results.saveValues(resultId, new ResultDtos.SaveValuesRequest(
                List.of(new ResultDtos.ValueInput(paramId, new BigDecimal("12.5"), null, null)),
                null, null, null, null));
        results.verify(resultId, new ResultDtos.VerifyRequest("single-operator integration test", null));
        return resultId;
    }

    private BigDecimal onHand() {
        return items.get(itemId).quantityOnHand();
    }

    /**
     * The regression this suite exists for. A lab that has run out of a reagent must still be able
     * to sign out results — the consumption hook is bookkeeping, not a clinical gate.
     */
    @Test
    void aResultStillVerifiesWhenTheReagentIsOutOfStock() {
        mapBom("5");
        // no stock received at all

        Long resultId = enterAndVerify();

        assertThat(resultRepository.findById(resultId).orElseThrow().getStatus())
                .isEqualTo(ResultStatus.VERIFIED);
    }

    @Test
    void verifyingConsumesTheRecipeOnce() {
        mapBom("5");
        receiveStock("100");

        enterAndVerify();

        assertThat(onHand()).isEqualByComparingTo("95");
    }

    /**
     * A send-back is a clerical correction of the same bench run, not a second run. Re-verifying
     * after one must not consume the recipe again.
     */
    @Test
    void sendingBackAndReVerifyingDoesNotConsumeTwice() {
        mapBom("5");
        receiveStock("100");

        Long resultId = enterAndVerify();
        assertThat(onHand()).isEqualByComparingTo("95");

        results.reject(resultId, "please re-check the dilution");
        var detail = results.get(resultId);
        Long paramId = detail.values().get(0).parameterId();
        results.saveValues(resultId, new ResultDtos.SaveValuesRequest(
                List.of(new ResultDtos.ValueInput(paramId, new BigDecimal("13.1"), null, null)),
                null, null, null, null));
        results.verify(resultId, new ResultDtos.VerifyRequest("single-operator integration test", null));

        assertThat(onHand()).isEqualByComparingTo("95");
    }

    /** Partial stock is taken rather than refused, so the shelf figure matches what is physically left. */
    @Test
    void takesWhatIsAvailableWhenStockCannotCoverTheWholeRecipe() {
        mapBom("5");
        receiveStock("2");

        Long resultId = enterAndVerify();

        assertThat(resultRepository.findById(resultId).orElseThrow().getStatus())
                .isEqualTo(ResultStatus.VERIFIED);
        assertThat(onHand()).isEqualByComparingTo("0");
    }
}
