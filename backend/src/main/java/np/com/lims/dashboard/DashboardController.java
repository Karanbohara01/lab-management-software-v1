package np.com.lims.dashboard;

import np.com.lims.appointment.AppointmentRepository;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.BranchScope;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.inventory.InventoryItemService;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.repository.IpdBedRepository;
import np.com.lims.ird.IrdSubmissionRepository;
import np.com.lims.ird.entity.IrdStatus;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.patient.PatientRepository;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.radiology.repository.RadiologyStudyRepository;
import np.com.lims.report.ReportRepository;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.revenue.RevenuePeriod;
import np.com.lims.revenue.RevenueService;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.entity.SampleStatus;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.ZoneId;

@RestController
@RequestMapping("/dashboard")
public class DashboardController {

    private final PatientRepository patientRepository;
    private final LabOrderRepository orderRepository;
    private final SampleRepository sampleRepository;
    private final TestResultRepository resultRepository;
    private final ReportRepository reportRepository;
    private final InvoiceRepository invoiceRepository;
    private final IrdSubmissionRepository irdRepository;
    private final InventoryItemService inventoryItemService;
    private final AppointmentRepository appointmentRepository;
    private final IpdAdmissionRepository ipdAdmissionRepository;
    private final IpdBedRepository ipdBedRepository;
    private final RadiologyOrderRepository radiologyOrderRepository;
    private final RadiologyStudyRepository radiologyStudyRepository;
    private final PharmacySaleRepository pharmacySaleRepository;
    private final PharmacyPrescriptionRepository pharmacyPrescriptionRepository;
    private final RevenueService revenueService;

    @PersistenceContext
    private EntityManager em;

    public DashboardController(PatientRepository patientRepository,
                              LabOrderRepository orderRepository,
                              SampleRepository sampleRepository,
                              TestResultRepository resultRepository,
                              ReportRepository reportRepository,
                              InvoiceRepository invoiceRepository,
                              IrdSubmissionRepository irdRepository,
                              InventoryItemService inventoryItemService,
                              AppointmentRepository appointmentRepository,
                              IpdAdmissionRepository ipdAdmissionRepository,
                              IpdBedRepository ipdBedRepository,
                              RadiologyOrderRepository radiologyOrderRepository,
                              RadiologyStudyRepository radiologyStudyRepository,
                              PharmacySaleRepository pharmacySaleRepository,
                              PharmacyPrescriptionRepository pharmacyPrescriptionRepository,
                              RevenueService revenueService) {
        this.patientRepository = patientRepository;
        this.orderRepository = orderRepository;
        this.sampleRepository = sampleRepository;
        this.resultRepository = resultRepository;
        this.reportRepository = reportRepository;
        this.invoiceRepository = invoiceRepository;
        this.irdRepository = irdRepository;
        this.inventoryItemService = inventoryItemService;
        this.appointmentRepository = appointmentRepository;
        this.ipdAdmissionRepository = ipdAdmissionRepository;
        this.ipdBedRepository = ipdBedRepository;
        this.radiologyOrderRepository = radiologyOrderRepository;
        this.radiologyStudyRepository = radiologyStudyRepository;
        this.pharmacySaleRepository = pharmacySaleRepository;
        this.pharmacyPrescriptionRepository = pharmacyPrescriptionRepository;
        this.revenueService = revenueService;
    }

    public record HospitalOverview(
            long ipdActiveAdmissions,
            long ipdOccupiedBeds,
            long ipdTotalBeds,
            long radiologyTotalOrders,
            long radiologyPendingAcquisitions,
            long radiologyPendingReports,
            long radiologyCriticalReports,
            long pharmacyTotalSales,
            long pharmacyPendingPrescriptions,
            BigDecimal ipdTotalOutstanding,
            BigDecimal radiologyTotalOutstanding,
            BigDecimal pharmacyTotalOutstanding,
            BigDecimal labTotalOutstanding
    ) {
    }

    public record Summary(
            long todayPatients,
            long todayOrders,
            long pendingCollection,
            long samplesInLab,
            long resultsPendingEntry,
            long resultsPendingVerification,
            long resultsPendingApproval,
            long unresolvedCriticalResults,
            long reportsToday,
            BigDecimal todayRevenue,
            BigDecimal outstandingBalance,
            long failedIrdSubmissions,
            long inventoryAlerts,
            long todayAppointments
    ) {
    }

