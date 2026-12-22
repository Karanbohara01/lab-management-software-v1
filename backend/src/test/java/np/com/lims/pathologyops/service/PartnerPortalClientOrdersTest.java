package np.com.lims.pathologyops.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.model.Priority;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.PartnerOrderRecord;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.PartnerPortalSummary;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import np.com.lims.pathologyops.entity.LabOutsourceOrder;
import np.com.lims.pathologyops.repository.*;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import np.com.lims.report.ReportRepository;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.entity.ReportTest;
import np.com.lims.report.entity.ReportType;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.TestResult;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.SampleService;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleStatus;
import np.com.lims.settings.LaboratoryProfileService;
import org.hibernate.Filter;
import org.hibernate.Session;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class PartnerPortalClientOrdersTest {

    @Mock private LabAnalyzerRepository analyzerRepository;
    @Mock private LabAnalyzerMessageRepository analyzerMessageRepository;
    @Mock private LabB2bPartnerRepository b2bPartnerRepository;
    @Mock private LabB2bPartnerRateRepository partnerRateRepository;
    @Mock private LabB2bLedgerEntryRepository ledgerEntryRepository;
    @Mock private ClientLedgerService clientLedgerService;
    @Mock private LabOutsourceOrderRepository outsourceOrderRepository;
    @Mock private LabHomeCollectionRepository homeCollectionRepository;
    @Mock private LabWhatsappDispatchRepository whatsappDispatchRepository;
    @Mock private LabHistopathReportRepository histopathReportRepository;
    @Mock private SampleRepository sampleRepository;
    @Mock private SampleService sampleService;
    @Mock private TestResultRepository testResultRepository;
    @Mock private TestResultService testResultService;
    @Mock private LabTestRepository labTestRepository;
    @Mock private PatientRepository patientRepository;
    @Mock private LabOrderRepository labOrderRepository;
    @Mock private LabOrderService labOrderService;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private ReportRepository reportRepository;
    @Mock private LaboratoryProfileService laboratoryProfileService;
    @Mock private AccountingBridgeService accountingBridgeService;
    @Mock private EntityManager entityManager;
    @Mock private SequenceService sequenceService;
    @Mock private AuditService auditService;
    @Mock private PasswordEncoder passwordEncoder;
    @Mock private np.com.lims.branch.BranchStamp branchStamp;

    private PathologyOpsService service;

    @BeforeEach
    void setUp() {
        service = new PathologyOpsService(
                analyzerRepository, analyzerMessageRepository, b2bPartnerRepository,
                partnerRateRepository, ledgerEntryRepository, clientLedgerService,
                outsourceOrderRepository, homeCollectionRepository, whatsappDispatchRepository,
                histopathReportRepository, sampleRepository, sampleService,
                testResultRepository, testResultService, labTestRepository, patientRepository,
                labOrderRepository, labOrderService, invoiceRepository, reportRepository,
                laboratoryProfileService, accountingBridgeService, entityManager,
                sequenceService, auditService, new ObjectMapper(), passwordEncoder, branchStamp);

        Session session = mock(Session.class);
        Filter filter = mock(Filter.class);
        when(entityManager.unwrap(Session.class)).thenReturn(session);
        when(session.enableFilter("tenantFilter")).thenReturn(filter);
        when(filter.setParameter(anyString(), any())).thenReturn(filter);
    }

    @Test
    void deskBookedOrdersAndMultipleReleasedReportsAppearLiveOnPartnerPortal() throws Exception {
        LabB2bPartner partner = new LabB2bPartner();
        setField(partner, "id", 9L);
        setField(partner, "organizationId", 7L);
        partner.setCode("CPC0009");
        partner.setName("CHANDRAKAMANA POLYCLINIC");
        partner.setPartnerType("CLINIC");
        partner.setPortalToken("tok-cpc-9");
        partner.setPortalEnabled(true);
        partner.setActive(true);
        partner.setAllowBlankLetterhead(true);

        when(b2bPartnerRepository.findByPortalTokenAndActiveTrueAndPortalEnabledTrue("tok-cpc-9"))
                .thenReturn(Optional.of(partner));
        when(laboratoryProfileService.findByOrganizationId(7L)).thenReturn(Optional.empty());
        when(partnerRateRepository.findByPartnerIdOrderByIdAsc(9L)).thenReturn(List.of());
        when(labTestRepository.findAllByOrderByNameAsc()).thenReturn(List.of());
        when(ledgerEntryRepository.findByPartnerIdOrderByEntryDateDescIdDesc(9L)).thenReturn(List.of());

        Patient patient = mock(Patient.class);
        when(patient.getFullName()).thenReturn("Sita Devi");
        when(patient.getMrn()).thenReturn("P000010");
        when(patient.getGender()).thenReturn(Gender.FEMALE);
        when(patient.ageYears()).thenReturn(34);
        when(patient.getPhone()).thenReturn("9800000001");

        // Desk-booked order with 2 tests: CBC released (RPT000001), Blood Culture still pending -> PARTIAL_REPORTED
        LabOrderItem item1 = mock(LabOrderItem.class);
        when(item1.getTestName()).thenReturn("Complete Blood Count");
        LabOrderItem item2 = mock(LabOrderItem.class);
        when(item2.getTestName()).thenReturn("Blood Culture");

        LabOrder deskOrder = mock(LabOrder.class);
        when(deskOrder.getId()).thenReturn(101L);
        when(deskOrder.getOrderNumber()).thenReturn("ORD000101");
        when(deskOrder.getStatus()).thenReturn(OrderStatus.CONFIRMED);
        when(deskOrder.getPriority()).thenReturn(Priority.ROUTINE);
        when(deskOrder.getPatient()).thenReturn(patient);
        when(deskOrder.getItems()).thenReturn(List.of(item1, item2));
        when(deskOrder.getTotalAmount()).thenReturn(new BigDecimal("1800.00"));
        when(deskOrder.getOrderedAt()).thenReturn(Instant.parse("2026-12-16T04:00:00Z"));

        // Portal-submitted unaccessioned referral
        LabOutsourceOrder portalRef = new LabOutsourceOrder();
        setField(portalRef, "id", 55L);
        portalRef.setReferenceLab(partner);
        portalRef.setDirection("INBOUND");
        portalRef.setOutsourceNumber("B2B-IN-00055");
        portalRef.setSampleBarcode("SMP-55");
        portalRef.setPatientName("Ram Bahadur");
        portalRef.setTestName("Thyroid Profile");
        portalRef.setStatus("DISPATCHED");
        portalRef.setSendOutCost(new BigDecimal("500.00"));
        portalRef.setPatientPrice(new BigDecimal("1000.00"));

        when(labOrderRepository.findByBillToPartnerIdOrderByOrderedAtDesc(9L)).thenReturn(List.of(deskOrder));
        when(outsourceOrderRepository.findByReferenceLabIdOrderByCreatedAtDesc(9L)).thenReturn(List.of(portalRef));

        Sample sample = mock(Sample.class);
        when(sample.getOrder()).thenReturn(deskOrder);
        when(sample.getBarcodeValue()).thenReturn("BAR-101");
        when(sampleRepository.findByOrderIdInOrderByIdAsc(any())).thenReturn(List.of(sample));

        TestResult r1 = mock(TestResult.class);
        when(r1.getOrder()).thenReturn(deskOrder);
        when(r1.getStatus()).thenReturn(ResultStatus.APPROVED);
        TestResult r2 = mock(TestResult.class);
        when(r2.getOrder()).thenReturn(deskOrder);
        when(r2.getStatus()).thenReturn(ResultStatus.PENDING);
        when(testResultRepository.findByOrderIdInOrderByIdAsc(any())).thenReturn(List.of(r1, r2));

        ReportTest rt1 = mock(ReportTest.class);
        when(rt1.getTestName()).thenReturn("Complete Blood Count");
        when(rt1.getSourceResultId()).thenReturn(501L);

        Report releasedRpt = mock(Report.class);
        when(releasedRpt.getId()).thenReturn(901L);
        when(releasedRpt.getOrder()).thenReturn(deskOrder);
        when(releasedRpt.getReportNumber()).thenReturn("RPT000001");
        when(releasedRpt.getReportType()).thenReturn(ReportType.PRELIMINARY);
        when(releasedRpt.getStatus()).thenReturn(ReportStatus.RELEASED);
        when(releasedRpt.getReportVersion()).thenReturn(1);
        when(releasedRpt.getVerificationToken()).thenReturn("verif-tok-901");
        when(releasedRpt.getPendingTestsNote()).thenReturn("Pending: Blood Culture");
        when(releasedRpt.getTests()).thenReturn(List.of(rt1));

        when(reportRepository.findByOrderIdInAndStatusInOrderByGeneratedAtDescIdDesc(any(), any()))
                .thenReturn(List.of(releasedRpt));

        Invoice inv = mock(Invoice.class);
        when(inv.getOrder()).thenReturn(deskOrder);
        when(inv.getStatus()).thenReturn(InvoiceStatus.ISSUED);
        when(inv.payableAmount()).thenReturn(new BigDecimal("900.00"));
        when(invoiceRepository.findByOrderIdIn(any())).thenReturn(List.of(inv));

        PartnerPortalSummary summary = service.getPartnerPortalSummary("tok-cpc-9", null);

        assertThat(summary.clientOrders()).hasSize(2);
        PartnerOrderRecord desk = summary.clientOrders().stream()
                .filter(o -> "DESK".equals(o.source()))
                .findFirst()
                .orElseThrow();

        assertThat(desk.orderNumber()).isEqualTo("ORD000101");
        assertThat(desk.status()).isEqualTo("PARTIAL_REPORTED");
        assertThat(desk.totalTests()).isEqualTo(2);
        assertThat(desk.approvedTests()).isEqualTo(1);
        assertThat(desk.reportedTests()).isEqualTo(1);
        assertThat(desk.netB2bFee()).isEqualByComparingTo("900.00");
        assertThat(desk.contractTotal()).isEqualByComparingTo("1800.00");
        assertThat(desk.reports()).hasSize(1);
        assertThat(desk.reports().get(0).reportNumber()).isEqualTo("RPT000001");
        assertThat(desk.reports().get(0).verificationToken()).isEqualTo("verif-tok-901");
        assertThat(desk.reports().get(0).pendingTestsNote()).isEqualTo("Pending: Blood Culture");

        PartnerOrderRecord portal = summary.clientOrders().stream()
                .filter(o -> "PORTAL".equals(o.source()))
                .findFirst()
                .orElseThrow();
        assertThat(portal.outsourceNumber()).isEqualTo("B2B-IN-00055");
        assertThat(portal.status()).isEqualTo("DISPATCHED");
    }

    private static void setField(Object target, String name, Object value) throws Exception {
        Class<?> c = target.getClass();
        while (c != null) {
            try {
                Field f = c.getDeclaredField(name);
                f.setAccessible(true);
                f.set(target, value);
                return;
            } catch (NoSuchFieldException ignored) {
                c = c.getSuperclass();
            }
        }
        throw new NoSuchFieldException(name);
    }
}
