package np.com.lims.pathologyops.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.entity.*;
import np.com.lims.pathologyops.repository.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

@Service
public class PathologyOpsService {

    private static final String MODULE = "PATHOLOGY_OPS";

    private final LabAnalyzerRepository analyzerRepository;
    private final LabAnalyzerMessageRepository analyzerMessageRepository;
    private final LabB2bPartnerRepository b2bPartnerRepository;
    private final LabOutsourceOrderRepository outsourceOrderRepository;
    private final LabHomeCollectionRepository homeCollectionRepository;
    private final LabWhatsappDispatchRepository whatsappDispatchRepository;
    private final LabHistopathReportRepository histopathReportRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;

    public PathologyOpsService(
            LabAnalyzerRepository analyzerRepository,
            LabAnalyzerMessageRepository analyzerMessageRepository,
            LabB2bPartnerRepository b2bPartnerRepository,
            LabOutsourceOrderRepository outsourceOrderRepository,
            LabHomeCollectionRepository homeCollectionRepository,
            LabWhatsappDispatchRepository whatsappDispatchRepository,
            LabHistopathReportRepository histopathReportRepository,
            SequenceService sequenceService,
            AuditService auditService,
            ObjectMapper objectMapper) {
        this.analyzerRepository = analyzerRepository;
        this.analyzerMessageRepository = analyzerMessageRepository;
        this.b2bPartnerRepository = b2bPartnerRepository;
        this.outsourceOrderRepository = outsourceOrderRepository;
        this.homeCollectionRepository = homeCollectionRepository;
        this.whatsappDispatchRepository = whatsappDispatchRepository;
        this.histopathReportRepository = histopathReportRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
    }

    // --- 1. Analyzers & LIS Bridge ---

    @Transactional(readOnly = true)
    public List<AnalyzerResponse> listAnalyzers() {
        return analyzerRepository.findAllByOrderByNameAsc().stream().map(AnalyzerResponse::from).toList();
    }

