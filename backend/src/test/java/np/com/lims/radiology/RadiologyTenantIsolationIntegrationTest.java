package np.com.lims.radiology;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.platform.OrganizationRepository;
import np.com.lims.platform.entity.Organization;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyReport;
import np.com.lims.radiology.entity.RadiologyStudy;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.radiology.repository.RadiologyReportRepository;
import np.com.lims.radiology.repository.RadiologyStudyRepository;
import np.com.lims.radiology.service.RadiologyService;
import org.assertj.core.api.ThrowableAssert.ThrowingCallable;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Cross-tenant reads in the radiology module must look like the row does not exist. The service
 * reads by primary key ({@code findById}) outside any HTTP request here, so no Hibernate tenant
 * filter is on and only {@code TenantGuard.owned} stands between org B and org A's order, study
 * and report — which is exactly the check this proves.
 *
 * <p>Runs against the real database, like the other {@code *IntegrationTest}s; it creates two
 * throwaway organizations and removes everything it wrote.
 */
@SpringBootTest
class RadiologyTenantIsolationIntegrationTest {

    @DynamicPropertySource
    static void props(DynamicPropertyRegistry registry) {
        registry.add("lims.security.jwt.secret", () -> "integration-test-secret-integration-test-secret");
    }

    @Autowired RadiologyService service;
    @Autowired RadiologyOrderRepository orders;
    @Autowired RadiologyStudyRepository studies;
    @Autowired RadiologyReportRepository reports;
    @Autowired OrganizationRepository organizations;

    private Long orgA;
    private Long orgB;
    private Long orderId;
    private Long studyId;
    private Long reportId;

    @BeforeEach
    void setUp() {
        String tag = Long.toHexString(System.nanoTime());
        orgA = organizations.save(Organization.create("rad-a-" + tag, "Radiology Tenant A")).getId();
        orgB = organizations.save(Organization.create("rad-b-" + tag, "Radiology Tenant B")).getId();

        TenantContext.set(orgA);
        RadiologyOrder order = new RadiologyOrder();
        order.setOrderNumber("RAD-TEST-" + tag);
        order.setPatientName("Isolation Test Patient");
        orderId = orders.save(order).getId();

        RadiologyStudy study = new RadiologyStudy();
        study.setOrderId(orderId);
        study.setAccessionNumber("ACC-TEST-" + tag);
        study.setStudyInstanceUid("1.2.826.0.1.3680043.test." + UUID.randomUUID());
        study.setModalityCode("XR");
        study.setBodyPart("CHEST");
        studyId = studies.save(study).getId();

        RadiologyReport report = new RadiologyReport();
        report.setStudyId(studyId);
        report.setOrderId(orderId);
        report.setReportNumber("RADR-TEST-" + tag);
        report.setRadiologistName("Dr Isolation");
        report.setFindings("No acute abnormality.");
        report.setImpression("Normal study.");
        report.setStatus("DRAFT");
        reportId = reports.save(report).getId();
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        reports.deleteById(reportId);
        studies.deleteById(studyId);
        orders.deleteById(orderId);
        organizations.deleteById(orgA);
        organizations.deleteById(orgB);
    }

    @Test
    void owningTenantCanReadItsOwnRows() {
        TenantContext.set(orgA);
        assertThat(service.getOrderById(orderId)).isNotNull();
        assertThat(service.getStudyById(studyId)).isNotNull();
        assertThat(service.getReportById(reportId)).isNotNull();
    }

    @Test
    void anotherTenantSeesNotFoundForOrder() {
        TenantContext.set(orgB);
        assertNotFound(() -> service.getOrderById(orderId));
    }

    @Test
    void anotherTenantSeesNotFoundForStudy() {
        TenantContext.set(orgB);
        assertNotFound(() -> service.getStudyById(studyId));
    }

    @Test
    void anotherTenantSeesNotFoundForReport() {
        TenantContext.set(orgB);
        assertNotFound(() -> service.getReportById(reportId));
    }

    private static void assertNotFound(ThrowingCallable call) {
        assertThatThrownBy(call)
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).errorCode()).isEqualTo(ErrorCode.RESOURCE_NOT_FOUND));
    }
}
