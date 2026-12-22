package np.com.lims.branch;

import np.com.lims.admin.AdminService;
import np.com.lims.analytics.AnalyticsController;
import np.com.lims.appointment.AppointmentRepository;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.RefundRepository;
import np.com.lims.billing.RefundService;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.Refund;
import np.com.lims.branch.entity.Branch;
import np.com.lims.common.audit.AuditLogRepository;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.dashboard.DashboardController;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.inventory.dto.InventoryDtos;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.repository.IpdBedRepository;
import np.com.lims.ird.IrdSubmissionRepository;
import np.com.lims.ird.IrdSubmissionService;
import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.PatientService;
import np.com.lims.patient.entity.Gender;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
import np.com.lims.platform.ModuleEntitlement;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.radiology.repository.RadiologyStudyRepository;
import np.com.lims.report.ReportRepository;
import np.com.lims.report.ReportService;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.revenue.RevenueDtos;
import np.com.lims.revenue.RevenuePeriod;
import np.com.lims.revenue.RevenueService;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.SampleService;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleStatus;
import np.com.lims.security.AppUserDetails;
import np.com.lims.user.entity.User;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Pins branch isolation across dashboard, analytics, worklist summaries, audit logs, refunds,
 * IRD filings, and patient records so a user pinned to branch B can never read branch A's figures
 * or records.
 */
class BranchIsolationTest {