    @Transactional
    public AnalyzerResponse createAnalyzer(AnalyzerRequest req) {
        String code = req.code().trim().toUpperCase();
        if (analyzerRepository.existsByCode(code)) {
            throw ApiException.conflict("Analyzer code already exists: " + code);
        }
        LabAnalyzer a = new LabAnalyzer();
        a.setCode(code);
        a.setName(req.name().trim());
        a.setManufacturer(trimToNull(req.manufacturer()));
        a.setProtocol(StringUtils.hasText(req.protocol()) ? req.protocol().trim().toUpperCase() : "ASTM");
        a.setConnectionInfo(trimToNull(req.connectionInfo()));
        a.setParameterMapJson(trimToNull(req.parameterMapJson()));
        a.setApiKey("LIS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 24).toUpperCase());
        a.setActive(true);
        LabAnalyzer saved = analyzerRepository.save(a);
        auditService.record(MODULE, "ANALYZER_CREATE", "LabAnalyzer", saved.getId(), "Registered analyzer " + code, null, null);
        return AnalyzerResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public List<AnalyzerMessageResponse> listAnalyzerMessages() {
        return analyzerMessageRepository.findTop50ByOrderByReceivedAtDesc().stream()
                .map(AnalyzerMessageResponse::from).toList();
    }

    @Transactional
    public AnalyzerMessageResponse ingestAnalyzerPayload(AnalyzerIngestRequest req) {
        LabAnalyzer analyzer = analyzerRepository.findById(req.analyzerId())
                .orElseThrow(() -> ApiException.notFound("Analyzer", req.analyzerId()));
        analyzer.setLastSeenAt(Instant.now());

        String parsedJson;
        try {
            parsedJson = objectMapper.writeValueAsString(req.results());
        } catch (Exception ex) {
            throw ApiException.badRequest("Invalid results payload");
        }

        LabAnalyzerMessage msg = new LabAnalyzerMessage();
        msg.setAnalyzer(analyzer);
        msg.setSampleBarcode(req.sampleBarcode().trim());
        msg.setRawPayload(trimToNull(req.rawPayload()));
        msg.setParsedResultsJson(parsedJson);
        msg.setStatus("RECEIVED");
        msg.setReceivedAt(Instant.now());
        return AnalyzerMessageResponse.from(analyzerMessageRepository.save(msg));
    }

    @Transactional
    public AnalyzerMessageResponse markMessageApplied(Long id) {
        LabAnalyzerMessage msg = analyzerMessageRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("AnalyzerMessage", id));
        msg.setStatus("APPLIED");
        msg.setAppliedAt(Instant.now());
        msg.setAppliedBy(CurrentUser.username());
        return AnalyzerMessageResponse.from(msg);
    }

    // --- 2. B2B Partners & Sample Outsourcing ---

    @Transactional(readOnly = true)
    public List<B2bPartnerResponse> listPartners(String type) {
        List<LabB2bPartner> list = StringUtils.hasText(type)
                ? b2bPartnerRepository.findByPartnerTypeOrderByNameAsc(type.trim().toUpperCase())
                : b2bPartnerRepository.findAllByOrderByNameAsc();
        return list.stream().map(B2bPartnerResponse::from).toList();
    }

    @Transactional
    public B2bPartnerResponse createPartner(B2bPartnerRequest req) {
        String code = req.code().trim().toUpperCase();
        if (b2bPartnerRepository.existsByCode(code)) {
            throw ApiException.conflict("Partner code already exists: " + code);
        }
        LabB2bPartner p = new LabB2bPartner();
        p.setPartnerType(req.partnerType().trim().toUpperCase());
        p.setCode(code);
        p.setName(req.name().trim());
        p.setContactPerson(trimToNull(req.contactPerson()));
        p.setPhone(trimToNull(req.phone()));
        p.setEmail(trimToNull(req.email()));
        p.setCity(trimToNull(req.city()));
        p.setPanNumber(trimToNull(req.panNumber()));
        p.setDiscountPercent(req.discountPercent() != null ? req.discountPercent() : BigDecimal.ZERO);
        p.setCreditLimit(req.creditLimit() != null ? req.creditLimit() : BigDecimal.ZERO);
        p.setCurrentBalance(BigDecimal.ZERO);
        p.setActive(true);
        return B2bPartnerResponse.from(b2bPartnerRepository.save(p));
    }

    @Transactional(readOnly = true)
    public List<OutsourceOrderResponse> listOutsourceOrders() {
        return outsourceOrderRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(OutsourceOrderResponse::from).toList();
    }

    @Transactional
    public OutsourceOrderResponse createOutsourceOrder(OutsourceOrderRequest req) {
        LabB2bPartner refLab = b2bPartnerRepository.findById(req.referenceLabId())
                .orElseThrow(() -> ApiException.notFound("ReferenceLab", req.referenceLabId()));
        long seq = sequenceService.nextOrCreate("LAB_OUTSOURCE");
        LabOutsourceOrder o = new LabOutsourceOrder();
        o.setOutsourceNumber("OUT-%05d".formatted(seq));
        o.setSampleBarcode(req.sampleBarcode().trim());
        o.setPatientName(req.patientName().trim());
        o.setTestName(req.testName().trim());
        o.setReferenceLab(refLab);
        o.setSendOutCost(req.sendOutCost() != null ? req.sendOutCost() : BigDecimal.ZERO);
        o.setPatientPrice(req.patientPrice() != null ? req.patientPrice() : BigDecimal.ZERO);
        o.setCourierTracking(trimToNull(req.courierTracking()));
        o.setNotes(trimToNull(req.notes()));
        o.setStatus("PENDING");
        return OutsourceOrderResponse.from(outsourceOrderRepository.save(o));
    }

    @Transactional
    public OutsourceOrderResponse updateOutsourceStatus(Long id, OutsourceStatusRequest req) {
        LabOutsourceOrder o = outsourceOrderRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("OutsourceOrder", id));
        String st = req.status().trim().toUpperCase();
        o.setStatus(st);
        if ("DISPATCHED".equals(st) && o.getDispatchedAt() == null) o.setDispatchedAt(Instant.now());
        if ("RECEIVED".equals(st) && o.getReceivedAt() == null) o.setReceivedAt(Instant.now());
        if (StringUtils.hasText(req.courierTracking())) o.setCourierTracking(req.courierTracking().trim());
        if (StringUtils.hasText(req.externalReportRef())) o.setExternalReportRef(req.externalReportRef().trim());
        if (StringUtils.hasText(req.notes())) o.setNotes(req.notes().trim());
        return OutsourceOrderResponse.from(o);
    }

    // --- 3. Home Sample Collection ---

    @Transactional(readOnly = true)
    public List<HomeCollectionResponse> listHomeCollections() {
        return homeCollectionRepository.findAllByOrderByScheduledDateDescIdDesc().stream()
                .map(HomeCollectionResponse::from).toList();
    }

    @Transactional
    public HomeCollectionResponse createHomeCollection(HomeCollectionRequest req) {
        long seq = sequenceService.nextOrCreate("LAB_HOME_COLL");
        LabHomeCollection h = new LabHomeCollection();
        h.setBookingNumber("HC-%05d".formatted(seq));
        h.setPatientName(req.patientName().trim());
        h.setPatientPhone(req.patientPhone().trim());
        h.setAddress(req.address().trim());
        h.setLandmark(trimToNull(req.landmark()));
        h.setScheduledDate(req.scheduledDate());
        h.setTimeSlot(req.timeSlot().trim());
        h.setRequestedTests(req.requestedTests().trim());
        h.setPhlebotomistName(trimToNull(req.phlebotomistName()));
        h.setVisitFee(req.visitFee() != null ? req.visitFee() : BigDecimal.ZERO);
        h.setNotes(trimToNull(req.notes()));
        h.setStatus(StringUtils.hasText(req.phlebotomistName()) ? "ASSIGNED" : "BOOKED");
        return HomeCollectionResponse.from(homeCollectionRepository.save(h));
    }

