package np.com.lims.billing;

import np.com.lims.billing.dto.BillingCounterDtos.CatalogItem;
import np.com.lims.billing.dto.BillingCounterDtos.CloseShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CollectSplitRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CounterDashboardStats;
import np.com.lims.billing.dto.BillingCounterDtos.DeclineItemRequest;
import np.com.lims.billing.dto.BillingCounterDtos.LabOrderLineItem;
import np.com.lims.billing.dto.BillingCounterDtos.OpenShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.PendingDueItem;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillLine;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemRef;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsResponse;
import np.com.lims.billing.dto.BillingCounterDtos.SettledItemResult;
import np.com.lims.billing.dto.BillingCounterDtos.ShiftSummary;
import np.com.lims.billing.dto.BillingCounterDtos.SplitPaymentTender;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.BillingCounterShift;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.model.Priority;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.dental.dto.DentalDtos;
import np.com.lims.dental.entity.DentalProcedureCatalog;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalProcedureCatalogRepository;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dental.service.DentalService;
import np.com.lims.dermatology.dto.DermatologyDtos;
import np.com.lims.dermatology.entity.DermHairTransplant;
import np.com.lims.dermatology.entity.DermProcedureCatalog;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermHairTransplantRepository;
import np.com.lims.dermatology.repository.DermProcedureCatalogRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.dermatology.service.DermatologyEnterpriseService;
import np.com.lims.dermatology.service.DermatologyService;
import np.com.lims.ipd.dto.IpdDtos;
import np.com.lims.ipd.entity.IpdAdmission;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.ivf.entity.IvfCouple;
import np.com.lims.ivf.entity.IvfCycle;
import np.com.lims.ivf.repository.IvfCoupleRepository;
import np.com.lims.ivf.repository.IvfCycleRepository;
import np.com.lims.ivf.service.IvfService;
import org.springframework.beans.factory.annotation.Autowired;
import np.com.lims.pharmacy.dto.PharmacyDtos;
import np.com.lims.pharmacy.entity.PharmacyPrescription;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import np.com.lims.pharmacy.repository.PharmacySaleRepository;
import np.com.lims.pharmacy.service.PharmacyDispenseService;
import np.com.lims.physiotherapy.dto.PhysioDtos;
import np.com.lims.physiotherapy.entity.PhysioModalityCatalog;
import np.com.lims.physiotherapy.entity.PhysioSession;
import np.com.lims.physiotherapy.entity.PhysioSessionItem;
import np.com.lims.physiotherapy.entity.PhysioTreatmentPlan;
import np.com.lims.physiotherapy.entity.PhysioVisit;
import np.com.lims.physiotherapy.repository.PhysioModalityCatalogRepository;
import np.com.lims.physiotherapy.repository.PhysioSessionRepository;
import np.com.lims.physiotherapy.repository.PhysioTreatmentPlanRepository;
import np.com.lims.physiotherapy.repository.PhysioVisitRepository;
import np.com.lims.physiotherapy.service.PhysioService;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleStatus;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.opd.dto.OpdDtos;
import np.com.lims.opd.dto.OpdProcedureDtos;
import np.com.lims.opd.entity.OpdProcedureCatalog;
import np.com.lims.opd.entity.OpdProcedureOrder;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.repository.OpdProcedureCatalogRepository;
import np.com.lims.opd.repository.OpdProcedureOrderRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.opd.service.OpdProcedureService;
import np.com.lims.opd.service.OpdService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.dto.OrderDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.radiology.dto.RadiologyDtos;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyOrderItem;
import np.com.lims.radiology.entity.RadiologyProcedure;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.radiology.repository.RadiologyProcedureRepository;
import np.com.lims.radiology.service.RadiologyService;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;

@Service
public class BillingCounterService {

    private static final ZoneId NEPAL_ZONE = ZoneId.of("Asia/Kathmandu");

    private final InvoiceService invoiceService;
    private final InvoiceRepository invoiceRepository;
    private final BillingCounterShiftRepository shiftRepository;
    private final PatientRepository patientRepository;
    private final LabTestRepository labTestRepository;
    private final DoctorRepository doctorRepository;
    private final LabOrderRepository labOrderRepository;
    private final LabOrderService labOrderService;
    private final OpdVisitRepository opdVisitRepository;
    private final OpdService opdService;
    private final OpdProcedureCatalogRepository opdProcedureCatalogRepository;
    private final OpdProcedureOrderRepository opdProcedureOrderRepository;
    private final OpdProcedureService opdProcedureService;
    private final RadiologyProcedureRepository radiologyProcedureRepository;
    private final RadiologyOrderRepository radiologyOrderRepository;
    private final RadiologyService radiologyService;
    private final DentalProcedureCatalogRepository dentalProcedureCatalogRepository;
    private final DentalVisitRepository dentalVisitRepository;
    private final DentalTreatmentSessionRepository dentalTreatmentRepository;
    private final DentalService dentalService;
    private final DermProcedureCatalogRepository dermProcedureCatalogRepository;
    private final DermVisitRepository dermVisitRepository;
    private final DermProcedureSessionRepository dermSessionRepository;
    private final DermHairTransplantRepository dermHairTransplantRepository;
    private final DermatologyService dermatologyService;
    private final DermatologyEnterpriseService dermatologyEnterpriseService;
    private final PharmacySaleRepository pharmacySaleRepository;
    private final PharmacyDispenseService pharmacyDispenseService;
    private final PharmacyPrescriptionRepository pharmacyPrescriptionRepository;
    private final IpdAdmissionRepository ipdAdmissionRepository;
    private final IpdService ipdService;
    private final PhysioModalityCatalogRepository physioCatalogRepository;
    private final PhysioVisitRepository physioVisitRepository;
    private final PhysioSessionRepository physioSessionRepository;
    private final PhysioTreatmentPlanRepository physioPlanRepository;
    private final PhysioService physioService;
    private final SampleRepository sampleRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private IvfCycleRepository ivfCycleRepository;

    @Autowired(required = false)
    private IvfCoupleRepository ivfCoupleRepository;

    @Autowired(required = false)
    private IvfService ivfService;

    public BillingCounterService(InvoiceService invoiceService,
                                 InvoiceRepository invoiceRepository,
                                 BillingCounterShiftRepository shiftRepository,
                                 PatientRepository patientRepository,
                                 LabTestRepository labTestRepository,
                                 DoctorRepository doctorRepository,
                                 LabOrderRepository labOrderRepository,
                                 LabOrderService labOrderService,
                                 OpdVisitRepository opdVisitRepository,
                                 OpdService opdService,
                                 OpdProcedureCatalogRepository opdProcedureCatalogRepository,
                                 OpdProcedureOrderRepository opdProcedureOrderRepository,
                                 OpdProcedureService opdProcedureService,
                                 RadiologyProcedureRepository radiologyProcedureRepository,
                                 RadiologyOrderRepository radiologyOrderRepository,
                                 RadiologyService radiologyService,
                                 DentalProcedureCatalogRepository dentalProcedureCatalogRepository,
                                 DentalVisitRepository dentalVisitRepository,
                                 DentalTreatmentSessionRepository dentalTreatmentRepository,
                                 DentalService dentalService,
                                 DermProcedureCatalogRepository dermProcedureCatalogRepository,
                                 DermVisitRepository dermVisitRepository,
                                 DermProcedureSessionRepository dermSessionRepository,
                                 DermHairTransplantRepository dermHairTransplantRepository,
                                 DermatologyService dermatologyService,
                                 DermatologyEnterpriseService dermatologyEnterpriseService,
                                 PharmacySaleRepository pharmacySaleRepository,
                                 PharmacyDispenseService pharmacyDispenseService,
                                 PharmacyPrescriptionRepository pharmacyPrescriptionRepository,
                                 IpdAdmissionRepository ipdAdmissionRepository,
                                 IpdService ipdService,
                                 PhysioModalityCatalogRepository physioCatalogRepository,
                                 PhysioVisitRepository physioVisitRepository,
                                 PhysioSessionRepository physioSessionRepository,
                                 PhysioTreatmentPlanRepository physioPlanRepository,
                                 PhysioService physioService,
                                 SampleRepository sampleRepository,
                                 LaboratoryProfileService laboratoryProfileService,
                                 SequenceService sequenceService,
                                 AuditService auditService,
                                 AppClock appClock) {
        this.invoiceService = invoiceService;
        this.invoiceRepository = invoiceRepository;
        this.shiftRepository = shiftRepository;
        this.patientRepository = patientRepository;
        this.labTestRepository = labTestRepository;
        this.doctorRepository = doctorRepository;
        this.labOrderRepository = labOrderRepository;
        this.labOrderService = labOrderService;
        this.opdVisitRepository = opdVisitRepository;
        this.opdService = opdService;
        this.opdProcedureCatalogRepository = opdProcedureCatalogRepository;
        this.opdProcedureOrderRepository = opdProcedureOrderRepository;
        this.opdProcedureService = opdProcedureService;
        this.radiologyProcedureRepository = radiologyProcedureRepository;
        this.radiologyOrderRepository = radiologyOrderRepository;
        this.radiologyService = radiologyService;
        this.dentalProcedureCatalogRepository = dentalProcedureCatalogRepository;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dentalTreatmentRepository = dentalTreatmentRepository;
        this.dentalService = dentalService;
        this.dermProcedureCatalogRepository = dermProcedureCatalogRepository;
        this.dermVisitRepository = dermVisitRepository;
        this.dermSessionRepository = dermSessionRepository;
        this.dermHairTransplantRepository = dermHairTransplantRepository;
        this.dermatologyService = dermatologyService;
        this.dermatologyEnterpriseService = dermatologyEnterpriseService;
        this.pharmacySaleRepository = pharmacySaleRepository;
        this.pharmacyDispenseService = pharmacyDispenseService;
        this.pharmacyPrescriptionRepository = pharmacyPrescriptionRepository;
        this.ipdAdmissionRepository = ipdAdmissionRepository;
        this.ipdService = ipdService;
        this.physioCatalogRepository = physioCatalogRepository;
        this.physioVisitRepository = physioVisitRepository;
        this.physioSessionRepository = physioSessionRepository;
        this.physioPlanRepository = physioPlanRepository;
        this.physioService = physioService;
        this.sampleRepository = sampleRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    /**
     * Unified searchable service catalog across OPD Consultations, Minor Procedures,
     * Pathology Lab Tests, and Radiology Studies so the front-desk cashier can add any
     * combination of clinic services onto a single bill.
     */
    @Transactional(readOnly = true)
    public List<CatalogItem> catalog(String category, String query) {
        String catFilter = StringUtils.hasText(category) ? category.trim().toUpperCase() : null;
        String q = StringUtils.hasText(query) ? query.trim().toLowerCase() : null;
        List<CatalogItem> items = new ArrayList<>();

        if (catFilter == null || "OPD".equals(catFilter) || "ALL".equals(catFilter)) {
            List<Doctor> doctors = doctorRepository.search(null, true, null, PageRequest.of(0, 200)).getContent();
            for (Doctor d : doctors) {
                BigDecimal consult = d.getConsultationFee() != null ? d.getConsultationFee() : BigDecimal.ZERO;
                BigDecimal followUp = d.getFollowUpFee() != null ? d.getFollowUpFee() : BigDecimal.ZERO;
                String spec = StringUtils.hasText(d.getSpecialization()) ? d.getSpecialization() : "OPD Consultation";
                if (consult.signum() > 0 || followUp.signum() == 0) {
                    items.add(new CatalogItem(
                            "OPD-NEW-" + d.getId(),
                            d.getId(),
                            "OPD",
                            "OPD-CON-" + d.getId(),
                            "OPD Consultation — " + d.getFullName(),
                            spec + " · New Visit",
                            consult
                    ));
                }
                if (followUp.signum() > 0) {
                    items.add(new CatalogItem(
                            "OPD-FU-" + d.getId(),
                            d.getId(),
                            "OPD",
                            "OPD-FUP-" + d.getId(),
                            "OPD Follow-Up — " + d.getFullName(),
                            spec + " · Follow-Up",
                            followUp
                    ));
                }
            }
        }

        if (catFilter == null || "PROCEDURE".equals(catFilter) || "ALL".equals(catFilter)) {
            for (OpdProcedureCatalog p : opdProcedureCatalogRepository.findByActiveTrueOrderByCategoryAscNameAsc()) {
                items.add(new CatalogItem(
                        "PROC-" + p.getId(),
                        p.getId(),
                        "PROCEDURE",
                        p.getCode(),
                        p.getName(),
                        StringUtils.hasText(p.getCategory()) ? p.getCategory() : "Minor Procedure",
                        p.getUnitPrice() != null ? p.getUnitPrice() : BigDecimal.ZERO
                ));
            }
        }

        if (catFilter == null || "LAB".equals(catFilter) || "ALL".equals(catFilter)) {
            for (LabTest t : labTestRepository.findAllByOrderByNameAsc()) {
                if (!t.isActive()) continue;
                String dept = t.getDepartment() != null ? t.getDepartment().getName() : "Pathology";
                items.add(new CatalogItem(
                        "LAB-" + t.getId(),
                        t.getId(),
                        "LAB",
                        t.getCode(),
                        t.getName(),
                        dept,
                        t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO
                ));
            }
        }

        if (catFilter == null || "RADIOLOGY".equals(catFilter) || "ALL".equals(catFilter)) {
            for (RadiologyProcedure r : radiologyProcedureRepository.findByIsActiveTrueOrderByNameAsc()) {
                String sub = (r.getModalityCode() != null ? r.getModalityCode() : "RAD")
                        + (StringUtils.hasText(r.getBodyPart()) ? " · " + r.getBodyPart() : "");
                items.add(new CatalogItem(
                        "RAD-" + r.getId(),
                        r.getId(),
                        "RADIOLOGY",
                        r.getCode(),
                        r.getName(),
                        sub,
                        r.getPrice() != null ? r.getPrice() : BigDecimal.ZERO
                ));
            }
        }

        if (catFilter == null || "PHYSIOTHERAPY".equals(catFilter) || "ALL".equals(catFilter)) {
            List<PhysioModalityCatalog> physioMods = physioCatalogRepository.findByActiveTrueOrderBySortOrderAscNameAsc();
            if (!physioMods.isEmpty()) {
                items.add(new CatalogItem(
                        "PHYS-OPD",
                        null,
                        "PHYSIOTHERAPY",
                        "PHYS-OPD",
                        "Physiotherapy OPD Consultation",
                        "Physiotherapy · Initial Assessment",
                        new BigDecimal("600.00")
                ));
                String[] tierNames = {"P1", "P2", "P3", "P4", "P5", "P6"};
                for (PhysioModalityCatalog m : physioMods) {
                    BigDecimal[] prices = {
                            m.getPriceP1(), m.getPriceP2(), m.getPriceP3(),
                            m.getPriceP4(), m.getPriceP5(), m.getPriceP6()
                    };
                    for (int idx = 0; idx < tierNames.length; idx++) {
                        BigDecimal pr = prices[idx];
                        if (pr == null) continue;
                        String tier = tierNames[idx];
                        String code = m.isHasTiers() ? (m.getCode() + "-" + tier) : m.getCode();
                        String label = m.isHasTiers() ? (m.getName() + " (" + tier + ")") : m.getName();
                        items.add(new CatalogItem(
                                "PHYS-" + m.getId() + "-" + tier,
                                m.getId(),
                                "PHYSIOTHERAPY",
                                code,
                                label,
                                "Physiotherapy · " + (m.isHasTiers() ? tier + " Rate" : m.getCategory().replace("_", " ")),
                                pr
                        ));
                        if (!m.isHasTiers()) break;
                    }
                }
            }
        }

        if (catFilter == null || "DENTAL".equals(catFilter) || "ALL".equals(catFilter)) {
            List<DentalProcedureCatalog> dentalProcs = dentalProcedureCatalogRepository.findFiltered(null, true);
            if (!dentalProcs.isEmpty()) {
                items.add(new CatalogItem(
                        "DENT-OPD",
                        null,
                        "DENTAL",
                        "DENT-OPD",
                        "Dental OPD Consultation",
                        "Dental · Oral Exam & Charting",
                        new BigDecimal("500.00")
                ));
                for (DentalProcedureCatalog p : dentalProcs) {
                    String catLabel = StringUtils.hasText(p.getCategory())
                            ? p.getCategory().replace("_", " ")
                            : "Dental Procedure";
                    items.add(new CatalogItem(
                            "DENT-" + p.getId(),
                            p.getId(),
                            "DENTAL",
                            p.getCode(),
                            p.getName(),
                            "Dental · " + catLabel,
                            p.getUnitPrice() != null ? p.getUnitPrice() : BigDecimal.ZERO
                    ));
                }
            }
        }

        if (catFilter == null || "DERMATOLOGY".equals(catFilter) || "ALL".equals(catFilter)) {
            List<DermProcedureCatalog> dermProcs = dermProcedureCatalogRepository.findFiltered(null, true);
            if (!dermProcs.isEmpty()) {
                items.add(new CatalogItem(
                        "DERM-OPD",
                        null,
                        "DERMATOLOGY",
                        "DERM-OPD",
                        "Dermatology Consultation",
                        "Dermatology · Skin & Hair Assessment",
                        new BigDecimal("800.00")
                ));
                for (DermProcedureCatalog p : dermProcs) {
                    String catLabel = StringUtils.hasText(p.getCategory())
                            ? p.getCategory().replace("_", " ")
                            : "Dermatology Procedure";
                    items.add(new CatalogItem(
                            "DERM-" + p.getId(),
                            p.getId(),
                            "DERMATOLOGY",
                            p.getCode(),
                            p.getName(),
                            "Dermatology · " + catLabel,
                            p.getUnitPrice() != null ? p.getUnitPrice() : BigDecimal.ZERO
                    ));
                }
            }
        }

        if (q != null) {
            return items.stream()
                    .filter(it -> it.name().toLowerCase().contains(q)
                            || it.code().toLowerCase().contains(q)
                            || (it.subtitle() != null && it.subtitle().toLowerCase().contains(q)))
                    .limit(120)
                    .toList();
        }
        return items.stream().limit(250).toList();
    }

    /**
     * Creates and issues a unified IRD tax invoice from the Billing Counter POS,
     * automatically dispatching real confirmed clinical orders to Pathology (LabOrder + Samples),
     * Radiology (RadiologyOrder), OPD Minor Procedures (OpdProcedureOrder), and OPD Queue (OpdVisit)
     * so every department sees the patient's paid order immediately with zero double GL posting.
     */
    @Transactional
    public BillingDtos.Detail quickBill(QuickBillRequest req) {
        Patient patient = patientRepository.findById(req.patientId())
                .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));

