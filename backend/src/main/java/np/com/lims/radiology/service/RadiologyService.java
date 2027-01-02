package np.com.lims.radiology.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.radiology.dto.RadiologyDtos.*;
import np.com.lims.radiology.entity.*;
import np.com.lims.radiology.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class RadiologyService {

    private static final String MODULE = "RADIOLOGY";

    /**
     * Sequence names. Order and report numbers restart every calendar year (the year is part of
     * the printed number, so a per-year counter keeps them short and readable); accession numbers
     * are a single running counter because PACS/DICOM identifies a study by accession alone and
     * must never see the same one twice, even across year boundaries. All three are scoped per
     * organization by {@link SequenceService}, so two clinics each start at 1.
     */
    private static final String ORDER_SEQUENCE_PREFIX = "RAD_ORDER:";
    private static final String ACCESSION_SEQUENCE = "RAD_ACCESSION";
    private static final String REPORT_SEQUENCE_PREFIX = "RAD_REPORT:";

    private final RadiologyModalityRepository modalityRepository;
    private final RadiologyProcedureRepository procedureRepository;
    private final RadiologyOrderRepository orderRepository;
    private final RadiologyOrderItemRepository orderItemRepository;
    private final RadiologyStudyRepository studyRepository;
    private final RadiologyImageRepository imageRepository;
    private final RadiologyReportRepository reportRepository;
    private final RadiologyTemplateRepository templateRepository;
    private final IpdService ipdService;
    private final SmsAutomationTriggerService smsTriggerService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public RadiologyService(
            RadiologyModalityRepository modalityRepository,
            RadiologyProcedureRepository procedureRepository,
            RadiologyOrderRepository orderRepository,
            RadiologyOrderItemRepository orderItemRepository,
            RadiologyStudyRepository studyRepository,
            RadiologyImageRepository imageRepository,
            RadiologyReportRepository reportRepository,
            RadiologyTemplateRepository templateRepository,
            IpdService ipdService,
            SmsAutomationTriggerService smsTriggerService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.modalityRepository = modalityRepository;
        this.procedureRepository = procedureRepository;
        this.orderRepository = orderRepository;
        this.orderItemRepository = orderItemRepository;
        this.studyRepository = studyRepository;
        this.imageRepository = imageRepository;
        this.reportRepository = reportRepository;
        this.templateRepository = templateRepository;
        this.ipdService = ipdService;
        this.smsTriggerService = smsTriggerService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    // ==========================================
    // Modality Operations
    // ==========================================
    @Transactional(readOnly = true)
    public List<ModalityResponse> getAllModalities() {
        return modalityRepository.findByIsActiveTrueOrderByNameAsc()
                .stream().map(this::toModalityResponse).collect(Collectors.toList());
    }

    public ModalityResponse createModality(ModalityRequest req) {
        RadiologyModality mod = new RadiologyModality();
        mod.setCode(req.code().toUpperCase().trim());
        mod.setName(req.name());
        mod.setRoomNumber(req.roomNumber());
        mod.setMachineModel(req.machineModel());
        mod.setAeTitle(req.aeTitle() != null ? req.aeTitle() : "LIMS_PACS");
        mod.setDicomPort(req.dicomPort() != null ? req.dicomPort() : 11112);
        mod.setIsActive(true);
        ModalityResponse saved = toModalityResponse(modalityRepository.save(mod));
        auditService.record(MODULE, "MODALITY_CREATE", "RadiologyModality", saved.id(),
                "Created modality " + saved.code() + " (" + saved.name() + ")", null, saved);
        return saved;
    }

    // ==========================================
    // Procedure Operations
    // ==========================================
    @Transactional(readOnly = true)
    public List<ProcedureResponse> getAllProcedures(String modalityCode) {
        List<RadiologyProcedure> list = (modalityCode != null && !modalityCode.isBlank())
                ? procedureRepository.findByModalityCodeAndIsActiveTrueOrderByNameAsc(modalityCode)
                : procedureRepository.findByIsActiveTrueOrderByNameAsc();
        return list.stream().map(this::toProcedureResponse).collect(Collectors.toList());
    }

    public ProcedureResponse createProcedure(ProcedureRequest req) {
        RadiologyProcedure proc = new RadiologyProcedure();
        proc.setCode(req.code().trim());
        proc.setName(req.name());
        proc.setModalityCode(req.modalityCode());
        proc.setBodyPart(req.bodyPart());
        proc.setPreparationNotes(req.preparationNotes());
        proc.setIsContrastRequired(Boolean.TRUE.equals(req.isContrastRequired()));
        proc.setEstimatedRadiationDose(req.estimatedRadiationDose());
        proc.setStandardDurationMinutes(req.standardDurationMinutes() != null ? req.standardDurationMinutes() : 15);
        proc.setPrice(req.price() != null ? req.price() : BigDecimal.ZERO);
        proc.setIsActive(true);
        ProcedureResponse saved = toProcedureResponse(procedureRepository.save(proc));
        auditService.record(MODULE, "PROCEDURE_CREATE", "RadiologyProcedure", saved.id(),
                "Created procedure " + saved.code() + " (" + saved.name() + ")", null, saved);
        return saved;
    }

    // ==========================================
    // Order Operations
    // ==========================================
    @Transactional(readOnly = true)
    public Page<OrderResponse> getOrders(String status, String urgency, String search, Pageable pageable) {
        return orderRepository.searchOrders(status, urgency, search, pageable)
                .map(this::toOrderResponse);
    }

    @Transactional(readOnly = true)
    public List<OrderResponse> getOrdersByPatient(Long patientId) {
        return orderRepository.findByPatientIdOrderByCreatedAtDesc(patientId)
                .stream()
                .map(this::toOrderResponse)
                .collect(Collectors.toList());
    }

    @Transactional(readOnly = true)
    public OrderResponse getOrderById(Long id) {
        return toOrderResponse(loadOrder(id));
    }

    public OrderResponse createOrder(OrderCreateRequest req) {
        return createOrderForEncounter(req, null);
    }

    public OrderResponse createOrderForEncounter(OrderCreateRequest req, Long encounterId) {
        RadiologyOrder order = new RadiologyOrder();
        String year = String.valueOf(appClock.today().getYear());
        order.setOrderNumber(sequenceService.nextOrCreateFormatted(ORDER_SEQUENCE_PREFIX + year, "RAD-" + year + "-%05d"));
        order.setEncounterId(encounterId);

        order.setPatientId(req.patientId());
        order.setPatientName(req.patientName());
        order.setPatientMrn(req.patientMrn());
        order.setPatientPhone(req.patientPhone());
        order.setPatientAgeGender(req.patientAgeGender());
        order.setReferringDoctorId(req.referringDoctorId());
        order.setReferringDoctorName(req.referringDoctorName());
        order.setClinicalIndication(req.clinicalIndication());
        order.setUrgency(req.urgency() != null ? req.urgency() : "ROUTINE");
        order.setIsPregnant(Boolean.TRUE.equals(req.isPregnant()));
        order.setSerumCreatinine(req.serumCreatinine());
        order.setContrastAllergyHistory(req.contrastAllergyHistory());
        order.setNotes(req.notes());
        order.setStatus("ORDERED");
        order.setPaidAmount(BigDecimal.ZERO);
        order.setPaymentStatus("UNPAID");

        BigDecimal total = BigDecimal.ZERO;
        StringBuilder descBuilder = new StringBuilder();
        if (req.items() != null) {
            for (OrderItemRequest itemReq : req.items()) {
                RadiologyOrderItem item = new RadiologyOrderItem();
                item.setProcedureId(itemReq.procedureId() != null ? itemReq.procedureId() : 0L);
                item.setProcedureCode(itemReq.procedureCode());
                item.setProcedureName(itemReq.procedureName());
                item.setModalityCode(itemReq.modalityCode());
                item.setPrice(itemReq.price() != null ? itemReq.price() : BigDecimal.ZERO);
                item.setStatus("PENDING");
                order.addItem(item);
                total = total.add(item.getPrice());
                if (descBuilder.length() > 0) descBuilder.append(", ");
                descBuilder.append(item.getProcedureName());
            }
        }
        order.setTotalAmount(total);

        if (Boolean.TRUE.equals(req.chargeToIpd()) && (req.ipdAdmissionId() != null || req.patientId() != null)) {
            String desc = "Radiology " + order.getOrderNumber() + ": " + descBuilder;
            if (desc.length() > 240) desc = desc.substring(0, 240);
            var postedAdmissionId = ipdService.postCrossDepartmentCharge(
                    req.ipdAdmissionId(), req.patientId(), "RADIOLOGY_SCAN", desc, total);
            if (postedAdmissionId.isPresent()) {
                order.setIpdAdmissionId(postedAdmissionId.get());
                if (order.getEncounterId() == null) {
                    ipdService.encounterIdForAdmission(postedAdmissionId.get()).ifPresent(order::setEncounterId);
                }
                order.setPaymentStatus("BILLED_TO_IPD");
                order.setPaymentMethod("IPD_FOLIO");
            }
        }

        OrderResponse saved = toOrderResponse(orderRepository.save(order));
        auditService.record(MODULE, "ORDER_CREATE", "RadiologyOrder", saved.id(),
                "Created radiology order " + saved.orderNumber() + " for " + saved.patientName()
                        + " (" + saved.items().size() + " procedure(s), total " + saved.totalAmount() + ")",
                null, saved);
        return saved;
    }

    public OrderResponse recordPayment(Long id, OrderPaymentRequest req) {
        if (req.amount() == null || req.amount().signum() <= 0) {
            throw ApiException.badRequest("Payment amount must be greater than zero");
        }
        RadiologyOrder order = loadOrder(id);
        if ("BILLED_TO_IPD".equals(order.getPaymentStatus())) {
            throw ApiException.invalidTransition(
                    "This radiology order is already billed to the patient's IPD Folio. Collect payment via IPD Billing.");
        }
        Map<String, Object> before = paymentSnapshot(order);
        BigDecimal currentPaid = order.getPaidAmount() != null ? order.getPaidAmount() : BigDecimal.ZERO;
        BigDecimal newPaid = currentPaid.add(req.amount());
        order.setPaidAmount(newPaid);
        order.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank() ? req.paymentMethod().toUpperCase() : "CASH");
        order.setPaidAt(Instant.now());
        if (newPaid.compareTo(order.getTotalAmount()) >= 0) {
            order.setPaymentStatus("PAID");
        } else {
            order.setPaymentStatus("PARTIAL");
        }
        RadiologyOrder saved = orderRepository.save(order);
        if (accountingBridgeService != null) {
            accountingBridgeService.onRadiologyPaymentReceived(
                    saved.getId(), saved.getOrderNumber(), saved.getPatientName(),
                    req.amount(), saved.getPaymentMethod());
        }
        auditService.record(MODULE, "PAYMENT_RECORD", "RadiologyOrder", saved.getId(),
                "Recorded " + order.getPaymentMethod() + " payment of " + req.amount() + " on " + saved.getOrderNumber()
                        + " (now " + saved.getPaymentStatus() + ")",
                before, paymentSnapshot(saved));
        return toOrderResponse(saved);
    }

    public OrderResponse updateOrderStatus(Long id, String status) {
        if (status == null || status.isBlank()) {
            throw ApiException.badRequest("Order status is required");
        }
        RadiologyOrder order = loadOrder(id);
        String previous = order.getStatus();
        String next = status.trim().toUpperCase();
        order.setStatus(next);
        RadiologyOrder saved = orderRepository.save(order);
        auditService.record(MODULE, "ORDER_STATUS", "RadiologyOrder", saved.getId(),
                "Order " + saved.getOrderNumber() + " status " + previous + " -> " + next,
                Map.of("status", previous), Map.of("status", next));
        return toOrderResponse(saved);
    }

    // ==========================================
    // Study / Imaging Acquisition Operations
    // ==========================================
    @Transactional(readOnly = true)
    public Page<StudyResponse> getStudies(String modalityCode, String status, String search, Pageable pageable) {
        return studyRepository.searchStudies(modalityCode, status, search, pageable)
                .map(this::toStudyResponse);
    }

    @Transactional(readOnly = true)
    public StudyResponse getStudyById(Long id) {
        return toStudyResponse(loadStudy(id));
    }

    public StudyResponse acquireStudy(StudyAcquireRequest req) {
        RadiologyOrder order = loadOrder(req.orderId());

        RadiologyStudy study = new RadiologyStudy();
        study.setOrderId(order.getId());
        study.setOrderItemId(req.orderItemId());

        String accession = req.accessionNumber();
        if (accession == null || accession.isBlank()) {
            accession = sequenceService.nextOrCreateFormatted(ACCESSION_SEQUENCE, "ACC-RAD-%08d");
        }
        study.setAccessionNumber(accession);
        study.setStudyInstanceUid("1.2.840.113619.2.55.3." + UUID.randomUUID().toString().replace("-", "").substring(0, 16));
        study.setModalityCode(req.modalityCode());
        study.setBodyPart(req.bodyPart());
        study.setTechniqueProtocol(req.techniqueProtocol());
        study.setKvp(req.kvp());
        study.setMas(req.mas());
        study.setSlicesCount(req.slicesCount() != null ? req.slicesCount() : 1);
        study.setContrastAgentName(req.contrastAgentName());
        study.setContrastVolumeMl(req.contrastVolumeMl());
        study.setRadiationDoseDlp(req.radiationDoseDlp());
        study.setTechnologistName(req.technologistName());
        study.setStudyDate(Instant.now());
        study.setStatus("ACQUIRED");

        if (req.images() != null) {
            int inst = 1;
            for (StudyImageDto imgDto : req.images()) {
                RadiologyImage img = new RadiologyImage();
                img.setImageType(imgDto.imageType() != null ? imgDto.imageType() : "JPEG");
                img.setImageUrl(imgDto.imageUrl());
                img.setThumbnailUrl(imgDto.thumbnailUrl() != null ? imgDto.thumbnailUrl() : imgDto.imageUrl());
                img.setInstanceNumber(imgDto.instanceNumber() != null ? imgDto.instanceNumber() : inst++);
                img.setSeriesDescription(imgDto.seriesDescription());
                img.setFileSizeBytes(imgDto.fileSizeBytes() != null ? imgDto.fileSizeBytes() : 0L);
                img.setSeriesInstanceUid(study.getStudyInstanceUid() + ".1");
                img.setSopInstanceUid(study.getStudyInstanceUid() + ".1." + img.getInstanceNumber());
                study.addImage(img);
            }
        }

        RadiologyStudy saved = studyRepository.save(study);

        // Update order status. The item lookup is tenant-guarded too: an item id from another
        // clinic must not be flipped to ACQUIRED just because the caller guessed its number.
        order.setStatus("ACQUIRED");
        if (req.orderItemId() != null) {
            TenantGuard.owned(orderItemRepository.findById(req.orderItemId()), RadiologyOrderItem::getOrganizationId)
                    .ifPresent(item -> {
                        item.setStatus("ACQUIRED");
                        orderItemRepository.save(item);
                    });
        }
        orderRepository.save(order);

        StudyResponse response = toStudyResponse(saved);
        auditService.record(MODULE, "STUDY_ACQUIRE", "RadiologyStudy", saved.getId(),
                "Acquired " + saved.getModalityCode() + " study " + saved.getAccessionNumber()
                        + " for order " + order.getOrderNumber() + " (" + response.images().size() + " image(s))",
                null, response);
        return response;
    }

    // ==========================================
    // Clinical Reporting Operations
    // ==========================================
    @Transactional(readOnly = true)
    public Page<ReportResponse> getReports(String status, Boolean isCritical, String search, Pageable pageable) {
        return reportRepository.searchReports(status, isCritical, search, pageable)
                .map(this::toReportResponse);
    }

    @Transactional(readOnly = true)
    public ReportResponse getReportByStudyId(Long studyId) {
        RadiologyReport report = reportRepository.findByStudyId(studyId)
                .orElseThrow(() -> ApiException.notFound("Report not found for study: " + studyId));
        return toReportResponse(report);
    }

    @Transactional(readOnly = true)
    public ReportResponse getReportById(Long id) {
        return toReportResponse(loadReport(id));
    }

    public ReportResponse saveReport(ReportSaveRequest req) {
        RadiologyStudy study = loadStudy(req.studyId());
        RadiologyOrder order = loadOrder(req.orderId());
        if (!order.getId().equals(study.getOrderId())) {
            throw ApiException.badRequest("Study " + study.getAccessionNumber() + " does not belong to order " + order.getOrderNumber());
        }

        RadiologyReport report = reportRepository.findByStudyId(req.studyId())
                .orElseGet(RadiologyReport::new);

        boolean isNew = report.getId() == null;
        ReportResponse before = isNew ? null : toReportResponse(report);
        boolean wasVerified = report.getVerifiedAt() != null;

        if (isNew) {
            String year = String.valueOf(appClock.today().getYear());
            report.setReportNumber(sequenceService.nextOrCreateFormatted(REPORT_SEQUENCE_PREFIX + year, "RADR-" + year + "-%05d"));
            report.setStudyId(study.getId());
            report.setOrderId(order.getId());
        }

        report.setRadiologistName(req.radiologistName());
        report.setRadiologistNmcNo(req.radiologistNmcNo());
        report.setClinicalHistory(req.clinicalHistory());
        report.setTechnique(req.technique());
        report.setComparison(req.comparison());
        report.setFindings(req.findings());
        report.setImpression(req.impression());
        report.setRecommendations(req.recommendations());
        report.setBiRadsScore(req.biRadsScore());
        report.setIsCritical(Boolean.TRUE.equals(req.isCritical()));
        report.setCriticalNotifiedTo(req.criticalNotifiedTo());
        if (Boolean.TRUE.equals(req.isCritical()) && report.getCriticalNotifiedAt() == null) {
            report.setCriticalNotifiedAt(Instant.now());
        }

        // A missing status must never finalise a report by omission: verification is the
        // medico-legal act and has to be requested explicitly (and is guarded by RADIOLOGY_VERIFY).
        String reportStatus = req.status() != null && !req.status().isBlank() ? req.status().trim().toUpperCase() : "DRAFT";
        if (!"DRAFT".equals(reportStatus) && !"FINAL".equals(reportStatus)) {
            throw ApiException.badRequest("Report status must be DRAFT or FINAL");
        }
        report.setStatus(reportStatus);
        if ("FINAL".equals(reportStatus) && report.getVerifiedAt() == null) {
            report.setVerifiedAt(Instant.now());
        }

        RadiologyReport saved = reportRepository.save(report);
        ReportResponse response = toReportResponse(saved);

        auditService.record(MODULE, isNew ? "REPORT_CREATE" : "REPORT_UPDATE", "RadiologyReport", saved.getId(),
                (isNew ? "Created" : "Updated") + " report " + saved.getReportNumber() + " for study "
                        + study.getAccessionNumber() + " by " + saved.getRadiologistName()
                        + " (" + reportStatus + (Boolean.TRUE.equals(saved.getIsCritical()) ? ", CRITICAL" : "") + ")",
                before, response);

        // Update Study and Order status
        if ("FINAL".equals(reportStatus)) {
            study.setStatus("REPORTED");
            studyRepository.save(study);
            order.setStatus("REPORTED");
            orderRepository.save(order);
            if (!wasVerified) {
                // Verification is the medico-legal act — recorded separately from the content
                // edit so the trail shows who finalised, even when it happened on a later save.
                auditService.record(MODULE, "REPORT_VERIFY", "RadiologyReport", saved.getId(),
                        "Verified (FINAL) report " + saved.getReportNumber() + " by " + saved.getRadiologistName()
                                + (saved.getRadiologistNmcNo() != null ? " (NMC " + saved.getRadiologistNmcNo() + ")" : ""),
                        null, Map.of("status", reportStatus, "verifiedAt", String.valueOf(saved.getVerifiedAt())));
            }
            if (Boolean.TRUE.equals(saved.getIsCritical())) {
                smsTriggerService.radiologyCriticalAlert(order, saved);
            }
            smsTriggerService.radiologyReportReady(order, saved);
        }

        return response;
    }

    // ==========================================
    // Template Operations
    // ==========================================
    @Transactional(readOnly = true)
    public List<TemplateResponse> getTemplates(String modalityCode) {
        List<RadiologyTemplate> list = (modalityCode != null && !modalityCode.isBlank())
                ? templateRepository.findByModalityCodeAndIsActiveTrueOrderByTemplateNameAsc(modalityCode)
                : templateRepository.findByIsActiveTrueOrderByTemplateNameAsc();
        return list.stream().map(this::toTemplateResponse).collect(Collectors.toList());
    }

    public TemplateResponse createTemplate(TemplateRequest req) {
        RadiologyTemplate tpl = new RadiologyTemplate();
        tpl.setTemplateName(req.templateName());
        tpl.setModalityCode(req.modalityCode());
        tpl.setBodyPart(req.bodyPart());
        tpl.setClinicalHistoryTemplate(req.clinicalHistoryTemplate());
        tpl.setTechniqueTemplate(req.techniqueTemplate());
        tpl.setFindingsTemplate(req.findingsTemplate());
        tpl.setImpressionTemplate(req.impressionTemplate());
        tpl.setRecommendationsTemplate(req.recommendationsTemplate());
        tpl.setIsActive(true);
        TemplateResponse saved = toTemplateResponse(templateRepository.save(tpl));
        auditService.record(MODULE, "TEMPLATE_CREATE", "RadiologyTemplate", saved.id(),
                "Created report template " + saved.templateName() + " (" + saved.modalityCode() + ")", null, saved);
        return saved;
    }

    // ==========================================
    // Telemetry & Statistics
    // ==========================================
    @Transactional(readOnly = true)
    public RadiologyStatsResponse getStats() {
        long totalOrders = orderRepository.count();
        long pendingAcquisitions = orderRepository.countByStatus("ORDERED")
                + orderRepository.countByStatus("SCHEDULED")
                + orderRepository.countByStatus("PENDING")
                + orderRepository.countByStatus("IN_PROGRESS");
        long pendingReports = studyRepository.countByStatus("ACQUIRED") + studyRepository.countByStatus("IN_REVIEW");
        long verified = orderRepository.countByStatus("REPORTED") + orderRepository.countByStatus("VERIFIED") + orderRepository.countByStatus("COMPLETED");
        long critical = 0; // count from verified with critical
        return new RadiologyStatsResponse(totalOrders, pendingAcquisitions, pendingReports, verified, critical);
    }

    // ==========================================
    // DICOM Modality Worklist (MWL) & PACS Manifest
    // ==========================================
    @Transactional(readOnly = true)
    public List<Map<String, Object>> getModalityWorklist(String modalityCode) {
        String filterModality = (modalityCode != null && !modalityCode.isBlank())
                ? modalityCode.trim().toUpperCase()
                : null;
        return orderRepository.findAll().stream()
                .filter(o -> {
                    String st = o.getStatus() != null ? o.getStatus().toUpperCase() : "";
                    return "ORDERED".equals(st) || "SCHEDULED".equals(st) || "IN_PROGRESS".equals(st) || "ACQUIRED".equals(st);
                })
                .flatMap(o -> {
                    List<RadiologyOrderItem> items = (o.getItems() != null && !o.getItems().isEmpty())
                            ? o.getItems()
                            : List.of();
                    if (items.isEmpty()) {
                        return java.util.stream.Stream.of(buildMwlItem(o, null));
                    }
                    return items.stream()
                            .filter(it -> filterModality == null || filterModality.equalsIgnoreCase(it.getModalityCode()))
                            .map(it -> buildMwlItem(o, it));
                })
                .collect(Collectors.toList());
    }

    private Map<String, Object> buildMwlItem(RadiologyOrder o, RadiologyOrderItem item) {
        String accession = o.getOrderNumber() != null ? o.getOrderNumber() : ("ACC-" + o.getId());
        String modality = (item != null && item.getModalityCode() != null && !item.getModalityCode().isBlank())
                ? item.getModalityCode().toUpperCase()
                : "OT";
        String desc = (item != null && item.getProcedureName() != null)
                ? item.getProcedureName()
                : "Radiology Procedure";
        String startDate = o.getCreatedAt() != null
                ? o.getCreatedAt().toString().substring(0, 10).replace("-", "")
                : appClock.today().toString().replace("-", "");
        String sex = "O";
        if (o.getPatientAgeGender() != null) {
            String upper = o.getPatientAgeGender().toUpperCase();
            if (upper.contains("FEMALE") || upper.endsWith("/ F") || upper.endsWith(" F")) {
                sex = "F";
            } else if (upper.contains("MALE") || upper.endsWith("/ M") || upper.endsWith(" M")) {
                sex = "M";
            }
        }
        String studyUid = "1.2.826.0.1.3680043.8.498." + Math.abs((o.getId() * 1000L) + (item != null && item.getId() != null ? item.getId() : 1L));

        Map<String, Object> map = new java.util.LinkedHashMap<>();
        map.put("PatientName", o.getPatientName() != null ? o.getPatientName() : "");
        map.put("PatientID", o.getPatientMrn() != null ? o.getPatientMrn() : String.valueOf(o.getPatientId()));
        map.put("PatientBirthDate", "");
        map.put("PatientSex", sex);
        map.put("AccessionNumber", accession);
        map.put("StudyInstanceUID", studyUid);
        map.put("Modality", modality);
        map.put("ScheduledProcedureStepDescription", desc);
        map.put("ScheduledProcedureStepStartDate", startDate);
        map.put("RequestedProcedureID", item != null && item.getProcedureCode() != null ? item.getProcedureCode() : accession);
        map.put("OrderNumber", o.getOrderNumber());
        map.put("OrderStatus", o.getStatus());
        return map;
    }

    @Transactional(readOnly = true)
    public Map<String, Object> getDicomManifest(Long studyId) {
        RadiologyStudy s = loadStudy(studyId);
        StudyResponse sr = toStudyResponse(s);
        Map<String, Object> manifest = new java.util.LinkedHashMap<>();
        manifest.put("studyId", sr.id());
        manifest.put("orderId", sr.orderId());
        manifest.put("accessionNumber", sr.accessionNumber());
        manifest.put("StudyInstanceUID", sr.studyInstanceUid());
        manifest.put("Modality", sr.modalityCode());
        manifest.put("BodyPartExamined", sr.bodyPart());
        manifest.put("PatientName", sr.patientName());
        manifest.put("PatientID", sr.patientMrn());
        manifest.put("PatientSex", sr.patientAgeGender());
        manifest.put("StudyDate", sr.studyDate() != null ? sr.studyDate().toString() : null);
        manifest.put("Status", sr.status());
        manifest.put("KVP", sr.kvp());
        manifest.put("mAs", sr.mas());
        manifest.put("SlicesCount", sr.slicesCount());
        manifest.put("Instances", sr.images());
        return manifest;
    }

    // ==========================================
    // Tenant-safe primary-key loads
    // ==========================================
    // JpaRepository.findById() is an EntityManager.find(), which the Hibernate tenantFilter does
    // not intercept — so a bare findById(id) would hand back another clinic's order, study or
    // report by numeric id. Every PK load in this service goes through one of these so the
    // ownership check cannot be forgotten at a call site.

    private RadiologyOrder loadOrder(Long id) {
        return findOwnedOrder(id).orElseThrow(() -> ApiException.notFound("Radiology order", id));
    }

    private Optional<RadiologyOrder> findOwnedOrder(Long id) {
        return TenantGuard.owned(orderRepository.findById(id), RadiologyOrder::getOrganizationId);
    }

    private RadiologyStudy loadStudy(Long id) {
        return TenantGuard.owned(studyRepository.findById(id), RadiologyStudy::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Radiology study", id));
    }

    private RadiologyReport loadReport(Long id) {
        return TenantGuard.owned(reportRepository.findById(id), RadiologyReport::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Radiology report", id));
    }

    /** The slice of an order that a payment changes — small enough to keep both sides in the audit row. */
    private static Map<String, Object> paymentSnapshot(RadiologyOrder o) {
        return Map.of(
                "paidAmount", String.valueOf(o.getPaidAmount()),
                "paymentStatus", String.valueOf(o.getPaymentStatus()),
                "paymentMethod", String.valueOf(o.getPaymentMethod()),
                "paidAt", String.valueOf(o.getPaidAt()));
    }

    // ==========================================
    // Mappers
    // ==========================================
    private ModalityResponse toModalityResponse(RadiologyModality m) {
        return new ModalityResponse(
                m.getId(), m.getCode(), m.getName(), m.getRoomNumber(),
                m.getMachineModel(), m.getAeTitle(), m.getDicomPort(), m.getIsActive()
        );
    }

    private ProcedureResponse toProcedureResponse(RadiologyProcedure p) {
        return new ProcedureResponse(
                p.getId(), p.getCode(), p.getName(), p.getModalityCode(),
                p.getBodyPart(), p.getPreparationNotes(), p.getIsContrastRequired(),
                p.getEstimatedRadiationDose(), p.getStandardDurationMinutes(),
                p.getPrice(), p.getIsActive()
        );
    }

    private OrderResponse toOrderResponse(RadiologyOrder o) {
        List<OrderItemResponse> items = (o.getItems() != null)
                ? o.getItems().stream().map(i -> new OrderItemResponse(
                        i.getId(), o.getId(), i.getProcedureId(), i.getProcedureCode(),
                        i.getProcedureName(), i.getModalityCode(), i.getPrice(), i.getStatus()
                )).collect(Collectors.toList())
                : List.of();

        return new OrderResponse(
                o.getId(), o.getOrderNumber(), o.getPatientId(), o.getPatientName(),
                o.getPatientMrn(), o.getPatientPhone(), o.getPatientAgeGender(),
                o.getReferringDoctorId(), o.getReferringDoctorName(), o.getClinicalIndication(),
                o.getUrgency(), o.getIsPregnant(), o.getSerumCreatinine(),
                o.getContrastAllergyHistory(), o.getStatus(), o.getTotalAmount(),
                o.getPaidAmount() != null ? o.getPaidAmount() : BigDecimal.ZERO,
                o.getPaymentStatus() != null ? o.getPaymentStatus() : "UNPAID",
                o.getPaymentMethod(), o.getPaidAt(), o.getIpdAdmissionId(),
                o.getNotes(), o.getCreatedAt(), items
        );
    }

    private StudyResponse toStudyResponse(RadiologyStudy s) {
        List<StudyImageDto> imgs = (s.getImages() != null)
                ? s.getImages().stream().map(img -> new StudyImageDto(
                        img.getId(), img.getSeriesInstanceUid(), img.getSopInstanceUid(),
                        img.getImageType(), img.getImageUrl(), img.getThumbnailUrl(),
                        img.getInstanceNumber(), img.getSeriesDescription(), img.getFileSizeBytes()
                )).collect(Collectors.toList())
                : List.of();

        // fetch patient info from order if available
        String patientName = null;
        String patientMrn = null;
        String patientAgeGender = null;
        if (s.getOrderId() != null) {
            Optional<RadiologyOrder> orderOpt = findOwnedOrder(s.getOrderId());
            if (orderOpt.isPresent()) {
                patientName = orderOpt.get().getPatientName();
                patientMrn = orderOpt.get().getPatientMrn();
                patientAgeGender = orderOpt.get().getPatientAgeGender();
            }
        }

        return new StudyResponse(
                s.getId(), s.getOrderId(), s.getOrderItemId(), s.getAccessionNumber(),
                s.getStudyInstanceUid(), s.getModalityCode(), s.getBodyPart(),
                s.getTechniqueProtocol(), s.getKvp(), s.getMas(), s.getSlicesCount(),
                s.getContrastAgentName(), s.getContrastVolumeMl(), s.getRadiationDoseDlp(),
                s.getTechnologistName(), s.getStudyDate(), s.getStatus(),
                patientName, patientMrn, patientAgeGender, imgs
        );
    }

    private ReportResponse toReportResponse(RadiologyReport r) {
        return new ReportResponse(
                r.getId(), r.getStudyId(), r.getOrderId(), r.getReportNumber(),
                r.getRadiologistId(), r.getRadiologistName(), r.getRadiologistNmcNo(),
                r.getClinicalHistory(), r.getTechnique(), r.getComparison(),
                r.getFindings(), r.getImpression(), r.getRecommendations(),
                r.getBiRadsScore(), r.getIsCritical(), r.getCriticalNotifiedTo(),
                r.getCriticalNotifiedAt(), r.getStatus(), r.getVerifiedAt(), r.getCreatedAt()
        );
    }

    private TemplateResponse toTemplateResponse(RadiologyTemplate t) {
        return new TemplateResponse(
                t.getId(), t.getTemplateName(), t.getModalityCode(), t.getBodyPart(),
                t.getClinicalHistoryTemplate(), t.getTechniqueTemplate(),
                t.getFindingsTemplate(), t.getImpressionTemplate(),
                t.getRecommendationsTemplate(), t.getIsActive()
        );
    }
}
