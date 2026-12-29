package np.com.lims.pathologyops.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.model.Priority;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.LabOrderService;
import np.com.lims.order.dto.OrderDtos;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.entity.*;
import np.com.lims.pathologyops.lis.LisProtocolParser;
import np.com.lims.pathologyops.lis.LisProtocolParser.ParameterRule;
import np.com.lims.pathologyops.lis.LisProtocolParser.ParsedSpecimen;
import np.com.lims.pathologyops.repository.*;
import np.com.lims.patient.PatientPrivacy;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.*;
import np.com.lims.report.ReportReleasedEvent;
import np.com.lims.report.ReportRepository;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.entity.ReportTest;
import np.com.lims.report.entity.ReportType;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.dto.ResultDtos.ValueInput;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.ResultValue;
import np.com.lims.result.entity.TestResult;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.SampleService;
import np.com.lims.sample.dto.SampleDtos;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleItem;
import np.com.lims.sample.entity.SampleStatus;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.hibernate.Session;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.event.EventListener;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

@Service
public class PathologyOpsService {

    private static final String MODULE = "PATHOLOGY_OPS";

    private final LabAnalyzerRepository analyzerRepository;
    private final LabAnalyzerMessageRepository analyzerMessageRepository;
    private final LabB2bPartnerRepository b2bPartnerRepository;
    private final LabB2bPartnerRateRepository partnerRateRepository;
    private final LabB2bLedgerEntryRepository ledgerEntryRepository;
    private final ClientLedgerService clientLedgerService;
    private final LabOutsourceOrderRepository outsourceOrderRepository;
    private final LabHomeCollectionRepository homeCollectionRepository;
    private final LabWhatsappDispatchRepository whatsappDispatchRepository;
    private final LabHistopathReportRepository histopathReportRepository;
    private final SampleRepository sampleRepository;
    private final SampleService sampleService;
    private final TestResultRepository testResultRepository;
    private final TestResultService testResultService;
    private final LabTestRepository labTestRepository;
    private final PatientRepository patientRepository;
    private final LabOrderRepository labOrderRepository;
    private final LabOrderService labOrderService;
    private final InvoiceRepository invoiceRepository;
    private final ReportRepository reportRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final AccountingBridgeService accountingBridgeService;
    private final EntityManager entityManager;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final ObjectMapper objectMapper;
    private final PasswordEncoder passwordEncoder;
    private final np.com.lims.branch.BranchStamp branchStamp;
    private final DoctorRepository doctorRepository;

    public PathologyOpsService(
            LabAnalyzerRepository analyzerRepository,
            LabAnalyzerMessageRepository analyzerMessageRepository,
            LabB2bPartnerRepository b2bPartnerRepository,
            LabB2bPartnerRateRepository partnerRateRepository,
            LabB2bLedgerEntryRepository ledgerEntryRepository,
            ClientLedgerService clientLedgerService,
            LabOutsourceOrderRepository outsourceOrderRepository,
            LabHomeCollectionRepository homeCollectionRepository,
            LabWhatsappDispatchRepository whatsappDispatchRepository,
            LabHistopathReportRepository histopathReportRepository,
            SampleRepository sampleRepository,
            SampleService sampleService,
            TestResultRepository testResultRepository,
            TestResultService testResultService,
            LabTestRepository labTestRepository,
            PatientRepository patientRepository,
            LabOrderRepository labOrderRepository,
            LabOrderService labOrderService,
            InvoiceRepository invoiceRepository,
            ReportRepository reportRepository,
            LaboratoryProfileService laboratoryProfileService,
            AccountingBridgeService accountingBridgeService,
            EntityManager entityManager,
            SequenceService sequenceService,
            AuditService auditService,
            ObjectMapper objectMapper,
            PasswordEncoder passwordEncoder,
            np.com.lims.branch.BranchStamp branchStamp) {
        this(analyzerRepository, analyzerMessageRepository, b2bPartnerRepository, partnerRateRepository,
                ledgerEntryRepository, clientLedgerService, outsourceOrderRepository, homeCollectionRepository,
                whatsappDispatchRepository, histopathReportRepository, sampleRepository, sampleService,
                testResultRepository, testResultService, labTestRepository, patientRepository,
                labOrderRepository, labOrderService, invoiceRepository, reportRepository,
                laboratoryProfileService, accountingBridgeService, entityManager, sequenceService,
                auditService, objectMapper, passwordEncoder, branchStamp, null);
    }

