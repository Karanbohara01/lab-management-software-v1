package np.com.lims.report;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.messaging.PatientMessagingService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.GenerateRequest;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.pdf.ReportPdfService;
import np.com.lims.result.CriticalValueCallbackRepository;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.TestResult;
import np.com.lims.sample.entity.Sample;
import np.com.lims.catalog.entity.SpecimenType;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.ReportSignatoryRepository;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.lang.reflect.Field;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class MultiReportPerOrderTest {

    @Mock private ReportRepository reportRepository;
    @Mock private LabOrderRepository orderRepository;
    @Mock private TestResultRepository resultRepository;
    @Mock private LabTestRepository testRepository;
    @Mock private LaboratoryProfileService laboratoryProfileService;
    @Mock private ReportSignatoryRepository signatoryRepository;
    @Mock private CriticalValueCallbackRepository criticalValueCallbackRepository;
    @Mock private SequenceService sequenceService;
    @Mock private AuditService auditService;
    @Mock private PatientMessagingService messagingService;
    @Mock private SmsAutomationTriggerService smsAutomationTriggerService;
    @Mock private ApplicationEventPublisher eventPublisher;
    @Mock private ReportPdfService reportPdfService;
    @Mock private ReportEmailSender reportEmailSender;

    private ReportService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(7L);
        service = new ReportService(
                reportRepository, orderRepository, resultRepository, testRepository,
                laboratoryProfileService, signatoryRepository, criticalValueCallbackRepository,
                sequenceService, auditService, messagingService, smsAutomationTriggerService,
                eventPublisher, reportPdfService, reportEmailSender);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void supportsSelectiveStandalonePartialReportAndSubsequentRemainingTestsReport() throws Exception {
        Patient patient = mock(Patient.class);
        when(patient.getId()).thenReturn(11L);
        when(patient.getFullName()).thenReturn("Ram Thapa");
        when(patient.getMrn()).thenReturn("P000001");
        when(patient.getGender()).thenReturn(Gender.MALE);
        when(patient.ageYears()).thenReturn(35);

        LabOrder order = mock(LabOrder.class);
        when(order.getId()).thenReturn(100L);
        when(order.getOrganizationId()).thenReturn(7L);
        when(order.getOrderNumber()).thenReturn("ORD000001");
        when(order.getStatus()).thenReturn(OrderStatus.CONFIRMED);
        when(order.getPatient()).thenReturn(patient);

        Sample sample = mock(Sample.class);
        when(sample.getSpecimenType()).thenReturn(SpecimenType.WHOLE_BLOOD);
        when(sample.getAccessionNumber()).thenReturn("S000001");

        TestResult cbc = mockResult(201L, 1L, "CBC", "Complete Blood Count", "Hematology", ResultStatus.APPROVED, sample);
        TestResult culture = mockResult(202L, 2L, "BCULT", "Blood Culture", "Microbiology", ResultStatus.PENDING, sample);

        LaboratoryProfile lab = mock(LaboratoryProfile.class);
        when(lab.getName()).thenReturn("GM Diagnostic Lab Pvt. Ltd.");

        when(orderRepository.findWithLockById(100L)).thenReturn(Optional.of(order));
        when(resultRepository.findByOrderIdOrderByIdAsc(100L)).thenReturn(List.of(cbc, culture));
        when(resultRepository.findByOrderIdAndStatusOrderByDepartmentNameAscIdAsc(100L, ResultStatus.APPROVED))
                .thenReturn(List.of(cbc));
        when(testRepository.findAllById(any())).thenReturn(List.of());
        when(laboratoryProfileService.require()).thenReturn(lab);
        when(signatoryRepository.findAllByOrderByDisplayOrderAscIdAsc()).thenReturn(List.of());
        when(criticalValueCallbackRepository.findByOrderId(100L)).thenReturn(List.of());

        AtomicLong idGen = new AtomicLong(500L);
        when(sequenceService.nextFormatted(anyString(), anyString(), anyInt()))
                .thenReturn("RPT000001", "RPT000002");
        when(reportRepository.save(any(Report.class))).thenAnswer(inv -> {
            Report r = inv.getArgument(0);
            setId(r, idGen.incrementAndGet());
            return r;
        });

        // Day 1: Issue standalone report for CBC while Blood Culture is still pending
        Detail day1 = service.generate(new GenerateRequest(100L, false, List.of(201L), true, null, true));

        assertThat(day1.reportNumber()).isEqualTo("RPT000001");
        assertThat(day1.reportType()).isEqualTo("FINAL");
        assertThat(day1.status()).isEqualTo(ReportStatus.GENERATED);
        assertThat(day1.tests()).hasSize(1);
        assertThat(day1.tests().get(0).testCode()).isEqualTo("CBC");
        assertThat(day1.tests().get(0).sourceResultId()).isEqualTo(201L);
        assertThat(day1.pendingTestsNote()).isEqualTo("Blood Culture");

        // Day 4: Blood Culture is now approved; issue standalone report for Blood Culture only
        TestResult cultureApproved = mockResult(202L, 2L, "BCULT", "Blood Culture", "Microbiology", ResultStatus.APPROVED, sample);
        when(resultRepository.findByOrderIdOrderByIdAsc(100L)).thenReturn(List.of(cbc, cultureApproved));
        when(resultRepository.findByOrderIdAndStatusOrderByDepartmentNameAscIdAsc(100L, ResultStatus.APPROVED))
                .thenReturn(List.of(cbc, cultureApproved));

        Detail day4 = service.generate(new GenerateRequest(100L, false, List.of(202L), true, null, true));

        assertThat(day4.reportNumber()).isEqualTo("RPT000002");
        assertThat(day4.reportType()).isEqualTo("FINAL");
        assertThat(day4.tests()).hasSize(1);
        assertThat(day4.tests().get(0).testCode()).isEqualTo("BCULT");
        assertThat(day4.tests().get(0).sourceResultId()).isEqualTo(202L);
        assertThat(day4.pendingTestsNote()).isNull();
    }

    private static TestResult mockResult(Long id, Long testId, String code, String name, String dept,
                                         ResultStatus status, Sample sample) {
        TestResult r = mock(TestResult.class);
        org.mockito.Mockito.lenient().when(r.getId()).thenReturn(id);
        org.mockito.Mockito.lenient().when(r.getTestId()).thenReturn(testId);
        org.mockito.Mockito.lenient().when(r.getTestCode()).thenReturn(code);
        org.mockito.Mockito.lenient().when(r.getTestName()).thenReturn(name);
        org.mockito.Mockito.lenient().when(r.getDepartmentName()).thenReturn(dept);
        org.mockito.Mockito.lenient().when(r.getStatus()).thenReturn(status);
        org.mockito.Mockito.lenient().when(r.getSample()).thenReturn(sample);
        org.mockito.Mockito.lenient().when(r.getValues()).thenReturn(List.of());
        return r;
    }

    private static void setId(Object entity, Long id) throws Exception {
        Class<?> c = entity.getClass();
        while (c != null) {
            try {
                Field f = c.getDeclaredField("id");
                f.setAccessible(true);
                f.set(entity, id);
                return;
            } catch (NoSuchFieldException ignored) {
                c = c.getSuperclass();
            }
        }
        throw new IllegalStateException("No id field on " + entity.getClass());
    }
}