        String counterTag = StringUtils.hasText(req.counterName()) ? req.counterName().trim() : "Billing Counter";
        String baseNotes = StringUtils.hasText(req.notes())
                ? req.notes().trim() + " [" + counterTag + "]"
                : "Billed at " + counterTag;

        DiscountType discType = req.discountType() != null ? req.discountType() : DiscountType.NONE;
        BigDecimal discVal = req.discountValue() != null ? req.discountValue() : BigDecimal.ZERO;
        BigDecimal taxRate = req.taxRate() != null ? req.taxRate() : BigDecimal.ZERO;

        // Partition lines by clinical department so real departmental orders are dispatched
        List<OrderDtos.ItemRequest> labItemRequests = new ArrayList<>();
        List<QuickBillLine> radLines = new ArrayList<>();
        List<QuickBillLine> procLines = new ArrayList<>();
        List<QuickBillLine> opdLines = new ArrayList<>();
        List<QuickBillLine> physioLines = new ArrayList<>();
        List<QuickBillLine> dentalLines = new ArrayList<>();
        List<QuickBillLine> dermLines = new ArrayList<>();
        int nonLabCount = 0;

        for (QuickBillLine l : req.lines()) {
            String cat = StringUtils.hasText(l.category()) ? l.category().trim().toUpperCase() : "MISC";
            if ("LAB".equals(cat)) {
                Long testId = resolveLabTestId(l);
                if (testId != null) {
                    labItemRequests.add(new OrderDtos.ItemRequest(
                            testId,
                            Math.max(1, l.quantity()),
                            l.lineDiscount() != null ? l.lineDiscount() : BigDecimal.ZERO
                    ));
                } else {
                    nonLabCount++;
                }
            } else {
                nonLabCount++;
                if ("RADIOLOGY".equals(cat)) radLines.add(l);
                else if ("PROCEDURE".equals(cat)) procLines.add(l);
                else if ("OPD".equals(cat)) opdLines.add(l);
                else if ("PHYSIOTHERAPY".equals(cat)) physioLines.add(l);
                else if ("DENTAL".equals(cat)) dentalLines.add(l);
                else if ("DERMATOLOGY".equals(cat)) dermLines.add(l);
            }
        }

        // 1. Dispatch confirmed Pathology LabOrder (auto-generates Sample Collection tubes!)
        LabOrder createdLabOrderEntity = null;
        if (!labItemRequests.isEmpty()) {
            boolean isPureLab = (nonLabCount == 0);
            OrderDtos.Detail labDetail = labOrderService.create(new OrderDtos.SaveRequest(
                    patient.getId(),
                    null,
                    CurrentUser.branchId(),
                    null,
                    baseNotes,
                    Priority.ROUTINE,
                    labItemRequests,
                    isPureLab ? discType : DiscountType.NONE,
                    isPureLab ? discVal : BigDecimal.ZERO,
                    isPureLab ? taxRate : BigDecimal.ZERO,
                    true,
                    false,
                    null
            ));
            createdLabOrderEntity = labOrderRepository.findDetailedById(labDetail.id()).orElse(null);

            // Pure Pathology Quick Bill -> use the native LabOrder -> Invoice pipeline (1-to-1 linked!)
            if (isPureLab) {
                BillingDtos.Detail draft = invoiceService.createFromOrder(labDetail.id());
                if (StringUtils.hasText(req.buyerPan()) || StringUtils.hasText(baseNotes) || discType != DiscountType.NONE || taxRate.signum() > 0) {
                    draft = invoiceService.adjust(draft.id(), new BillingDtos.AdjustInvoiceRequest(
                            discType, discVal, taxRate, baseNotes, req.buyerPan()));
                }
                BillingDtos.Detail issued = invoiceService.issue(draft.id());
                if (req.payments() != null && !req.payments().isEmpty()) {
                    for (SplitPaymentTender tender : req.payments()) {
                        if (tender.amount() == null || tender.amount().signum() <= 0) continue;
                        issued = invoiceService.recordPayment(issued.id(), new BillingDtos.PaymentRequest(
                                tender.amount(),
                                tender.method(),
                                tender.reference(),
                                StringUtils.hasText(tender.note()) ? tender.note() : counterTag
                        ));
                    }
                }
                return issued;
            }
        }

        // 2. Mixed or Non-Lab Quick Bill -> Issue unified IRD Invoice (linked to createdLabOrderEntity if Lab lines present)
        List<Invoice.LineInput> lineInputs = req.lines().stream()
                .map(l -> new Invoice.LineInput(
                        l.code().trim(),
                        l.name().trim(),
                        l.unitPrice(),
                        l.quantity(),
                        l.lineDiscount() != null ? l.lineDiscount() : BigDecimal.ZERO
                ))
                .toList();

        String sourceModule = resolveSourceModule(req.sourceModule(), req.lines());
        String sourceRef = createdLabOrderEntity != null
                ? createdLabOrderEntity.getOrderNumber()
                : ("CTR-" + appClock.instant().toEpochMilli() % 1_000_000L);

        Invoice saved = invoiceService.createAndIssueDepartmentInvoice(
                patient,
                sourceModule,
                sourceRef,
                lineInputs,
                discType,
                discVal,
                taxRate,
                req.buyerPan(),
                baseNotes,
                null,
                null,
                null,
                createdLabOrderEntity
        );

        PaymentMethod primaryMethod = PaymentMethod.CASH;
        BigDecimal totalTendered = BigDecimal.ZERO;
        if (req.payments() != null && !req.payments().isEmpty()) {
            boolean first = true;
            for (SplitPaymentTender tender : req.payments()) {
                if (tender.amount() == null || tender.amount().signum() <= 0) continue;
                if (first) {
                    primaryMethod = tender.method();
                    first = false;
                }
                totalTendered = totalTendered.add(tender.amount());
                invoiceService.recordPayment(saved.getId(), new BillingDtos.PaymentRequest(
                        tender.amount(),
                        tender.method(),
                        tender.reference(),
                        StringUtils.hasText(tender.note()) ? tender.note() : counterTag
                ));
            }
        }

        BillingDtos.Detail finalInv = invoiceService.get(saved.getId());
        boolean fullyPaid = finalInv.balance().signum() <= 0;
        String deptPayStatus = fullyPaid ? "PAID" : (totalTendered.signum() > 0 ? "PARTIAL" : "UNPAID");

        // 3. Dispatch Radiology Order to Radiology Worklist (zero double GL — Invoice already posted GL!)
        if (!radLines.isEmpty()) {
            dispatchCounterRadiologyOrder(patient, radLines, baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        // 4. Dispatch Minor OPD Procedure Order(s) to OPD Procedures Desk (linked to invoiceId — zero double GL!)
        if (!procLines.isEmpty()) {
            dispatchCounterProcedureOrders(patient, procLines, finalInv.id(), finalInv.invoiceNumber(), baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        // 5. Dispatch OPD Consultation Visit(s) to OPD Queue & TV Display (linked to invoiceId — zero double GL!)
        if (!opdLines.isEmpty()) {
            dispatchCounterOpdVisits(patient, opdLines, finalInv.id(), finalInv.invoiceNumber(), baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        // 6. Dispatch Physiotherapy OPD Visit / Therapy Session(s) to Physio Workspace (linked to invoiceId — zero double GL!)
        if (!physioLines.isEmpty()) {
            dispatchCounterPhysioOrders(patient, physioLines, finalInv.id(), finalInv.invoiceNumber(), baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        // 7. Dispatch Dental OPD Visit / Treatment Session(s) to Dental Workspace (linked to invoiceId — zero double GL!)
        if (!dentalLines.isEmpty()) {
            dispatchCounterDentalOrders(patient, dentalLines, finalInv.id(), finalInv.invoiceNumber(), baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        // 8. Dispatch Dermatology Visit / Procedure Session(s) to Dermatology Workspace (linked to invoiceId — zero double GL!)
        if (!dermLines.isEmpty()) {
            dispatchCounterDermOrders(patient, dermLines, finalInv.id(), finalInv.invoiceNumber(), baseNotes, fullyPaid, deptPayStatus, primaryMethod);
        }

        return finalInv;
    }

    private void dispatchCounterDentalOrders(Patient patient, List<QuickBillLine> dentalLines,
                                             Long invoiceId, String invoiceNumber, String notes,
                                             boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        LocalDate today = appClock.today();
        Integer ageY = patient.getDateOfBirth() != null ? java.time.Period.between(patient.getDateOfBirth(), today).getYears() : null;
        String ageGender = (ageY != null ? ageY + "Y" : "") + (patient.getGender() != null ? " / " + patient.getGender() : "");
        for (QuickBillLine l : dentalLines) {
            String rawCode = l.code() != null ? l.code().trim() : "";
            int qty = Math.max(1, l.quantity());
            BigDecimal gross = nvl(l.unitPrice()).multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
            BigDecimal disc = nvl(l.lineDiscount()).min(gross).setScale(2, RoundingMode.HALF_UP);
            BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO);

            if ("DENT-OPD".equalsIgnoreCase(rawCode)) {
                DentalVisit v = new DentalVisit();
                v.setVisitNumber("DENT-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DENTAL_VISIT")));
                v.setVisitDate(today);
                v.setPatientId(patient.getId());
                v.setPatientName(patient.getFullName());
                v.setPatientMrn(patient.getMrn());
                v.setPatientPhone(patient.getPhone());
                v.setPatientAgeGender(ageGender);
                v.setDoctorName("Dentist");
                v.setStatus("CHECKED_IN");
                v.setVisitType("CONSULTATION");
                v.setChiefComplaint(notes);
                v.setConsultationFee(net);
                v.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
                v.setPaymentStatus(paymentStatus);
                v.setPaymentMethod(method != null ? method.name() : "CASH");
                v.setInvoiceId(invoiceId);
                v.setInvoiceNumber(invoiceNumber);
                dentalVisitRepository.save(v);
            } else {
                DentalProcedureCatalog cat = l.sourceId() != null
                        ? dentalProcedureCatalogRepository.findById(l.sourceId()).orElse(null)
                        : null;
                DentalTreatmentSession s = new DentalTreatmentSession();
                s.setSessionNumber("DT-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DENTAL_TREATMENT")));
                s.setPatientId(patient.getId());
                s.setPatientName(patient.getFullName());
                s.setPatientMrn(patient.getMrn());
                s.setProcedureId(cat != null ? cat.getId() : l.sourceId());
                s.setProcedureName(cat != null ? cat.getName() : (l.name() != null ? l.name().trim() : rawCode));
                s.setCategory(cat != null && StringUtils.hasText(cat.getCategory()) ? cat.getCategory() : "RESTORATIVE");
                s.setScheduledDate(today);
                s.setStatus("SCHEDULED");
                s.setClinicalNotes(notes);
                s.setFeeAmount(gross);
                s.setDiscountAmount(disc);
                s.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
                s.setPaymentStatus(paymentStatus);
                s.setPaymentMethod(method != null ? method.name() : "CASH");
                s.setInvoiceId(invoiceId);
                s.setInvoiceNumber(invoiceNumber);
                dentalTreatmentRepository.save(s);
            }
        }
    }

    private void dispatchCounterDermOrders(Patient patient, List<QuickBillLine> dermLines,
                                           Long invoiceId, String invoiceNumber, String notes,
                                           boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        LocalDate today = appClock.today();
        Integer ageY = patient.getDateOfBirth() != null ? java.time.Period.between(patient.getDateOfBirth(), today).getYears() : null;
        String ageGender = (ageY != null ? ageY + "Y" : "") + (patient.getGender() != null ? " / " + patient.getGender() : "");
        for (QuickBillLine l : dermLines) {
            String rawCode = l.code() != null ? l.code().trim() : "";
            int qty = Math.max(1, l.quantity());
            BigDecimal gross = nvl(l.unitPrice()).multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
            BigDecimal disc = nvl(l.lineDiscount()).min(gross).setScale(2, RoundingMode.HALF_UP);
            BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO);

            if ("DERM-OPD".equalsIgnoreCase(rawCode)) {
                DermVisit v = new DermVisit();
                v.setVisitNumber("DERM-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DERM_VISIT")));
                v.setVisitDate(today);
                v.setPatientId(patient.getId());
                v.setPatientName(patient.getFullName());
                v.setPatientMrn(patient.getMrn());
                v.setPatientPhone(patient.getPhone());
                v.setPatientAgeGender(ageGender);
                v.setDoctorName("Dermatologist");
                v.setStatus("CHECKED_IN");
                v.setVisitType("CONSULTATION");
                v.setChiefComplaint(notes);
                v.setConsultationFee(net);
                v.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
                v.setPaymentStatus(paymentStatus);
                v.setPaymentMethod(method != null ? method.name() : "CASH");
                v.setInvoiceId(invoiceId);
                v.setInvoiceNumber(invoiceNumber);
                dermVisitRepository.save(v);
            } else {
                DermProcedureCatalog cat = l.sourceId() != null
                        ? dermProcedureCatalogRepository.findById(l.sourceId()).orElse(null)
                        : null;
                DermProcedureSession s = new DermProcedureSession();
                s.setSessionNumber("DSES-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("DERM_SESSION")));
                s.setPatientId(patient.getId());
                s.setPatientName(patient.getFullName());
                s.setPatientMrn(patient.getMrn());
                s.setProcedureId(cat != null ? cat.getId() : l.sourceId());
                s.setProcedureName(cat != null ? cat.getName() : (l.name() != null ? l.name().trim() : rawCode));
                s.setCategory(cat != null && StringUtils.hasText(cat.getCategory()) ? cat.getCategory() : "LASER");
                s.setScheduledDate(today);
                s.setStatus("SCHEDULED");
                s.setPostCareNotes(notes);
                s.setFeeAmount(gross);
                s.setDiscountAmount(disc);
                s.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
                s.setPaymentStatus(paymentStatus);
                s.setPaymentMethod(method != null ? method.name() : "CASH");
                s.setInvoiceId(invoiceId);
                s.setInvoiceNumber(invoiceNumber);
                dermSessionRepository.save(s);
            }
        }
    }

    private void dispatchCounterPhysioOrders(Patient patient, List<QuickBillLine> physioLines,
                                             Long invoiceId, String invoiceNumber, String notes,
                                             boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        LocalDate today = LocalDate.now();
        List<QuickBillLine> modalityLines = new ArrayList<>();
        for (QuickBillLine l : physioLines) {
            if ("PHYS-OPD".equalsIgnoreCase(l.code() != null ? l.code().trim() : "")) {
                PhysioVisit v = new PhysioVisit();
                v.setVisitNumber("PHYS-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_VISIT")));
                v.setVisitDate(today);
                Integer maxToken = physioVisitRepository.findMaxTokenForDate(today);
                v.setTokenNumber((maxToken != null ? maxToken : 0) + 1);
                v.setPatientId(patient.getId());
                v.setPatientName(patient.getFullName());
                v.setPatientMrn(patient.getMrn());
                v.setPatientPhone(patient.getPhone());
                Integer ageY = patient.getDateOfBirth() != null ? java.time.Period.between(patient.getDateOfBirth(), today).getYears() : null;
                v.setPatientAgeGender((ageY != null ? ageY + "Y" : "") + (patient.getGender() != null ? " / " + patient.getGender() : ""));
                v.setDoctorName("Physiotherapist");
                v.setStatus("WAITING");
                v.setVisitType("NEW_CONSULTATION");
                v.setChiefComplaint(notes);
                BigDecimal gross = nvl(l.unitPrice()).multiply(BigDecimal.valueOf(Math.max(1, l.quantity()))).setScale(2, RoundingMode.HALF_UP);
                BigDecimal disc = nvl(l.lineDiscount()).min(gross).setScale(2, RoundingMode.HALF_UP);
                BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO);
                v.setConsultationFee(gross);
                v.setDiscountAmount(disc);
                v.setNetFee(net);
                v.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
                v.setPaymentStatus(paymentStatus);
                v.setPaymentMethod(method != null ? method.name() : "CASH");
                v.setInvoiceId(invoiceId);
                v.setInvoiceNumber(invoiceNumber);
                physioVisitRepository.save(v);
            } else {
                modalityLines.add(l);
            }
        }