    private static final Long MAIN_BRANCH = 7L;
    private static final Long CLINIC_BRANCH = 8L;

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
        TenantContext.clear();
    }

    private void loginRestrictedTo(Long branchId) {
        Branch branch = Branch.create("B" + branchId, "Branch " + branchId);
        ReflectionTestUtils.setField(branch, "id", branchId);
        User user = User.create("clinicuser", "clinic@example.np", "hash", "Clinic User", null);
        user.setHomeBranch(branch);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(new AppUserDetails(user, ModuleEntitlement.ALL), "x", List.of()));
    }

    @Test
    void dashboardSummaryScopesEveryCounterAndRevenueToHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);

        PatientRepository patientRepo = mock(PatientRepository.class);
        LabOrderRepository orderRepo = mock(LabOrderRepository.class);
        SampleRepository sampleRepo = mock(SampleRepository.class);
        TestResultRepository resultRepo = mock(TestResultRepository.class);
        ReportRepository reportRepo = mock(ReportRepository.class);
        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        IrdSubmissionRepository irdRepo = mock(IrdSubmissionRepository.class);
        InventoryItemService inventoryService = mock(InventoryItemService.class);
        AppointmentRepository appointmentRepo = mock(AppointmentRepository.class);
        RevenueService revenueService = mock(RevenueService.class);

        when(inventoryService.summary()).thenReturn(new InventoryDtos.InventorySummary(java.util.Map.of(), List.of()));
        RevenueDtos.DepartmentRevenue zero = new RevenueDtos.DepartmentRevenue("LAB", 0, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO);
        when(revenueService.hospitalSummary(any(RevenuePeriod.Range.class), eq(CLINIC_BRANCH)))
                .thenReturn(new RevenueDtos.HospitalRevenueSummary(
                        new RevenueDtos.Period(LocalDate.now(), LocalDate.now(), 1L, "Today", Instant.now(), Instant.now()),
                        zero, zero, zero, zero, zero, zero, zero,
                        BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO));

        DashboardController controller = new DashboardController(
                patientRepo, orderRepo, sampleRepo, resultRepo, reportRepo, invoiceRepo, irdRepo,
                inventoryService, appointmentRepo,
                mock(IpdAdmissionRepository.class), mock(IpdBedRepository.class),
                mock(RadiologyOrderRepository.class), mock(RadiologyStudyRepository.class),
                mock(PharmacySaleRepository.class), mock(PharmacyPrescriptionRepository.class),
                revenueService);

        controller.summary();

        verify(revenueService).hospitalSummary(any(RevenuePeriod.Range.class), eq(CLINIC_BRANCH));
        verify(patientRepo).countCreatedSince(any(Instant.class), eq(CLINIC_BRANCH));
        verify(orderRepo).countOrderedSince(any(Instant.class), eq(CLINIC_BRANCH));
        verify(sampleRepo).countByStatusAndBranch(SampleStatus.AWAITING_COLLECTION, CLINIC_BRANCH);
        verify(sampleRepo).countByStatusAndBranch(SampleStatus.RECEIVED, CLINIC_BRANCH);
        verify(resultRepo).countByStatusAndBranch(ResultStatus.PENDING, CLINIC_BRANCH);
        verify(resultRepo).countByStatusAndBranch(ResultStatus.ENTERED, CLINIC_BRANCH);
        verify(resultRepo).countByStatusAndBranch(ResultStatus.VERIFIED, CLINIC_BRANCH);
        verify(resultRepo).countCriticalUnresolvedByBranch(ResultStatus.APPROVED, CLINIC_BRANCH);
        verify(reportRepo).countGeneratedSince(any(Instant.class), eq(CLINIC_BRANCH));
        verify(irdRepo).countByStatusAndBranch(IrdStatus.FAILED, CLINIC_BRANCH);
        verify(appointmentRepo).countScheduledBetween(any(Instant.class), any(Instant.class), eq(CLINIC_BRANCH));
    }

    @Test
    void analyticsOverviewScopesRevenueTrendAndDepartmentWorkloadToHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);

        InvoiceRepository invoiceRepo = mock(InvoiceRepository.class);
        TestResultRepository resultRepo = mock(TestResultRepository.class);
        LabOrderRepository orderRepo = mock(LabOrderRepository.class);

        when(invoiceRepo.dailyRevenue(any(Instant.class), eq(CLINIC_BRANCH))).thenReturn(List.of());
        when(resultRepo.countByDepartmentSince(any(Instant.class), eq(CLINIC_BRANCH))).thenReturn(List.of());
        when(resultRepo.topTestsSince(any(Instant.class), eq(CLINIC_BRANCH), any())).thenReturn(List.of());
        when(orderRepo.topReferrersSince(any(Instant.class), eq(CLINIC_BRANCH), any())).thenReturn(List.of());

        AnalyticsController controller = new AnalyticsController(invoiceRepo, resultRepo, orderRepo);
        controller.overview(7);

        verify(invoiceRepo).dailyRevenue(any(Instant.class), eq(CLINIC_BRANCH));
        verify(resultRepo).countByDepartmentSince(any(Instant.class), eq(CLINIC_BRANCH));
        verify(resultRepo).topTestsSince(any(Instant.class), eq(CLINIC_BRANCH), any());
        verify(orderRepo).topReferrersSince(any(Instant.class), eq(CLINIC_BRANCH), any());
    }

    @Test
    void sampleSummaryAndBarcodeLookupEnforceHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);

        SampleRepository sampleRepo = mock(SampleRepository.class);
        when(sampleRepo.countByStatus(CLINIC_BRANCH)).thenReturn(List.of());

        Branch mainBranch = Branch.create("MAIN", "Main");
        ReflectionTestUtils.setField(mainBranch, "id", MAIN_BRANCH);
        LabOrder mainOrder = mock(LabOrder.class);
        when(mainOrder.getBranch()).thenReturn(mainBranch);
        Sample mainSample = mock(Sample.class);
        when(mainSample.getId()).thenReturn(99L);
        when(mainSample.getOrder()).thenReturn(mainOrder);
        when(sampleRepo.findByBarcodeValueIgnoreCase("S000099")).thenReturn(Optional.of(mainSample));

        SampleService service = new SampleService(sampleRepo, null, null, null, null, null);
        service.statusSummary();
        verify(sampleRepo).countByStatus(CLINIC_BRANCH);

        assertThatThrownBy(() -> service.lookup("S000099"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void resultAndReportSummariesEnforceHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);

        TestResultRepository resultRepo = mock(TestResultRepository.class);
        when(resultRepo.countByStatus(isNull(), eq(CLINIC_BRANCH))).thenReturn(List.of());
        TestResultService resultService = new TestResultService(
                resultRepo, null, null, null, null, null, null, null, null, null);
        resultService.summary(null);
        verify(resultRepo).countByStatus(isNull(), eq(CLINIC_BRANCH));
        verify(resultRepo).countOverdue(isNull(), eq(CLINIC_BRANCH));
        verify(resultRepo).countCriticalPending(isNull(), eq(CLINIC_BRANCH));

        ReportRepository reportRepo = mock(ReportRepository.class);
        when(reportRepo.countByStatus(isNull(), eq(CLINIC_BRANCH))).thenReturn(List.of());
        ReportService reportService = new ReportService(
                reportRepo, null, null, null, null, null, null, null, null, null, null, null, null, null);
        reportService.statusSummary();
        verify(reportRepo).countByStatus(isNull(), eq(CLINIC_BRANCH));
    }

    @Test
    void irdRefundAndAuditQueriesEnforceHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);

        IrdSubmissionRepository irdRepo = mock(IrdSubmissionRepository.class);
        when(irdRepo.search(isNull(), eq(CLINIC_BRANCH), isNull(), any())).thenReturn(Page.empty());
        when(irdRepo.countByStatus(CLINIC_BRANCH)).thenReturn(List.of());
        IrdSubmissionService irdService = new IrdSubmissionService(irdRepo, null, null, null, null);
        irdService.search(null, null, PageRequest.of(0, 20));
        irdService.summary();
        verify(irdRepo).search(isNull(), eq(CLINIC_BRANCH), isNull(), any());
        verify(irdRepo).countByStatus(CLINIC_BRANCH);

        RefundRepository refundRepo = mock(RefundRepository.class);
        when(refundRepo.search(isNull(), eq(CLINIC_BRANCH), any())).thenReturn(Page.empty());
        Branch mainBranch = Branch.create("MAIN", "Main");
        ReflectionTestUtils.setField(mainBranch, "id", MAIN_BRANCH);
        LabOrder mainOrder = mock(LabOrder.class);
        when(mainOrder.getBranch()).thenReturn(mainBranch);
        Invoice mainInvoice = mock(Invoice.class);
        when(mainInvoice.getOrder()).thenReturn(mainOrder);
        Refund mainRefund = mock(Refund.class);
        when(mainRefund.getInvoice()).thenReturn(mainInvoice);
        when(refundRepo.findDetailedById(55L)).thenReturn(Optional.of(mainRefund));

        RefundService refundService = new RefundService(refundRepo, null, null, null);
        refundService.list(null, PageRequest.of(0, 20));
        verify(refundRepo).search(isNull(), eq(CLINIC_BRANCH), any());
        assertThatThrownBy(() -> refundService.get(55L)).isInstanceOf(ApiException.class);

        AuditLogRepository auditRepo = mock(AuditLogRepository.class);
        when(auditRepo.search(isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(),
                eq(CLINIC_BRANCH), any())).thenReturn(Page.empty());
        AdminService adminService = new AdminService(
                auditRepo, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null, null);
        adminService.searchAudit(null, null, null, null, null, null, null, PageRequest.of(0, 8));
        verify(auditRepo).search(isNull(), isNull(), isNull(), isNull(), isNull(), isNull(), isNull(),
                eq(CLINIC_BRANCH), any());
    }

    @Test
    void patientSearchAndDirectViewEnforceHomeBranch() {
        loginRestrictedTo(CLINIC_BRANCH);
        TenantContext.set(7L);

        PatientRepository patientRepo = mock(PatientRepository.class);
        when(patientRepo.search(isNull(), eq(""), anyBoolean(), isNull(), anyBoolean(), eq(CLINIC_BRANCH), any()))
                .thenReturn(Page.empty());

        Branch mainBranch = Branch.create("MAIN", "Main");
        ReflectionTestUtils.setField(mainBranch, "id", MAIN_BRANCH);
        Patient mainPatient = Patient.register("P000010", "Main Patient", Gender.FEMALE);
        ReflectionTestUtils.setField(mainPatient, "id", 10L);
        mainPatient.setBranch(mainBranch);
        when(patientRepo.findWithDoctorById(10L)).thenReturn(Optional.of(mainPatient));
        when(patientRepo.isVisibleToBranch(10L, CLINIC_BRANCH)).thenReturn(false);

        PatientService service = new PatientService(patientRepo, null, null, null, null, null);
        service.search(null, null, true, PageRequest.of(0, 20));
        verify(patientRepo).search(isNull(), eq(""), eq(true), isNull(), anyBoolean(), eq(CLINIC_BRANCH), any());

        assertThatThrownBy(() -> service.get(10L))
                .isInstanceOf(ApiException.class);
    }
}
