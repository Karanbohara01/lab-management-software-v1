package np.com.lims.billing;

import np.com.lims.branch.BranchRepository;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.SpecimenType;
import np.com.lims.catalog.entity.TestType;
import np.com.lims.branch.entity.Branch;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.Organization;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.patient.entity.Gender;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Scoping a report to a branch must not make bills disappear from it.
 *
 * <p>{@code invoice.lab_order_id} became nullable in V112 so a department (dental, dermatology)
 * could raise a bill without a lab order. Every branch predicate reaches the branch across
 * {@code LEFT JOIN i.order o}, so for those invoices {@code o.branch.id} is NULL — and
 * {@code NULL = 7} is UNKNOWN, not false. The moment a branch-restricted user is given a real
 * branch id, every non-lab bill silently drops out of the billing list, the export, and all three
 * statutory IRD registers.
 *
 * <p>That is the failure {@code BranchScope.allows} already refuses by policy: a record with no
 * branch of its own stays visible, because hiding it loses work that really happened. A tax
 * register that quietly omits legally-issued bills is worse than one that shows a bill with no
 * branch, so the repository predicates now say the same thing the helper does.
 *
 * <p>Runs against the ambient MySQL like {@code RevenueAccuracyIntegrationTest}, transactional and
 * rolled back, under its own freshly created organization so it cannot collide with real data.
 */
@SpringBootTest
@Transactional
class InvoiceBranchVisibilityIntegrationTest {

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired OrganizationRepository organizations;
    @Autowired PatientRepository patients;
    @Autowired BranchRepository branches;
    @Autowired LabOrderRepository orders;
    @Autowired InvoiceRepository invoices;
    @Autowired DepartmentRepository departments;
    @Autowired LabTestRepository tests;

    private Long orgId;
    private Branch branch;
    private Patient patient;
    private LabTest cbc;

    @BeforeEach
    void setUp() {
        orgId = organizations.save(Organization.create("brv-" + System.nanoTime(), "Branch Visibility Clinic")).getId();
        TenantContext.set(orgId);
        branch = branches.save(Branch.create("BVMAIN", "Main"));
        patient = patients.save(Patient.register("BV000001", "Visibility Patient", Gender.OTHER));

        // An invoice copies its lines from the order, and issuing one with no lines is refused —
        // so the lab bill needs a real orderable test behind it.
        Department haem = departments.save(Department.create("BVHAEM", "Haematology"));
        cbc = LabTest.create("BVCBC", "Complete Blood Count", haem);
        cbc.updateDetails("Complete Blood Count", TestType.ANALYTE, haem, "Hematology",
                SpecimenType.BLOOD_SERUM, null, null, new BigDecimal("500.00"), null, null);
        cbc = tests.save(cbc);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    /** A lab bill, which reaches a branch through its order. */
    private Invoice labInvoice() {
        LabOrder order = LabOrder.open("BVORD0001", patient, null, branch, null);
        order.addItem(cbc, 1, null);
        order.confirm();
        order = orders.save(order);
        Invoice invoice = Invoice.openFor(order, "2082/83");
        invoice.issue("tester", "BV-LAB-1", "2082/83");
        return invoices.save(invoice);
    }

    /** A dental/dermatology bill, which has no order and therefore no branch of its own. */
    private Invoice departmentInvoice() {
        Invoice invoice = Invoice.openForDepartment(patient, "2082/83", "DENTAL", "VISIT-1",
                List.of(new Invoice.LineInput("D1", "Scaling", new BigDecimal("1500.00"), 1, null)));
        invoice.issue("tester", "BV-DEN-1", "2082/83");
        return invoices.save(invoice);
    }

    /**
     * The regression: scoping to a real branch must keep the order-less bill, not drop it on the
     * UNKNOWN comparison.
     */
    @Test
    void scopingToABranchKeepsBillsThatHaveNoBranchOfTheirOwn() {
        Invoice lab = labInvoice();
        Invoice department = departmentInvoice();
        Instant from = Instant.now().minus(1, ChronoUnit.DAYS);
        Instant to = Instant.now().plus(1, ChronoUnit.DAYS);

        List<Invoice> scoped = invoices.findIssuedBetween(from, to, branch.getId());

        assertThat(scoped).extracting(Invoice::getId).contains(lab.getId(), department.getId());
    }

    /** Asking for every branch is unchanged — both bills were always returned here. */
    @Test
    void askingForEveryBranchReturnsBoth() {
        Invoice lab = labInvoice();
        Invoice department = departmentInvoice();
        Instant from = Instant.now().minus(1, ChronoUnit.DAYS);
        Instant to = Instant.now().plus(1, ChronoUnit.DAYS);

        List<Invoice> all = invoices.findIssuedBetween(from, to, null);

        assertThat(all).extracting(Invoice::getId).contains(lab.getId(), department.getId());
    }

    /**
     * The scoping itself still has to bite: a lab bill belonging to a DIFFERENT branch must not
     * come back. Without this, "keep the NULLs" could be satisfied by dropping the filter entirely.
     */
    @Test
    void anotherBranchesLabBillIsStillExcluded() {
        Branch other = branches.save(Branch.create("BVOTHER", "Other"));
        LabOrder otherOrder = LabOrder.open("BVORD0002", patient, null, other, null);
        otherOrder.addItem(cbc, 1, null);
        otherOrder.confirm();
        otherOrder = orders.save(otherOrder);
        Invoice otherInvoice = Invoice.openFor(otherOrder, "2082/83");
        otherInvoice.issue("tester", "BV-LAB-2", "2082/83");
        invoices.save(otherInvoice);
        Invoice mine = labInvoice();
        Instant from = Instant.now().minus(1, ChronoUnit.DAYS);
        Instant to = Instant.now().plus(1, ChronoUnit.DAYS);

        List<Invoice> scoped = invoices.findIssuedBetween(from, to, branch.getId());

        assertThat(scoped).extracting(Invoice::getId)
                .contains(mine.getId())
                .doesNotContain(otherInvoice.getId());
    }
}