        if (!modalityLines.isEmpty()) {
            PhysioSession s = new PhysioSession();
            s.setSessionNumber("PSES-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_SESSION")));
            s.setSessionDate(today);
            s.setPatientId(patient.getId());
            s.setPatientName(patient.getFullName());
            s.setPatientMrn(patient.getMrn());
            s.setPatientPhone(patient.getPhone());
            s.setTherapistName("Physiotherapist");
            s.setStatus("COMPLETED");
            s.setCareSetting("CLINIC");
            s.setSessionNotes(notes);

            BigDecimal gross = BigDecimal.ZERO;
            BigDecimal disc = BigDecimal.ZERO;
            for (QuickBillLine l : modalityLines) {
                PhysioModalityCatalog cat = l.sourceId() != null
                        ? physioCatalogRepository.findById(l.sourceId()).orElse(null)
                        : null;
                String rawCode = l.code() != null ? l.code().trim().toUpperCase() : "PHYS";
                String tier = "P1";
                for (String t : List.of("P6", "P5", "P4", "P3", "P2", "P1")) {
                    if (rawCode.endsWith("-" + t)) {
                        tier = t;
                        break;
                    }
                }
                int qty = Math.max(1, l.quantity());
                BigDecimal unit = nvl(l.unitPrice()).setScale(2, RoundingMode.HALF_UP);
                BigDecimal lineTotal = unit.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);

                PhysioSessionItem item = new PhysioSessionItem();
                item.setModalityId(cat != null ? cat.getId() : l.sourceId());
                item.setModalityCode(cat != null ? cat.getCode() : rawCode);
                item.setModalityName(cat != null ? cat.getName() : (l.name() != null ? l.name().trim() : rawCode));
                item.setTierCode(tier);
                item.setDurationMin(cat != null ? cat.getDefaultDurationMin() : 20);
                item.setUnitPrice(unit);
                item.setQuantity(qty);
                item.setLineTotal(lineTotal);
                s.addItem(item);

                gross = gross.add(lineTotal);
                disc = disc.add(nvl(l.lineDiscount()));
            }
            BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            s.setGrossAmount(gross.setScale(2, RoundingMode.HALF_UP));
            s.setDiscountAmount(disc.min(gross).setScale(2, RoundingMode.HALF_UP));
            s.setNetAmount(net);
            s.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
            s.setPaymentStatus(paymentStatus);
            s.setPaymentMethod(method != null ? method.name() : "CASH");
            s.setInvoiceId(invoiceId);
            s.setInvoiceNumber(invoiceNumber);
            physioSessionRepository.save(s);
        }
    }

    private Long resolveLabTestId(QuickBillLine line) {
        if (line.sourceId() != null) return line.sourceId();
        return labTestRepository.findByCodeIgnoreCase(line.code().trim()).map(LabTest::getId).orElse(null);
    }

    private void dispatchCounterRadiologyOrder(Patient patient, List<QuickBillLine> radLines, String notes,
                                               boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        RadiologyOrder ord = new RadiologyOrder();
        String yr = String.valueOf(appClock.today().getYear());
        long seq = sequenceService.next("RAD_ORDER_" + yr);
        ord.setOrderNumber(String.format("RAD-%s-%04d", yr, seq));
        ord.setPatientId(patient.getId());
        ord.setPatientName(patient.getFullName());
        ord.setPatientMrn(patient.getMrn());
        ord.setPatientPhone(patient.getPhone());
        ord.setUrgency("ROUTINE");
        ord.setStatus("ORDERED");
        ord.setNotes(notes);

        BigDecimal total = BigDecimal.ZERO;
        for (QuickBillLine l : radLines) {
            RadiologyProcedure proc = l.sourceId() != null
                    ? radiologyProcedureRepository.findById(l.sourceId()).orElse(null)
                    : radiologyProcedureRepository.findByCode(l.code().trim()).orElse(null);
            BigDecimal lineNet = nvl(l.unitPrice()).multiply(BigDecimal.valueOf(Math.max(1, l.quantity())))
                    .subtract(nvl(l.lineDiscount())).max(BigDecimal.ZERO);
            RadiologyOrderItem item = new RadiologyOrderItem();
            item.setProcedureId(proc != null ? proc.getId() : 0L);
            item.setProcedureCode(proc != null ? proc.getCode() : l.code().trim());
            item.setProcedureName(l.name().trim());
            item.setModalityCode(proc != null && StringUtils.hasText(proc.getModalityCode()) ? proc.getModalityCode() : "XR");
            item.setPrice(lineNet);
            item.setStatus("PENDING");
            ord.addItem(item);
            total = total.add(lineNet);
        }
        ord.setTotalAmount(total);
        ord.setPaidAmount(fullyPaid ? total : BigDecimal.ZERO);
        ord.setPaymentStatus(paymentStatus);
        if (fullyPaid) {
            ord.setPaymentMethod(method.name());
            ord.setPaidAt(appClock.instant());
        }
        radiologyOrderRepository.save(ord);
    }

    private void dispatchCounterProcedureOrders(Patient patient, List<QuickBillLine> procLines,
                                                Long invoiceId, String invoiceNumber, String notes,
                                                boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        LocalDate today = appClock.today();
        String yr = String.valueOf(today.getYear());
        for (QuickBillLine l : procLines) {
            OpdProcedureCatalog cat = l.sourceId() != null
                    ? opdProcedureCatalogRepository.findById(l.sourceId()).orElse(null)
                    : opdProcedureCatalogRepository.findByCodeIgnoreCase(l.code().trim()).orElse(null);
            OpdProcedureOrder ord = new OpdProcedureOrder();
            long seq = sequenceService.next("OPD_PROC_" + yr);
            ord.setOrderNumber(String.format("PROC-%s-%04d", yr, seq));
            ord.setOrderDate(today);
            ord.setPatientId(patient.getId());
            ord.setPatientName(patient.getFullName());
            ord.setPatientMrn(patient.getMrn());
            ord.setPatientPhone(patient.getPhone());
            if (cat != null) {
                ord.setProcedureId(cat.getId());
                ord.setProcedureCode(cat.getCode());
                ord.setCategory(cat.getCategory());
                ord.setDepartmentName(cat.getDepartmentName());
            } else {
                ord.setProcedureCode(l.code().trim());
                ord.setCategory("NURSING");
            }
            ord.setProcedureName(l.name().trim());
            ord.setPerformedBy(CurrentUser.username());
            int qty = Math.max(1, l.quantity());
            BigDecimal gross = nvl(l.unitPrice()).multiply(BigDecimal.valueOf(qty));
            BigDecimal disc = nvl(l.lineDiscount()).min(gross);
            BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO);
            ord.setQuantity(qty);
            ord.setUnitPrice(nvl(l.unitPrice()));
            ord.setDiscountAmount(disc);
            ord.setNetAmount(net);
            ord.setPaidAmount(fullyPaid ? net : BigDecimal.ZERO);
            ord.setPaymentStatus(paymentStatus);
            ord.setPaymentMethod(method.name());
            ord.setStatus("ORDERED");
            ord.setInvoiceId(invoiceId);
            ord.setInvoiceNumber(invoiceNumber);
            ord.setClinicalNotes(notes);
            opdProcedureOrderRepository.save(ord);
        }
    }

    private void dispatchCounterOpdVisits(Patient patient, List<QuickBillLine> opdLines,
                                          Long invoiceId, String invoiceNumber, String notes,
                                          boolean fullyPaid, String paymentStatus, PaymentMethod method) {
        for (QuickBillLine l : opdLines) {
            Long docId = l.sourceId();
            if (docId == null && l.code() != null && l.code().matches("OPD-(CON|FUP)-\\d+")) {
                try {
                    docId = Long.parseLong(l.code().substring(l.code().lastIndexOf('-') + 1));
                } catch (NumberFormatException ignored) {}
            }
            Doctor doc = docId != null ? doctorRepository.findById(docId).orElse(null) : null;
            String visitType = (l.code() != null && l.code().startsWith("OPD-FUP-")) ? "FOLLOW_UP" : "NEW";
            BigDecimal fee = nvl(l.unitPrice());
            BigDecimal disc = nvl(l.lineDiscount()).min(fee);

            OpdDtos.OpdVisitResponse created = opdService.createVisit(new OpdDtos.CreateVisitRequest(
                    patient.getId(),
                    patient.getFullName(),
                    patient.getMrn(),
                    patient.getPhone(),
                    null,
                    doc != null ? doc.getId() : null,
                    doc != null ? doc.getFullName() : l.name().replace("OPD Consultation — ", "").replace("OPD Follow-Up — ", ""),
                    doc != null ? doc.getNmcNumber() : null,
                    doc != null ? doc.getSpecialization() : "OPD",
                    null,
                    null,
                    visitType,
                    "ROUTINE",
                    notes,
                    fee,
                    disc,
                    false,
                    null,
                    notes
            ));
            opdVisitRepository.findById(created.id()).ifPresent(v -> {
                v.setInvoiceId(invoiceId);
                v.setInvoiceNumber(invoiceNumber);
                v.setPaidAmount(fullyPaid ? nvl(v.getNetFee()) : BigDecimal.ZERO);
                v.setPaymentStatus(paymentStatus);
                v.setPaymentMethod(method.name());
                if (fullyPaid) v.setPaidAt(appClock.instant());
                opdVisitRepository.save(v);
            });
        }
    }

    /**
     * Collects one or multiple split payment tenders against an existing unpaid invoice.
     */
    @Transactional
    public BillingDtos.Detail collectSplit(Long invoiceId, CollectSplitRequest req) {
        BillingDtos.Detail latest = null;
        for (SplitPaymentTender tender : req.payments()) {
            if (tender.amount() == null || tender.amount().signum() <= 0) continue;
            latest = invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                    tender.amount(),
                    tender.method(),
                    tender.reference(),
                    tender.note()
            ));
        }
        return latest != null ? latest : invoiceService.get(invoiceId);
    }

    /**
     * Unified live Billing Counter Queue:
     * Pulls ALL unbilled doctor-assigned orders (Lab, Radiology, Minor OPD Procedures, OPD Visits,
     * Dental Visits/Treatments, Dermatology Visits/Sessions) plus all existing unpaid/partial Invoices.
     */
    @Transactional(readOnly = true)
    public List<PendingDueItem> pendingDues(String query) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        PageRequest limit = PageRequest.of(0, 100);
        List<PendingDueItem> all = new ArrayList<>();

        // 1. Unbilled Lab Orders (Doctor Desk or Front Desk draft/confirmed orders without issued invoice)
        for (LabOrder o : labOrderRepository.findUnbilledForCounter(normalized, limit)) {
            String tests = o.getItems().stream()
                    .map(LabOrderItem::getTestName)
                    .filter(StringUtils::hasText)
                    .collect(Collectors.joining(", "));
            if (tests.isBlank()) tests = "Pathology Lab Order";
            all.add(new PendingDueItem(
                    "LAB_ORDER",
                    o.getId(),
                    o.getOrderNumber(),
                    o.getPatient() != null ? o.getPatient().getId() : null,
                    o.getPatient() != null ? o.getPatient().getFullName() : "—",
                    o.getPatient() != null ? o.getPatient().getMrn() : null,
                    o.getPatient() != null ? o.getPatient().getPhone() : null,
                    "LAB",
                    tests,
                    o.getReferringDoctor() != null ? o.getReferringDoctor().getFullName() : null,
                    o.getStatus().name(),
                    nvl(o.getTotalAmount()),
                    BigDecimal.ZERO,
                    nvl(o.getTotalAmount()),
                    o.getOrderedAt() != null ? o.getOrderedAt() : o.getCreatedAt()
            ));
        }

        // 2. Unbilled Minor OPD Procedures (ECG, Dressing, Nebulization, Injections, Suturing, etc.)
        for (OpdProcedureOrder p : opdProcedureOrderRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(p.getNetAmount());
            BigDecimal paid = nvl(p.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "OPD_PROCEDURE",
                    p.getId(),
                    p.getOrderNumber(),
                    p.getPatientId(),
                    p.getPatientName(),
                    p.getPatientMrn(),
                    p.getPatientPhone(),
                    "PROCEDURE",
                    p.getProcedureName() + (p.getQuantity() > 1 ? " × " + p.getQuantity() : ""),
                    p.getDoctorName(),
                    p.getStatus(),
                    net,
                    paid,
                    bal,
                    p.getCreatedAt()
            ));
        }

        // 3. Unpaid Radiology Orders (X-Ray, USG, CT, MRI ordered from Doctor Desk or Radiology)
        for (RadiologyOrder r : radiologyOrderRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal total = nvl(r.getTotalAmount());
            BigDecimal paid = nvl(r.getPaidAmount());
            BigDecimal bal = total.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String scans = r.getItems().stream()
                    .map(it -> it.getProcedureName())
                    .filter(StringUtils::hasText)
                    .collect(Collectors.joining(", "));
            if (scans.isBlank()) scans = "Radiology Study";
            all.add(new PendingDueItem(
                    "RADIOLOGY_ORDER",
                    r.getId(),
                    r.getOrderNumber(),
                    r.getPatientId(),
                    r.getPatientName(),
                    r.getPatientMrn(),
                    r.getPatientPhone(),
                    "RADIOLOGY",
                    scans,
                    r.getReferringDoctorName(),
                    r.getStatus(),
                    total,
                    paid,
                    bal,
                    r.getCreatedAt()
            ));
        }

        // 4. Unpaid OPD Consultations
        if (ivfCycleRepository != null && ivfCoupleRepository != null) {
            Map<Long, IvfCouple> ivfCoupleMap = ivfCoupleRepository.findAllByOrderByIdDesc().stream()
                    .collect(Collectors.toMap(IvfCouple::getId, c -> c, (a, b) -> a));
            for (IvfCycle cy : ivfCycleRepository.findAllByOrderByIdDesc()) {
                if ("CANCELLED".equalsIgnoreCase(cy.getStatus())) continue;
                BigDecimal pkg = nvl(cy.getPackageAmount());
                BigDecimal paid = nvl(cy.getPaidAmount());
                BigDecimal bal = pkg.subtract(paid).max(BigDecimal.ZERO);
                if (bal.signum() <= 0) continue;
                IvfCouple cpl = ivfCoupleMap.get(cy.getCoupleId());
                String name = cpl != null
                        ? (StringUtils.hasText(cpl.getMaleName()) ? cpl.getFemaleName() + " & " + cpl.getMaleName() : cpl.getFemaleName())
                        : "IVF Couple";
                if (StringUtils.hasText(normalized)) {
                    String hay = (name + " " + cy.getCycleNumber() + " " + (cpl != null ? String.valueOf(cpl.getCoupleCode()) : "")
                            + " " + (cpl != null ? String.valueOf(cpl.getFemalePhone()) : "")).toLowerCase();
                    if (!hay.contains(normalized.toLowerCase())) continue;
                }
                all.add(new PendingDueItem(
                        "IVF_CYCLE",
                        cy.getId(),
                        cy.getCycleNumber(),
                        cpl != null ? cpl.getFemalePatientId() : null,
                        name,
                        cpl != null ? cpl.getFemaleMrn() : null,
                        cpl != null ? cpl.getFemalePhone() : null,
                        "IVF",
                        "IVF Package (" + cy.getCycleType().replace("_", " ") + " · " + cy.getProtocolType().replace("_", " ") + ")",
                        cpl != null ? cpl.getAssignedSpecialist() : null,
                        cy.getStatus(),
                        pkg,
                        paid,
                        bal,
                        cy.getCreatedAt()
                ));
            }
        }

        for (OpdVisit v : opdVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(v.getNetFee());
            BigDecimal paid = nvl(v.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "OPD_VISIT",
                    v.getId(),
                    v.getVisitNumber(),
                    v.getPatientId(),
                    v.getPatientName(),
                    v.getPatientMrn(),
                    v.getPatientPhone(),
                    "OPD",
                    "OPD Consultation (" + (v.getVisitType() != null ? v.getVisitType() : "NEW") + ")",
                    v.getDoctorName(),
                    v.getStatus(),
                    net,
                    paid,
                    bal,
                    v.getCreatedAt()
            ));
        }

        // 5. Unpaid Dental Visits & Treatments
        for (DentalVisit dv : dentalVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal fee = nvl(dv.getConsultationFee());
            BigDecimal paid = nvl(dv.getPaidAmount());
            BigDecimal bal = fee.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DENTAL_VISIT",
                    dv.getId(),
                    dv.getVisitNumber(),
                    dv.getPatientId(),
                    dv.getPatientName(),
                    dv.getPatientMrn(),
                    dv.getPatientPhone(),
                    "DENTAL",
                    "Dental Consultation",
                    dv.getDoctorName(),
                    dv.getStatus(),
                    fee,
                    paid,
                    bal,
                    dv.getCreatedAt()
            ));
        }
        for (DentalTreatmentSession dt : dentalTreatmentRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(dt.getFeeAmount()).subtract(nvl(dt.getDiscountAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = nvl(dt.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String desc = dt.getProcedureName()
                    + (StringUtils.hasText(dt.getToothNumbers()) ? " (#" + dt.getToothNumbers() + ")" : "");
            all.add(new PendingDueItem(
                    "DENTAL_TREATMENT",
                    dt.getId(),
                    dt.getSessionNumber(),
                    dt.getPatientId(),
                    dt.getPatientName(),
                    dt.getPatientMrn(),
                    null,
                    "DENTAL",
                    desc,
                    null,
                    dt.getStatus(),
                    net,
                    paid,
                    bal,
                    dt.getCreatedAt()
            ));
        }

        // 6. Unpaid Dermatology Visits & Sessions
        for (DermVisit dv : dermVisitRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal fee = nvl(dv.getConsultationFee());
            BigDecimal paid = nvl(dv.getPaidAmount());
            BigDecimal bal = fee.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DERM_VISIT",
                    dv.getId(),
                    dv.getVisitNumber(),
                    dv.getPatientId(),
                    dv.getPatientName(),
                    dv.getPatientMrn(),
                    dv.getPatientPhone(),
                    "DERMATOLOGY",
                    "Dermatology Consultation",
                    dv.getDoctorName(),
                    dv.getStatus(),
                    fee,
                    paid,
                    bal,
                    dv.getCreatedAt()
            ));
        }
        for (DermProcedureSession ds : dermSessionRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(ds.getFeeAmount()).subtract(nvl(ds.getDiscountAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = nvl(ds.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DERM_SESSION",
                    ds.getId(),
                    ds.getSessionNumber(),
                    ds.getPatientId(),
                    ds.getPatientName(),
                    ds.getPatientMrn(),
                    null,
                    "DERMATOLOGY",
                    ds.getProcedureName(),
                    ds.getPerformedBy(),
                    ds.getStatus(),
                    net,
                    paid,
                    bal,
                    ds.getCreatedAt()
            ));
        }
        for (DermHairTransplant ht : dermHairTransplantRepository.findUnbilledUnpaidForCounter(normalized, limit)) {
            BigDecimal fee = nvl(ht.getPackageFee());
            BigDecimal paid = nvl(ht.getPaidAmount());
            BigDecimal bal = fee.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "DERM_HAIR_TRANSPLANT",
                    ht.getId(),
                    ht.getCaseNumber(),
                    ht.getPatientId(),
                    ht.getPatientName(),
                    ht.getPatientMrn(),
                    ht.getPatientPhone(),
                    "DERMATOLOGY",
                    "Hair Transplant (" + ht.getTechnique() + " · " + ht.getTotalGrafts() + " grafts)",
                    ht.getLeadSurgeon(),
                    ht.getStatus(),
                    fee,
                    paid,
                    bal,
                    ht.getCreatedAt()
            ));
        }

        // 6b. Unpaid Pharmacy Credit Sales
        for (PharmacySale ps : pharmacySaleRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(ps.getNetTotal());
            BigDecimal paid = nvl(ps.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "PHARMACY_SALE",
                    ps.getId(),
                    ps.getInvoiceNumber(),
                    ps.getPatient() != null ? ps.getPatient().getId() : null,
                    ps.getCustomerName() != null && !ps.getCustomerName().isBlank() ? ps.getCustomerName() : "Walk-in Customer",
                    ps.getPatient() != null ? ps.getPatient().getMrn() : null,
                    ps.getCustomerPhone(),
                    "PHARMACY",
                    "Pharmacy Credit Bill",
                    ps.getDoctorName(),
                    ps.getStatus(),
                    net,
                    paid,
                    bal,
                    ps.getCreatedAt()
            ));
        }

        // 6b-rx. Pending Doctor e-Prescriptions (awaiting dispensing at Pharmacy POS)
        for (PharmacyPrescription rx : pharmacyPrescriptionRepository.findPendingForCounter(normalized, limit)) {
            String meds = rx.getItems() == null || rx.getItems().isEmpty()
                    ? "Doctor e-Prescription"
                    : rx.getItems().stream()
                    .map(it -> it.getItemName() + " ×" + (it.getQuantityPrescribed() != null ? it.getQuantityPrescribed() : 1))
                    .limit(4)
                    .collect(java.util.stream.Collectors.joining(", "))
                    + (rx.getItems().size() > 4 ? " +" + (rx.getItems().size() - 4) + " more" : "");
            String deptTag = rx.getDepartment() != null && !rx.getDepartment().isBlank() ? rx.getDepartment() : "OPD";
            all.add(new PendingDueItem(
                    "PHARMACY_RX",
                    rx.getId(),
                    rx.getPrescriptionNumber(),
                    rx.getPatientId(),
                    rx.getPatientName(),
                    rx.getPatientMrn(),
                    rx.getPatientPhone(),
                    "PHARMACY",
                    "e-Rx (" + deptTag + "): " + meds,
                    rx.getDoctorName(),
                    rx.getStatus(),
                    BigDecimal.ZERO,
                    BigDecimal.ZERO,
                    BigDecimal.ZERO,
                    rx.getCreatedAt()
            ));
        }

        // 6c. Unpaid IPD Admissions / Inpatient Folio Dues
        for (IpdAdmission adm : ipdAdmissionRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(adm.getRunningChargesTotal()).subtract(nvl(adm.getDiscountAmount())).max(BigDecimal.ZERO);
            BigDecimal paid = nvl(adm.getTotalDepositsPaid());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String desc = adm.getFinalBillNumber() != null && !adm.getFinalBillNumber().isBlank()
                    ? "IPD Discharge Bill (" + adm.getFinalBillNumber() + ")"
                    : "IPD Inpatient Charges";
            all.add(new PendingDueItem(
                    "IPD_ADMISSION",
                    adm.getId(),
                    adm.getAdmissionNumber(),
                    adm.getPatientId(),
                    adm.getPatientName(),
                    adm.getPatientMrn(),
                    null,
                    "IPD",
                    desc,
                    adm.getAttendingDoctorName(),
                    adm.getStatus(),
                    net,
                    paid,
                    bal,
                    adm.getAdmissionDate() != null ? adm.getAdmissionDate() : adm.getCreatedAt()
            ));
        }

        // 6d. Unpaid Physiotherapy OPD Visits & Therapy Sessions
        for (PhysioVisit pv : physioVisitRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(pv.getNetFee());
            BigDecimal paid = nvl(pv.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "PHYSIO_VISIT",
                    pv.getId(),
                    pv.getVisitNumber(),
                    pv.getPatientId(),
                    pv.getPatientName(),
                    pv.getPatientMrn(),
                    pv.getPatientPhone(),
                    "PHYSIOTHERAPY",
                    "Physiotherapy OPD Consultation" + (pv.getBodyRegion() != null && !pv.getBodyRegion().isBlank() ? " (" + pv.getBodyRegion() + ")" : ""),
                    pv.getDoctorName(),
                    pv.getStatus(),
                    net,
                    paid,
                    bal,
                    pv.getCreatedAt()
            ));
        }
        for (PhysioSession ps : physioSessionRepository.findUnpaidForCounter(normalized, limit)) {
            BigDecimal net = nvl(ps.getNetAmount());
            BigDecimal paid = nvl(ps.getPaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            String modList = ps.getItems() == null || ps.getItems().isEmpty()
                    ? "Physiotherapy Session"
                    : ps.getItems().stream()
                    .map(it -> it.getModalityCode() + " (" + it.getTierCode() + ")")
                    .limit(4)
                    .collect(Collectors.joining(", "));
            all.add(new PendingDueItem(
                    "PHYSIO_SESSION",
                    ps.getId(),
                    ps.getSessionNumber(),
                    ps.getPatientId(),
                    ps.getPatientName(),
                    ps.getPatientMrn(),
                    ps.getPatientPhone(),
                    "PHYSIOTHERAPY",
                    "Therapy Session: " + modList,
                    ps.getTherapistName(),
                    ps.getStatus(),
                    net,
                    paid,
                    bal,
                    ps.getCreatedAt()
            ));
        }

        for (PhysioTreatmentPlan pp : physioPlanRepository.findUnpaidPackagesForCounter(normalized, limit)) {
            BigDecimal net = nvl(pp.getPackageNetAmount());
            BigDecimal paid = nvl(pp.getPackagePaidAmount());
            BigDecimal bal = net.subtract(paid).max(BigDecimal.ZERO);
            if (bal.signum() <= 0) continue;
            all.add(new PendingDueItem(
                    "PHYSIO_PLAN",
                    pp.getId(),
                    pp.getPlanNumber(),
                    pp.getPatientId(),
                    pp.getPatientName(),
                    pp.getPatientMrn(),
                    pp.getPatientPhone(),
                    "PHYSIOTHERAPY",
                    "Prepaid Rehab Package (" + pp.getPlannedSessions() + " sessions): " + pp.getDiagnosis(),
                    pp.getTherapistName(),
                    pp.getStatus(),
                    net,
                    paid,
                    bal,
                    pp.getCreatedAt()
            ));
        }

        // 7. Already-issued unpaid / partially paid Invoices
        for (Invoice i : invoiceRepository.findPendingDueInvoices(normalized, limit)) {
            all.add(new PendingDueItem(
                    "INVOICE",
                    i.getId(),
                    i.getInvoiceNumber() != null ? i.getInvoiceNumber() : ("#" + i.getId()),
                    i.getPatient() != null ? i.getPatient().getId() : null,
                    i.getPatient() != null ? i.getPatient().getFullName() : "—",
                    i.getPatient() != null ? i.getPatient().getMrn() : null,
                    i.getPatient() != null ? i.getPatient().getPhone() : null,
                    i.getSourceModule() != null ? i.getSourceModule() : "LAB",
                    i.getSourceReference() != null ? i.getSourceReference() : (i.getNotes() != null ? i.getNotes() : "Issued Invoice"),
                    null,
                    i.getStatus().name(),
                    i.payableAmount(),
                    i.netPaid(),
                    i.balance(),
                    i.getIssuedAt() != null ? i.getIssuedAt() : i.getCreatedAt()
            ));
        }

        all.sort(Comparator.comparing(PendingDueItem::createdAt, Comparator.nullsLast(Comparator.reverseOrder())));
        return all;
    }

    /**
     * Atomically settles one or more selected doctor-assigned clinical orders and/or unpaid invoices
     * for a patient using split payment tenders (Cash / QR / Card / Bank / Cheque).
     * Automatically confirms draft Lab Orders, issues official IRD invoices, marks clinical records PAID,
     * avoids double GL posting, and returns a unified counter receipt + invoice details.
     */
    @Transactional
    public SettleItemsResponse settleItems(SettleItemsRequest req) {
        List<MutableTender> pool = new ArrayList<>();
        if (req.payments() != null) {
            for (SplitPaymentTender t : req.payments()) {
                if (t.amount() != null && t.amount().signum() > 0) {
                    pool.add(new MutableTender(t.amount(), t.method(), t.reference(), t.note()));
                }
            }
        }
        DiscountType discType = req.discountType() != null ? req.discountType() : DiscountType.NONE;
        BigDecimal discVal = req.discountValue() != null ? req.discountValue().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        BigDecimal[] remainingFlatDiscount = {
                discType == DiscountType.AMOUNT ? discVal : BigDecimal.ZERO
        };
        BigDecimal percentDiscount = discType == DiscountType.PERCENT
                ? discVal.min(BigDecimal.valueOf(100))
                : BigDecimal.ZERO;

        String combinedNote = buildCounterNote(req.notes(), req.discountReason(), discType, discVal);

        if (pool.isEmpty() && (discType == DiscountType.NONE || discVal.signum() <= 0)) {
            throw ApiException.badRequest("At least one positive payment tender is required.");
        }

        List<SettledItemResult> results = new ArrayList<>();
        List<BillingDtos.Detail> invoices = new ArrayList<>();
        BigDecimal grandTotalCollected = BigDecimal.ZERO;
        BigDecimal grandTotalDiscount = BigDecimal.ZERO;
        Long patientId = null;
        String patientName = null;
        String patientMrn = null;

        for (SettleItemRef item : req.items()) {
            String kind = item.kind().trim().toUpperCase();
            SettlementOutcome out = switch (kind) {
                case "INVOICE" -> settleInvoice(item.id(), pool);
                case "LAB_ORDER" -> settleLabOrder(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "OPD_PROCEDURE" -> settleOpdProcedure(item.id(), pool, percentDiscount, remainingFlatDiscount, combinedNote);
                case "OPD_VISIT" -> settleOpdVisit(item.id(), pool, percentDiscount, remainingFlatDiscount, combinedNote);
                case "RADIOLOGY_ORDER" -> settleRadiologyOrder(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "DENTAL_VISIT" -> settleDentalVisit(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "DENTAL_TREATMENT" -> settleDentalTreatment(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "DERM_VISIT" -> settleDermVisit(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "DERM_SESSION" -> settleDermSession(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "DERM_HAIR_TRANSPLANT" -> settleDermHairTransplant(item.id(), pool, percentDiscount, remainingFlatDiscount, req.buyerPan(), combinedNote);
                case "PHARMACY_SALE" -> settlePharmacySale(item.id(), pool);
                case "IPD_ADMISSION" -> settleIpdAdmission(item.id(), pool, combinedNote);
                case "PHYSIO_VISIT" -> settlePhysioVisit(item.id(), pool, percentDiscount, remainingFlatDiscount);
                case "PHYSIO_SESSION" -> settlePhysioSession(item.id(), pool, percentDiscount, remainingFlatDiscount);
                case "PHYSIO_PLAN" -> settlePhysioPlan(item.id(), pool, percentDiscount, remainingFlatDiscount);
                case "IVF_CYCLE" -> settleIvfCycle(item.id(), pool, percentDiscount, remainingFlatDiscount);
                default -> throw ApiException.badRequest("Unsupported billing item kind: " + kind);
            };

            if (out != null) {
                results.add(out.result());
                if (out.invoice() != null) invoices.add(out.invoice());
                grandTotalCollected = grandTotalCollected.add(out.result().amountCollected());
                grandTotalDiscount = grandTotalDiscount.add(nvl(out.result().discountApplied()));
                if (patientName == null && out.patientName() != null) {
                    patientId = out.patientId();
                    patientName = out.patientName();
                    patientMrn = out.patientMrn();
                }
            }
        }

        LaboratoryProfile lab = laboratoryProfileService.require();
        String receiptNo = "RCP-" + (appClock.instant().toEpochMilli() % 10_000_000L);
        return new SettleItemsResponse(
                receiptNo,
                patientId,
                patientName != null ? patientName : "Patient",
                patientMrn,
                lab.getName(),
                lab.getAddressLine(),
                lab.getPhone(),
                lab.getPanNumber(),
                grandTotalDiscount,
                grandTotalCollected,
                req.payments() != null ? req.payments() : List.of(),
                results,
                invoices
        );
    }

    private BigDecimal computeItemDiscount(BigDecimal eligibleDue, BigDecimal percentDiscount, BigDecimal[] remainingFlat) {
        if (eligibleDue == null || eligibleDue.signum() <= 0) return BigDecimal.ZERO;
        if (percentDiscount != null && percentDiscount.signum() > 0) {
            return eligibleDue.multiply(percentDiscount)
                    .divide(BigDecimal.valueOf(100), 2, RoundingMode.HALF_UP)
                    .min(eligibleDue);
        }
        if (remainingFlat != null && remainingFlat.length > 0 && remainingFlat[0].signum() > 0) {
            BigDecimal take = remainingFlat[0].min(eligibleDue);
            remainingFlat[0] = remainingFlat[0].subtract(take);
            return take;
        }
        return BigDecimal.ZERO;
    }

    private static String buildCounterNote(String notes, String discountReason, DiscountType type, BigDecimal val) {
        List<String> parts = new ArrayList<>();
        if (type != null && type != DiscountType.NONE && val != null && val.signum() > 0) {
            String tag = type == DiscountType.PERCENT ? (val + "% counter discount") : ("NPR " + val + " counter discount");
            parts.add(StringUtils.hasText(discountReason) ? tag + " (" + discountReason.trim() + ")" : tag);
        }
        if (StringUtils.hasText(notes)) {
            parts.add(notes.trim());
        }
        return parts.isEmpty() ? null : String.join(" · ", parts);
    }

    /**
     * Today's live Billing Counter KPI strip (now includes all unbilled doctor orders).
     */
    @Transactional(readOnly = true)
    public CounterDashboardStats stats() {
        Instant startOfDay = LocalDate.now(NEPAL_ZONE).atStartOfDay(NEPAL_ZONE).toInstant();
        Map<PaymentMethod, BigDecimal> byMethod = new EnumMap<>(PaymentMethod.class);
        for (Object[] row : invoiceRepository.paymentBreakdownSince(startOfDay)) {
            PaymentMethod m = (PaymentMethod) row[0];
            BigDecimal sum = (BigDecimal) row[1];
            byMethod.put(m, sum != null ? sum : BigDecimal.ZERO);
        }
        BigDecimal cash = byMethod.getOrDefault(PaymentMethod.CASH, BigDecimal.ZERO);
        BigDecimal card = byMethod.getOrDefault(PaymentMethod.CARD, BigDecimal.ZERO);
        BigDecimal digital = byMethod.getOrDefault(PaymentMethod.DIGITAL_WALLET, BigDecimal.ZERO)
                .add(byMethod.getOrDefault(PaymentMethod.BANK_TRANSFER, BigDecimal.ZERO));
        BigDecimal total = byMethod.values().stream().reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal refunds = invoiceRepository.refundsSince(startOfDay);

        List<PendingDueItem> allPending = pendingDues(null);
        BigDecimal duesTotal = allPending.stream().map(PendingDueItem::balanceDue).reduce(BigDecimal.ZERO, BigDecimal::add);
        long billsToday = invoiceRepository.countIssuedSince(startOfDay);

        return new CounterDashboardStats(
                total,
                cash,
                digital,
                card,
                refunds != null ? refunds : BigDecimal.ZERO,
                allPending.size(),
                duesTotal,
                (int) billsToday
        );
    }

    // ---- Cashier Shift Management ----

    @Transactional(readOnly = true)
    public ShiftSummary activeShift() {
        String username = CurrentUser.username();
        Optional<BillingCounterShift> opt = shiftRepository
                .findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(username, BillingCounterShift.STATUS_OPEN);
        return opt.map(this::toLiveSummary).orElse(null);
    }

    @Transactional
    public ShiftSummary openShift(OpenShiftRequest req) {
        String username = CurrentUser.username();
        if (shiftRepository.findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(username, BillingCounterShift.STATUS_OPEN).isPresent()) {
            throw ApiException.conflict("You already have an open cashier shift. Close it before opening a new one.");
        }
        BillingCounterShift shift = BillingCounterShift.open(
                CurrentUser.branchId(),
                req.counterName().trim(),
                username,
                username,
                req.openingFloat(),
                appClock.instant()
        );
        BillingCounterShift saved = shiftRepository.save(shift);
        auditService.record("BILLING_COUNTER", "SHIFT_OPEN", "BillingCounterShift", saved.getId(),
                "Opened " + saved.getCounterName() + " shift with float " + saved.getOpeningFloat(), null, null);
        return toLiveSummary(saved);
    }

    @Transactional
    public ShiftSummary closeShift(Long shiftId, CloseShiftRequest req) {
        BillingCounterShift shift = shiftRepository.findById(shiftId)
                .orElseThrow(() -> ApiException.notFound("Cashier shift", shiftId));
        if (!BillingCounterShift.STATUS_OPEN.equals(shift.getStatus())) {
            throw ApiException.conflict("This cashier shift is already closed.");
        }
        Instant now = appClock.instant();
        ShiftTotals totals = computeShiftTotals(shift.getCashierUsername(), shift.getOpenedAt(), now);
        shift.close(
                totals.cash(), totals.card(), totals.wallet(), totals.bank(), totals.cheque(),
                totals.refunds(), totals.txCount(),
                req.countedCash(), req.denominationJson(),
                StringUtils.hasText(req.closingNotes()) ? req.closingNotes().trim() : null,
                now
        );
        BillingCounterShift saved = shiftRepository.save(shift);
        auditService.record("BILLING_COUNTER", "SHIFT_CLOSE", "BillingCounterShift", saved.getId(),
                "Closed " + saved.getCounterName() + " shift. Expected cash: " + saved.getExpectedCash()
                        + ", Counted: " + saved.getCountedCash() + ", Variance: " + saved.getCashVariance(),
                null, null);
        return toClosedSummary(saved);
    }

    @Transactional(readOnly = true)
    public List<ShiftSummary> shiftHistory() {
        return shiftRepository.findTop50ByOrderByOpenedAtDesc().stream()
                .map(s -> BillingCounterShift.STATUS_OPEN.equals(s.getStatus()) ? toLiveSummary(s) : toClosedSummary(s))
                .toList();
    }

    // ---- Settlement Handlers (Zero Double GL) ----

    private static final class MutableTender {
        BigDecimal remaining;
        final PaymentMethod method;
        final String reference;
        final String note;

        MutableTender(BigDecimal amount, PaymentMethod method, String reference, String note) {
            this.remaining = amount;
            this.method = method;
            this.reference = reference;
            this.note = note;
        }
    }

    private record AllocatedSlice(BigDecimal amount, PaymentMethod method, String reference, String note) {}

    private record SettlementOutcome(SettledItemResult result, BillingDtos.Detail invoice,
                                     Long patientId, String patientName, String patientMrn) {}

    private List<AllocatedSlice> allocate(BigDecimal due, List<MutableTender> pool) {
        List<AllocatedSlice> slices = new ArrayList<>();
        BigDecimal need = due;
        for (MutableTender t : pool) {
            if (need.signum() <= 0) break;
            if (t.remaining.signum() <= 0) continue;
            BigDecimal take = need.min(t.remaining);
            slices.add(new AllocatedSlice(take, t.method, t.reference, t.note));
            t.remaining = t.remaining.subtract(take);
            need = need.subtract(take);
        }
        return slices;
    }

    private BillingDtos.Detail applySlicesToInvoice(Long invoiceId, List<AllocatedSlice> slices) {
        BillingDtos.Detail latest = invoiceService.get(invoiceId);
        for (AllocatedSlice s : slices) {
            if (s.amount().signum() <= 0) continue;
            latest = invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                    s.amount(), s.method(), s.reference(),
                    StringUtils.hasText(s.note()) ? s.note() : "Billing Counter"
            ));
        }
        return latest;
    }

    private SettlementOutcome settleInvoice(Long invoiceId, List<MutableTender> pool) {
        BillingDtos.Detail existing = invoiceService.get(invoiceId);
        if (existing.balance().signum() <= 0) return null;
        List<AllocatedSlice> slices = allocate(existing.balance(), pool);
        BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (collected.signum() <= 0) return null;
        BillingDtos.Detail updated = applySlicesToInvoice(invoiceId, slices);
        return new SettlementOutcome(
                new SettledItemResult("INVOICE", invoiceId, updated.invoiceNumber(), "INVOICE",
                        "Invoice " + updated.invoiceNumber(), BigDecimal.ZERO, collected, updated.id(), updated.invoiceNumber()),
                updated, updated.patientId(), updated.patientName(), updated.patientMrn()
        );
    }

    private SettlementOutcome settleLabOrder(Long orderId, List<MutableTender> pool,
                                             BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                             String buyerPan, String counterNote) {
        LabOrder order = labOrderRepository.findDetailedById(orderId)
                .orElseThrow(() -> ApiException.notFound("Lab order", orderId));
        if (order.getStatus() == OrderStatus.CANCELLED) {
            throw ApiException.conflict("Cannot bill a cancelled lab order: " + order.getOrderNumber());
        }
        if (order.getStatus() == OrderStatus.DRAFT) {
            labOrderService.confirm(orderId);
        }
        Optional<Invoice> existingOpt = invoiceRepository.findByOrderId(orderId);
        BillingDtos.Detail invDetail;
        BigDecimal itemDisc = BigDecimal.ZERO;
        if (existingOpt.isEmpty() || existingOpt.get().getStatus() == InvoiceStatus.DRAFT) {
            BillingDtos.Detail draft = existingOpt.isEmpty()
                    ? invoiceService.createFromOrder(orderId)
                    : invoiceService.get(existingOpt.get().getId());
            itemDisc = computeItemDiscount(draft.balance(), percentDiscount, remainingFlat);
            if (itemDisc.signum() > 0 || StringUtils.hasText(buyerPan) || StringUtils.hasText(counterNote)) {
                BigDecimal totalDisc = nvl(draft.discountAmount()).add(itemDisc);
                draft = invoiceService.adjust(draft.id(), new BillingDtos.AdjustInvoiceRequest(
                        totalDisc.signum() > 0 ? DiscountType.AMOUNT : DiscountType.NONE,
                        totalDisc,
                        nvl(draft.taxRate()),
                        counterNote,
                        StringUtils.hasText(buyerPan) ? buyerPan.trim() : draft.buyerPan()
                ));
            }
            invDetail = invoiceService.issue(draft.id());
        } else {
            invDetail = invoiceService.get(existingOpt.get().getId());
        }
        List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
        BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
        if (collected.signum() > 0) {
            invDetail = applySlicesToInvoice(invDetail.id(), slices);
        }
        String tests = order.getItems().stream().map(LabOrderItem::getTestName).collect(Collectors.joining(", "));
        return new SettlementOutcome(
                new SettledItemResult("LAB_ORDER", orderId, order.getOrderNumber(), "LAB",
                        tests.isBlank() ? order.getOrderNumber() : tests,
                        itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                invDetail, invDetail.patientId(), invDetail.patientName(), invDetail.patientMrn()
        );
    }

    private SettlementOutcome settleOpdProcedure(Long procOrderId, List<MutableTender> pool,
                                                 BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                 String counterNote) {
        OpdProcedureOrder ord = TenantGuard.owned(opdProcedureOrderRepository.findById(procOrderId), OpdProcedureOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdProcedureOrder", procOrderId));
        BigDecimal prevNet = nvl(ord.getNetAmount());
        BigDecimal prevPaid = nvl(ord.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && ord.getInvoiceId() == null) {
            BigDecimal nextDisc = nvl(ord.getDiscountAmount()).add(itemDisc);
            BigDecimal gross = nvl(ord.getUnitPrice()).multiply(BigDecimal.valueOf(Math.max(1, ord.getQuantity())));
            BigDecimal nextNet = gross.subtract(nextDisc).max(BigDecimal.ZERO);
            ord.setDiscountAmount(nextDisc);
            ord.setNetAmount(nextNet);
            if (StringUtils.hasText(counterNote)) {
                ord.setClinicalNotes(StringUtils.hasText(ord.getClinicalNotes())
                        ? ord.getClinicalNotes() + " | " + counterNote : counterNote);
            }
            if (prevPaid.compareTo(nextNet) >= 0) {
                ord.setPaymentStatus("PAID");
            }
            ord = opdProcedureOrderRepository.save(ord);
        }

        BigDecimal net = nvl(ord.getNetAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (ord.getPatientId() != null && net.signum() > 0) {
            Long invId = ord.getInvoiceId();
            if (invId == null) {
                OpdProcedureDtos.ProcedureOrderResponse issued = opdProcedureService.issueInvoice(procOrderId);
                invId = issued.invoiceId();
                ord = opdProcedureOrderRepository.findById(procOrderId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                ord.setPaidAmount(nextPaid);
                ord.setPaymentMethod(slices.get(0).method().name());
                ord.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                opdProcedureOrderRepository.save(ord);
            }
            return new SettlementOutcome(
                    new SettledItemResult("OPD_PROCEDURE", procOrderId, ord.getOrderNumber(), "PROCEDURE",
                            ord.getProcedureName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, ord.getPatientId(), ord.getPatientName(), ord.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            opdProcedureService.collectPayment(procOrderId,
                    new OpdProcedureDtos.CollectProcedurePaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("OPD_PROCEDURE", procOrderId, ord.getOrderNumber(), "PROCEDURE",
                        ord.getProcedureName(), itemDisc, collected, null, null),
                null, ord.getPatientId(), ord.getPatientName(), ord.getPatientMrn()
        );
    }

    private SettlementOutcome settleOpdVisit(Long visitId, List<MutableTender> pool,
                                             BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                             String counterNote) {
        OpdVisit visit = TenantGuard.owned(opdVisitRepository.findById(visitId), OpdVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OpdVisit", visitId));
        BigDecimal prevNet = nvl(visit.getNetFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && visit.getInvoiceId() == null) {
            BigDecimal nextDisc = nvl(visit.getDiscountAmount()).add(itemDisc);
            BigDecimal nextNet = nvl(visit.getConsultationFee()).subtract(nextDisc).max(BigDecimal.ZERO);
            visit.setDiscountAmount(nextDisc);
            visit.setNetFee(nextNet);
            if (StringUtils.hasText(counterNote)) {
                visit.setNotes(StringUtils.hasText(visit.getNotes())
                        ? visit.getNotes() + " | " + counterNote : counterNote);
            }
            if (prevPaid.compareTo(nextNet) >= 0) {
                visit.setPaymentStatus("PAID");
            }
            visit = opdVisitRepository.save(visit);
        }

        BigDecimal net = nvl(visit.getNetFee());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (visit.getPatientId() != null && net.signum() > 0) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                OpdDtos.OpdVisitResponse issued = opdService.issueInvoice(visitId);
                invId = issued.invoiceId();
                visit = opdVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                visit.setPaidAt(appClock.instant());
                opdVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("OPD_VISIT", visitId, visit.getVisitNumber(), "OPD",
                            "OPD Consultation — " + visit.getDoctorName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            opdService.collectFee(visitId, new OpdDtos.CollectFeeRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("OPD_VISIT", visitId, visit.getVisitNumber(), "OPD",
                        "OPD Consultation — " + visit.getDoctorName(), itemDisc, collected, null, null),
                null, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settleRadiologyOrder(Long radOrderId, List<MutableTender> pool,
                                                   BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                   String buyerPan, String notes) {
        RadiologyOrder order = TenantGuard.owned(radiologyOrderRepository.findById(radOrderId), RadiologyOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("RadiologyOrder", radOrderId));
        BigDecimal grossTotal = nvl(order.getTotalAmount());
        BigDecimal prevPaid = nvl(order.getPaidAmount());
        BigDecimal prevDue = grossTotal.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        BigDecimal netTotal = grossTotal.subtract(itemDisc).max(BigDecimal.ZERO);
        if (itemDisc.signum() > 0) {
            order.setTotalAmount(netTotal);
            if (StringUtils.hasText(notes)) {
                order.setNotes(StringUtils.hasText(order.getNotes()) ? order.getNotes() + " | " + notes : notes);
            }
            if (prevPaid.compareTo(netTotal) >= 0) {
                order.setPaymentStatus("PAID");
            }
            order = radiologyOrderRepository.save(order);
        }

        String scans = order.getItems().stream().map(it -> it.getProcedureName()).collect(Collectors.joining(", "));
        if (scans.isBlank()) scans = "Radiology Study";

        if (order.getPatientId() != null && prevPaid.signum() == 0 && netTotal.signum() > 0) {
            final Long radPatientId = order.getPatientId();
            Patient patient = patientRepository.findById(radPatientId)
                    .orElseThrow(() -> ApiException.notFound("Patient", radPatientId));
            List<Invoice.LineInput> lines = order.getItems().isEmpty()
                    ? List.of(new Invoice.LineInput("RAD", scans, grossTotal, 1, BigDecimal.ZERO))
                    : order.getItems().stream()
                    .map(it -> new Invoice.LineInput(
                            StringUtils.hasText(it.getProcedureCode()) ? it.getProcedureCode() : "RAD",
                            it.getProcedureName(),
                            nvl(it.getPrice()),
                            1,
                            BigDecimal.ZERO))
                    .toList();
            Invoice inv = invoiceService.createAndIssueDepartmentInvoice(
                    patient, "RADIOLOGY", order.getOrderNumber(), lines,
                    itemDisc.signum() > 0 ? DiscountType.AMOUNT : DiscountType.NONE,
                    itemDisc, BigDecimal.ZERO,
                    buyerPan, StringUtils.hasText(notes) ? notes : order.getNotes(),
                    null, null, order.getEncounterId());
            BillingDtos.Detail invDetail = invoiceService.get(inv.getId());
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(inv.getId(), slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(netTotal);
                order.setPaidAmount(nextPaid);
                order.setPaymentMethod(slices.get(0).method().name());
                order.setPaymentStatus(nextPaid.compareTo(netTotal) >= 0 ? "PAID" : "PARTIAL");
                order.setPaidAt(appClock.instant());
                radiologyOrderRepository.save(order);
            }
            return new SettlementOutcome(
                    new SettledItemResult("RADIOLOGY_ORDER", radOrderId, order.getOrderNumber(), "RADIOLOGY",
                            scans, itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, order.getPatientId(), order.getPatientName(), order.getPatientMrn()
            );
        }

        BigDecimal due = netTotal.subtract(prevPaid).max(BigDecimal.ZERO);
        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            radiologyService.recordPayment(radOrderId, new RadiologyDtos.OrderPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("RADIOLOGY_ORDER", radOrderId, order.getOrderNumber(), "RADIOLOGY",
                        scans, itemDisc, collected, null, null),
                null, order.getPatientId(), order.getPatientName(), order.getPatientMrn()
        );
    }

    private SettlementOutcome settleDentalVisit(Long visitId, List<MutableTender> pool,
                                                BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                String buyerPan, String notes) {
        DentalVisit visit = TenantGuard.owned(dentalVisitRepository.findById(visitId), DentalVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DentalVisit", visitId));
        BigDecimal prevFee = nvl(visit.getConsultationFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal prevDue = prevFee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        BigDecimal fee = prevFee.subtract(itemDisc).max(BigDecimal.ZERO);
        if (itemDisc.signum() > 0 && visit.getInvoiceId() == null) {
            visit.setConsultationFee(fee);
            if (prevPaid.compareTo(fee) >= 0) {
                visit.setPaymentStatus("PAID");
            }
            visit = dentalVisitRepository.save(visit);
        }

        BigDecimal due = fee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (visit.getPatientId() != null && fee.signum() > 0) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                DentalDtos.VisitResponse issued = dentalService.issueVisitInvoice(visitId,
                        new DentalDtos.IssueDentalInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                visit = dentalVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(fee);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(fee) >= 0 ? "PAID" : "PARTIAL");
                dentalVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DENTAL_VISIT", visitId, visit.getVisitNumber(), "DENTAL",
                            "Dental Consultation — " + visit.getDoctorName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            dentalService.collectVisitFee(visitId, new DentalDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DENTAL_VISIT", visitId, visit.getVisitNumber(), "DENTAL",
                        "Dental Consultation", itemDisc, collected, null, null),
                null, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settlePhysioVisit(Long visitId, List<MutableTender> pool,
                                                BigDecimal percentDiscount, BigDecimal[] remainingFlat) {
        PhysioVisit v = TenantGuard.owned(physioVisitRepository.findById(visitId), PhysioVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioVisit", visitId));
        BigDecimal prevNet = nvl(v.getNetFee());
        BigDecimal prevPaid = nvl(v.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && v.getInvoiceId() == null) {
            v.setDiscountAmount(nvl(v.getDiscountAmount()).add(itemDisc));
            v.setNetFee(prevNet.subtract(itemDisc).max(BigDecimal.ZERO));
            v = physioVisitRepository.save(v);
        }
        BigDecimal net = nvl(v.getNetFee());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (v.getPatientId() != null && net.signum() > 0) {
            BillingDtos.Detail invDetail = physioService.issueVisitInvoice(visitId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invDetail.id(), slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                v = physioVisitRepository.findById(visitId).orElseThrow();
                v.setPaidAmount(nextPaid);
                v.setPaymentMethod(slices.get(0).method().name());
                v.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                physioVisitRepository.save(v);
            }
            return new SettlementOutcome(
                    new SettledItemResult("PHYSIO_VISIT", visitId, v.getVisitNumber(), "PHYSIOTHERAPY",
                            "Physiotherapy OPD Consultation", itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, v.getPatientId(), v.getPatientName(), v.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            physioService.collectVisitPayment(visitId, new PhysioDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("PHYSIO_VISIT", visitId, v.getVisitNumber(), "PHYSIOTHERAPY",
                        "Physiotherapy OPD Consultation", itemDisc, collected, null, null),
                null, v.getPatientId(), v.getPatientName(), v.getPatientMrn()
        );
    }

    private SettlementOutcome settlePhysioSession(Long sessionId, List<MutableTender> pool,
                                                  BigDecimal percentDiscount, BigDecimal[] remainingFlat) {
        PhysioSession ps = TenantGuard.owned(physioSessionRepository.findById(sessionId), PhysioSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioSession", sessionId));
        BigDecimal prevNet = nvl(ps.getNetAmount());
        BigDecimal prevPaid = nvl(ps.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && ps.getInvoiceId() == null) {
            ps.setDiscountAmount(nvl(ps.getDiscountAmount()).add(itemDisc));
            ps.setNetAmount(prevNet.subtract(itemDisc).max(BigDecimal.ZERO));
            ps = physioSessionRepository.save(ps);
        }
        BigDecimal net = nvl(ps.getNetAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (ps.getPatientId() != null && net.signum() > 0) {
            BillingDtos.Detail invDetail = physioService.issueSessionInvoice(sessionId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invDetail.id(), slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                ps = physioSessionRepository.findById(sessionId).orElseThrow();
                ps.setPaidAmount(nextPaid);
                ps.setPaymentMethod(slices.get(0).method().name());
                ps.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                physioSessionRepository.save(ps);
            }
            return new SettlementOutcome(
                    new SettledItemResult("PHYSIO_SESSION", sessionId, ps.getSessionNumber(), "PHYSIOTHERAPY",
                            "Physiotherapy Therapy Session", itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, ps.getPatientId(), ps.getPatientName(), ps.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            physioService.collectSessionPayment(sessionId, new PhysioDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("PHYSIO_SESSION", sessionId, ps.getSessionNumber(), "PHYSIOTHERAPY",
                        "Physiotherapy Therapy Session", itemDisc, collected, null, null),
                null, ps.getPatientId(), ps.getPatientName(), ps.getPatientMrn()
        );
    }

    private SettlementOutcome settlePhysioPlan(Long planId, List<MutableTender> pool,
                                               BigDecimal percentDiscount, BigDecimal[] remainingFlat) {
        PhysioTreatmentPlan pp = TenantGuard.owned(physioPlanRepository.findById(planId), PhysioTreatmentPlan::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", planId));
        BigDecimal prevNet = nvl(pp.getPackageNetAmount());
        BigDecimal prevPaid = nvl(pp.getPackagePaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && pp.getPackageInvoiceId() == null) {
            pp.setPackageDiscountAmount(nvl(pp.getPackageDiscountAmount()).add(itemDisc));
            pp.setPackageNetAmount(prevNet.subtract(itemDisc).max(BigDecimal.ZERO));
            pp = physioPlanRepository.save(pp);
        }
        BigDecimal net = nvl(pp.getPackageNetAmount());
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (pp.getPatientId() != null && net.signum() > 0) {
            BillingDtos.Detail invDetail = physioService.issuePlanInvoice(planId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invDetail.id(), slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                pp = physioPlanRepository.findById(planId).orElseThrow();
                pp.setPackagePaidAmount(nextPaid);
                pp.setPackagePaymentMethod(slices.get(0).method().name());
                pp.setPackagePaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                physioPlanRepository.save(pp);
            }
            return new SettlementOutcome(
                    new SettledItemResult("PHYSIO_PLAN", planId, pp.getPlanNumber(), "PHYSIOTHERAPY",
                            "Prepaid Rehab Package (" + pp.getPlannedSessions() + " sessions)", itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, pp.getPatientId(), pp.getPatientName(), pp.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            physioService.collectPlanPayment(planId, new PhysioDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("PHYSIO_PLAN", planId, pp.getPlanNumber(), "PHYSIOTHERAPY",
                        "Prepaid Rehab Package", itemDisc, collected, null, null),
                null, pp.getPatientId(), pp.getPatientName(), pp.getPatientMrn()
        );
    }

    private SettlementOutcome settleDentalTreatment(Long txId, List<MutableTender> pool,
                                                    BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                    String buyerPan, String notes) {
        DentalTreatmentSession s = TenantGuard.owned(dentalTreatmentRepository.findById(txId), DentalTreatmentSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DentalTreatmentSession", txId));
        BigDecimal prevNet = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal prevPaid = nvl(s.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && s.getInvoiceId() == null) {
            BigDecimal nextDisc = nvl(s.getDiscountAmount()).add(itemDisc);
            BigDecimal nextNet = nvl(s.getFeeAmount()).subtract(nextDisc).max(BigDecimal.ZERO);
            s.setDiscountAmount(nextDisc);
            if (prevPaid.compareTo(nextNet) >= 0) {
                s.setPaymentStatus("PAID");
            }
            s = dentalTreatmentRepository.save(s);
        }

        BigDecimal net = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (s.getPatientId() != null && net.signum() > 0) {
            Long invId = s.getInvoiceId();
            if (invId == null) {
                DentalDtos.TreatmentResponse issued = dentalService.issueTreatmentInvoice(txId,
                        new DentalDtos.IssueDentalInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                s = dentalTreatmentRepository.findById(txId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                s.setPaidAmount(nextPaid);
                s.setPaymentMethod(slices.get(0).method().name());
                s.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                dentalTreatmentRepository.save(s);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DENTAL_TREATMENT", txId, s.getSessionNumber(), "DENTAL",
                            s.getProcedureName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            dentalService.collectTreatmentPayment(txId, new DentalDtos.CollectPaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DENTAL_TREATMENT", txId, s.getSessionNumber(), "DENTAL",
                        s.getProcedureName(), itemDisc, collected, null, null),
                null, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
        );
    }

    private SettlementOutcome settleDermVisit(Long visitId, List<MutableTender> pool,
                                              BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                              String buyerPan, String notes) {
        DermVisit visit = TenantGuard.owned(dermVisitRepository.findById(visitId), DermVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermVisit", visitId));
        BigDecimal prevFee = nvl(visit.getConsultationFee());
        BigDecimal prevPaid = nvl(visit.getPaidAmount());
        BigDecimal prevDue = prevFee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        BigDecimal fee = prevFee.subtract(itemDisc).max(BigDecimal.ZERO);
        if (itemDisc.signum() > 0 && visit.getInvoiceId() == null) {
            visit.setConsultationFee(fee);
            if (prevPaid.compareTo(fee) >= 0) {
                visit.setPaymentStatus("PAID");
            }
            visit = dermVisitRepository.save(visit);
        }

        BigDecimal due = fee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (visit.getPatientId() != null && fee.signum() > 0) {
            Long invId = visit.getInvoiceId();
            if (invId == null) {
                DermatologyDtos.VisitResponse issued = dermatologyService.issueVisitInvoice(visitId,
                        new DermatologyDtos.IssueDermInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                visit = dermVisitRepository.findById(visitId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(fee);
                visit.setPaidAmount(nextPaid);
                visit.setPaymentMethod(slices.get(0).method().name());
                visit.setPaymentStatus(nextPaid.compareTo(fee) >= 0 ? "PAID" : "PARTIAL");
                dermVisitRepository.save(visit);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DERM_VISIT", visitId, visit.getVisitNumber(), "DERMATOLOGY",
                            "Dermatology Consultation — " + visit.getDoctorName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice s : slices) {
            dermatologyService.collectVisitFee(visitId, new DermatologyDtos.CollectPaymentRequest(s.amount(), s.method().name()));
            collected = collected.add(s.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DERM_VISIT", visitId, visit.getVisitNumber(), "DERMATOLOGY",
                        "Dermatology Consultation", itemDisc, collected, null, null),
                null, visit.getPatientId(), visit.getPatientName(), visit.getPatientMrn()
        );
    }

    private SettlementOutcome settleDermSession(Long sessionId, List<MutableTender> pool,
                                                BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                String buyerPan, String notes) {
        DermProcedureSession s = TenantGuard.owned(dermSessionRepository.findById(sessionId), DermProcedureSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermProcedureSession", sessionId));
        BigDecimal prevNet = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal prevPaid = nvl(s.getPaidAmount());
        BigDecimal prevDue = prevNet.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && s.getInvoiceId() == null) {
            BigDecimal nextDisc = nvl(s.getDiscountAmount()).add(itemDisc);
            BigDecimal nextNet = nvl(s.getFeeAmount()).subtract(nextDisc).max(BigDecimal.ZERO);
            s.setDiscountAmount(nextDisc);
            if (prevPaid.compareTo(nextNet) >= 0) {
                s.setPaymentStatus("PAID");
            }
            s = dermSessionRepository.save(s);
        }

        BigDecimal net = nvl(s.getFeeAmount()).subtract(nvl(s.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal due = net.subtract(prevPaid).max(BigDecimal.ZERO);

        if (s.getPatientId() != null && net.signum() > 0) {
            Long invId = s.getInvoiceId();
            if (invId == null) {
                DermatologyDtos.SessionResponse issued = dermatologyService.issueSessionInvoice(sessionId,
                        new DermatologyDtos.IssueDermInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                s = dermSessionRepository.findById(sessionId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(net);
                s.setPaidAmount(nextPaid);
                s.setPaymentMethod(slices.get(0).method().name());
                s.setPaymentStatus(nextPaid.compareTo(net) >= 0 ? "PAID" : "PARTIAL");
                dermSessionRepository.save(s);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DERM_SESSION", sessionId, s.getSessionNumber(), "DERMATOLOGY",
                            s.getProcedureName(), itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            dermatologyService.collectSessionPayment(sessionId, new DermatologyDtos.CollectPaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DERM_SESSION", sessionId, s.getSessionNumber(), "DERMATOLOGY",
                        s.getProcedureName(), itemDisc, collected, null, null),
                null, s.getPatientId(), s.getPatientName(), s.getPatientMrn()
        );
    }

    private SettlementOutcome settleDermHairTransplant(Long htId, List<MutableTender> pool,
                                                       BigDecimal percentDiscount, BigDecimal[] remainingFlat,
                                                       String buyerPan, String notes) {
        DermHairTransplant ht = TenantGuard.owned(dermHairTransplantRepository.findById(htId), DermHairTransplant::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermHairTransplant", htId));
        BigDecimal prevFee = nvl(ht.getPackageFee());
        BigDecimal prevPaid = nvl(ht.getPaidAmount());
        BigDecimal prevDue = prevFee.subtract(prevPaid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0 && ht.getInvoiceId() == null) {
            BigDecimal nextFee = prevFee.subtract(itemDisc).max(BigDecimal.ZERO);
            ht.setPackageFee(nextFee);
            if (prevPaid.compareTo(nextFee) >= 0) {
                ht.setPaymentStatus("PAID");
            }
            ht = dermHairTransplantRepository.save(ht);
        }

        BigDecimal fee = nvl(ht.getPackageFee());
        BigDecimal due = fee.subtract(prevPaid).max(BigDecimal.ZERO);
        String label = "Hair Transplant (" + ht.getTechnique() + " · " + ht.getTotalGrafts() + " grafts)";

        if (ht.getPatientId() != null && fee.signum() > 0) {
            Long invId = ht.getInvoiceId();
            if (invId == null) {
                DermatologyDtos.HairTransplantResponse issued = dermatologyEnterpriseService.issueHairTransplantInvoice(htId,
                        new DermatologyDtos.IssueDermInvoiceRequest(BigDecimal.ZERO, buyerPan, notes));
                invId = issued.invoiceId();
                ht = dermHairTransplantRepository.findById(htId).orElseThrow();
            }
            BillingDtos.Detail invDetail = invoiceService.get(invId);
            List<AllocatedSlice> slices = allocate(invDetail.balance(), pool);
            BigDecimal collected = slices.stream().map(AllocatedSlice::amount).reduce(BigDecimal.ZERO, BigDecimal::add);
            if (collected.signum() > 0) {
                invDetail = applySlicesToInvoice(invId, slices);
                BigDecimal nextPaid = prevPaid.add(collected).min(fee);
                ht.setPaidAmount(nextPaid);
                ht.setPaymentMethod(slices.get(0).method().name());
                ht.setPaymentStatus(nextPaid.compareTo(fee) >= 0 ? "PAID" : "PARTIAL");
                dermHairTransplantRepository.save(ht);
            }
            return new SettlementOutcome(
                    new SettledItemResult("DERM_HAIR_TRANSPLANT", htId, ht.getCaseNumber(), "DERMATOLOGY",
                            label, itemDisc, collected, invDetail.id(), invDetail.invoiceNumber()),
                    invDetail, ht.getPatientId(), ht.getPatientName(), ht.getPatientMrn()
            );
        }

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            dermatologyEnterpriseService.collectHairTransplantPayment(htId,
                    new DermatologyDtos.CollectPaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("DERM_HAIR_TRANSPLANT", htId, ht.getCaseNumber(), "DERMATOLOGY",
                        label, itemDisc, collected, null, null),
                null, ht.getPatientId(), ht.getPatientName(), ht.getPatientMrn()
        );
    }

    private SettlementOutcome settleIvfCycle(
            Long cycleId, List<MutableTender> pool, BigDecimal percentDiscount, BigDecimal[] remainingFlat) {
        if (ivfCycleRepository == null || ivfService == null) return null;
        IvfCycle cy = TenantGuard.owned(ivfCycleRepository.findById(cycleId), IvfCycle::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IvfCycle", cycleId));
        BigDecimal pkg = nvl(cy.getPackageAmount());
        BigDecimal paid = nvl(cy.getPaidAmount());
        BigDecimal prevDue = pkg.subtract(paid).max(BigDecimal.ZERO);
        if (prevDue.signum() <= 0) return null;

        BigDecimal itemDisc = computeItemDiscount(prevDue, percentDiscount, remainingFlat);
        if (itemDisc.signum() > 0) {
            cy.setPackageAmount(pkg.subtract(itemDisc).max(paid));
            cy = ivfCycleRepository.save(cy);
        }
        BigDecimal due = nvl(cy.getPackageAmount()).subtract(paid).max(BigDecimal.ZERO);
        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            ivfService.recordCyclePayment(cycleId, sl.amount(), sl.method().name());
            collected = collected.add(sl.amount());
        }
        IvfCouple cpl = ivfCoupleRepository != null ? ivfCoupleRepository.findById(cy.getCoupleId()).orElse(null) : null;
        String label = "IVF Package (" + cy.getCycleType().replace("_", " ") + ")";
        String name = cpl != null
                ? (StringUtils.hasText(cpl.getMaleName()) ? cpl.getFemaleName() + " & " + cpl.getMaleName() : cpl.getFemaleName())
                : "IVF Couple";
        return new SettlementOutcome(
                new SettledItemResult("IVF_CYCLE", cycleId, cy.getCycleNumber(), "IVF",
                        label, itemDisc, collected, null, cy.getCycleNumber()),
                null,
                cpl != null ? cpl.getFemalePatientId() : null,
                name,
                cpl != null ? cpl.getFemaleMrn() : null
        );
    }

    private SettlementOutcome settlePharmacySale(Long saleId, List<MutableTender> pool) {
        PharmacySale ps = TenantGuard.owned(pharmacySaleRepository.findById(saleId), PharmacySale::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PharmacySale", saleId));
        BigDecimal net = nvl(ps.getNetTotal());
        BigDecimal paid = nvl(ps.getPaidAmount());
        BigDecimal due = net.subtract(paid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        for (AllocatedSlice sl : slices) {
            pharmacyDispenseService.collectPayment(saleId,
                    new PharmacyDtos.CollectSalePaymentRequest(sl.amount(), sl.method().name()));
            collected = collected.add(sl.amount());
        }
        return new SettlementOutcome(
                new SettledItemResult("PHARMACY_SALE", saleId, ps.getInvoiceNumber(), "PHARMACY",
                        "Pharmacy Credit Bill", BigDecimal.ZERO, collected, null, ps.getInvoiceNumber()),
                null,
                ps.getPatient() != null ? ps.getPatient().getId() : null,
                ps.getCustomerName(),
                ps.getPatient() != null ? ps.getPatient().getMrn() : null
        );
    }

    private SettlementOutcome settleIpdAdmission(Long admissionId, List<MutableTender> pool, String notes) {
        IpdAdmission adm = TenantGuard.owned(ipdAdmissionRepository.findById(admissionId), IpdAdmission::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IpdAdmission", admissionId));
        BigDecimal net = nvl(adm.getRunningChargesTotal()).subtract(nvl(adm.getDiscountAmount())).max(BigDecimal.ZERO);
        BigDecimal paid = nvl(adm.getTotalDepositsPaid());
        BigDecimal due = net.subtract(paid).max(BigDecimal.ZERO);
        if (due.signum() <= 0) return null;

        List<AllocatedSlice> slices = allocate(due, pool);
        BigDecimal collected = BigDecimal.ZERO;
        String actor = CurrentUser.username();
        for (AllocatedSlice sl : slices) {
            ipdService.addDeposit(admissionId, new IpdDtos.DepositRequest(
                    sl.amount(), sl.method().name(), sl.reference(), actor,
                    notes != null && !notes.isBlank() ? notes : "Settled at Central Billing Counter"));
            collected = collected.add(sl.amount());
        }
        String label = adm.getFinalBillNumber() != null && !adm.getFinalBillNumber().isBlank()
                ? "IPD Discharge Bill (" + adm.getFinalBillNumber() + ")"
                : "IPD Inpatient Charges";
        return new SettlementOutcome(
                new SettledItemResult("IPD_ADMISSION", admissionId, adm.getAdmissionNumber(), "IPD",
                        label, BigDecimal.ZERO, collected, null, adm.getFinalBillNumber()),
                null, adm.getPatientId(), adm.getPatientName(), adm.getPatientMrn()
        );
    }

    /**
     * Dismisses/cancels an unpaid, uninvoiced doctor-ordered procedure, lab order, consultation, or
     * e-prescription when the patient declines it at the Billing Counter. Never cancels paid or
     * invoiced items (those require a Credit Note / Refund).
     */
    @Transactional
    public void declineItem(DeclineItemRequest req) {
        String kind = req.kind().trim().toUpperCase();
        String reason = StringUtils.hasText(req.reason()) ? req.reason().trim() : "Patient declined at Billing Counter";
        Long id = req.id();

        switch (kind) {
            case "LAB_ORDER" -> {
                if (invoiceRepository.findByOrderId(id).filter(i -> i.getStatus() == InvoiceStatus.ISSUED).isPresent()) {
                    throw ApiException.conflict("Cannot decline an invoiced lab order. Issue a Credit Note instead.");
                }
                labOrderService.cancel(id, reason);
            }
            case "RADIOLOGY_ORDER" -> {
                var r = TenantGuard.owned(radiologyOrderRepository.findById(id), np.com.lims.radiology.entity.RadiologyOrder::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("RadiologyOrder", id));
                if (nvl(r.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid radiology order.");
                }
                r.setStatus("CANCELLED");
                radiologyOrderRepository.save(r);
            }
            case "OPD_PROCEDURE" -> {
                var po = TenantGuard.owned(opdProcedureOrderRepository.findById(id), np.com.lims.opd.entity.OpdProcedureOrder::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("OpdProcedureOrder", id));
                if (po.getInvoiceId() != null || nvl(po.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced procedure.");
                }
                po.setStatus("CANCELLED");
                opdProcedureOrderRepository.save(po);
            }
            case "OPD_VISIT" -> {
                var ov = TenantGuard.owned(opdVisitRepository.findById(id), np.com.lims.opd.entity.OpdVisit::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("OpdVisit", id));
                if (ov.getInvoiceId() != null || nvl(ov.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced OPD visit.");
                }
                ov.setStatus("CANCELLED");
                opdVisitRepository.save(ov);
            }
            case "DENTAL_VISIT" -> {
                var dv = TenantGuard.owned(dentalVisitRepository.findById(id), np.com.lims.dental.entity.DentalVisit::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("DentalVisit", id));
                if (dv.getInvoiceId() != null || nvl(dv.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced dental visit.");
                }
                dentalService.updateVisitStatus(id, "CANCELLED");
            }
            case "DENTAL_TREATMENT" -> {
                var dt = TenantGuard.owned(dentalTreatmentRepository.findById(id), np.com.lims.dental.entity.DentalTreatmentSession::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("DentalTreatmentSession", id));
                if (dt.getInvoiceId() != null || nvl(dt.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced dental treatment.");
                }
                dt.setStatus("CANCELLED");
                dentalTreatmentRepository.save(dt);
            }
            case "DERM_VISIT" -> {
                var dv = TenantGuard.owned(dermVisitRepository.findById(id), DermVisit::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("DermVisit", id));
                if (dv.getInvoiceId() != null || nvl(dv.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced dermatology visit.");
                }
                dermatologyService.updateVisitStatus(id, "CANCELLED");
            }
            case "DERM_SESSION" -> {
                var ds = TenantGuard.owned(dermSessionRepository.findById(id), DermProcedureSession::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("DermProcedureSession", id));
                if (ds.getInvoiceId() != null || nvl(ds.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced dermatology procedure.");
                }
                ds.setStatus("CANCELLED");
                dermSessionRepository.save(ds);
            }
            case "DERM_HAIR_TRANSPLANT" -> {
                var ht = TenantGuard.owned(dermHairTransplantRepository.findById(id), DermHairTransplant::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("DermHairTransplant", id));
                if (ht.getInvoiceId() != null || nvl(ht.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced hair transplant case.");
                }
                ht.setStatus("CANCELLED");
                dermHairTransplantRepository.save(ht);
            }
            case "PHARMACY_RX" -> {
                var rx = TenantGuard.owned(pharmacyPrescriptionRepository.findById(id), PharmacyPrescription::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("PharmacyPrescription", id));
                if ("COMPLETED".equalsIgnoreCase(rx.getStatus())) {
                    throw ApiException.conflict("Prescription is already dispensed.");
                }
                rx.setStatus("CANCELLED");
                pharmacyPrescriptionRepository.save(rx);
            }
            case "PHYSIO_VISIT" -> {
                var pv = TenantGuard.owned(physioVisitRepository.findById(id), PhysioVisit::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("PhysioVisit", id));
                if (pv.getInvoiceId() != null || nvl(pv.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced physiotherapy visit.");
                }
                pv.setStatus("CANCELLED");
                physioVisitRepository.save(pv);
            }
            case "PHYSIO_SESSION" -> {
                var ps = TenantGuard.owned(physioSessionRepository.findById(id), PhysioSession::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("PhysioSession", id));
                if (ps.getInvoiceId() != null || nvl(ps.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced physiotherapy session.");
                }
                ps.setStatus("CANCELLED");
                physioSessionRepository.save(ps);
            }
            case "IVF_CYCLE" -> {
                if (ivfCycleRepository == null) throw ApiException.badRequest("IVF module unavailable.");
                var cy = TenantGuard.owned(ivfCycleRepository.findById(id), IvfCycle::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("IvfCycle", id));
                if (nvl(cy.getPaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline an IVF cycle with payments already collected.");
                }
                cy.setStatus("CANCELLED");
                cy.setOutcome("CANCELLED");
                ivfCycleRepository.save(cy);
            }
            case "PHYSIO_PLAN" -> {
                var pp = TenantGuard.owned(physioPlanRepository.findById(id), PhysioTreatmentPlan::getOrganizationId)
                        .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", id));
                if (pp.getPackageInvoiceId() != null || nvl(pp.getPackagePaidAmount()).signum() > 0) {
                    throw ApiException.conflict("Cannot decline a paid or invoiced physiotherapy package.");
                }
                pp.setStatus("DISCONTINUED");
                physioPlanRepository.save(pp);
            }
            default -> throw ApiException.badRequest("This item cannot be declined directly from the counter: " + kind);
        }

        auditService.record("BILLING_COUNTER", "COUNTER_DECLINE", kind, id,
                "Declined " + kind + " #" + id + " at Billing Counter: " + reason, null, null);
    }

    @Transactional(readOnly = true)
    public List<LabOrderLineItem> getLabOrderItems(Long orderId) {
        LabOrder order = TenantGuard.owned(labOrderRepository.findById(orderId), LabOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("LabOrder", orderId));
        return order.getItems().stream()
                .map(i -> new LabOrderLineItem(
                        i.getId(),
                        i.getTest() != null ? i.getTest().getId() : null,
                        i.getTestCode(),
                        i.getTestName(),
                        i.getQuantity(),
                        nvl(i.getUnitPrice()),
                        nvl(i.getLineDiscount()),
                        nvl(i.getLineTotal())))
                .toList();
    }

    /**
     * Removes a single declined test from an uninvoiced, uncollected LabOrder directly from the
     * Billing Counter, recalculates the order total, and cleans up uncollected sample items.
     * If the last remaining test is removed, the entire LabOrder is cancelled.
     */
    @Transactional
    public List<LabOrderLineItem> removeLabOrderItem(Long orderId, Long itemId) {
        LabOrder order = TenantGuard.owned(labOrderRepository.findById(orderId), LabOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("LabOrder", orderId));
        if (invoiceRepository.findByOrderId(orderId).filter(i -> i.getStatus() == InvoiceStatus.ISSUED).isPresent()) {
            throw ApiException.conflict("Cannot remove tests from an order that already has an issued IRD invoice.");
        }

        List<Sample> orderSamples = sampleRepository.findByOrderIdOrderByIdAsc(orderId);
        for (Sample s : orderSamples) {
            boolean containsItem = s.getItems().stream()
                    .anyMatch(si -> si.getOrderItem() != null && itemId.equals(si.getOrderItem().getId()));
            if (containsItem) {
                if (s.getStatus() != SampleStatus.AWAITING_COLLECTION) {
                    throw ApiException.conflict(
                            "Cannot remove this test because sample " + s.getAccessionNumber()
                                    + " is already " + s.getStatus() + ".");
                }
                s.getItems().removeIf(si -> si.getOrderItem() != null && itemId.equals(si.getOrderItem().getId()));
                if (s.getItems().isEmpty()) {
                    sampleRepository.delete(s);
                } else {
                    sampleRepository.save(s);
                }
            }
        }

        boolean removed = order.removeItemForBilling(itemId);
        if (!removed) {
            throw ApiException.notFound("LabOrderItem", itemId);
        }

        if (order.getItems().isEmpty()) {
            order.cancel("All tests declined by patient at Billing Counter");
            labOrderRepository.save(order);
            auditService.record("BILLING_COUNTER", "COUNTER_REMOVE_TEST", "LabOrder", orderId,
                    "Removed last test item #" + itemId + " and cancelled order " + order.getOrderNumber(), null, null);
            return List.of();
        }

        // Recalculate order totals cleanly from remaining lines
        BigDecimal subtotal = order.getItems().stream()
                .map(i -> nvl(i.getLineTotal()))
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, RoundingMode.HALF_UP);
        DiscountType dt = order.getDiscountType() != null ? order.getDiscountType() : DiscountType.NONE;
        BigDecimal dv = nvl(order.getDiscountValue());
        BigDecimal discAmt = switch (dt) {
            case PERCENT -> subtotal.multiply(dv).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP).min(subtotal);
            case AMOUNT -> dv.min(subtotal).setScale(2, RoundingMode.HALF_UP);
            case NONE -> BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        };
        BigDecimal taxable = subtotal.subtract(discAmt).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal taxRate = nvl(order.getTaxRate());
        BigDecimal taxAmt = taxRate.signum() > 0
                ? taxable.multiply(taxRate).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal total = taxable.add(taxAmt).setScale(2, RoundingMode.HALF_UP);

        order.applyPricing(dt, dv, taxRate, subtotal, discAmt, taxable, taxAmt, total);
        labOrderRepository.save(order);
        auditService.record("BILLING_COUNTER", "COUNTER_REMOVE_TEST", "LabOrder", orderId,
                "Removed declined test item #" + itemId + " from order " + order.getOrderNumber()
                        + "; new total NPR " + total, null, null);
        return getLabOrderItems(orderId);
    }

    // ---- Shift Helpers ----

    private record ShiftTotals(BigDecimal cash, BigDecimal card, BigDecimal wallet,
                               BigDecimal bank, BigDecimal cheque, BigDecimal refunds, int txCount) {
    }

    private ShiftTotals computeShiftTotals(String username, Instant from, Instant to) {
        BigDecimal cash = BigDecimal.ZERO;
        BigDecimal card = BigDecimal.ZERO;
        BigDecimal wallet = BigDecimal.ZERO;
        BigDecimal bank = BigDecimal.ZERO;
        BigDecimal cheque = BigDecimal.ZERO;
        int txCount = 0;

        for (Object[] row : invoiceRepository.paymentBreakdownByCashier(username, from, to)) {
            PaymentMethod method = (PaymentMethod) row[0];
            BigDecimal sum = row[1] != null ? (BigDecimal) row[1] : BigDecimal.ZERO;
            long count = row[2] != null ? ((Number) row[2]).longValue() : 0L;
            txCount += (int) count;
            if (method == null) continue;
            switch (method) {
                case CASH -> cash = cash.add(sum);
                case CARD -> card = card.add(sum);
                case DIGITAL_WALLET -> wallet = wallet.add(sum);
                case BANK_TRANSFER -> bank = bank.add(sum);
                case CHEQUE -> cheque = cheque.add(sum);
                default -> {}
            }
        }
        BigDecimal refunds = invoiceRepository.refundsByCashierBetween(username, from, to);
        return new ShiftTotals(cash, card, wallet, bank, cheque, refunds != null ? refunds : BigDecimal.ZERO, txCount);
    }

    private ShiftSummary toLiveSummary(BillingCounterShift s) {
        ShiftTotals t = computeShiftTotals(s.getCashierUsername(), s.getOpenedAt(), null);
        BigDecimal total = t.cash().add(t.card()).add(t.wallet()).add(t.bank()).add(t.cheque());
        BigDecimal net = total.subtract(t.refunds());
        BigDecimal expectedCash = s.getOpeningFloat().add(t.cash()).subtract(t.refunds());
        return new ShiftSummary(
                s.getId(), s.getCounterName(), s.getCashierUsername(), s.getCashierName(),
                s.getStatus(), s.getOpenedAt(), s.getClosedAt(), s.getOpeningFloat(),
                t.cash(), t.card(), t.wallet(), t.bank(), t.cheque(),
                total, t.refunds(), net, expectedCash,
                null, null, t.txCount(), s.getDenominationJson(), s.getClosingNotes()
        );
    }

    private ShiftSummary toClosedSummary(BillingCounterShift s) {
        BigDecimal total = s.getTotalCashCollected()
                .add(s.getTotalCardCollected())
                .add(s.getTotalWalletCollected())
                .add(s.getTotalBankCollected())
                .add(s.getTotalChequeCollected());
        BigDecimal net = total.subtract(s.getTotalRefunds());
        return new ShiftSummary(
                s.getId(), s.getCounterName(), s.getCashierUsername(), s.getCashierName(),
                s.getStatus(), s.getOpenedAt(), s.getClosedAt(), s.getOpeningFloat(),
                s.getTotalCashCollected(), s.getTotalCardCollected(), s.getTotalWalletCollected(),
                s.getTotalBankCollected(), s.getTotalChequeCollected(),
                total, s.getTotalRefunds(), net, s.getExpectedCash(),
                s.getCountedCash(), s.getCashVariance(), s.getTransactionCount(),
                s.getDenominationJson(), s.getClosingNotes()
        );
    }

    private static BigDecimal nvl(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }

    private static String resolveSourceModule(String requested, List<QuickBillLine> lines) {
        if (StringUtils.hasText(requested)) {
            return requested.trim().toUpperCase();
        }
        List<String> cats = lines.stream()
                .map(QuickBillLine::category)
                .filter(StringUtils::hasText)
                .map(c -> c.trim().toUpperCase())
                .distinct()
                .toList();
        if (cats.size() == 1) {
            return switch (cats.get(0)) {
                case "LAB" -> "LAB";
                case "RADIOLOGY" -> "RADIOLOGY";
                case "OPD", "PROCEDURE" -> "OPD";
                case "DENTAL" -> "DENTAL";
                case "DERMATOLOGY" -> "DERMATOLOGY";
                case "PHYSIOTHERAPY" -> "PHYSIOTHERAPY";
                default -> "COUNTER";
            };
        }
        return "COUNTER";
    }
}