    @Transactional
    public HomeCollectionResponse updateHomeCollectionStatus(Long id, HomeCollectionStatusRequest req) {
        LabHomeCollection h = homeCollectionRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("HomeCollection", id));
        String st = req.status().trim().toUpperCase();
        h.setStatus(st);
        if (StringUtils.hasText(req.phlebotomistName())) h.setPhlebotomistName(req.phlebotomistName().trim());
        if (StringUtils.hasText(req.notes())) h.setNotes(req.notes().trim());
        if ("COLLECTED".equals(st) && h.getCollectedAt() == null) h.setCollectedAt(Instant.now());
        return HomeCollectionResponse.from(h);
    }

    // --- 4. WhatsApp Delivery ---

    @Transactional(readOnly = true)
    public List<WhatsappDispatchResponse> listWhatsappDispatches() {
        return whatsappDispatchRepository.findTop50ByOrderBySentAtDesc().stream()
                .map(WhatsappDispatchResponse::from).toList();
    }

    @Transactional
    public WhatsappDispatchResponse logWhatsappDispatch(WhatsappDispatchRequest req) {
        LabWhatsappDispatch w = new LabWhatsappDispatch();
        w.setRecipientPhone(req.recipientPhone().trim());
        w.setPatientName(req.patientName().trim());
        w.setReportRef(req.reportRef().trim());
        w.setPortalUrl(trimToNull(req.portalUrl()));
        w.setMessageBody(req.messageBody().trim());
        w.setChannel(StringUtils.hasText(req.channel()) ? req.channel().trim().toUpperCase() : "WHATSAPP_LINK");
        w.setStatus("SENT");
        w.setSentBy(CurrentUser.username());
        w.setSentAt(Instant.now());
        return WhatsappDispatchResponse.from(whatsappDispatchRepository.save(w));
    }

    // --- 5. Histopathology / Cytology ---

    @Transactional(readOnly = true)
    public List<HistopathResponse> listHistopathReports() {
        return histopathReportRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(HistopathResponse::from).toList();
    }

    @Transactional
    public HistopathResponse createHistopathReport(HistopathRequest req) {
        long seq = sequenceService.nextOrCreate("LAB_HISTO");
        LabHistopathReport r = new LabHistopathReport();
        r.setCaseNumber("HP-%05d".formatted(seq));
        applyHistopathFields(r, req);
        if (r.getReceiptDate() == null) {
            r.setReceiptDate(java.time.LocalDate.now());
        }
        if (req.finalizeNow()) {
            r.setStatus("FINALIZED");
            r.setFinalizedAt(Instant.now());
            if (r.getDispatchDate() == null) {
                r.setDispatchDate(java.time.LocalDate.now());
            }
        } else {
            r.setStatus("DRAFT");
        }
        return HistopathResponse.from(histopathReportRepository.save(r));
    }

    @Transactional
    public HistopathResponse updateHistopathReport(Long id, HistopathRequest req) {
        LabHistopathReport r = histopathReportRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("HistopathReport", id));
        applyHistopathFields(r, req);
        if (req.finalizeNow() && !"FINALIZED".equals(r.getStatus())) {
            r.setStatus("FINALIZED");
            r.setFinalizedAt(Instant.now());
            if (r.getDispatchDate() == null) {
                r.setDispatchDate(java.time.LocalDate.now());
            }
        }
        return HistopathResponse.from(r);
    }

    @Transactional
    public HistopathResponse finalizeHistopathReport(Long id) {
        LabHistopathReport r = histopathReportRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("HistopathReport", id));
        r.setStatus("FINALIZED");
        r.setFinalizedAt(Instant.now());
        if (r.getDispatchDate() == null) {
            r.setDispatchDate(java.time.LocalDate.now());
        }
        return HistopathResponse.from(r);
    }

    private void applyHistopathFields(LabHistopathReport r, HistopathRequest req) {
        r.setAccessionNumber(trimToNull(req.accessionNumber()));
        r.setPatientName(req.patientName().trim());
        r.setPatientAgeSex(trimToNull(req.patientAgeSex()));
        r.setReferringPhysician(trimToNull(req.referringPhysician()));
        r.setSpecimenType(req.specimenType().trim());
        r.setProcedurePerformed(trimToNull(req.procedurePerformed()));
        if (req.receiptDate() != null) {
            r.setReceiptDate(req.receiptDate());
        }
        r.setDispatchDate(req.dispatchDate());
        r.setClinicalHistory(trimToNull(req.clinicalHistory()));
        r.setGrossExamination(trimToNull(req.grossExamination()));
        r.setMicroscopy(trimToNull(req.microscopy()));
        r.setSpecialStains(trimToNull(req.specialStains()));
        r.setImpression(req.impression().trim());
        r.setClinicalComment(trimToNull(req.clinicalComment()));
        r.setPathologistName(StringUtils.hasText(req.pathologistName()) ? req.pathologistName().trim() : CurrentUser.username());
        r.setPathologistQualification(trimToNull(req.pathologistQualification()));
        r.setPathologistCouncilNo(trimToNull(req.pathologistCouncilNo()));
        r.setImagesJson(trimToNull(req.imagesJson()));
    }

    private static String trimToNull(String s) {
        return StringUtils.hasText(s) ? s.trim() : null;
    }
}
