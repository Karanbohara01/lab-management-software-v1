package np.com.lims.pathologyops.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityManager;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.pathologyops.dto.PathologyOpsDtos.*;
import np.com.lims.pathologyops.entity.*;
import np.com.lims.pathologyops.lis.LisProtocolParser;
import np.com.lims.pathologyops.lis.LisProtocolParser.ParameterRule;
import np.com.lims.pathologyops.lis.LisProtocolParser.ParsedSpecimen;
import np.com.lims.pathologyops.repository.*;
import np.com.lims.patient.PatientPrivacy;
import np.com.lims.report.ReportRepository;
import np.com.lims.report.entity.Report;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.dto.ResultDtos.ValueInput;
import np.com.lims.result.entity.ResultValue;
import np.com.lims.result.entity.TestResult;
import np.com.lims.sample.SampleRepository;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleItem;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.hibernate.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.*;
import java.util.function.Function;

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
    private final SampleRepository sampleRepository;
    private final TestResultRepository testResultRepository;
    private final TestResultService testResultService;
    private final LabTestRepository labTestRepository;
    private final ReportRepository reportRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final EntityManager entityManager;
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
            SampleRepository sampleRepository,
            TestResultRepository testResultRepository,
            TestResultService testResultService,
            LabTestRepository labTestRepository,
            ReportRepository reportRepository,
            LaboratoryProfileService laboratoryProfileService,
            EntityManager entityManager,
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
        this.sampleRepository = sampleRepository;
        this.testResultRepository = testResultRepository;
        this.testResultService = testResultService;
        this.labTestRepository = labTestRepository;
        this.reportRepository = reportRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.entityManager = entityManager;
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
        LabAnalyzer a = analyzerRepository.findById(id)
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
        LabAnalyzer a = analyzerRepository.findById(id)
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
        LabAnalyzer analyzer = analyzerRepository.findById(req.analyzerId())
                .orElseThrow(() -> ApiException.notFound("Analyzer", req.analyzerId()));
        return ingestForAnalyzer(analyzer, req.format(), req.sampleBarcode(), req.rawPayload(), req.results(),
                "LIS:" + analyzer.getCode());
    }

    @Transactional
    public AnalyzerMessageResponse markMessageApplied(Long id) {
        LabAnalyzerMessage msg = analyzerMessageRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("AnalyzerMessage", id));
        String actor = CurrentUser.username() + " (LIS:" + msg.getAnalyzer().getCode() + ")";
        applyMessageInternal(msg, actor);
        return AnalyzerMessageResponse.from(msg);
    }

    @Transactional(readOnly = true)
    public WorklistResponse queryWorklistForAnalyzer(Long analyzerId, String barcode) {
        LabAnalyzer analyzer = analyzerRepository.findById(analyzerId)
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
            batches = List.of(new ParsedSpecimen(barcodeHint.trim(), "JSON", jsonResults));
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

        Map<String, String> readings;
        try {
            readings = objectMapper.readValue(msg.getParsedResultsJson(), new TypeReference<>() {});
        } catch (Exception ex) {
            msg.setStatus("FAILED");
            msg.setStatusNote("Corrupt parsed readings JSON: " + ex.getMessage());
            return;
        }

        Map<String, ParameterRule> paramRules = LisProtocolParser.parseParameterMap(
                msg.getAnalyzer().getParameterMapJson(), objectMapper);

        Set<String> matchedMachineKeys = new LinkedHashSet<>();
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

                MatchedReading match = findReadingForParameter(tp, readings, paramRules);
                if (match == null) continue;

                if (!tr.getStatus().isValueEditable()) {
                    hadMatchInLocked = true;
                    continue;
                }

                String transformed = match.rule() != null ? match.rule().transform(match.rawValue()) : match.rawValue().trim();
                if (rv.getDataType() == ParameterDataType.NUMERIC) {
                    BigDecimal num = parseSafeDecimal(transformed);
                    if (num != null) {
                        inputs.add(new ValueInput(tp.getId(), num, null, null));
                        matchedMachineKeys.add(match.machineCode());
                    }
                } else {
                    if (StringUtils.hasText(transformed)) {
                        inputs.add(new ValueInput(tp.getId(), null, transformed, null));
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
        if (unmatched.isEmpty()) {
            msg.setStatus("APPLIED");
            msg.setStatusNote("Applied " + totalMatchedValues + " reading(s) across " + updatedTests
                    + " test(s) for " + patientName);
        } else {
            msg.setStatus("PARTIAL");
            msg.setStatusNote("Applied " + totalMatchedValues + " reading(s); unmapped: " + String.join(", ", unmatched));
        }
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
        return sampleRepository.findByBarcodeValueIgnoreCase(clean)
                .or(() -> sampleRepository.findByAccessionNumberIgnoreCase(clean))
                .orElse(null);
    }

    private static BigDecimal parseSafeDecimal(String s) {
        if (!StringUtils.hasText(s)) return null;
        String clean = s.trim().replaceAll("^[<>≤≥]+", "").trim();
        try {
            return new BigDecimal(clean);
        } catch (NumberFormatException ex) {
            return null;
        }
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
                    if (p.isCalculated()) continue;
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
        p.setCurrentBalance(BigDecimal.ZERO);
        p.setActive(true);
        p.setPortalEnabled(true);
        p.setPortalToken(newPortalToken());
        return B2bPartnerResponse.from(b2bPartnerRepository.save(p));
    }

    @Transactional
    public B2bPartnerResponse rotatePartnerPortalToken(Long id) {
        LabB2bPartner p = b2bPartnerRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", id));
        p.setPortalToken(newPortalToken());
        p.setPortalEnabled(true);
        auditService.record(MODULE, "PARTNER_TOKEN_ROTATE", "LabB2bPartner", id,
                "Rotated B2B portal link for partner " + p.getCode(), null, null);
        return B2bPartnerResponse.from(p);
    }

    @Transactional
    public B2bPartnerResponse setPartnerPortalEnabled(Long id, boolean enabled) {
        LabB2bPartner p = b2bPartnerRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("B2bPartner", id));
        p.setPortalEnabled(enabled);
        if (enabled && !StringUtils.hasText(p.getPortalToken())) {
            p.setPortalToken(newPortalToken());
        }
        return B2bPartnerResponse.from(p);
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
        String direction = "INBOUND".equalsIgnoreCase(req.direction()) ? "INBOUND" : "OUTBOUND";
        long seq = sequenceService.nextOrCreate("LAB_OUTSOURCE");
        LabOutsourceOrder o = new LabOutsourceOrder();
        o.setDirection(direction);
        o.setOutsourceNumber(("INBOUND".equals(direction) ? "B2B-IN-" : "OUT-") + "%05d".formatted(seq));
        o.setSampleBarcode(req.sampleBarcode().trim());
        o.setPatientName(req.patientName().trim());
        o.setPatientAgeSex(trimToNull(req.patientAgeSex()));
        o.setPatientPhone(trimToNull(req.patientPhone()));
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
        LabOutsourceOrder o = outsourceOrderRepository.findById(id)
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
        return OutsourceOrderResponse.from(o);
    }

    // --- 2B. Public B2B Client / Hospital Partner Portal (/partner-portal/{token}) ---

    @Transactional(readOnly = true)
    public PartnerPortalSummary getPartnerPortalSummary(String token) {
        return runWithPartnerToken(token, partner -> {
            LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(partner.getOrganizationId()).orElse(null);
            PartnerPortalHostLab hostLab = new PartnerPortalHostLab(
                    lab != null ? lab.getName() : "Diagnostic Laboratory",
                    lab != null ? lab.getAddressLine() : null,
                    lab != null ? lab.getCity() : null,
                    lab != null ? lab.getPhone() : null,
                    lab != null ? lab.getEmail() : null,
                    lab != null ? lab.getLogoDataUri() : null
            );

            BigDecimal discPct = partner.getDiscountPercent() != null ? partner.getDiscountPercent() : BigDecimal.ZERO;
            BigDecimal multiplier = BigDecimal.ONE.subtract(
                    discPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP));

            List<PartnerCatalogItem> catalog = labTestRepository.findAllByOrderByNameAsc().stream()
                    .filter(LabTest::isActive)
                    .map(t -> {
                        BigDecimal retail = t.getPrice() != null ? t.getPrice() : BigDecimal.ZERO;
                        BigDecimal net = retail.multiply(multiplier).setScale(2, RoundingMode.HALF_UP);
                        return new PartnerCatalogItem(
                                t.getId(), t.getCode(), t.getName(),
                                t.getDepartment() != null ? t.getDepartment().getName() : "General",
                                t.getSpecimenType() != null ? t.getSpecimenType().name() : "BLOOD_SERUM",
                                retail, net, t.getTurnaroundHours());
                    })
                    .toList();

            List<OutsourceOrderResponse> all = outsourceOrderRepository
                    .findByReferenceLabIdOrderByCreatedAtDesc(partner.getId())
                    .stream().map(OutsourceOrderResponse::from).toList();
            List<OutsourceOrderResponse> inbound = all.stream().filter(o -> "INBOUND".equalsIgnoreCase(o.direction())).toList();
            List<OutsourceOrderResponse> outbound = all.stream().filter(o -> !"INBOUND".equalsIgnoreCase(o.direction())).toList();

            return new PartnerPortalSummary(hostLab, B2bPartnerResponse.from(partner), catalog, inbound, outbound);
        });
    }

    @Transactional
    public OutsourceOrderResponse partnerSubmitSample(String token, PartnerSendSampleRequest req) {
        return runWithPartnerToken(token, partner -> {
            long seq = sequenceService.nextOrCreate("LAB_OUTSOURCE");
            String refNo = "B2B-IN-%05d".formatted(seq);
            String barcode = StringUtils.hasText(req.sampleBarcode()) ? req.sampleBarcode().trim() : refNo;

            BigDecimal retailPrice = BigDecimal.ZERO;
            String specimen = trimToNull(req.specimenType());
            String testName = req.testName().trim();
            if (req.testId() != null) {
                LabTest test = labTestRepository.findById(req.testId()).orElse(null);
                if (test != null && partner.getOrganizationId().equals(test.getOrganizationId())) {
                    retailPrice = test.getPrice() != null ? test.getPrice() : BigDecimal.ZERO;
                    if (specimen == null && test.getSpecimenType() != null) {
                        specimen = test.getSpecimenType().name();
                    }
                    if (!StringUtils.hasText(testName)) {
                        testName = test.getName();
                    }
                }
            }
            BigDecimal discPct = partner.getDiscountPercent() != null ? partner.getDiscountPercent() : BigDecimal.ZERO;
            BigDecimal partnerNet = retailPrice.multiply(
                    BigDecimal.ONE.subtract(discPct.divide(BigDecimal.valueOf(100), 6, RoundingMode.HALF_UP))
            ).setScale(2, RoundingMode.HALF_UP);

            LabOutsourceOrder o = new LabOutsourceOrder();
            o.setDirection("INBOUND");
            o.setOutsourceNumber(refNo);
            o.setSampleBarcode(barcode);
            o.setPatientName(req.patientName().trim());
            o.setPatientAgeSex(trimToNull(req.patientAgeSex()));
            o.setPatientPhone(trimToNull(req.patientPhone()));
            o.setTestName(testName);
            o.setSpecimenType(specimen != null ? specimen : "BLOOD_SERUM");
            o.setPriority(StringUtils.hasText(req.priority()) ? req.priority().trim().toUpperCase() : "ROUTINE");
            o.setReferenceLab(partner);
            o.setPatientPrice(retailPrice);
            o.setSendOutCost(partnerNet);
            o.setCourierName(trimToNull(req.courierName()));
            o.setCourierTracking(trimToNull(req.courierTracking()));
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
    public OutsourceOrderResponse partnerUpdateTransfer(String token, Long transferId, PartnerUpdateTransferRequest req) {
        return runWithPartnerToken(token, partner -> {
            LabOutsourceOrder o = outsourceOrderRepository.findByIdAndReferenceLabId(transferId, partner.getId())
                    .orElseThrow(() -> ApiException.notFound("Sample transfer", transferId));

            String st = req.status().trim().toUpperCase();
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

    private <T> T runWithPartnerToken(String token, Function<LabB2bPartner, T> callback) {
        if (!StringUtils.hasText(token)) {
            throw new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Invalid partner portal link");
        }
        LabB2bPartner partner = b2bPartnerRepository.findByPortalTokenAndActiveTrueAndPortalEnabledTrue(token.trim())
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Partner portal link is invalid or disabled"));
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
