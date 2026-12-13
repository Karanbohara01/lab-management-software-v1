package np.com.lims.ipd;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.ipd.dto.IpdDtos.AdmissionCreateRequest;
import np.com.lims.ipd.dto.IpdDtos.AdmissionResponse;
import np.com.lims.ipd.dto.IpdDtos.BedRequest;
import np.com.lims.ipd.dto.IpdDtos.ChargeRequest;
import np.com.lims.ipd.dto.IpdDtos.DischargeSummaryRequest;
import np.com.lims.ipd.dto.IpdDtos.WardRequest;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.OrganizationRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Crediting an IPD folio when another module reverses a charge it posted there.
 *
 * <p>The case this exists for is a pharmacy return. Medicine billed to a folio was never paid in
 * cash, so returning it has to come off the patient's bill — otherwise the return restores the
 * stock, prints a refund, and leaves the charge standing, and the patient is refunded and still
 * billed for what they handed back.
 *
 * <p>Deliberately NOT @Transactional, unlike RevenueAccuracyIntegrationTest. That test seeds
 * through repositories, which do not audit; this one drives real IpdService calls, and
 * {@code AuditService.record} is {@code REQUIRES_NEW}. An audit write on a second connection
 * blocks on setup rows the outer test transaction still holds uncommitted, so every call sat on a
 * lock until MySQL gave up 50 seconds later. Each run therefore builds its own throwaway
 * organization and leaves its rows behind in the test schema, which is disposable.
 */
@SpringBootTest
class IpdFolioCreditIntegrationTest {

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired IpdService ipd;
    @Autowired OrganizationRepository organizations;

    private AdmissionResponse admission;

    @BeforeEach
    void setUp() {
        Long orgId = organizations.save(Organization.create("ipd-" + System.nanoTime(), "IPD Test Clinic")).getId();
        TenantContext.set(orgId);

        var ward = ipd.createWard(new WardRequest("W1", "General Ward", "GENERAL", "1", null, null, 1));
        var bed = ipd.createBed(new BedRequest(ward.id(), "B1", "101", "STANDARD", new BigDecimal("500.00"), null));
        admission = ipd.admit(new AdmissionCreateRequest(
                null, "Sunita Devi", null, null, null, null, null, null,
                null, "Dr. R. Sharma", null, null, "Observation", null, null,
                ward.id(), bed.id(), null, null, null, null, null, null, null, null));
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    private BigDecimal charges() {
        return ipd.getAdmission(admission.id()).runningChargesTotal();
    }

    @Test
    void takesTheCreditOffTheRunningCharges() {
        ipd.addCharge(admission.id(), new ChargeRequest("MEDICATION", "Pharmacy Bill: PH-1",
                BigDecimal.ONE, new BigDecimal("900.00"), null));
        BigDecimal afterCharge = charges();

        ipd.creditCrossDepartmentCharge(admission.id(), "MEDICATION", "Pharmacy return CN-1", new BigDecimal("200.00"));

        assertThat(charges()).isEqualByComparingTo(afterCharge.subtract(new BigDecimal("200.00")));
    }

    @Test
    void leavesTheFolioAloneWhenThereIsNothingToCredit() {
        BigDecimal before = charges();
        ipd.creditCrossDepartmentCharge(admission.id(), "MEDICATION", "nothing", BigDecimal.ZERO);
        ipd.creditCrossDepartmentCharge(admission.id(), "MEDICATION", "nothing", null);
        ipd.creditCrossDepartmentCharge(null, "MEDICATION", "no admission", new BigDecimal("50.00"));
        assertThat(charges()).isEqualByComparingTo(before);
    }

    /**
     * Refusing matters more than it looks: skipping quietly would let the pharmacy return believe
     * the folio had been credited when it had not, which is the exact bug this change fixes.
     */
    @Test
    void refusesOnceThePatientIsDischarged() {
        ipd.addCharge(admission.id(), new ChargeRequest("MEDICATION", "Pharmacy Bill: PH-1",
                BigDecimal.ONE, new BigDecimal("900.00"), null));
        dischargeAdmission();

        assertThatThrownBy(() -> ipd.creditCrossDepartmentCharge(
                admission.id(), "MEDICATION", "Pharmacy return CN-1", new BigDecimal("200.00")))
                .isInstanceOf(ApiException.class);
    }

    /** The real discharge path — a summary has to exist before the patient can be discharged. */
    private void dischargeAdmission() {
        assertThat(ipd.getAdmission(admission.id()).status()).isEqualTo("ADMITTED");
        ipd.saveDischargeSummary(admission.id(), new DischargeSummaryRequest(
                "RECOVERED", "Observed and stable", null, "Uneventful stay", "No complications",
                null, "Stable", null, null, null, null, null, "Dr. R. Sharma"));
        ipd.finalizeDischarge(admission.id());
        assertThat(ipd.getAdmission(admission.id()).status()).isEqualTo("DISCHARGED");
    }
}