    @GetMapping("/summary")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public Summary summary() {
        var startOfToday = LocalDate.now().atStartOfDay(ZoneId.systemDefault()).toInstant();
        var startOfTomorrow = LocalDate.now().plusDays(1).atStartOfDay(ZoneId.systemDefault()).toInstant();
        Long effectiveBranchId = BranchScope.effective(null);
        long inventoryAlerts = inventoryItemService.summary().alerts().size();

        BigDecimal todayRevenue;
        BigDecimal outstandingBalance;
        if (CurrentUser.doctorId() == null) {
            var hospitalToday = revenueService.hospitalSummary(
                    RevenuePeriod.of(RevenuePeriod.Preset.TODAY, RevenuePeriod.today()),
                    effectiveBranchId);
            todayRevenue = hospitalToday.grandTotalCollected();
            outstandingBalance = hospitalToday.grandTotalOutstanding();
        } else {
            todayRevenue = invoiceRepository.revenueSince(startOfToday, effectiveBranchId);
            outstandingBalance = invoiceRepository.totalOutstandingByBranch(effectiveBranchId);
        }

        return new Summary(
                patientRepository.countCreatedSince(startOfToday, effectiveBranchId),
                orderRepository.countOrderedSince(startOfToday, effectiveBranchId),
                sampleRepository.countByStatusAndBranch(SampleStatus.AWAITING_COLLECTION, effectiveBranchId),
                sampleRepository.countByStatusAndBranch(SampleStatus.RECEIVED, effectiveBranchId),
                resultRepository.countByStatusAndBranch(ResultStatus.PENDING, effectiveBranchId),
                resultRepository.countByStatusAndBranch(ResultStatus.ENTERED, effectiveBranchId),
                resultRepository.countByStatusAndBranch(ResultStatus.VERIFIED, effectiveBranchId),
                resultRepository.countCriticalUnresolvedByBranch(ResultStatus.APPROVED, effectiveBranchId),
                reportRepository.countGeneratedSince(startOfToday, effectiveBranchId),
                todayRevenue,
                outstandingBalance,
                irdRepository.countByStatusAndBranch(IrdStatus.FAILED, effectiveBranchId),
                inventoryAlerts,
                appointmentRepository.countScheduledBetween(startOfToday, startOfTomorrow, effectiveBranchId)
        );
    }

    @GetMapping("/hospital-overview")
    @PreAuthorize("isAuthenticated()")
    @Transactional(readOnly = true)
    public HospitalOverview hospitalOverview() {
        Long orgId = TenantContext.require();
        Long effectiveBranchId = BranchScope.effective(null);
        long ipdActive = ipdAdmissionRepository.countByStatus("ADMITTED");
        long ipdOccupied = ipdBedRepository.countByStatus("OCCUPIED");
        long ipdTotalBeds = ipdBedRepository.count();

        long radOrders = radiologyOrderRepository.count();
        long radPendingAcq = radiologyOrderRepository.countByStatus("ORDERED")
                + radiologyOrderRepository.countByStatus("SCHEDULED");
        long radPendingRep = radiologyStudyRepository.countByStatus("ACQUIRED")
                + radiologyStudyRepository.countByStatus("IN_REVIEW");
        long radCritical = ((Number) em.createNativeQuery(
                        "SELECT COUNT(*) FROM radiology_report WHERE organization_id = :orgId AND is_critical = TRUE")
                .setParameter("orgId", orgId).getSingleResult()).longValue();

        long pharmSales = pharmacySaleRepository.count();
        long pharmPendingRx = ((Number) em.createNativeQuery(
                        "SELECT COUNT(*) FROM pharmacy_prescription WHERE organization_id = :orgId AND status IN ('PENDING', 'PARTIALLY_DISPENSED')")
                .setParameter("orgId", orgId).getSingleResult()).longValue();

        BigDecimal ipdDue = toBigDecimal(em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, running_charges_total - discount_amount - total_deposits_paid)), 0) FROM ipd_admission WHERE organization_id = :orgId")
                .setParameter("orgId", orgId).getSingleResult());
        BigDecimal radDue = toBigDecimal(em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, total_amount - paid_amount)), 0) FROM radiology_order WHERE organization_id = :orgId AND status <> 'CANCELLED' AND payment_status <> 'BILLED_TO_IPD'")
                .setParameter("orgId", orgId).getSingleResult());
        BigDecimal pharmDue = toBigDecimal(em.createNativeQuery(
                        "SELECT COALESCE(SUM(GREATEST(0, net_total - paid_amount)), 0) FROM pharmacy_sale WHERE organization_id = :orgId AND status <> 'BILLED_TO_IPD'")
                .setParameter("orgId", orgId).getSingleResult());
        BigDecimal labDue = invoiceRepository.totalOutstandingByBranch(effectiveBranchId);
        if (labDue == null) labDue = BigDecimal.ZERO;

        return new HospitalOverview(
                ipdActive, ipdOccupied, ipdTotalBeds,
                radOrders, radPendingAcq, radPendingRep, radCritical,
                pharmSales, pharmPendingRx,
                ipdDue, radDue, pharmDue, labDue
        );
    }

    private static BigDecimal toBigDecimal(Object val) {
        if (val == null) return BigDecimal.ZERO;
        return val instanceof BigDecimal b ? b : new BigDecimal(val.toString());
    }
}
