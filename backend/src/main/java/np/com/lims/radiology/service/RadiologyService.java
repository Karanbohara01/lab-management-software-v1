package np.com.lims.radiology.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.radiology.dto.RadiologyDtos.*;
import np.com.lims.radiology.entity.*;
import np.com.lims.radiology.repository.*;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class RadiologyService {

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
            SmsAutomationTriggerService smsTriggerService) {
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
        return toModalityResponse(modalityRepository.save(mod));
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
        return toProcedureResponse(procedureRepository.save(proc));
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
        RadiologyOrder order = orderRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Radiology order not found with ID: " + id));
        return toOrderResponse(order);
    }

    public OrderResponse createOrder(OrderCreateRequest req) {
        RadiologyOrder order = new RadiologyOrder();
        String year = String.valueOf(LocalDate.now().getYear());
        long seq = System.currentTimeMillis() % 100000;
        order.setOrderNumber(String.format("RAD-%s-%05d", year, seq));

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
                order.setPaymentStatus("BILLED_TO_IPD");
                order.setPaymentMethod("IPD_FOLIO");
            }
        }

        return toOrderResponse(orderRepository.save(order));
    }

    public OrderResponse recordPayment(Long id, OrderPaymentRequest req) {
        if (req.amount() == null || req.amount().signum() <= 0) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Payment amount must be greater than zero");
        }
        RadiologyOrder order = orderRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Radiology order not found: " + id));
        if ("BILLED_TO_IPD".equals(order.getPaymentStatus())) {
            throw new ApiException(ErrorCode.INVALID_STATE_TRANSITION,
                    "This radiology order is already billed to the patient's IPD Folio. Collect payment via IPD Billing.");
        }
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
        return toOrderResponse(orderRepository.save(order));
    }

    public OrderResponse updateOrderStatus(Long id, String status) {
        RadiologyOrder order = orderRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Radiology order not found: " + id));
        order.setStatus(status);
        return toOrderResponse(orderRepository.save(order));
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
        RadiologyStudy study = studyRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Radiology study not found: " + id));
        return toStudyResponse(study);
    }

    public StudyResponse acquireStudy(StudyAcquireRequest req) {
        RadiologyOrder order = orderRepository.findById(req.orderId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Order not found: " + req.orderId()));

        RadiologyStudy study = new RadiologyStudy();
        study.setOrderId(order.getId());
        study.setOrderItemId(req.orderItemId());

        String accession = req.accessionNumber();
        if (accession == null || accession.isBlank()) {
            accession = "ACC-RAD-" + (System.currentTimeMillis() % 100000);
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

        // Update order status
        order.setStatus("ACQUIRED");
        if (req.orderItemId() != null) {
            orderItemRepository.findById(req.orderItemId()).ifPresent(item -> {
                item.setStatus("ACQUIRED");
                orderItemRepository.save(item);
            });
        }
        orderRepository.save(order);

        return toStudyResponse(saved);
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
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Report not found for study: " + studyId));
        return toReportResponse(report);
    }

    @Transactional(readOnly = true)
    public ReportResponse getReportById(Long id) {
        RadiologyReport report = reportRepository.findById(id)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Report not found: " + id));
        return toReportResponse(report);
    }

    public ReportResponse saveReport(ReportSaveRequest req) {
        RadiologyStudy study = studyRepository.findById(req.studyId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Study not found: " + req.studyId()));
        RadiologyOrder order = orderRepository.findById(req.orderId())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Order not found: " + req.orderId()));

        RadiologyReport report = reportRepository.findByStudyId(req.studyId())
                .orElseGet(RadiologyReport::new);

        if (report.getId() == null) {
            String year = String.valueOf(LocalDate.now().getYear());
            long seq = System.currentTimeMillis() % 100000;
            report.setReportNumber(String.format("REP-RAD-%s-%05d", year, seq));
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

        String reportStatus = req.status() != null ? req.status().toUpperCase() : "FINAL";
        report.setStatus(reportStatus);
        if ("FINAL".equals(reportStatus) && report.getVerifiedAt() == null) {
            report.setVerifiedAt(Instant.now());
        }

        RadiologyReport saved = reportRepository.save(report);

        // Update Study and Order status
        if ("FINAL".equals(reportStatus)) {
            study.setStatus("REPORTED");
            studyRepository.save(study);
            order.setStatus("REPORTED");
            orderRepository.save(order);
            if (Boolean.TRUE.equals(saved.getIsCritical())) {
                smsTriggerService.radiologyCriticalAlert(order, saved);
            }
            smsTriggerService.radiologyReportReady(order, saved);
        }

        return toReportResponse(saved);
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
        return toTemplateResponse(templateRepository.save(tpl));
    }

    // ==========================================
    // Telemetry & Statistics
    // ==========================================
    @Transactional(readOnly = true)
    public RadiologyStatsResponse getStats() {
        long totalOrders = orderRepository.count();
        long pendingAcquisitions = orderRepository.countByStatus("ORDERED") + orderRepository.countByStatus("SCHEDULED");
        long pendingReports = studyRepository.countByStatus("ACQUIRED") + studyRepository.countByStatus("IN_REVIEW");
        long verified = orderRepository.countByStatus("REPORTED") + orderRepository.countByStatus("VERIFIED") + orderRepository.countByStatus("COMPLETED");
        long critical = 0; // count from verified with critical
        return new RadiologyStatsResponse(totalOrders, pendingAcquisitions, pendingReports, verified, critical);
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
            var orderOpt = orderRepository.findById(s.getOrderId());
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