    @Autowired
    public PathologyOpsService(
            LabAnalyzerRepository analyzerRepository,
            LabAnalyzerMessageRepository analyzerMessageRepository,
            LabB2bPartnerRepository b2bPartnerRepository,
            LabB2bPartnerRateRepository partnerRateRepository,
            LabB2bLedgerEntryRepository ledgerEntryRepository,
            ClientLedgerService clientLedgerService,
            LabOutsourceOrderRepository outsourceOrderRepository,
            LabHomeCollectionRepository homeCollectionRepository,
            LabWhatsappDispatchRepository whatsappDispatchRepository,
            LabHistopathReportRepository histopathReportRepository,
            SampleRepository sampleRepository,
            SampleService sampleService,
            TestResultRepository testResultRepository,
            TestResultService testResultService,
            LabTestRepository labTestRepository,
            PatientRepository patientRepository,
            LabOrderRepository labOrderRepository,
            LabOrderService labOrderService,
            InvoiceRepository invoiceRepository,
            ReportRepository reportRepository,
            LaboratoryProfileService laboratoryProfileService,
            AccountingBridgeService accountingBridgeService,
            EntityManager entityManager,
            SequenceService sequenceService,
            AuditService auditService,
            ObjectMapper objectMapper,
            PasswordEncoder passwordEncoder,
            np.com.lims.branch.BranchStamp branchStamp,
            DoctorRepository doctorRepository) {
        this.analyzerRepository = analyzerRepository;
        this.analyzerMessageRepository = analyzerMessageRepository;
        this.b2bPartnerRepository = b2bPartnerRepository;
        this.partnerRateRepository = partnerRateRepository;
        this.ledgerEntryRepository = ledgerEntryRepository;
        this.clientLedgerService = clientLedgerService;
        this.outsourceOrderRepository = outsourceOrderRepository;
        this.homeCollectionRepository = homeCollectionRepository;
        this.whatsappDispatchRepository = whatsappDispatchRepository;
        this.histopathReportRepository = histopathReportRepository;
        this.sampleRepository = sampleRepository;
        this.sampleService = sampleService;
        this.testResultRepository = testResultRepository;
        this.testResultService = testResultService;
        this.labTestRepository = labTestRepository;
        this.patientRepository = patientRepository;
        this.labOrderRepository = labOrderRepository;
        this.labOrderService = labOrderService;
        this.invoiceRepository = invoiceRepository;
        this.reportRepository = reportRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.accountingBridgeService = accountingBridgeService;
        this.entityManager = entityManager;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.objectMapper = objectMapper;
        this.passwordEncoder = passwordEncoder;
        this.branchStamp = branchStamp;
        this.doctorRepository = doctorRepository;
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
        a.setAutoApply(Boolean.TRUE.equals(req.autoApply()));
        a.setBidirectionalEnabled(req.bidirectionalEnabled() == null || req.bidirectionalEnabled());
        a.setQcBarcodePrefix(StringUtils.hasText(req.qcBarcodePrefix()) ? req.qcBarcodePrefix().trim().toUpperCase() : "QC");
        a.setApiKey("LIS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 24).toUpperCase());
        a.setActive(req.active() == null || req.active());
        LabAnalyzer saved = analyzerRepository.save(a);
        auditService.record(MODULE, "ANALYZER_CREATE", "LabAnalyzer", saved.getId(), "Registered analyzer " + code, null, null);
        return AnalyzerResponse.from(saved);
    }

    @Transactional
    public AnalyzerResponse updateAnalyzer(Long id, AnalyzerRequest req) {
        LabAnalyzer a = TenantGuard.owned(analyzerRepository.findById(id), LabAnalyzer::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Analyzer", id));
        a.setName(req.name().trim());
        a.setManufacturer(trimToNull(req.manufacturer()));
        if (StringUtils.hasText(req.protocol())) {
            a.setProtocol(req.protocol().trim().toUpperCase());
        }
        a.setConnectionInfo(trimToNull(req.connectionInfo()));
        a.setParameterMapJson(trimToNull(req.parameterMapJson()));
        if (req.autoApply() != null) {
            a.setAutoApply(req.autoApply());
        }
        if (req.bidirectionalEnabled() != null) {
            a.setBidirectionalEnabled(req.bidirectionalEnabled());
        }
        if (req.qcBarcodePrefix() != null) {
            a.setQcBarcodePrefix(trimToNull(req.qcBarcodePrefix().toUpperCase()));
        }
        if (req.active() != null) {
            a.setActive(req.active());
        }
        auditService.record(MODULE, "ANALYZER_UPDATE", "LabAnalyzer", a.getId(), "Updated analyzer " + a.getCode(), null, null);
        return AnalyzerResponse.from(a);
    }

    @Transactional
    public AnalyzerResponse rotateAnalyzerKey(Long id) {
        LabAnalyzer a = TenantGuard.owned(analyzerRepository.findById(id), LabAnalyzer::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Analyzer", id));
        a.setApiKey("LIS-" + UUID.randomUUID().toString().replace("-", "").substring(0, 24).toUpperCase());
        auditService.record(MODULE, "ANALYZER_KEY_ROTATE", "LabAnalyzer", a.getId(), "Rotated LIS API key for " + a.getCode(), null, null);
        return AnalyzerResponse.from(a);
    }

    @Transactional(readOnly = true)
    public List<AnalyzerMessageResponse> listAnalyzerMessages() {
        return analyzerMessageRepository.findTop50ByOrderByReceivedAtDesc().stream()
                .map(AnalyzerMessageResponse::from).toList();
    }

    @Transactional
    public List<AnalyzerMessageResponse> ingestAnalyzerPayload(AnalyzerIngestRequest req) {
        LabAnalyzer analyzer = TenantGuard.owned(analyzerRepository.findById(req.analyzerId()), LabAnalyzer::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Analyzer", req.analyzerId()));
        return ingestForAnalyzer(analyzer, req.format(), req.sampleBarcode(), req.rawPayload(), req.results(),
                "LIS:" + analyzer.getCode());
    }

    @Transactional
    public AnalyzerMessageResponse markMessageApplied(Long id) {
        LabAnalyzerMessage msg = TenantGuard.owned(analyzerMessageRepository.findById(id), LabAnalyzerMessage::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("AnalyzerMessage", id));
        String actor = CurrentUser.username() + " (LIS:" + msg.getAnalyzer().getCode() + ")";
        applyMessageInternal(msg, actor);
        return AnalyzerMessageResponse.from(msg);
    }

    @Transactional(readOnly = true)
    public WorklistResponse queryWorklistForAnalyzer(Long analyzerId, String barcode) {
        LabAnalyzer analyzer = TenantGuard.owned(analyzerRepository.findById(analyzerId), LabAnalyzer::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Analyzer", analyzerId));
        return buildWorklistResponse(analyzer, barcode);
    }

    // --- Machine API-key authenticated endpoints (/api/lis/**) ---

    @Transactional
    public MachineHeartbeatResponse machineHeartbeat(String apiKey) {
        return runWithMachineApiKey(apiKey, analyzer -> {
            analyzer.setLastSeenAt(Instant.now());
            return new MachineHeartbeatResponse(
                    analyzer.getCode(),
                    analyzer.getName(),
                    analyzer.getProtocol(),
                    analyzer.isAutoApply(),
                    analyzer.isBidirectionalEnabled(),
                    Instant.now()
            );
        });
    }

    @Transactional
    public List<AnalyzerMessageResponse> machineIngest(String apiKey, String format, String sampleBarcode,
                                                       String rawPayload, Map<String, String> results) {
        return runWithMachineApiKey(apiKey, analyzer ->
                ingestForAnalyzer(analyzer, format, sampleBarcode, rawPayload, results, "LIS:" + analyzer.getCode()));
    }

    @Transactional(readOnly = true)
    public WorklistResponse machineQueryWorklist(String apiKey, String barcode) {
        return runWithMachineApiKey(apiKey, analyzer -> {
            analyzer.setLastSeenAt(Instant.now());
            if (!analyzer.isBidirectionalEnabled()) {
                throw ApiException.conflict("Bidirectional host-query is disabled for analyzer " + analyzer.getCode());
            }
            return buildWorklistResponse(analyzer, barcode);
        });
    }

    private <T> T runWithMachineApiKey(String apiKey, Function<LabAnalyzer, T> callback) {
        if (!StringUtils.hasText(apiKey)) {
            throw new ApiException(ErrorCode.AUTHENTICATION_REQUIRED, "Missing X-Analyzer-Key header");
        }
        LabAnalyzer analyzer = analyzerRepository.findByApiKeyAndActiveTrue(apiKey.trim())
                .orElseThrow(() -> new ApiException(ErrorCode.INVALID_CREDENTIALS, "Invalid or inactive analyzer API key"));
        Long orgId = analyzer.getOrganizationId();
        Session session = entityManager.unwrap(Session.class);
        Long previousTenant = TenantContext.get();
        try {
            TenantContext.set(orgId);
            session.enableFilter("tenantFilter").setParameter("tenantId", orgId);
            return callback.apply(analyzer);
        } finally {
            session.disableFilter("tenantFilter");
            if (previousTenant != null) {
                TenantContext.set(previousTenant);
                session.enableFilter("tenantFilter").setParameter("tenantId", previousTenant);
            } else {
                TenantContext.clear();
            }
        }
    }

    private List<AnalyzerMessageResponse> ingestForAnalyzer(LabAnalyzer analyzer,
                                                            String formatHint,
                                                            String barcodeHint,
                                                            String rawPayload,
                                                            Map<String, String> jsonResults,
                                                            String actorLabel) {
        analyzer.setLastSeenAt(Instant.now());
        String detectedFormat = LisProtocolParser.detectFormat(rawPayload, formatHint);

        List<ParsedSpecimen> batches;
        if ("HL7".equals(detectedFormat) && StringUtils.hasText(rawPayload)) {
            batches = LisProtocolParser.parseHl7(rawPayload, barcodeHint);
        } else if ("ASTM".equals(detectedFormat) && StringUtils.hasText(rawPayload)) {
            batches = LisProtocolParser.parseAstm(rawPayload, barcodeHint);
        } else if (jsonResults != null && !jsonResults.isEmpty()) {
            if (!StringUtils.hasText(barcodeHint)) {
                throw ApiException.badRequest("Sample barcode is required for JSON readings");
            }
            // A JSON push carries bare values, so every reading is taken at face value as final.
            Map<String, LisProtocolParser.Reading> jsonReadings = new LinkedHashMap<>();
            jsonResults.forEach((code, value) -> jsonReadings.put(code, LisProtocolParser.Reading.of(value)));
            batches = List.of(new ParsedSpecimen(barcodeHint.trim(), "JSON", jsonReadings));
        } else {
            throw ApiException.badRequest("Provide either structured JSON readings or a valid HL7/ASTM payload");
        }

        if (batches.isEmpty()) {
            throw ApiException.badRequest("No valid specimen readings found in " + detectedFormat + " payload");
        }

        List<AnalyzerMessageResponse> responses = new ArrayList<>();
        String qcPrefix = trimToNull(analyzer.getQcBarcodePrefix());

        for (ParsedSpecimen batch : batches) {
            String parsedJson;
            try {
                parsedJson = objectMapper.writeValueAsString(batch.readings());
            } catch (Exception ex) {
                throw ApiException.badRequest("Unable to serialize parsed readings");
            }

            LabAnalyzerMessage msg = new LabAnalyzerMessage();
            msg.setAnalyzer(analyzer);
            msg.setSampleBarcode(batch.sampleBarcode().trim());
            msg.setMessageFormat(batch.format());
            msg.setRawPayload(trimToNull(rawPayload));
            msg.setParsedResultsJson(parsedJson);
            msg.setReceivedAt(Instant.now());

            boolean isQc = qcPrefix != null
                    && batch.sampleBarcode().trim().toUpperCase(Locale.ROOT).startsWith(qcPrefix.toUpperCase(Locale.ROOT));
            msg.setQc(isQc);

            if (isQc) {
                msg.setStatus("QC_LOGGED");
                msg.setStatusNote("Quality Control barcode detected (" + qcPrefix + "*) — isolated from patient results");
                analyzerMessageRepository.save(msg);
            } else {
                // Preview sample lookup immediately so the queue shows matched patient before Apply
                Sample previewSample = resolveSample(batch.sampleBarcode());
                if (previewSample != null) {
                    msg.setMatchedSampleId(previewSample.getId());
                    msg.setMatchedPatientName(PatientPrivacy.displayName(previewSample.getPatient()));
                }
                msg.setStatus("RECEIVED");
                analyzerMessageRepository.save(msg);

                if (analyzer.isAutoApply()) {
                    applyMessageInternal(msg, actorLabel);
                }
            }
            responses.add(AnalyzerMessageResponse.from(msg));
        }
        return responses;
    }

    private void applyMessageInternal(LabAnalyzerMessage msg, String actorLabel) {
        if (msg.isQc()) {
            msg.setStatus("QC_LOGGED");
            msg.setStatusNote("QC run cannot be applied to patient results");
            return;
        }

        Sample sample = resolveSample(msg.getSampleBarcode());
        if (sample == null) {
            msg.setStatus("UNMATCHED");
            msg.setStatusNote("No sample found for barcode/accession: " + msg.getSampleBarcode());
            msg.setMatchedSampleId(null);
            msg.setMatchedPatientName(null);
            msg.setMatchedCount(0);
            return;
        }

        msg.setMatchedSampleId(sample.getId());
        String patientName = PatientPrivacy.displayName(sample.getPatient());
        msg.setMatchedPatientName(patientName);

        List<TestResult> results = testResultRepository.findBySampleIdOrderByIdAsc(sample.getId());
        if (results.isEmpty()) {
            msg.setStatus("UNMATCHED");
            msg.setStatusNote("Sample found (" + sample.getStatus() + ") — receive sample in Lab to open results, then Reprocess");
            msg.setMatchedCount(0);
            return;
        }

        Map<String, LisProtocolParser.Reading> readings;
        try {
            readings = readStoredReadings(msg.getParsedResultsJson());
        } catch (Exception ex) {
            msg.setStatus("FAILED");
            msg.setStatusNote("Corrupt parsed readings JSON: " + ex.getMessage());
            return;
        }

        Map<String, ParameterRule> paramRules = LisProtocolParser.parseParameterMap(
                msg.getAnalyzer().getParameterMapJson(), objectMapper);

        // One analyzer reading must land on exactly one result slot. `readings` stays untouched
        // (it's still needed below to report which incoming codes matched nothing at all); this
        // copy is drained as each code is claimed, so two result parameters that both resolve to
        // the same machine code — e.g. a standalone Glucose test and a GTT panel whose timepoints
        // are also coded/named "Glucose" on this analyzer — can no longer both receive the single
        // reading meant for only one of them. First match wins, in sample-item order.
        // Code -> raw value, which is all the matcher needs; the instrument's metadata is looked
        // up from `readings` once a code has been claimed.
        Map<String, String> available = new LinkedHashMap<>();
        readings.forEach((code, r) -> available.put(code, r.value()));

        Set<String> matchedMachineKeys = new LinkedHashSet<>();
        /** Readings deliberately not stored, each with why — surfaced on the message, never silent. */
        List<String> rejected = new ArrayList<>();
        int correctedValues = 0;
        int preliminaryValues = 0;
        int totalMatchedValues = 0;
        int updatedTests = 0;
        int lockedMatchedTests = 0;

        for (TestResult tr : results) {
            if (tr.isCulture()) continue;

            List<ValueInput> inputs = new ArrayList<>();
            boolean hadMatchInLocked = false;

            for (ResultValue rv : tr.getValues()) {
                TestParameter tp = rv.getParameter();
                if (tp == null || tp.isCalculated()) continue;

                MatchedReading match = findReadingForParameter(tp, available, paramRules);
                if (match == null) continue;
                available.remove(match.machineCode());
                LisProtocolParser.Reading reading = readings.get(match.machineCode());

                // The instrument is telling us it has no result. Storing anything here would
                // invent a measurement it explicitly declined to make.
                if (reading != null && reading.isUnobtainable()) {
                    rejected.add(match.machineCode() + " (instrument reported no result)");
                    continue;
                }

                if (!tr.getStatus().isValueEditable()) {
                    hadMatchInLocked = true;
                    continue;
                }

                // A unit the parameter is not configured in means the number means something
                // different from what the slot expects. An explicit conversion rule for this code
                // is the lab saying they have already handled it, so only unmapped codes are
                // checked.
                if (reading != null && match.rule() == null && unitConflicts(reading.units(), tp.getUnit())) {
                    rejected.add(match.machineCode() + " (sent " + reading.units()
                            + ", parameter is " + tp.getUnit() + ")");
                    continue;
                }

                String transformed = match.rule() != null ? match.rule().transform(match.rawValue()) : match.rawValue().trim();
                String statusNote = instrumentStatusNote(reading);
                if (reading != null && reading.isCorrected()) correctedValues++;
                if (reading != null && reading.isPreliminary()) preliminaryValues++;

                if (rv.getDataType() == ParameterDataType.NUMERIC) {
                    BigDecimal num = parseSafeDecimal(transformed);
                    if (num != null) {
                        String qualifier = detectionLimitQualifier(transformed);
                        String comment = qualifier == null ? null
                                : "Analyzer reported " + qualifier + " " + num
                                        + " — detection-limit result, not an exact measurement";
                        inputs.add(new ValueInput(tp.getId(), num, null, joinNotes(comment, statusNote)));
                        matchedMachineKeys.add(match.machineCode());
                    }
                } else {
                    if (StringUtils.hasText(transformed)) {
                        inputs.add(new ValueInput(tp.getId(), null, transformed, statusNote));
                        matchedMachineKeys.add(match.machineCode());
                    }
                }
            }

            if (hadMatchInLocked) {
                lockedMatchedTests++;
            }

            if (!inputs.isEmpty()) {
                testResultService.applyAnalyzerValues(tr.getId(), inputs, actorLabel);
                totalMatchedValues += inputs.size();
                updatedTests++;
            }
        }

        List<String> unmatched = new ArrayList<>();
        for (String code : readings.keySet()) {
            if (!matchedMachineKeys.contains(code)) {
                unmatched.add(code);
            }
        }

        msg.setMatchedCount(totalMatchedValues);
        msg.setUnmatchedCodes(unmatched.isEmpty() ? null : String.join(", ", unmatched));

        if (totalMatchedValues == 0 && lockedMatchedTests > 0) {
            msg.setStatus("CONFLICT");
            msg.setStatusNote("Matched result is already VERIFIED/APPROVED — blocked auto-overwrite (amend manually if needed)");
            return;
        }
        if (totalMatchedValues == 0) {
            msg.setStatus("UNMATCHED");
            msg.setStatusNote("Sample matched (" + patientName + "), but 0 of " + readings.size()
                    + " analyzer codes matched ordered test parameters — configure Parameter Mapping and Reprocess");
            return;
        }

        msg.setAppliedAt(Instant.now());
        msg.setAppliedBy(actorLabel);

        StringBuilder note = new StringBuilder("Applied " + totalMatchedValues + " reading(s) across "
                + updatedTests + " test(s) for " + patientName);
        if (correctedValues > 0) {
            note.append(" · ").append(correctedValues).append(" CORRECTED by the analyzer — review before verifying");
        }
        if (preliminaryValues > 0) {
            note.append(" · ").append(preliminaryValues).append(" preliminary, final values expected");
        }
        if (!rejected.isEmpty()) {
            note.append(" · not stored: ").append(String.join(", ", rejected));
        }
        if (!unmatched.isEmpty()) {
            note.append(" · unmapped: ").append(String.join(", ", unmatched));
        }
        // Anything held back is a partial application, even when every mapped code landed —
        // "APPLIED" must not be shown for a message the lab still has something to resolve on.
        msg.setStatus(unmatched.isEmpty() && rejected.isEmpty() ? "APPLIED" : "PARTIAL");
        msg.setStatusNote(note.toString());
    }

    /**
     * Reads stored readings in either shape.
     *
     * <p>Messages saved before instrument metadata was captured hold {@code {"WBC":"5.8"}}; newer
     * ones hold {@code {"WBC":{"value":"5.8","units":...}}}. Reprocessing an old message must keep
     * working, so a bare string is read as a value with nothing else said about it.
     */
    private Map<String, LisProtocolParser.Reading> readStoredReadings(String json) throws Exception {
        Map<String, LisProtocolParser.Reading> out = new LinkedHashMap<>();
        JsonNode root = objectMapper.readTree(json);
        root.fields().forEachRemaining(entry -> {
            JsonNode node = entry.getValue();
            if (node.isObject()) {
                out.put(entry.getKey(), new LisProtocolParser.Reading(
                        text(node, "value"), text(node, "units"), text(node, "status"),
                        text(node, "abnormalFlag"), text(node, "referenceRange")));
            } else {
                out.put(entry.getKey(), LisProtocolParser.Reading.of(node.asText()));
            }
        });
        return out;
    }

    /**
     * What to record on the value when the instrument qualified it. A corrected or preliminary
     * result that reads identically to a plain final one is the thing worth preventing: whoever
     * verifies this result needs to see that the instrument revised it, or that it is not final.
     */
    private static String instrumentStatusNote(LisProtocolParser.Reading reading) {
        if (reading == null || reading.status() == null) {
            return null;
        }
        if (reading.isCorrected()) {
            return "Analyzer sent this as a CORRECTED result, replacing a value it reported earlier — "
                    + "confirm against the previous value before verifying";
        }
        if (reading.isPreliminary()) {
            return "Analyzer sent this as a PRELIMINARY result — a final value is expected to follow";
        }
        return null;
    }

    private static String joinNotes(String first, String second) {
        if (first == null) return second;
        if (second == null) return first;
        return first + " · " + second;
    }

    private static String text(JsonNode node, String field) {
        JsonNode v = node.get(field);
        return v == null || v.isNull() ? null : v.asText();
    }

    /**
     * Whether an instrument's unit for a reading contradicts the unit the parameter is configured
     * in — the case where a number would otherwise be stored under a unit it was not measured in.
     *
     * <p>Compared loosely on purpose: instruments write the same unit many ways
     * ({@code 10*3/uL}, {@code 10^3/µL}, {@code x10E3/uL}), and treating those as conflicts would
     * block working integrations. Only a genuine difference counts.
     */
    static boolean unitConflicts(String instrumentUnit, String configuredUnit) {
        String expected = normalizeUnit(configuredUnit);
        // Nothing to compare against: the instrument said nothing, or the parameter has no unit
        // (a ratio, an index, a titre), so there is no contradiction to detect.
        if (expected.isEmpty() || instrumentUnit == null || instrumentUnit.isBlank()) {
            return false;
        }
        if (normalizeUnit(instrumentUnit).equals(expected)) {
            return false;
        }
        // HL7 may send the unit as a coded element — "mg/dL^milligram per deciliter^UCUM" — so a
        // match on any component counts. The whole field is checked first because units like
        // 10^9/L legitimately contain the component separator.
        for (String part : instrumentUnit.split("\\^")) {
            if (!part.isBlank() && normalizeUnit(part).equals(expected)) {
                return false;
            }
        }
        return true;
    }

    private static String normalizeUnit(String unit) {
        if (unit == null) {
            return "";
        }
        String s = unit.toLowerCase(Locale.ROOT)
                .replace("µ", "u")
                .replace("μ", "u")
                .replace("^", "")
                .replace("*", "")
                .replace("e", "")
                .replace(" ", "")
                .replace(".", "");
        return s.replaceAll("[^a-z0-9/%]", "");
    }

    private record MatchedReading(String machineCode, String rawValue, ParameterRule rule) {}

    private MatchedReading findReadingForParameter(TestParameter tp,
                                                   Map<String, String> readings,
                                                   Map<String, ParameterRule> paramRules) {
        String tpCodeNorm = LisProtocolParser.normalizeKey(tp.getCode());
        String tpNameNorm = LisProtocolParser.normalizeKey(tp.getName());

        // 1. Explicit analyzer parameter map rule takes top precedence
        for (var entry : readings.entrySet()) {
            String mCode = entry.getKey();
            ParameterRule rule = paramRules.get(LisProtocolParser.normalizeKey(mCode));
            if (rule != null) {
                String targetNorm = LisProtocolParser.normalizeKey(rule.targetCode());
                if ((!tpCodeNorm.isEmpty() && targetNorm.equals(tpCodeNorm))
                        || (!tpNameNorm.isEmpty() && targetNorm.equals(tpNameNorm))) {
                    return new MatchedReading(mCode, entry.getValue(), rule);
                }
            }
        }

        // 2. Direct normalized match against TestParameter.code
        if (!tpCodeNorm.isEmpty()) {
            for (var entry : readings.entrySet()) {
                if (LisProtocolParser.normalizeKey(entry.getKey()).equals(tpCodeNorm)) {
                    return new MatchedReading(entry.getKey(), entry.getValue(), null);
                }
            }
        }

        // 3. Direct normalized match against TestParameter.name
        if (!tpNameNorm.isEmpty()) {
            for (var entry : readings.entrySet()) {
                if (LisProtocolParser.normalizeKey(entry.getKey()).equals(tpNameNorm)) {
                    return new MatchedReading(entry.getKey(), entry.getValue(), null);
                }
            }
        }
        return null;
    }

    private Sample resolveSample(String barcodeOrAccession) {
        if (!StringUtils.hasText(barcodeOrAccession)) return null;
        String clean = barcodeOrAccession.trim();
        Optional<Sample> direct = sampleRepository.findByBarcodeValueIgnoreCase(clean)
                .or(() -> sampleRepository.findByAccessionNumberIgnoreCase(clean));
        if (direct.isPresent()) return direct.get();
        // Enterprise B2B fallback: if a partner clinic's own tube barcode was scanned onto our
        // LIS analyzer, resolve the accessioned core-lab Sample via LabOutsourceOrder.linkedSampleId!
        return outsourceOrderRepository.findFirstBySampleBarcodeIgnoreCaseOrderByIdDesc(clean)
                .filter(o -> o.getLinkedSampleId() != null)
                .flatMap(o -> sampleRepository.findDetailedById(o.getLinkedSampleId()))
                .orElse(null);
    }

    private static final Pattern DETECTION_LIMIT_QUALIFIER = Pattern.compile("^([<>≤≥]+)");

    private static BigDecimal parseSafeDecimal(String s) {
        if (!StringUtils.hasText(s)) return null;
        String clean = s.trim().replaceAll("^[<>≤≥]+", "").trim();
        try {
            return new BigDecimal(clean);
        } catch (NumberFormatException ex) {
            return null;
        }
    }

    /**
     * A reading like {@code <0.012} or {@code >1000} is reporting a detection-limit boundary, not
     * an exact measurement — {@link #parseSafeDecimal} has to return a bare number for the flag
     * and delta-check logic to work with, but discarding the qualifier entirely would make
     * "less than 0.012" indistinguishable from an actual 0.012 result everywhere downstream,
     * including on the printed report. Callers that successfully parse a qualified reading should
     * carry this back into the value's comment instead of silently dropping it.
     */
    private static String detectionLimitQualifier(String s) {
        if (!StringUtils.hasText(s)) return null;
        Matcher m = DETECTION_LIMIT_QUALIFIER.matcher(s.trim());
        return m.find() ? m.group(1) : null;
    }

    private WorklistResponse buildWorklistResponse(LabAnalyzer analyzer, String barcode) {
        Sample sample = resolveSample(barcode);
        if (sample == null) {
            return new WorklistResponse(false, barcode, null, null, null, null,
                    null, null, null, null, List.of(), null, null);
        }

        // Build reverse map: normalized lab parameter code -> machine code
        Map<String, ParameterRule> forwardRules = LisProtocolParser.parseParameterMap(
                analyzer.getParameterMapJson(), objectMapper);
        Map<String, String> reverseMap = new HashMap<>();
        for (ParameterRule r : forwardRules.values()) {
            reverseMap.put(LisProtocolParser.normalizeKey(r.targetCode()), r.machineCode());
        }

        List<WorklistTestItem> testItems = new ArrayList<>();
        Set<String> allMachineCodes = new LinkedHashSet<>();

        for (SampleItem si : sample.getItems()) {
            List<String> paramCodes = new ArrayList<>();
            List<String> machineCodes = new ArrayList<>();
            if (si.getTest() != null && si.getTest().getParameters() != null) {
                for (TestParameter p : si.getTest().getParameters()) {
                    if (!p.isActive() || p.isCalculated()) continue;
                    String pCode = StringUtils.hasText(p.getCode()) ? p.getCode() : p.getName();
                    paramCodes.add(pCode);
                    String mCode = reverseMap.getOrDefault(LisProtocolParser.normalizeKey(pCode),
                            reverseMap.getOrDefault(LisProtocolParser.normalizeKey(p.getName()), pCode));
                    machineCodes.add(mCode);
                    allMachineCodes.add(mCode);
                }
            }
            testItems.add(new WorklistTestItem(si.getTestCode(), si.getTestName(), paramCodes, machineCodes));
        }

        String pName = PatientPrivacy.displayName(sample.getPatient());
        String mrn = sample.getPatient().getMrn();
        String gender = sample.getPatient().getGender() != null ? sample.getPatient().getGender().name() : "U";
        String genderShort = gender.startsWith("M") ? "M" : (gender.startsWith("F") ? "F" : "U");
        Integer age = sample.getPatient().ageYears();

        // Build ready-to-transmit ASTM E1394 & HL7 ORM^O01 order snippets for the edge agent
        String astmTests = allMachineCodes.stream().map(c -> "^^^" + c).collect(java.util.stream.Collectors.joining("\\"));
        String astmOrder = "H|\\^&|||LabOS-LIS|||||||P|1\r"
                + "P|1|" + mrn + "|||" + pName + "|||" + genderShort + "\r"
                + "O|1|" + sample.getBarcodeValue() + "||" + astmTests + "|R\r"
                + "L|1|N";

        String hl7Now = java.time.format.DateTimeFormatter.ofPattern("yyyyMMddHHmmss")
                .withZone(java.time.ZoneOffset.UTC).format(Instant.now());
        StringBuilder hl7 = new StringBuilder();
        hl7.append("MSH|^~\\&|LabOS|LAB|").append(analyzer.getCode()).append("|LAB|").append(hl7Now)
                .append("||ORM^O01|").append(sample.getId()).append("|P|2.3.1\r");
        hl7.append("PID|1||").append(mrn).append("||").append(pName).append("|||").append(genderShort).append("\r");
        int seq = 1;
        for (String mCode : allMachineCodes) {
            hl7.append("ORC|NW|").append(sample.getBarcodeValue()).append("\r");
            hl7.append("OBR|").append(seq++).append("|").append(sample.getBarcodeValue()).append("|")
                    .append(sample.getAccessionNumber()).append("|").append(mCode).append("\r");
        }

        return new WorklistResponse(
                true,
                sample.getBarcodeValue(),
                sample.getAccessionNumber(),
                sample.getStatus().name(),
                sample.getSpecimenType().name(),
                sample.getOrder().getOrderNumber(),
                mrn,
                pName,
                gender,
                age,
                testItems,
                astmOrder,
                hl7.toString().trim()
        );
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
        if (req.creditDays() != null) p.setCreditDays(req.creditDays());
        p.setCurrentBalance(BigDecimal.ZERO);
        p.setActive(true);
        p.setPortalEnabled(true);
        p.setPortalToken(newPortalToken());
        if (StringUtils.hasText(req.portalPin())) {
            p.setPortalPin(validatePin(req.portalPin()));
        }
        p.setEnforceCreditLimit(Boolean.TRUE.equals(req.enforceCreditLimit()));
        p.setAllowBlankLetterhead(req.allowBlankLetterhead() == null || req.allowBlankLetterhead());
        LabB2bPartner saved = b2bPartnerRepository.save(p);

        // A lab that has been trading for years onboards clients who already owe them money. This
        // is the only moment it can be recorded, because the ledger's running balance is stamped
        // per row: a balance added later would leave every earlier row wrong.
        if (req.openingBalance() != null && req.openingBalance().signum() > 0) {
            clientLedgerService.recordOpeningBalance(saved, req.openingBalance(),
                    req.openingBalanceAsOf(), null);
            auditService.record(MODULE, "PARTNER_OPENING_BALANCE", "LabB2bPartner", saved.getId(),
                    "Opening balance of " + req.openingBalance() + " brought forward for "
                            + saved.getName(), null, null);
        }
        return B2bPartnerResponse.from(saved);
    }

    @Transactional
    public B2bPartnerResponse rotatePartnerPortalToken(Long id) {
        LabB2bPartner p = TenantGuard.owned(b2bPartnerRepository.findById(id), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", id));
        p.setPortalToken(newPortalToken());
        p.setPortalEnabled(true);
        auditService.record(MODULE, "PARTNER_TOKEN_ROTATE", "LabB2bPartner", id,
                "Rotated B2B portal link for partner " + p.getCode(), null, null);
        return B2bPartnerResponse.from(p);
    }

    @Transactional
    public B2bPartnerResponse setPartnerPortalEnabled(Long id, boolean enabled) {
        LabB2bPartner p = TenantGuard.owned(b2bPartnerRepository.findById(id), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", id));
        p.setPortalEnabled(enabled);
        if (enabled && !StringUtils.hasText(p.getPortalToken())) {
            p.setPortalToken(newPortalToken());
        }
        return B2bPartnerResponse.from(p);
    }

    @Transactional
    public B2bPartnerResponse updatePartnerSettings(Long id, B2bPartnerSettingsRequest req) {
        LabB2bPartner p = TenantGuard.owned(b2bPartnerRepository.findById(id), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", id));
        if (req.discountPercent() != null) p.setDiscountPercent(req.discountPercent());
        if (req.creditLimit() != null) p.setCreditLimit(req.creditLimit());
        if (req.creditDays() != null) p.setCreditDays(req.creditDays());
        if (req.enforceCreditLimit() != null) p.setEnforceCreditLimit(req.enforceCreditLimit());
        if (req.allowBlankLetterhead() != null) p.setAllowBlankLetterhead(req.allowBlankLetterhead());
        if (req.portalEnabled() != null) {
            p.setPortalEnabled(req.portalEnabled());
            if (req.portalEnabled() && !StringUtils.hasText(p.getPortalToken())) {
                p.setPortalToken(newPortalToken());
            }
        }
        if (Boolean.TRUE.equals(req.clearPortalPin())) {
            p.setPortalPin(null);
        } else if (StringUtils.hasText(req.portalPin())) {
            p.setPortalPin(validatePin(req.portalPin()));
        }
        if (req.contactPerson() != null) p.setContactPerson(trimToNull(req.contactPerson()));
        if (req.phone() != null) p.setPhone(trimToNull(req.phone()));
        if (req.email() != null) p.setEmail(trimToNull(req.email()));
        if (req.city() != null) p.setCity(trimToNull(req.city()));
        if (req.panNumber() != null) p.setPanNumber(trimToNull(req.panNumber()));
        auditService.record(MODULE, "PARTNER_SETTINGS_UPDATE", "LabB2bPartner", id,
                "Updated B2B partner settings for " + p.getCode(), null, null);
        return B2bPartnerResponse.from(p);
    }

    // --- 2A-i. Per-Test Custom Contract Rates ---

    @Transactional(readOnly = true)
    public List<PartnerRateResponse> listPartnerRates(Long partnerId) {
        LabB2bPartner partner = TenantGuard.owned(b2bPartnerRepository.findById(partnerId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", partnerId));
        List<LabB2bPartnerRate> rates = partnerRateRepository.findByPartnerIdOrderByIdAsc(partnerId);
        if (rates.isEmpty()) return List.of();
        Map<Long, LabTest> testsById = new HashMap<>();
        for (LabTest t : labTestRepository.findAllById(rates.stream().map(LabB2bPartnerRate::getLabTestId).toList())) {
            testsById.put(t.getId(), t);
        }
        return rates.stream()
                .map(r -> toPartnerRateResponse(r, testsById.get(r.getLabTestId()), partner))
                .toList();
    }

    @Transactional
    public PartnerRateResponse upsertPartnerRate(Long partnerId, PartnerRateRequest req) {
        LabB2bPartner partner = TenantGuard.owned(b2bPartnerRepository.findById(partnerId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", partnerId));
        if (req.customPrice().signum() < 0) {
            throw ApiException.conflict("Custom contract price cannot be negative");
        }
        np.com.lims.order.entity.DiscountType discType = req.discountType();
        BigDecimal discVal = req.discountValue();
        if (discType == np.com.lims.order.entity.DiscountType.NONE) {
            discVal = BigDecimal.ZERO;
        } else if (discType != null) {
            if (discVal == null || discVal.signum() < 0) {
                throw ApiException.conflict("Discount value cannot be negative");
            }
            if (discType == np.com.lims.order.entity.DiscountType.PERCENT
                    && discVal.compareTo(BigDecimal.valueOf(100)) > 0) {
                throw ApiException.conflict("Percentage discount cannot exceed 100%");
            }
            discVal = discVal.setScale(2, RoundingMode.HALF_UP);
        } else {
            discVal = null;
        }
        LabTest test = TenantGuard.owned(labTestRepository.findById(req.labTestId()), LabTest::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("LabTest", req.labTestId()));
        LabB2bPartnerRate rate = partnerRateRepository
                .findByPartnerIdAndLabTestId(partnerId, test.getId())
                .orElseGet(() -> {
                    LabB2bPartnerRate nr = new LabB2bPartnerRate();
                    nr.setPartner(partner);
                    nr.setLabTestId(test.getId());
                    return nr;
                });
        rate.setCustomPrice(req.customPrice().setScale(2, RoundingMode.HALF_UP));
        rate.setDiscountType(discType);
        rate.setDiscountValue(discVal);
        LabB2bPartnerRate saved = partnerRateRepository.save(rate);
        ClientRateService.ResolvedRate resolved = ClientRateService.resolve(test, saved, partner.getDiscountPercent());
        auditService.record(MODULE, "PARTNER_RATE_UPSERT", "LabB2bPartner", partnerId,
                "Set custom B2B rate for " + partner.getCode() + " / " + test.getCode()
                        + ": contract NPR " + resolved.contractPrice()
                        + ", discount NPR " + resolved.discountAmount()
                        + ", net ledger NPR " + resolved.netPrice(),
                null, null);
        return toPartnerRateResponse(saved, test, partner);
    }

    @Transactional
    public void deletePartnerRate(Long partnerId, Long labTestId) {
        TenantGuard.owned(b2bPartnerRepository.findById(partnerId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", partnerId));
        partnerRateRepository.deleteByPartnerIdAndLabTestId(partnerId, labTestId);
    }

    private PartnerRateResponse toPartnerRateResponse(LabB2bPartnerRate r, LabTest test, LabB2bPartner partner) {
        ClientRateService.ResolvedRate defaultResolved = ClientRateService.resolve(test, null, partner.getDiscountPercent());
        ClientRateService.ResolvedRate resolved = ClientRateService.resolve(test, r, partner.getDiscountPercent());
        return new PartnerRateResponse(
                r.getId(),
                r.getLabTestId(),
                test != null ? test.getCode() : "TEST-" + r.getLabTestId(),
                test != null ? test.getName() : "Removed Test #" + r.getLabTestId(),
                test != null && test.getDepartment() != null ? test.getDepartment().getName() : "General",
                resolved.catalogPrice(),
                defaultResolved.netPrice(),
                resolved.contractPrice(),
                r.getDiscountType(),
                r.getDiscountValue(),
                resolved.discountAmount(),
                resolved.netPrice(),
                resolved.discountSource(),
                test != null ? test.getB2bDiscountType() : null,
                test != null ? test.getB2bDiscountValue() : null
        );
    }

    // --- 2A-ii. B2B Credit Ledger, Payment Settlement & Monthly Statements ---

    @Transactional(readOnly = true)
    public B2bStatementResponse getPartnerStatement(Long partnerId, LocalDate from, LocalDate to) {
        LabB2bPartner partner = TenantGuard.owned(b2bPartnerRepository.findById(partnerId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", partnerId));
        return buildPartnerStatement(partner, from, to);
    }

    @Transactional
    private static boolean isReferenceLab(LabB2bPartner partner) {
        return partner != null && "REFERENCE_LAB".equalsIgnoreCase(partner.getPartnerType());
    }

    public B2bLedgerEntryResponse recordPartnerPayment(Long partnerId, B2bPaymentRequest req) {
        LabB2bPartner partner = TenantGuard.owned(b2bPartnerRepository.findById(partnerId), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", partnerId));
        if (req.amount() == null || req.amount().compareTo(BigDecimal.ZERO) == 0) {
            throw ApiException.conflict("Amount must be non-zero");
        }
        String type = StringUtils.hasText(req.entryType()) ? req.entryType().trim().toUpperCase() : "PAYMENT";
        if (!List.of("PAYMENT", "CREDIT_NOTE", "ADJUSTMENT", "CHARGE").contains(type)) {
            throw ApiException.conflict("Unsupported ledger entry type: " + type);
        }
        boolean refLab = isReferenceLab(partner);
        // For B2B Clients (Receivables), a PAYMENT settles oldest client-billed invoices first.
        // For Reference Labs (Payables), a PAYMENT pays down what WE owe the reference lab (AP 2010).
        if ("PAYMENT".equals(type) && !refLab) {
            ClientLedgerService.Settlement settlement = clientLedgerService.settle(
                    partnerId, req.amount().abs(), req.paymentMethod(), req.referenceNo(),
                    req.entryDate(), req.description());
            return ledgerEntryRepository.findById(settlement.ledgerEntryId())
                    .map(B2bLedgerEntryResponse::from)
                    .orElseThrow(() -> ApiException.notFound("LedgerEntry", settlement.ledgerEntryId()));
        }
        BigDecimal amt = req.amount().setScale(2, RoundingMode.HALF_UP);
        BigDecimal delta = switch (type) {
            case "PAYMENT", "CREDIT_NOTE" -> amt.abs().negate();
            case "CHARGE" -> amt.abs();
            default -> amt; // ADJUSTMENT allows positive or negative
        };
        BigDecimal newBal = (partner.getCurrentBalance() != null ? partner.getCurrentBalance() : BigDecimal.ZERO)
                .add(delta).setScale(2, RoundingMode.HALF_UP);
        partner.setCurrentBalance(newBal);

        String method = StringUtils.hasText(req.paymentMethod()) ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER";
        String refNo = trimToNull(req.referenceNo());
        String desc = StringUtils.hasText(req.description())
                ? req.description().trim()
                : ("PAYMENT".equals(type)
                        ? (refLab ? "Outsource payment to reference lab via " + method : "B2B Settlement received via " + method)
                        : (refLab ? "Outsource " + type.toLowerCase() + " entry" : type + " entry"));

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(partner);
        entry.setEntryType(type);
        entry.setEntryDate(req.entryDate() != null ? req.entryDate() : LocalDate.now());
        entry.setAmount(amt.abs());
        entry.setRunningBalance(newBal);
        entry.setPaymentMethod("PAYMENT".equals(type) ? method : null);
        entry.setReferenceNo(refNo);
        entry.setDescription(desc);
        entry.setPostedBy(CurrentUser.username());
        LabB2bLedgerEntry saved = ledgerEntryRepository.save(entry);

        if (refLab) {
            if ("PAYMENT".equals(type)) {
                accountingBridgeService.onOutsourcePaymentPaid(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), amt.abs(), method, refNo);
            } else if ("CHARGE".equals(type)) {
                accountingBridgeService.onOutsourceCostPosted(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), refNo != null ? refNo : ("OUT-" + saved.getId()), amt.abs());
            } else if ("CREDIT_NOTE".equals(type) || "ADJUSTMENT".equals(type)) {
                accountingBridgeService.onOutsourceCreditNotePosted(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), delta.negate(), type, desc);
            }
        } else {
            if ("PAYMENT".equals(type)) {
                accountingBridgeService.onB2bPaymentReceived(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), amt.abs(), method, refNo);
            } else if ("CHARGE".equals(type)) {
                accountingBridgeService.onB2bChargePosted(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), refNo != null ? refNo : ("B2B-" + saved.getId()), amt.abs());
            } else if ("CREDIT_NOTE".equals(type) || "ADJUSTMENT".equals(type)) {
                accountingBridgeService.onB2bCreditNotePosted(
                        partner.getId(), partner.getCode(), partner.getName(),
                        saved.getId(), delta.negate(), type, desc);
            }
        }
        auditService.record(MODULE, (refLab ? "OUTSOURCE_LEDGER_" : "B2B_LEDGER_") + type, "LabB2bPartner", partnerId,
                type + " of NPR " + amt.abs() + " for " + partner.getCode() + " (Balance: NPR " + newBal + ")",
                null, null);
        return B2bLedgerEntryResponse.from(saved);
    }

    private void postLedgerChargeForTransfer(LabOutsourceOrder o, String actor) {
        if (o == null || o.isLedgerPosted()) return;
        boolean outbound = "OUTBOUND".equalsIgnoreCase(o.getDirection());
        boolean inbound = "INBOUND".equalsIgnoreCase(o.getDirection());
        if (!inbound && !outbound) return;
        BigDecimal charge = o.getSendOutCost() != null ? o.getSendOutCost() : BigDecimal.ZERO;
        if (charge.signum() <= 0) return;

        LabB2bPartner partner = o.getReferenceLab();
        BigDecimal newBal = (partner.getCurrentBalance() != null ? partner.getCurrentBalance() : BigDecimal.ZERO)
                .add(charge).setScale(2, RoundingMode.HALF_UP);
        partner.setCurrentBalance(newBal);

        LabB2bLedgerEntry entry = new LabB2bLedgerEntry();
        entry.setPartner(partner);
        entry.setEntryType("CHARGE");
        entry.setEntryDate(LocalDate.now());
        entry.setAmount(charge);
        entry.setRunningBalance(newBal);
        entry.setReferenceNo(o.getOutsourceNumber());
        entry.setTransferId(o.getId());
        String desc = (outbound ? "Outsource Cost " : "B2B Referral ")
                + o.getOutsourceNumber() + " — " + o.getPatientName() + " (" + o.getTestName() + ")";
        entry.setDescription(desc.length() > 300 ? desc.substring(0, 297) + "..." : desc);
        entry.setPostedBy(StringUtils.hasText(actor) ? actor : "system");
        ledgerEntryRepository.save(entry);

        o.setLedgerPosted(true);
        if (outbound) {
            accountingBridgeService.onOutsourceCostPosted(
                    partner.getId(), partner.getCode(), partner.getName(),
                    o.getId(), o.getOutsourceNumber(), charge);
        } else {
            accountingBridgeService.onB2bChargePosted(
                    partner.getId(), partner.getCode(), partner.getName(),
                    o.getId(), o.getOutsourceNumber(), charge);
        }
    }

    private B2bStatementResponse buildPartnerStatement(LabB2bPartner partner, LocalDate from, LocalDate to) {
        LocalDate effectiveTo = to != null ? to : LocalDate.now();
        LocalDate effectiveFrom = from != null ? from : effectiveTo.withDayOfMonth(1);
        List<LabB2bLedgerEntry> allAsc = ledgerEntryRepository.findByPartnerIdOrderByEntryDateAscIdAsc(partner.getId());

        BigDecimal opening = BigDecimal.ZERO;
        BigDecimal totalCharges = BigDecimal.ZERO;
        BigDecimal totalPayments = BigDecimal.ZERO;
        List<B2bLedgerEntryResponse> rangeEntries = new ArrayList<>();

        for (LabB2bLedgerEntry e : allAsc) {
            if (e.getEntryDate().isBefore(effectiveFrom)) {
                opening = e.getRunningBalance();
            } else if (!e.getEntryDate().isAfter(effectiveTo)) {
                rangeEntries.add(B2bLedgerEntryResponse.from(e));
                if ("CHARGE".equalsIgnoreCase(e.getEntryType())) {
                    totalCharges = totalCharges.add(e.getAmount());
                } else if ("PAYMENT".equalsIgnoreCase(e.getEntryType()) || "CREDIT_NOTE".equalsIgnoreCase(e.getEntryType())) {
                    totalPayments = totalPayments.add(e.getAmount());
                }
            }
        }
        BigDecimal closing = rangeEntries.isEmpty()
                ? (allAsc.isEmpty() ? partner.getCurrentBalance() : opening)
                : rangeEntries.get(rangeEntries.size() - 1).runningBalance();

        LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(partner.getOrganizationId()).orElse(null);
        PartnerPortalHostLab hostLab = toHostLab(lab);
        return new B2bStatementResponse(
                B2bPartnerResponse.from(partner),
                hostLab,
                effectiveFrom,
                effectiveTo,
                opening.setScale(2, RoundingMode.HALF_UP),
                totalCharges.setScale(2, RoundingMode.HALF_UP),
                totalPayments.setScale(2, RoundingMode.HALF_UP),
                closing.setScale(2, RoundingMode.HALF_UP),
                rangeEntries
        );
    }

    @Transactional(readOnly = true)
    public List<OutsourceOrderResponse> listOutsourceOrders() {
        return outsourceOrderRepository.findAllByOrderByCreatedAtDesc().stream()
                .map(OutsourceOrderResponse::from).toList();
    }

    @Transactional
    public OutsourceOrderResponse createOutsourceOrder(OutsourceOrderRequest req) {
        LabB2bPartner refLab = TenantGuard.owned(b2bPartnerRepository.findById(req.referenceLabId()), LabB2bPartner::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("ReferenceLab", req.referenceLabId()));
        String direction = "INBOUND".equalsIgnoreCase(req.direction()) ? "INBOUND" : "OUTBOUND";
        long seq = sequenceService.nextOrCreate("LAB_OUTSOURCE");
        LabOutsourceOrder o = new LabOutsourceOrder();
        o.setDirection(direction);
        o.setOutsourceNumber(("INBOUND".equals(direction) ? "B2B-IN-" : "OUT-") + "%05d".formatted(seq));
        o.setSampleBarcode(req.sampleBarcode().trim());
        o.setPatientName(req.patientName().trim());
        o.setPatientAgeSex(trimToNull(req.patientAgeSex()));
        o.setPatientPhone(trimToNull(req.patientPhone()));
        if (req.referringDoctorId() != null && doctorRepository != null) {
            Doctor doc = TenantGuard.owned(doctorRepository.findById(req.referringDoctorId()), Doctor::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Doctor", req.referringDoctorId()));
            o.setReferringDoctorId(doc.getId());
            o.setReferringDoctorName(StringUtils.hasText(req.referringDoctorName())
                    ? req.referringDoctorName().trim() : doc.getFullName());
        } else {
            o.setReferringDoctorId(req.referringDoctorId());
            o.setReferringDoctorName(trimToNull(req.referringDoctorName()));
        }
        o.setTestName(req.testName().trim());
        o.setSpecimenType(trimToNull(req.specimenType()));
        o.setPriority(StringUtils.hasText(req.priority()) ? req.priority().trim().toUpperCase() : "ROUTINE");
        o.setReferenceLab(refLab);
        o.setSendOutCost(req.sendOutCost() != null ? req.sendOutCost() : BigDecimal.ZERO);
        o.setPatientPrice(req.patientPrice() != null ? req.patientPrice() : BigDecimal.ZERO);
        o.setCourierName(trimToNull(req.courierName()));
        o.setCourierTracking(trimToNull(req.courierTracking()));
        o.setNotes(trimToNull(req.notes()));
        o.setStatus("INBOUND".equals(direction) ? "SUBMITTED" : "PENDING");
        return OutsourceOrderResponse.from(outsourceOrderRepository.save(o));
    }

    @Transactional
    public OutsourceOrderResponse updateOutsourceStatus(Long id, OutsourceStatusRequest req) {
        LabOutsourceOrder o = TenantGuard.owned(outsourceOrderRepository.findById(id), LabOutsourceOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OutsourceOrder", id));
        String st = req.status().trim().toUpperCase();
        o.setStatus(st);
        if ("DISPATCHED".equals(st) && o.getDispatchedAt() == null) o.setDispatchedAt(Instant.now());
        if (("RECEIVED".equals(st) || "RECEIVED_AT_LAB".equals(st)) && o.getReceivedAt() == null) o.setReceivedAt(Instant.now());
        if ("REPORTED".equals(st) && o.getReportedAt() == null) o.setReportedAt(Instant.now());
        if (StringUtils.hasText(req.courierName())) o.setCourierName(req.courierName().trim());
        if (StringUtils.hasText(req.courierTracking())) o.setCourierTracking(req.courierTracking().trim());
        if (StringUtils.hasText(req.externalReportRef())) o.setExternalReportRef(req.externalReportRef().trim());
        if (StringUtils.hasText(req.reportUrl())) o.setReportUrl(req.reportUrl().trim());
        if (StringUtils.hasText(req.reportFileName())) o.setReportFileName(req.reportFileName().trim());
        if (StringUtils.hasText(req.reportFileDataUri())) o.setReportFileDataUri(req.reportFileDataUri().trim());
        if (StringUtils.hasText(req.reportSummary())) o.setReportSummary(req.reportSummary().trim());
        if (StringUtils.hasText(req.notes())) o.setNotes(req.notes().trim());

        // If main hospital staff linked a released Lab Report, auto-populate its live verification URL & number!
        if (req.linkedReportId() != null) {
            Report linked = reportRepository.findDetailedById(req.linkedReportId())
                    .orElseThrow(() -> ApiException.notFound("Report", req.linkedReportId()));
            o.setLinkedReportId(linked.getId());
            if (!StringUtils.hasText(o.getExternalReportRef())) {
                o.setExternalReportRef(linked.getReportNumber());
            }
            if (StringUtils.hasText(linked.getVerificationToken()) && !StringUtils.hasText(o.getReportUrl())) {
                o.setReportUrl("/verify/" + linked.getVerificationToken());
            }
            if ("REPORTED".equals(st) && o.getReportedAt() == null) {
                o.setReportedAt(Instant.now());
            }
        }
        // Auto-post ledger entry:
        // - INBOUND (B2B Client): posts Receivable CHARGE when reaching REPORTED (if not posted at accession)
        // - OUTBOUND (Reference Lab): posts Payable CHARGE when DISPATCHED, RECEIVED, or REPORTED
        if (!o.isLedgerPosted()) {
            if ("REPORTED".equals(st) && "INBOUND".equalsIgnoreCase(o.getDirection())) {
                postLedgerChargeForTransfer(o, CurrentUser.username());
            } else if ("OUTBOUND".equalsIgnoreCase(o.getDirection())
                    && ("DISPATCHED".equals(st) || "RECEIVED".equals(st) || "REPORTED".equals(st))) {
                postLedgerChargeForTransfer(o, CurrentUser.username());
            }
        }
        return OutsourceOrderResponse.from(o);
    }

    /**
     * 1-Click Enterprise Accession: takes an INBOUND B2B referral and automatically:
     * 1) Matches or registers the Patient (tagged PARTNER_LAB + CORPORATE payer)
     * 2) Creates & confirms a real core-lab LabOrder with all referred tests
     * 3) Collects & receives the generated Sample(s), opening TestResult worklist rows immediately
     * 4) Links Patient / Order / Sample back to the B2B transfer so ReportService.release() auto-publishes
     *    the verified report back to the client's portal with zero manual linking
     * 5) Auto-posts the negotiated B2B fee to the Partner Credit Ledger + Accounting GL
     */
    @Transactional
    public OutsourceOrderResponse accessionInboundTransfer(Long id) {
        LabOutsourceOrder o = TenantGuard.owned(outsourceOrderRepository.findById(id), LabOutsourceOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("OutsourceOrder", id));
        if (!"INBOUND".equalsIgnoreCase(o.getDirection())) {
            throw ApiException.conflict("Only INBOUND partner referrals can be accessioned into the core lab");
        }
        if (o.getLinkedOrderId() != null) {
            throw ApiException.conflict("This referral is already accessioned as Order " + o.getLinkedOrderNumber());
        }
        if ("CANCELLED".equalsIgnoreCase(o.getStatus()) || "REJECTED".equalsIgnoreCase(o.getStatus())) {
            throw ApiException.conflict("Cannot accession a " + o.getStatus() + " referral");
        }

        // 1. Resolve active LabTest items
        List<LabTest> resolvedTests = resolveTestsForTransfer(o);
        if (resolvedTests.isEmpty()) {
            throw ApiException.conflict("Could not match any active catalog test for '" + o.getTestName()
                    + "'. Please add matching tests in Test Catalog first.");
        }

        // 2. Resolve or register Patient
        LabB2bPartner partner = o.getReferenceLab();
        Patient patient = resolveOrRegisterPartnerPatient(o, partner);

        // 3. Create & confirm LabOrder
        Priority priority = parsePriority(o.getPriority());
        List<OrderDtos.ItemRequest> orderItems = resolvedTests.stream()
                .map(t -> new OrderDtos.ItemRequest(t.getId(), 1, BigDecimal.ZERO))
                .toList();
        String clinicalNotes = "B2B Referral: " + partner.getName() + " (" + partner.getCode() + ")"
                + " | Ref: " + o.getOutsourceNumber()
                + " | Tube Barcode: " + o.getSampleBarcode()
                + (StringUtils.hasText(o.getReferringDoctorName()) ? " | Ref. Dr.: " + o.getReferringDoctorName() : "")
                + (StringUtils.hasText(o.getNotes()) ? " | Note: " + o.getNotes() : "");
        if (clinicalNotes.length() > 980) clinicalNotes = clinicalNotes.substring(0, 980);

        // Billed to the referring partner, so the order charges their contract rate card. Before
        // this, an accessioned referral was silently re-priced at the catalogue price and the
        // negotiated rate only ever showed up on the partner's credit ledger — two different
        // prices for the same test in one transaction.
        OrderDtos.Detail orderDetail = labOrderService.create(new OrderDtos.SaveRequest(
                patient.getId(),
                o.getReferringDoctorId(),
                partner.getId(),
                null,
                null,
                clinicalNotes,
                priority,
                orderItems,
                DiscountType.NONE,
                BigDecimal.ZERO,
                BigDecimal.ZERO,
                true,
                false,
                null
        ));

        // 4. Collect & receive generated Sample(s) so TestResult worklist opens immediately
        List<Sample> samples = sampleRepository.findByOrderIdOrderByIdAsc(orderDetail.id());
        String collectNote = "Received from B2B Partner " + partner.getName()
                + " (Client Tube Barcode: " + o.getSampleBarcode() + ")";
        for (Sample s : samples) {
            sampleService.collect(s.getId(), new SampleDtos.CollectRequest(
                    partner.getName(),
                    o.getSpecimenType(),
                    collectNote,
                    "B2B Partner Credit Account: " + partner.getCode()
            ));
            sampleService.receive(s.getId(),
                    "Auto-accessioned from B2B transfer " + o.getOutsourceNumber(),
                    null);
        }

        // 5. Link order + sample back onto transfer & move to PROCESSING
        o.setLinkedPatientId(patient.getId());
        o.setLinkedOrderId(orderDetail.id());
        o.setLinkedOrderNumber(orderDetail.orderNumber());
        if (!samples.isEmpty()) {
            o.setLinkedSampleId(samples.get(0).getId());
        }
        if (o.getReceivedAt() == null) o.setReceivedAt(Instant.now());
        o.setStatus("PROCESSING");

        // 6. Auto-post B2B credit ledger charge & GL sales voucher
        postLedgerChargeForTransfer(o, CurrentUser.username());

        auditService.record(MODULE, "B2B_ACCESSION", "LabOutsourceOrder", o.getId(),
                "Accessioned B2B transfer " + o.getOutsourceNumber() + " -> Patient " + patient.getMrn()
                        + ", Order " + orderDetail.orderNumber() + " (" + samples.size() + " sample(s))",
                null, null);
        return OutsourceOrderResponse.from(o);
    }

    /**
     * Auto-Publish Hook: fires synchronously inside ReportService.release(). Whenever a pathologist
     * signs & releases a final report for an accessioned B2B order, every linked B2B transfer is
     * immediately marked REPORTED with its live /verify/{token} report URL!
     */
    @EventListener
    public void onReportReleased(ReportReleasedEvent event) {
        if (event == null || event.orderId() == null) return;
        List<LabOutsourceOrder> linked = outsourceOrderRepository.findByLinkedOrderId(event.orderId());
        if (linked.isEmpty()) return;
        for (LabOutsourceOrder o : linked) {
            o.setStatus("REPORTED");
            o.setLinkedReportId(event.reportId());
            o.setExternalReportRef(event.reportNumber());
            if (StringUtils.hasText(event.verificationToken())) {
                o.setReportUrl("/verify/" + event.verificationToken());
            }
            if (o.getReceivedAt() == null) o.setReceivedAt(Instant.now());
            o.setReportedAt(Instant.now());
            if ("INBOUND".equalsIgnoreCase(o.getDirection()) && !o.isLedgerPosted()) {
                postLedgerChargeForTransfer(o, CurrentUser.username());
            }
        }
    }

    private List<LabTest> resolveTestsForTransfer(LabOutsourceOrder o) {
        List<LabTest> resolved = new ArrayList<>();
        List<Long> explicitIds = OutsourceOrderResponse.from(o).requestedTestIds();
        if (explicitIds != null && !explicitIds.isEmpty()) {
            Map<Long, LabTest> byId = new HashMap<>();
            for (LabTest t : labTestRepository.findAllById(explicitIds)) {
                if (t.isActive()) byId.put(t.getId(), t);
            }
            for (Long tid : explicitIds) {
                if (byId.containsKey(tid)) resolved.add(byId.get(tid));
            }
        }
        if (!resolved.isEmpty()) return resolved;

        // Fallback: match test names/codes separated by '+' or ','
        List<LabTest> activeTests = labTestRepository.findAllByOrderByNameAsc().stream()
                .filter(LabTest::isActive).toList();
        String raw = o.getTestName() != null ? o.getTestName().trim() : "";
        if (raw.isEmpty()) return resolved;

        Set<Long> seen = new HashSet<>();
        for (String token : raw.split("[+,]")) {
            String needle = token.trim().toLowerCase(Locale.ROOT);
            if (needle.isEmpty()) continue;
            // An exact name/code match always wins over a substring one, regardless of which
            // happens to sort first alphabetically — otherwise a token like "T3" can resolve to
            // "FT3" (Free T3) instead of the catalog's actual T3 test whenever the substring
            // match is scanned before the exact one, silently accessioning, performing, and
            // billing the wrong test for a B2B referral.
            Optional<LabTest> match = activeTests.stream()
                    .filter(t -> t.getName().equalsIgnoreCase(needle) || t.getCode().equalsIgnoreCase(needle))
                    .findFirst();
            if (match.isEmpty()) {
                match = activeTests.stream()
                        .filter(t -> t.getName().toLowerCase(Locale.ROOT).contains(needle)
                                || needle.contains(t.getCode().toLowerCase(Locale.ROOT)))
                        .findFirst();
            }
            match.ifPresent(t -> {
                if (seen.add(t.getId())) resolved.add(t);
            });
        }
        return resolved;
    }

    private Patient resolveOrRegisterPartnerPatient(LabOutsourceOrder o, LabB2bPartner partner) {
        String cleanName = o.getPatientName().trim();
        String phone = trimToNull(o.getPatientPhone());
        String digits = phone == null ? null : phone.replaceAll("\\D", "");
        if (digits != null && digits.length() > 10) digits = digits.substring(digits.length() - 10);
        if (digits != null && digits.length() < 7) digits = null;

        if (digits != null) {
            List<Patient> candidates = patientRepository.findMatchPool(
                    digits, null, null, np.com.lims.common.web.BranchScope.effective(null), PageRequest.of(0, 15));
            for (Patient c : candidates) {
                if (c.isActive() && !c.isMerged() && cleanName.equalsIgnoreCase(c.getFullName())) {
                    return c;
                }
            }
        }

        ParsedAgeSex parsed = parseAgeSex(o.getPatientAgeSex());
        String mrn = sequenceService.nextFormatted("PATIENT_MRN", "P", 6);
        Patient p = Patient.register(mrn, cleanName, parsed.gender());
        p.applyProfile(null, cleanName, null, parsed.gender(), null, parsed.ageYears(),
                null, null, null, "Nepali", null);
        p.applyContact(phone, null, null, null, null);
        p.applyClassification(PatientCategory.CORPORATE, RegistrationChannel.PARTNER,
                partner.getCity(), o.getSampleBarcode());
        p.applyReferral(ReferralSourceType.PARTNER_LAB, partner.getName(), null);
        p.applyPayer(new Payer(
                PayerType.CORPORATE,
                partner.getName(),
                "B2B Partner Credit",
                partner.getCode(),
                null,
                null,
                "Auto-registered from B2B transfer " + o.getOutsourceNumber()
        ));
        p.setNotes("Auto-registered via B2B Partner Portal (" + partner.getName() + " / " + o.getOutsourceNumber() + ")");
        return patientRepository.save(p);
    }

    private record ParsedAgeSex(Integer ageYears, Gender gender) {}

    private static final Pattern AGE_PATTERN = Pattern.compile("(\\d{1,3})");

    private static ParsedAgeSex parseAgeSex(String raw) {
        Integer age = null;
        Gender gender = Gender.OTHER;
        if (!StringUtils.hasText(raw)) return new ParsedAgeSex(null, Gender.OTHER);
        String s = raw.trim().toUpperCase(Locale.ROOT);
        Matcher m = AGE_PATTERN.matcher(s);
        if (m.find()) {
            try {
                int parsed = Integer.parseInt(m.group(1));
                if (parsed >= 0 && parsed <= 130) age = parsed;
            } catch (NumberFormatException ignored) {}
        }
        if (s.contains("FEMALE") || s.matches(".*\\bF\\b.*") || s.endsWith("/F") || s.endsWith(" F")) {
            gender = Gender.FEMALE;
        } else if (s.contains("MALE") || s.matches(".*\\bM\\b.*") || s.endsWith("/M") || s.endsWith(" M")) {
            gender = Gender.MALE;
        }
        return new ParsedAgeSex(age, gender);
    }

    private static Priority parsePriority(String raw) {
        if (!StringUtils.hasText(raw)) return Priority.ROUTINE;
        return switch (raw.trim().toUpperCase(Locale.ROOT)) {
            case "STAT" -> Priority.STAT;
            case "URGENT" -> Priority.URGENT;
            default -> Priority.ROUTINE;
        };
    }

    // --- 2B. Public B2B Client / Hospital Partner Portal (/partner-portal/{token}) ---

    @Transactional(readOnly = true)
    public PartnerPortalAccessInfo getPartnerPortalAccess(String token) {
        return runWithPartnerToken(token, null, false, partner -> {
            LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(partner.getOrganizationId()).orElse(null);
            return new PartnerPortalAccessInfo(
                    partner.getName(),
                    partner.getCode(),
                    partner.getPartnerType(),
                    lab != null ? lab.getName() : "Diagnostic Laboratory",
                    lab != null ? lab.getLogoDataUri() : null,
                    StringUtils.hasText(partner.getPortalPin())
            );
        });
    }

    @Transactional(readOnly = true)
    public PartnerPortalSummary getPartnerPortalSummary(String token, String pin) {
        return runWithPartnerToken(token, pin, true, partner -> {
            LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(partner.getOrganizationId()).orElse(null);
            PartnerPortalHostLab hostLab = toHostLab(lab);

            Map<Long, LabB2bPartnerRate> customRates = loadCustomRateEntitiesMap(partner.getId());

            List<PartnerCatalogItem> catalog = labTestRepository.findAllByOrderByNameAsc().stream()
                    .filter(LabTest::isActive)
                    .map(t -> {
                        ClientRateService.ResolvedRate resolved = ClientRateService.resolve(
                                t, customRates.get(t.getId()), partner.getDiscountPercent());
                        return new PartnerCatalogItem(
                                t.getId(), t.getCode(), t.getName(),
                                t.getDepartment() != null ? t.getDepartment().getName() : "General",
                                t.getSpecimenType() != null ? t.getSpecimenType().name() : "BLOOD_SERUM",
                                resolved.catalogPrice(),
                                resolved.contractPrice(),
                                resolved.discountAmount(),
                                resolved.netPrice(),
                                resolved.customRate(),
                                resolved.discountSource(),
                                t.getTurnaroundHours());
                    })
                    .toList();

            List<LabOutsourceOrder> rawTransfers = outsourceOrderRepository
                    .findByReferenceLabIdOrderByCreatedAtDesc(partner.getId());
            List<LabOutsourceOrder> rawInbound = rawTransfers.stream()
                    .filter(o -> "INBOUND".equalsIgnoreCase(o.getDirection()))
                    .toList();
            List<OutsourceOrderResponse> inbound = rawInbound.stream().map(OutsourceOrderResponse::from).toList();
            List<OutsourceOrderResponse> outbound = rawTransfers.stream()
                    .filter(o -> !"INBOUND".equalsIgnoreCase(o.getDirection()))
                    .map(OutsourceOrderResponse::from)
                    .toList();

            List<B2bLedgerEntryResponse> ledger = ledgerEntryRepository
                    .findByPartnerIdOrderByEntryDateDescIdDesc(partner.getId())
                    .stream().map(B2bLedgerEntryResponse::from).toList();

            List<PartnerOrderRecord> clientOrders = buildPartnerClientOrders(partner, rawInbound);

            return new PartnerPortalSummary(hostLab, B2bPartnerResponse.from(partner), catalog, inbound, outbound, ledger, clientOrders);
        });
    }

    /**
     * Builds the partner's unified live order & report feed: combines every lab order billed to
     * this B2B client at the desk (physical samples) with every referral submitted from the
     * Partner Portal, deduplicated by {@code linkedOrderId} and enriched with live test progress
     * and all released/delivered reports (supporting multiple selective reports per order).
     */
    private List<PartnerOrderRecord> buildPartnerClientOrders(LabB2bPartner partner,
                                                              List<LabOutsourceOrder> rawInbound) {
        List<LabOrder> billedOrders = labOrderRepository.findByBillToPartnerIdOrderByOrderedAtDesc(partner.getId())
                .stream()
                .filter(o -> o.getStatus() != OrderStatus.DRAFT)
                .toList();

        Map<Long, LabOrder> ordersById = new LinkedHashMap<>();
        for (LabOrder order : billedOrders) {
            ordersById.put(order.getId(), order);
        }

        // Also include any portal-submitted referral whose linked LabOrder predates billToPartnerId wiring.
        Map<Long, LabOutsourceOrder> outsourceByOrderId = new HashMap<>();
        Set<Long> missingLinkedOrderIds = new LinkedHashSet<>();
        for (LabOutsourceOrder out : rawInbound) {
            if (out.getLinkedOrderId() != null) {
                outsourceByOrderId.putIfAbsent(out.getLinkedOrderId(), out);
                if (!ordersById.containsKey(out.getLinkedOrderId())) {
                    missingLinkedOrderIds.add(out.getLinkedOrderId());
                }
            }
        }
        if (!missingLinkedOrderIds.isEmpty()) {
            for (LabOrder extra : labOrderRepository.findAllById(missingLinkedOrderIds)) {
                if (partner.getOrganizationId().equals(extra.getOrganizationId())
                        && extra.getStatus() != OrderStatus.DRAFT) {
                    ordersById.put(extra.getId(), extra);
                }
            }
        }

        Set<Long> orderIds = ordersById.keySet();
        Map<Long, List<Sample>> samplesByOrder = new HashMap<>();
        Map<Long, List<TestResult>> resultsByOrder = new HashMap<>();
        Map<Long, List<Report>> reportsByOrder = new HashMap<>();
        Map<Long, Invoice> invoiceByOrder = new HashMap<>();

        if (!orderIds.isEmpty()) {
            for (Sample s : sampleRepository.findByOrderIdInOrderByIdAsc(orderIds)) {
                if (s.getOrder() != null) {
                    samplesByOrder.computeIfAbsent(s.getOrder().getId(), k -> new ArrayList<>()).add(s);
                }
            }
            for (TestResult tr : testResultRepository.findByOrderIdInOrderByIdAsc(orderIds)) {
                if (tr.getOrder() != null) {
                    resultsByOrder.computeIfAbsent(tr.getOrder().getId(), k -> new ArrayList<>()).add(tr);
                }
            }
            List<Report> released = reportRepository.findByOrderIdInAndStatusInOrderByGeneratedAtDescIdDesc(
                    orderIds, List.of(ReportStatus.RELEASED, ReportStatus.DELIVERED));
            for (Report r : released) {
                if (r.getOrder() != null && StringUtils.hasText(r.getVerificationToken())) {
                    reportsByOrder.computeIfAbsent(r.getOrder().getId(), k -> new ArrayList<>()).add(r);
                }
            }
            for (Invoice inv : invoiceRepository.findByOrderIdIn(orderIds)) {
                if (inv.getOrder() != null && inv.getStatus() != InvoiceStatus.CANCELLED) {
                    invoiceByOrder.putIfAbsent(inv.getOrder().getId(), inv);
                }
            }
        }

        List<PartnerOrderRecord> records = new ArrayList<>();
        Set<Long> consumedOutsourceIds = new HashSet<>();

        for (LabOrder order : ordersById.values()) {
            LabOutsourceOrder linkedOut = outsourceByOrderId.get(order.getId());
            if (linkedOut != null) {
                consumedOutsourceIds.add(linkedOut.getId());
            }

            List<Sample> samples = samplesByOrder.getOrDefault(order.getId(), List.of());
            List<TestResult> results = resultsByOrder.getOrDefault(order.getId(), List.of());
            List<Report> releasedReports = reportsByOrder.getOrDefault(order.getId(), List.of());
            Invoice invoice = invoiceByOrder.get(order.getId());

            List<String> testNames = order.getItems().stream()
                    .map(LabOrderItem::getTestName)
                    .filter(StringUtils::hasText)
                    .toList();
            if (testNames.isEmpty() && !results.isEmpty()) {
                testNames = results.stream().map(TestResult::getTestName).filter(StringUtils::hasText).toList();
            }

            int totalTests = Math.max(order.getItems().size(), results.size());
            int approvedTests = (int) results.stream()
                    .filter(r -> r.getStatus() == ResultStatus.APPROVED)
                    .count();

            Set<String> coveredTestKeys = new LinkedHashSet<>();
            List<PartnerReportLink> reportLinks = new ArrayList<>();
            for (Report r : releasedReports) {
                List<String> reportTestNames = new ArrayList<>();
                for (ReportTest rt : r.getTests()) {
                    if (StringUtils.hasText(rt.getTestName())) {
                        reportTestNames.add(rt.getTestName());
                    }
                    if (rt.getSourceResultId() != null) {
                        coveredTestKeys.add("R:" + rt.getSourceResultId());
                    } else if (StringUtils.hasText(rt.getTestCode())) {
                        coveredTestKeys.add("C:" + rt.getTestCode());
                    }
                }
                reportLinks.add(new PartnerReportLink(
                        r.getId(),
                        r.getReportNumber(),
                        r.getReportType() != null ? r.getReportType().name() : "FINAL",
                        r.getStatus() != null ? r.getStatus().name() : "RELEASED",
                        r.getReportVersion(),
                        reportTestNames,
                        r.getPendingTestsNote(),
                        r.hasCritical(),
                        r.getVerificationToken(),
                        r.getReleasedAt()
                ));
            }
            int reportedTests = totalTests > 0 ? Math.min(coveredTestKeys.size(), totalTests) : coveredTestKeys.size();

            String liveStatus = derivePartnerOrderStatus(order, samples, results, releasedReports, totalTests, approvedTests, reportedTests);

            String sampleBarcode = samples.stream()
                    .map(s -> StringUtils.hasText(s.getBarcodeValue()) ? s.getBarcodeValue() : s.getAccessionNumber())
                    .filter(StringUtils::hasText)
                    .findFirst()
                    .orElse(linkedOut != null ? linkedOut.getSampleBarcode() : null);

            String specimenType = samples.stream()
                    .map(s -> s.getSpecimenType() != null ? s.getSpecimenType().name() : null)
                    .filter(StringUtils::hasText)
                    .findFirst()
                    .orElse(linkedOut != null ? linkedOut.getSpecimenType() : null);

            Patient patient = order.getPatient();
            String patientName = patient != null ? PatientPrivacy.displayName(patient) : (linkedOut != null ? linkedOut.getPatientName() : "—");
            String patientMrn = patient != null ? patient.getMrn() : null;
            String patientAgeSex = formatPatientAgeSex(patient, linkedOut != null ? linkedOut.getPatientAgeSex() : null);
            String patientPhone = patient != null && StringUtils.hasText(patient.getPhone())
                    ? patient.getPhone()
                    : (linkedOut != null ? linkedOut.getPatientPhone() : null);

            BigDecimal contractTotal = order.getTotalAmount() != null ? order.getTotalAmount() : BigDecimal.ZERO;
            BigDecimal netB2bFee = invoice != null
                    ? invoice.payableAmount()
                    : contractTotal.subtract(order.totalB2bDiscount()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);

            records.add(new PartnerOrderRecord(
                    "ORD-" + order.getId(),
                    linkedOut != null ? "PORTAL" : "DESK",
                    order.getId(),
                    order.getOrderNumber(),
                    linkedOut != null ? linkedOut.getId() : null,
                    linkedOut != null ? linkedOut.getOutsourceNumber() : null,
                    sampleBarcode,
                    patientName,
                    patientMrn,
                    patientAgeSex,
                    patientPhone,
                    testNames,
                    specimenType,
                    order.getPriority() != null ? order.getPriority().name() : "ROUTINE",
                    totalTests,
                    approvedTests,
                    reportedTests,
                    contractTotal,
                    netB2bFee,
                    liveStatus,
                    linkedOut != null ? linkedOut.getCourierName() : null,
                    linkedOut != null ? linkedOut.getCourierTracking() : null,
                    linkedOut != null ? linkedOut.getSubmittedByName() : null,
                    StringUtils.hasText(order.getClinicalNotes()) ? order.getClinicalNotes()
                            : (linkedOut != null ? linkedOut.getNotes() : null),
                    order.getOrderedAt(),
                    reportLinks
            ));
        }

        // Unaccessioned portal referrals (not yet converted into a Core Lab order)
        for (LabOutsourceOrder out : rawInbound) {
            if (consumedOutsourceIds.contains(out.getId())) {
                continue;
            }
            List<String> names = splitCommaTestNames(out.getTestName());
            int total = Math.max(1, names.size());
            boolean done = "REPORTED".equalsIgnoreCase(out.getStatus());
            records.add(new PartnerOrderRecord(
                    "OUT-" + out.getId(),
                    "PORTAL",
                    out.getLinkedOrderId(),
                    out.getLinkedOrderNumber(),
                    out.getId(),
                    out.getOutsourceNumber(),
                    out.getSampleBarcode(),
                    out.getPatientName(),
                    null,
                    out.getPatientAgeSex(),
                    out.getPatientPhone(),
                    names,
                    out.getSpecimenType(),
                    out.getPriority() != null ? out.getPriority() : "ROUTINE",
                    total,
                    done ? total : 0,
                    done ? total : 0,
                    out.getPatientPrice() != null ? out.getPatientPrice() : BigDecimal.ZERO,
                    out.getSendOutCost() != null ? out.getSendOutCost() : BigDecimal.ZERO,
                    out.getStatus() != null ? out.getStatus() : "SUBMITTED",
                    out.getCourierName(),
                    out.getCourierTracking(),
                    out.getSubmittedByName(),
                    out.getNotes(),
                    out.getCreatedAt(),
                    List.of()
            ));
        }

        records.sort(Comparator.comparing(PartnerOrderRecord::orderedAt,
                Comparator.nullsLast(Comparator.reverseOrder())));
        return records;
    }

    private static String derivePartnerOrderStatus(LabOrder order,
                                                   List<Sample> samples,
                                                   List<TestResult> results,
                                                   List<Report> releasedReports,
                                                   int totalTests,
                                                   int approvedTests,
                                                   int reportedTests) {
        if (order.getStatus() == OrderStatus.CANCELLED) {
            return "CANCELLED";
        }
        if (!releasedReports.isEmpty()) {
            boolean allCovered = totalTests > 0 && (
                    reportedTests >= totalTests
                    || (approvedTests >= totalTests && releasedReports.stream()
                            .anyMatch(r -> r.getReportType() == ReportType.FINAL && !StringUtils.hasText(r.getPendingTestsNote())))
            );
            return allCovered ? "REPORTED" : "PARTIAL_REPORTED";
        }
        boolean anyProcessed = results.stream().anyMatch(r ->
                r.getStatus() == ResultStatus.ENTERED
                        || r.getStatus() == ResultStatus.VERIFIED
                        || r.getStatus() == ResultStatus.APPROVED);
        if (anyProcessed) {
            return "PROCESSING";
        }
        if (samples.stream().anyMatch(s -> s.getStatus() == SampleStatus.RECEIVED)) {
            return "RECEIVED_AT_LAB";
        }
        if (samples.stream().anyMatch(s -> s.getStatus() == SampleStatus.COLLECTED)) {
            return "COLLECTED";
        }
        if (!samples.isEmpty() && samples.stream().allMatch(s -> s.getStatus() == SampleStatus.REJECTED)) {
            return "REJECTED";
        }
        return "BOOKED";
    }

    private static String formatPatientAgeSex(Patient patient, String fallback) {
        if (patient == null) return fallback;
        Integer age = patient.ageYears();
        String gender = patient.getGender() != null ? patient.getGender().name() : null;
        String genderShort = gender != null && !gender.isBlank() ? gender.substring(0, 1).toUpperCase(Locale.ROOT) : null;
        if (age != null && genderShort != null) return age + "Y / " + genderShort;
        if (age != null) return age + "Y";
        if (genderShort != null) return genderShort;
        return fallback;
    }

    private static List<String> splitCommaTestNames(String raw) {
        if (!StringUtils.hasText(raw)) return List.of();
        return Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(StringUtils::hasText)
                .toList();
    }

    @Transactional(readOnly = true)
    public B2bStatementResponse getPartnerPortalStatement(String token, String pin, LocalDate from, LocalDate to) {
        return runWithPartnerToken(token, pin, true, partner -> buildPartnerStatement(partner, from, to));
    }

    @Transactional
    public OutsourceOrderResponse partnerSubmitSample(String token, String pin, PartnerSendSampleRequest req) {
        return runWithPartnerToken(token, pin, true, partner -> {
            // Collect requested test IDs (multi-test + legacy single testId)
            LinkedHashSet<Long> requestedIds = new LinkedHashSet<>();
            if (req.testIds() != null) {
                for (Long tid : req.testIds()) {
                    if (tid != null) requestedIds.add(tid);
                }
            }
            if (req.testId() != null) {
                requestedIds.add(req.testId());
            }

            if (requestedIds.isEmpty() && !StringUtils.hasText(req.testName())) {
                throw ApiException.conflict("Please select at least one test or enter a test name");
            }

            Map<Long, LabB2bPartnerRate> customRates = loadCustomRateEntitiesMap(partner.getId());

            BigDecimal totalContract = BigDecimal.ZERO;
            BigDecimal totalPartnerNet = BigDecimal.ZERO;
            String specimen = trimToNull(req.specimenType());
            List<String> resolvedNames = new ArrayList<>();
            List<Long> validIds = new ArrayList<>();

            if (!requestedIds.isEmpty()) {
                Map<Long, LabTest> foundById = new HashMap<>();
                for (LabTest t : labTestRepository.findAllById(requestedIds)) {
                    if (t.isActive() && partner.getOrganizationId().equals(t.getOrganizationId())) {
                        foundById.put(t.getId(), t);
                    }
                }
                for (Long tid : requestedIds) {
                    LabTest test = foundById.get(tid);
                    if (test == null) continue;
                    validIds.add(test.getId());
                    resolvedNames.add(test.getName());
                    ClientRateService.ResolvedRate resolved = ClientRateService.resolve(
                            test, customRates.get(test.getId()), partner.getDiscountPercent());
                    totalContract = totalContract.add(resolved.contractPrice());
                    totalPartnerNet = totalPartnerNet.add(resolved.netPrice());
                    if (specimen == null && test.getSpecimenType() != null) {
                        specimen = test.getSpecimenType().name();
                    }
                }
            }

            String combinedTestName = !resolvedNames.isEmpty()
                    ? String.join(" + ", resolvedNames)
                    : req.testName().trim();
            if (combinedTestName.length() > 495) {
                combinedTestName = combinedTestName.substring(0, 492) + "...";
            }

            // Enterprise Credit-Limit Enforcement Guard
            if (partner.isEnforceCreditLimit() && partner.getCreditLimit() != null
                    && partner.getCreditLimit().signum() > 0 && totalPartnerNet.signum() > 0) {
                BigDecimal currentBal = partner.getCurrentBalance() != null ? partner.getCurrentBalance() : BigDecimal.ZERO;
                BigDecimal projected = currentBal.add(totalPartnerNet);
                if (projected.compareTo(partner.getCreditLimit()) > 0) {
                    throw ApiException.conflict(
                            "Credit limit exceeded: current due NPR " + currentBal
                                    + " + this referral NPR " + totalPartnerNet
                                    + " = NPR " + projected + " exceeds credit limit NPR " + partner.getCreditLimit()
                                    + ". Please settle dues or contact the main laboratory.");
                }
            }

            long seq = sequenceService.nextOrCreate("LAB_OUTSOURCE");
            String refNo = "B2B-IN-%05d".formatted(seq);
            String barcode = StringUtils.hasText(req.sampleBarcode()) ? req.sampleBarcode().trim() : refNo;

            LabOutsourceOrder o = new LabOutsourceOrder();
            o.setDirection("INBOUND");
            o.setOutsourceNumber(refNo);
            o.setSampleBarcode(barcode);
            o.setPatientName(req.patientName().trim());
            o.setPatientAgeSex(trimToNull(req.patientAgeSex()));
            o.setPatientPhone(trimToNull(req.patientPhone()));
            o.setTestName(combinedTestName);
            if (!validIds.isEmpty()) {
                try {
                    o.setRequestedTestIdsJson(objectMapper.writeValueAsString(validIds));
                } catch (Exception ignored) {}
            }
            o.setSpecimenType(specimen != null ? specimen : "BLOOD_SERUM");
            o.setPriority(StringUtils.hasText(req.priority()) ? req.priority().trim().toUpperCase() : "ROUTINE");
            o.setReferenceLab(partner);
            o.setPatientPrice(totalContract.setScale(2, RoundingMode.HALF_UP));
            o.setSendOutCost(totalPartnerNet.setScale(2, RoundingMode.HALF_UP));
            o.setCourierName(trimToNull(req.courierName()));
            o.setCourierTracking(trimToNull(req.courierTracking()));
            o.setSubmittedByName(trimToNull(req.submittedByName()));
            o.setNotes(trimToNull(req.notes()));
            if (req.markDispatched()) {
                o.setStatus("DISPATCHED");
                o.setDispatchedAt(Instant.now());
            } else {
                o.setStatus("SUBMITTED");
            }
            return OutsourceOrderResponse.from(outsourceOrderRepository.save(o));
        });
    }

    @Transactional
    public OutsourceOrderResponse partnerUpdateTransfer(String token, Long transferId, String pin, PartnerUpdateTransferRequest req) {
        return runWithPartnerToken(token, pin, true, partner -> {
            LabOutsourceOrder o = outsourceOrderRepository.findByIdAndReferenceLabId(transferId, partner.getId())
                    .orElseThrow(() -> ApiException.notFound("Sample transfer", transferId));

            String st = req.status().trim().toUpperCase();
            if (StringUtils.hasText(req.submittedByName()) && !StringUtils.hasText(o.getSubmittedByName())) {
                o.setSubmittedByName(req.submittedByName().trim());
            }
            if ("INBOUND".equalsIgnoreCase(o.getDirection())) {
                // Sending client clinic may mark its own sample DISPATCHED or CANCELLED before lab receipt
                if (!List.of("DISPATCHED", "CANCELLED").contains(st)) {
                    throw ApiException.conflict("Client clinics can only mark sent samples as DISPATCHED or CANCELLED");
                }
                if ("RECEIVED_AT_LAB".equals(o.getStatus()) || "PROCESSING".equals(o.getStatus()) || "REPORTED".equals(o.getStatus())) {
                    throw ApiException.conflict("Sample is already " + o.getStatus() + " at the laboratory");
                }
                o.setStatus(st);
                if ("DISPATCHED".equals(st) && o.getDispatchedAt() == null) o.setDispatchedAt(Instant.now());
                if (StringUtils.hasText(req.courierName())) o.setCourierName(req.courierName().trim());
                if (StringUtils.hasText(req.courierTracking())) o.setCourierTracking(req.courierTracking().trim());
                if (StringUtils.hasText(req.notes())) o.setNotes(req.notes().trim());
            } else {
                // Receiving Reference Lab / Partner Hospital may confirm receipt, process, reject, or submit report
                if (!List.of("RECEIVED_AT_LAB", "RECEIVED", "PROCESSING", "REPORTED", "REJECTED").contains(st)) {
                    throw ApiException.conflict("Invalid status transition for received sample: " + st);
                }
                o.setStatus("RECEIVED".equals(st) ? "RECEIVED_AT_LAB" : st);
                if (("RECEIVED_AT_LAB".equals(o.getStatus())) && o.getReceivedAt() == null) {
                    o.setReceivedAt(Instant.now());
                }
                if ("REPORTED".equals(o.getStatus())) {
                    if (o.getReceivedAt() == null) o.setReceivedAt(Instant.now());
                    o.setReportedAt(Instant.now());
                }
                if (StringUtils.hasText(req.externalReportRef())) o.setExternalReportRef(req.externalReportRef().trim());
                if (StringUtils.hasText(req.reportUrl())) o.setReportUrl(req.reportUrl().trim());
                if (StringUtils.hasText(req.reportFileName())) o.setReportFileName(req.reportFileName().trim());
                if (StringUtils.hasText(req.reportFileDataUri())) o.setReportFileDataUri(req.reportFileDataUri().trim());
                if (StringUtils.hasText(req.reportSummary())) o.setReportSummary(req.reportSummary().trim());
                if (StringUtils.hasText(req.notes())) o.setNotes(req.notes().trim());
            }
            return OutsourceOrderResponse.from(o);
        });
    }

    private <T> T runWithPartnerToken(String token, String pin, boolean enforcePin, Function<LabB2bPartner, T> callback) {
        if (!StringUtils.hasText(token)) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Invalid partner portal link");
        }
        LabB2bPartner partner = b2bPartnerRepository.findByPortalTokenAndActiveTrueAndPortalEnabledTrue(token.trim())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Partner portal link is invalid or disabled"));
        if (enforcePin && StringUtils.hasText(partner.getPortalPin())) {
            if (!StringUtils.hasText(pin)) {
                throw new ApiException(ErrorCode.ACCESS_DENIED, "PIN_REQUIRED: Please enter your Partner Portal PIN to continue.");
            }
            if (!passwordEncoder.matches(pin.trim(), partner.getPortalPin())) {
                throw new ApiException(ErrorCode.INVALID_CREDENTIALS, "INVALID_PIN: Incorrect Partner Portal PIN.");
            }
        }
        Long orgId = partner.getOrganizationId();
        Session session = entityManager.unwrap(Session.class);
        Long previousTenant = TenantContext.get();
        try {
            TenantContext.set(orgId);
            session.enableFilter("tenantFilter").setParameter("tenantId", orgId);
            return callback.apply(partner);
        } finally {
            session.disableFilter("tenantFilter");
            if (previousTenant != null) {
                TenantContext.set(previousTenant);
                session.enableFilter("tenantFilter").setParameter("tenantId", previousTenant);
            } else {
                TenantContext.clear();
            }
        }
    }

    private Map<Long, LabB2bPartnerRate> loadCustomRateEntitiesMap(Long partnerId) {
        Map<Long, LabB2bPartnerRate> map = new HashMap<>();
        for (LabB2bPartnerRate r : partnerRateRepository.findByPartnerIdOrderByIdAsc(partnerId)) {
            map.put(r.getLabTestId(), r);
        }
        return map;
    }

    private static PartnerPortalHostLab toHostLab(LaboratoryProfile lab) {
        return new PartnerPortalHostLab(
                lab != null ? lab.getName() : "Diagnostic Laboratory",
                lab != null ? lab.getAddressLine() : null,
                lab != null ? lab.getCity() : null,
                lab != null ? lab.getPhone() : null,
                lab != null ? lab.getEmail() : null,
                lab != null ? lab.getLogoDataUri() : null
        );
    }

    /** Validates the PIN's plaintext form and returns a bcrypt hash — never stored or compared raw. */
    private String validatePin(String rawPin) {
        String clean = rawPin.trim();
        if (clean.length() < 4 || clean.length() > 20) {
            throw ApiException.conflict("Partner Portal PIN must be between 4 and 20 characters");
        }
        return passwordEncoder.encode(clean);
    }

    private static String newPortalToken() {
        return UUID.randomUUID().toString().replace("-", "").toLowerCase(Locale.ROOT);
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
        LabHomeCollection h = TenantGuard.owned(homeCollectionRepository.findById(id), LabHomeCollection::getOrganizationId)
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

    // --- 5. Histopathology, IHC & Molecular Pathology ---

    private static String normalizeReportCategory(String raw) {
        if (!StringUtils.hasText(raw)) return "HISTOPATHOLOGY";
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case "IHC", "MOLECULAR", "HISTOPATHOLOGY" -> upper;
            default -> throw ApiException.badRequest("Unsupported pathology report category: " + raw);
        };
    }

    @Transactional(readOnly = true)
    public List<HistopathResponse> listHistopathReports(String category) {
        // Until V151 this listed every branch's cases to everyone, because the table had no branch
        // at all. A restricted user now sees their own branch plus any case raised before V151.
        Long branchId = np.com.lims.common.web.BranchScope.effective(null);
        List<LabHistopathReport> rows = StringUtils.hasText(category)
                ? histopathReportRepository.findForBranchAndCategory(normalizeReportCategory(category), branchId)
                : histopathReportRepository.findForBranch(branchId);
        return rows.stream().map(HistopathResponse::from).toList();
    }

    @Transactional
    public HistopathResponse createHistopathReport(HistopathRequest req) {
        String category = normalizeReportCategory(req.reportCategory());
        String seqKey = switch (category) {
            case "IHC" -> "LAB_IHC";
            case "MOLECULAR" -> "LAB_MOLECULAR";
            default -> "LAB_HISTO";
        };
        String prefix = switch (category) {
            case "IHC" -> "IHC";
            case "MOLECULAR" -> "MOL";
            default -> "HP";
        };
        long seq = sequenceService.nextOrCreate(seqKey);
        LabHistopathReport r = new LabHistopathReport();
        // Stamp the branch at creation. A scoped listing is worthless if new cases arrive with no
        // branch, since a null branch stays visible to everyone by policy. Through BranchStamp, so
        // the X-Active-Branch header is validated as this tenant's own branch before it is written.
        r.setBranchId(branchStamp.current());
        r.setCaseNumber("%s-%05d".formatted(prefix, seq));
        r.setReportCategory(category);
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
            ensureVerificationToken(r);
        } else {
            r.setStatus("DRAFT");
        }
        LabHistopathReport saved = histopathReportRepository.save(r);
        auditService.record(MODULE, "HISTOPATH_CREATE", "LabHistopathReport", saved.getId(),
                "Created " + saved.getReportCategory() + " case " + saved.getCaseNumber()
                        + (saved.getFinalizedAt() != null ? " (finalized)" : " (draft)"),
                null, null);
        return HistopathResponse.from(saved);
    }

    @Transactional
    public HistopathResponse updateHistopathReport(Long id, HistopathRequest req) {
        LabHistopathReport r = TenantGuard.owned(histopathReportRepository.findById(id), LabHistopathReport::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("HistopathReport", id));
        // A listing filter never covered reaching a case by id — the same gap that let a
        // restricted user open another branch's order before ff5d779.
        np.com.lims.common.web.BranchScope.assertVisible(r.getBranchId(), "HistopathReport", id);
        boolean wasFinalized = "FINALIZED".equals(r.getStatus());
        String amendReason = trimToNull(req.amendReason());
        // A FINALIZED diagnosis is a dispatched clinical document, not a draft — editing it without
        // a documented reason and a before/after trail is exactly how a cancer diagnosis could be
        // changed after the fact with no record it ever said something else, while the public
        // verify-by-token page keeps vouching for whatever is currently stored as original.
        if (wasFinalized && amendReason == null) {
            throw ApiException.badRequest(
                    "This report is already finalized. Provide amendReason to document why it's being changed.");
        }
        HistopathResponse before = wasFinalized ? HistopathResponse.from(r) : null;
        if (StringUtils.hasText(req.reportCategory())) {
            r.setReportCategory(normalizeReportCategory(req.reportCategory()));
        }
        applyHistopathFields(r, req);
        if (req.finalizeNow() && !"FINALIZED".equals(r.getStatus())) {
            r.setStatus("FINALIZED");
            r.setFinalizedAt(Instant.now());
            if (r.getDispatchDate() == null) {
                r.setDispatchDate(java.time.LocalDate.now());
            }
            ensureVerificationToken(r);
        }
        if (wasFinalized) {
            auditService.record(MODULE, "HISTOPATH_AMEND", "LabHistopathReport", r.getId(),
                    "Amended finalized " + r.getReportCategory() + " case " + r.getCaseNumber() + " — " + amendReason,
                    before, HistopathResponse.from(r));
        }
        return HistopathResponse.from(r);
    }

    @Transactional
    public HistopathResponse finalizeHistopathReport(Long id) {
        LabHistopathReport r = TenantGuard.owned(histopathReportRepository.findById(id), LabHistopathReport::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("HistopathReport", id));
        // A listing filter never covered reaching a case by id — the same gap that let a
        // restricted user open another branch's order before ff5d779.
        np.com.lims.common.web.BranchScope.assertVisible(r.getBranchId(), "HistopathReport", id);
        r.setStatus("FINALIZED");
        r.setFinalizedAt(Instant.now());
        if (r.getDispatchDate() == null) {
            r.setDispatchDate(java.time.LocalDate.now());
        }
        ensureVerificationToken(r);
        auditService.record(MODULE, "HISTOPATH_FINALIZE", "LabHistopathReport", r.getId(),
                "Finalized " + r.getReportCategory() + " case " + r.getCaseNumber(), null, null);
        return HistopathResponse.from(r);
    }

    /** Random, unguessable public-verification token — only minted once a report is FINALIZED, same pattern as {@code Report.verificationToken}. */
    private static void ensureVerificationToken(LabHistopathReport r) {
        if (r.getVerificationToken() != null) {
            return;
        }
        byte[] b = new byte[16];
        new java.security.SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        r.setVerificationToken(sb.toString());
    }

    private void applyHistopathFields(LabHistopathReport r, HistopathRequest req) {
        r.setAccessionNumber(trimToNull(req.accessionNumber()));
        r.setPatientName(req.patientName().trim());
        r.setPatientAgeSex(trimToNull(req.patientAgeSex()));
        r.setReferringPhysician(trimToNull(req.referringPhysician()));
        r.setSpecimenType(req.specimenType().trim());
        r.setBlockId(trimToNull(req.blockId()));
        r.setFixationInfo(trimToNull(req.fixationInfo()));
        r.setProcedurePerformed(trimToNull(req.procedurePerformed()));
        r.setPanelName(trimToNull(req.panelName()));
        r.setMethodology(trimToNull(req.methodology()));
        if (req.receiptDate() != null) {
            r.setReceiptDate(req.receiptDate());
        }
        r.setDispatchDate(req.dispatchDate());
        r.setClinicalHistory(trimToNull(req.clinicalHistory()));
        r.setGrossExamination(trimToNull(req.grossExamination()));
        r.setMicroscopy(trimToNull(req.microscopy()));
        r.setSpecialStains(trimToNull(req.specialStains()));
        r.setMarkersJson(trimToNull(req.markersJson()));
        r.setControlsNote(trimToNull(req.controlsNote()));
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
