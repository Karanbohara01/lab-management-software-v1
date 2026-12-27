package np.com.lims.report;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.messaging.PatientMessagingService;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.report.dto.ReportDtos.Detail;
import np.com.lims.report.dto.ReportDtos.GenerateRequest;
import np.com.lims.report.dto.ReportDtos.ListItem;
import np.com.lims.report.dto.ReportDtos.VerificationResult;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.entity.ReportType;
import np.com.lims.report.entity.ReportTest;
import np.com.lims.result.TestResultRepository;
import np.com.lims.result.TestResultService;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.ResultValue;
import np.com.lims.result.entity.TestResult;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.ReportSignatoryRepository;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
public class ReportService {

    private static final String MODULE = "REPORT";
    private static final String REPORT_SEQUENCE = "REPORT_NUMBER";
    private static final com.fasterxml.jackson.databind.ObjectMapper CULTURE_JSON =
            new com.fasterxml.jackson.databind.ObjectMapper();

    private final ReportRepository reportRepository;
    private final LabOrderRepository orderRepository;
    private final TestResultRepository resultRepository;
    private final LabTestRepository testRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final ReportSignatoryRepository signatoryRepository;
    private final np.com.lims.result.CriticalValueCallbackRepository criticalValueCallbackRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final PatientMessagingService messagingService;
    private final SmsAutomationTriggerService smsAutomationTriggerService;
    private final ApplicationEventPublisher eventPublisher;
    private final np.com.lims.report.pdf.ReportPdfService reportPdfService;
    private final ReportEmailSender reportEmailSender;
    private final TestResultService testResultService;

    public ReportService(ReportRepository reportRepository,
                         LabOrderRepository orderRepository,
                         TestResultRepository resultRepository,
                         LabTestRepository testRepository,
                         LaboratoryProfileService laboratoryProfileService,
                         ReportSignatoryRepository signatoryRepository,
                         np.com.lims.result.CriticalValueCallbackRepository criticalValueCallbackRepository,
                         SequenceService sequenceService,
                         AuditService auditService,
                         PatientMessagingService messagingService,
                         SmsAutomationTriggerService smsAutomationTriggerService,
                         ApplicationEventPublisher eventPublisher,
                         np.com.lims.report.pdf.ReportPdfService reportPdfService,
                         ReportEmailSender reportEmailSender) {
        this(reportRepository, orderRepository, resultRepository, testRepository,
                laboratoryProfileService, signatoryRepository, criticalValueCallbackRepository,
                sequenceService, auditService, messagingService, smsAutomationTriggerService,
                eventPublisher, reportPdfService, reportEmailSender, null);
    }

    @Autowired
    public ReportService(ReportRepository reportRepository,
                         LabOrderRepository orderRepository,
                         TestResultRepository resultRepository,
                         LabTestRepository testRepository,
                         LaboratoryProfileService laboratoryProfileService,
                         ReportSignatoryRepository signatoryRepository,
                         np.com.lims.result.CriticalValueCallbackRepository criticalValueCallbackRepository,
                         SequenceService sequenceService,
                         AuditService auditService,
                         PatientMessagingService messagingService,
                         SmsAutomationTriggerService smsAutomationTriggerService,
                         ApplicationEventPublisher eventPublisher,
                         np.com.lims.report.pdf.ReportPdfService reportPdfService,
                         ReportEmailSender reportEmailSender,
                         TestResultService testResultService) {
        this.reportRepository = reportRepository;
        this.orderRepository = orderRepository;
        this.resultRepository = resultRepository;
        this.testRepository = testRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.signatoryRepository = signatoryRepository;
        this.criticalValueCallbackRepository = criticalValueCallbackRepository;
        this.messagingService = messagingService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.smsAutomationTriggerService = smsAutomationTriggerService;
        this.eventPublisher = eventPublisher;
        this.reportPdfService = reportPdfService;
        this.reportEmailSender = reportEmailSender;
        this.testResultService = testResultService;
    }

    /** Every {@link Detail} needs the same two cross-cutting reads — the letterhead and the
     * lab's configured signature lines — alongside the report itself. */
    private Detail toDetail(Report report) {
        return Detail.from(report, laboratoryProfileService.require(),
                signatoryRepository.findAllByOrderByDisplayOrderAscIdAsc(),
                criticalValueCallbackRepository.findByOrderId(report.getOrder().getId()));
    }

    /**
     * What the reports list may be ordered by. Entity paths, because they are spliced into the
     * repository's JPQL — anything outside this set is a bad request, not a server error.
     */
    private static final java.util.Set<String> SORTABLE = java.util.Set.of(
            "reportNumber", "generatedAt", "releasedAt", "status", "reportType",
            "patient.fullName", "patient.mrn");

    @Transactional(readOnly = true)
    public Page<ListItem> search(ReportStatus status, Long patientId, Long branchId, String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        // A DOCTOR-role login only ever sees reports for orders they personally referred.
        Long doctorId = CurrentUser.doctorId();
        // ...and a branch-restricted user only their own branch's, whatever the client asked for.
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        return reportRepository
                .search(status, patientId, doctorId, effectiveBranchId, normalized,
                        np.com.lims.common.api.SortGuard.apply(pageable, SORTABLE))
                .map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public np.com.lims.report.dto.ReportDtos.StatusSummary statusSummary() {
        java.util.Map<String, Long> counts = new java.util.TreeMap<>();
        long total = 0;
        for (ReportStatus status : ReportStatus.values()) {
            counts.put(status.name(), 0L);
        }
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        for (ReportRepository.StatusCount row : reportRepository.countByStatus(CurrentUser.doctorId(), effectiveBranchId)) {
            counts.put(row.getStatus().name(), row.getCount());
            total += row.getCount();
        }
        counts.put("TOTAL", total);
        return new np.com.lims.report.dto.ReportDtos.StatusSummary(counts);
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        Report report = reportRepository.findDetailedById(id)
                .orElseThrow(() -> ApiException.notFound("Report", id));
        // Branch alongside the doctor scope below: the listing filter never stopped a restricted
        // user opening another branch's report by id.
        np.com.lims.common.web.BranchScope.assertVisible(
                report.getOrder() == null || report.getOrder().getBranch() == null
                        ? null : report.getOrder().getBranch().getId(), "Report", id);
        return toDetail(guardDoctorScope(report));
    }

    @Transactional(readOnly = true)
    public Detail getByOrder(Long orderId) {
        Report report = reportRepository.findTopByOrderIdOrderByGeneratedAtDescIdDesc(orderId)
                .orElseThrow(() -> ApiException.notFound("Report for order", orderId));
        np.com.lims.common.web.BranchScope.assertVisible(
                report.getOrder() == null || report.getOrder().getBranch() == null
                        ? null : report.getOrder().getBranch().getId(), "Report", report.getId());
        return toDetail(guardDoctorScope(report));
    }

    @Transactional(readOnly = true)
    public List<Detail> listByOrder(Long orderId) {
        List<Report> reports = reportRepository.findAllByOrderIdOrderByGeneratedAtDescIdDesc(orderId);
        List<Detail> visible = new java.util.ArrayList<>();
        for (Report report : reports) {
            Long branchId = report.getOrder() == null || report.getOrder().getBranch() == null
                    ? null : report.getOrder().getBranch().getId();
            np.com.lims.common.web.BranchScope.assertVisible(branchId, "Report", report.getId());
            visible.add(toDetail(guardDoctorScope(report)));
        }
        return visible;
    }

    /**
     * A DOCTOR-role login must never fetch a report by id/order outside their own referrals, even
     * though {@link #search} already excludes it from their list — reported as 404, not 403, so a
     * doctor probing ids can't distinguish "not yours" from "doesn't exist".
     */
    private Report guardDoctorScope(Report report) {
        Long doctorId = CurrentUser.doctorId();
        if (doctorId == null) {
            return report;
        }
        LabOrder order = report.getOrder();
        if (order == null || order.getReferringDoctor() == null
                || !doctorId.equals(order.getReferringDoctor().getId())) {
            throw ApiException.notFound("Report", report.getId());
        }
        return report;
    }

    @Transactional
    public Detail generate(Long orderId, boolean preliminary) {
        return generate(new GenerateRequest(orderId, preliminary));
    }

    @Transactional
    public Detail generate(GenerateRequest request) {
        Long orderId = request.orderId();
        boolean preliminary = request.preliminary();
        LabOrder order = TenantGuard.owned(orderRepository.findWithLockById(orderId), LabOrder::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Order", orderId));
        if (order.getStatus() != OrderStatus.CONFIRMED) {
            throw ApiException.conflict("Reports can only be generated for confirmed orders");
        }

        List<TestResult> allResults = resultRepository.findByOrderIdOrderByIdAsc(orderId);
        List<TestResult> approved = resultRepository
                .findByOrderIdAndStatusOrderByDepartmentNameAscIdAsc(orderId, ResultStatus.APPROVED);
        if (approved.isEmpty()) {
            throw ApiException.conflict("No approved results are available for this order yet");
        }

        boolean selective = request.resultIds() != null && !request.resultIds().isEmpty();
        List<TestResult> selected;
        if (selective) {
            java.util.Set<Long> requestedIds = new java.util.LinkedHashSet<>();
            for (Long rid : request.resultIds()) {
                if (rid != null) requestedIds.add(rid);
            }
            Map<Long, TestResult> approvedById = approved.stream()
                    .collect(Collectors.toMap(TestResult::getId, Function.identity()));
            for (Long rid : requestedIds) {
                if (!approvedById.containsKey(rid)) {
                    throw ApiException.conflict("Selected test result #" + rid
                            + " is not approved or does not belong to this order.");
                }
            }
            selected = approved.stream().filter(r -> requestedIds.contains(r.getId())).toList();
            if (selected.isEmpty()) {
                throw ApiException.conflict("Select at least one approved test to generate a report.");
            }
        } else {
            selected = approved;
            int totalResults = allResults.size();
            boolean partial = approved.size() < totalResults;
            if (partial && !preliminary) {
                throw ApiException.conflict((totalResults - approved.size())
                        + " of " + totalResults + " tests on this order are not yet approved. "
                        + "Generate a preliminary report, or select specific approved tests.");
            }
        }

        Map<Long, LabTest> testsById = testRepository
                .findAllById(selected.stream().map(TestResult::getTestId).distinct().toList())
                .stream().collect(Collectors.toMap(t -> t.getId(), Function.identity()));

        String actor = CurrentUser.username();
        Report report;
        boolean fresh;
        boolean wasReleased;
        if (request.reportId() != null) {
            report = load(request.reportId());
            if (!report.getOrder().getId().equals(orderId)) {
                throw ApiException.conflict("Report does not belong to order " + orderId);
            }
            fresh = false;
            wasReleased = report.getStatus() == ReportStatus.RELEASED || report.getStatus() == ReportStatus.DELIVERED;
            report.beginRegeneration(actor);
        } else if (Boolean.TRUE.equals(request.createNew()) || selective) {
            report = Report.open(sequenceService.nextFormatted(REPORT_SEQUENCE, "RPT", 6), order, actor);
            fresh = true;
            wasReleased = false;
        } else {
            Report existing = reportRepository.findTopByOrderIdOrderByGeneratedAtDescIdDesc(orderId).orElse(null);
            fresh = existing == null;
            wasReleased = !fresh && (existing.getStatus() == ReportStatus.RELEASED || existing.getStatus() == ReportStatus.DELIVERED);
            if (fresh) {
                report = Report.open(sequenceService.nextFormatted(REPORT_SEQUENCE, "RPT", 6), order, actor);
            } else {
                report = existing;
                report.beginRegeneration(actor);
            }
        }

        boolean hasUnapprovedOnOrder = approved.size() < allResults.size();
        if (preliminary) {
            report.markType(ReportType.PRELIMINARY);
        } else if (selective) {
            // Standalone/selective report for finished tests is FINAL for those tests;
            // still-pending tests on the order are communicated via pendingTestsNote.
            report.markType(ReportType.FINAL);
        } else {
            report.markType(hasUnapprovedOnOrder ? ReportType.PRELIMINARY : ReportType.FINAL);
        }

        List<String> pendingNames = allResults.stream()
                .filter(r -> r.getStatus() != ResultStatus.APPROVED)
                .map(TestResult::getTestName)
                .filter(StringUtils::hasText)
                .toList();
        boolean attachPendingNote = !pendingNames.isEmpty() && !Boolean.FALSE.equals(request.includePendingNote());
        if (attachPendingNote) {
            String joined = String.join(", ", pendingNames);
            report.setPendingTestsNote(joined.length() > 1000 ? joined.substring(0, 997) + "..." : joined);
        } else {
            report.setPendingTestsNote(null);
        }

        for (TestResult result : selected) {
            if (testResultService != null) {
                testResultService.backfillMissingCalculatedValues(result);
            }
            LabTest test = testsById.get(result.getTestId());
            String cultureJson = buildCultureJson(result);
            ReportTest block = report.addTest(
                    result.getTestCode(), result.getTestName(), result.getDepartmentName(),
                    test == null ? null : test.getMethod(),
                    result.getSample().getSpecimenType().name(),
                    result.getSample().getAccessionNumber(),
                    result.getSample().getCollectedAt(), result.getSample().getReceivedAt(),
                    blockComment(result, cultureJson != null), result.getVerifiedBy(), result.getApprovedBy(), result.getApprovedAt());
            block.setSourceResultId(result.getId());
            block.setCultureJson(cultureJson);
            block.applyPresentation(
                    test == null ? "STANDARD" : test.getReportLayout(),
                    test == null ? null : test.getCutoffLegendJson(),
                    test == null ? null : test.getClinicalInterpretation(),
                    result.getStripImageDataUri(),
                    result.getLotNumber(),
                    result.getIncubationDate());
            int order2 = 1;
            for (ResultValue value : result.getValues()) {
                block.addParameter(value.getParameterName(), value.getParameterUnit(),
                        displayValue(value), value.getFlag(), value.getReferenceText(), order2++, value.getComment(),
                        value.getParameter() == null ? null : value.getParameter().getGroupHeading());
            }
        }

        Report saved = fresh ? reportRepository.save(report) : report;
        String coveredNames = selected.stream().map(TestResult::getTestName).collect(Collectors.joining(", "));
        auditService.record(MODULE, fresh ? "GENERATE" : "REGENERATE", "Report", saved.getId(),
                (fresh ? "Generated" : "Regenerated (v" + saved.getReportVersion() + ")")
                        + " report " + saved.getReportNumber() + " covering " + selected.size() + " test(s) ["
                        + coveredNames + "]"
                        + (wasReleased ? " — was previously released/delivered; signature and verification token "
                                + "cleared, report returned to GENERATED pending a fresh sign & release" : ""),
                null, null);
        return toDetail(saved);
    }

    @Transactional
    public Detail release(Long id, String signerCredentials) {
        return release(id, signerCredentials, null);
    }

    @Transactional
    public Detail release(Long id, String signerCredentials, java.util.List<Long> selectedSignatoryIds) {
        Report report = load(id);
        report.sign(CurrentUser.username(), StringUtils.hasText(signerCredentials) ? signerCredentials.trim() : null,
                contentHash(report), newToken());
        if (selectedSignatoryIds != null) {
            String joined = selectedSignatoryIds.stream()
                    .filter(java.util.Objects::nonNull)
                    .map(String::valueOf)
                    .collect(java.util.stream.Collectors.joining(","));
            report.setSelectedSignatoryIds(joined);
        }
        report.release(CurrentUser.username());
        auditService.record(MODULE, "RELEASE", "Report", id,
                "Released " + report.getReportType() + " report " + report.getReportNumber()
                        + " (signed by " + CurrentUser.username() + ")", null, null);
        smsAutomationTriggerService.reportReady(report);
        if (report.getOrder() != null) {
            eventPublisher.publishEvent(new ReportReleasedEvent(
                    report.getId(),
                    report.getOrder().getId(),
                    report.getReportNumber(),
                    report.getVerificationToken()
            ));
        }
        return toDetail(report);
    }

    @Transactional(readOnly = true)
    public VerificationResult verify(String token) {
        return reportRepository.findByVerificationToken(token).map(r -> {
            LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(r.getOrganizationId()).orElse(null);
            String maskedName = maskName(r.getPatient() != null ? r.getPatient().getFullName() : null);
            List<String> testNames = r.getTests().stream().map(ReportTest::getTestName).toList();
            String labAddress = lab != null
                    ? (lab.getAddressLine() != null ? lab.getAddressLine() : "") + (lab.getCity() != null ? ", " + lab.getCity() : "")
                    : null;
            if (labAddress != null && labAddress.startsWith(", ")) labAddress = labAddress.substring(2);

            return new VerificationResult(
                    true, r.getReportNumber(), r.getReportVersion(), r.getReportType().name(), r.getStatus().name(),
                    r.getPatient() != null ? r.getPatient().getMrn() : null,
                    maskedName,
                    r.getPatient() != null && r.getPatient().getGender() != null ? r.getPatient().getGender().name() : null,
                    r.getPatient() != null ? r.getPatient().ageYears() : null,
                    r.getOrder() != null ? r.getOrder().getOrderNumber() : null,
                    testNames,
                    lab != null ? lab.getName() : null,
                    labAddress,
                    lab != null ? lab.getPhone() : null,
                    lab != null ? lab.getEmail() : null,
                    lab != null ? lab.getPanNumber() : null,
                    lab != null ? lab.getAccreditationNumber() : null,
                    r.getGeneratedAt(), r.getReleasedAt(),
                    r.getSignedBy(), r.getSignerCredentials(), r.getSignedAt(), r.getContentHash()
            );
        }).orElseGet(VerificationResult::notFound);
    }

    @Transactional(readOnly = true)
    public Detail getDocumentByVerificationToken(String token) {
        return getDocumentByVerificationToken(token, null);
    }

    @Transactional(readOnly = true)
    public Detail getDocumentByVerificationToken(String token, Boolean letterhead) {
        Report report = reportRepository.findByVerificationToken(token)
                .orElseThrow(() -> ApiException.notFound("Report with verification token", token));
        Long orgId = report.getOrganizationId();
        LaboratoryProfile lab = laboratoryProfileService.findByOrganizationId(orgId).orElse(null);
        var signatories = signatoryRepository.findAllByOrganizationIdOrderByDisplayOrderAscIdAsc(orgId);
        // Deliberately without the critical-callback record: this view is reachable by anyone
        // holding the QR link, and who the lab phoned is a third party's details, not part of
        // proving the document is authentic.
        Detail detail = Detail.from(report, lab, signatories);
        return letterhead != null ? detail.withPrintLetterhead(letterhead) : detail;
    }

    private static String maskName(String fullName) {
        if (fullName == null || fullName.isBlank()) return "—";
        String[] parts = fullName.trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i];
            if (p.length() <= 1) {
                sb.append(p);
            } else {
                sb.append(p.charAt(0)).append("*".repeat(Math.min(p.length() - 1, 4)));
            }
            if (i < parts.length - 1) sb.append(" ");
        }
        return sb.toString();
    }

    private static String newToken() {
        byte[] b = new byte[16];
        new java.security.SecureRandom().nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }

    private static String contentHash(Report report) {
        StringBuilder sb = new StringBuilder(report.getReportNumber()).append('|')
                .append(report.getReportVersion()).append('|').append(report.getReportType()).append('|')
                .append(report.getPatient().getMrn()).append('|');
        if (StringUtils.hasText(report.getPendingTestsNote())) {
            sb.append("pending=").append(report.getPendingTestsNote()).append('|');
        }
        report.getTests().forEach(t -> {
            sb.append(t.getTestCode()).append(':');
            t.getParameters().forEach(p -> sb.append(p.getName()).append('=')
                    .append(p.getValueDisplay()).append('/').append(p.getFlag()).append(';'));
        });
        try {
            byte[] d = java.security.MessageDigest.getInstance("SHA-256")
                    .digest(sb.toString().getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte x : d) hex.append(String.format("%02x", x));
            return hex.toString();
        } catch (java.security.NoSuchAlgorithmException e) {
            return null;
        }
    }

    @Transactional
    public Detail markDelivered(Long id, String method, String recipient) {
        Report report = load(id);
        String normalizedMethod = method.trim();
        String finalRecipient = StringUtils.hasText(recipient) ? recipient.trim() : null;

        if (PatientMessagingService.isMessagingChannel(normalizedMethod)) {
            if (finalRecipient == null) {
                finalRecipient = report.getPatient().getPhone();
            }
            if (!StringUtils.hasText(finalRecipient)) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED,
                        "This patient has no phone number on file — enter one to send via " + normalizedMethod + ".");
            }
            var result = messagingService.sendReportReady(normalizedMethod, finalRecipient,
                    laboratoryProfileService.require().getName(), report.getPatient().getFullName(),
                    report.getReportNumber(), report.getVerificationToken());
            if (!result.sent()) {
                auditService.record(MODULE, "DELIVER_FAILED", "Report", id,
                        "Failed to deliver report " + report.getReportNumber() + " via " + normalizedMethod
                                + " to " + finalRecipient + " — " + result.errorMessage(), null, null);
                throw new ApiException(ErrorCode.EXTERNAL_SERVICE_UNAVAILABLE, result.errorMessage());
            }
            report.markDelivered(CurrentUser.username(), normalizedMethod, finalRecipient);
            auditService.record(MODULE, "DELIVER", "Report", id,
                    "Delivered report " + report.getReportNumber() + " via " + normalizedMethod + " to "
                            + finalRecipient
                            + (result.providerReference() != null ? " (ref " + result.providerReference() + ")" : ""),
                    null, null);
            return toDetail(report);
        }

        if (ReportEmailSender.isEmailChannel(normalizedMethod)) {
            if (!StringUtils.hasText(finalRecipient)) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED,
                        "Enter the email address to send this report to.");
            }
            var result = reportEmailSender.send(toDetail(report), finalRecipient,
                    laboratoryProfileService.require().getName());
            if (!result.isSent()) {
                // Recording a delivery here is how this used to lie: the report would read
                // "Delivered (EMAIL)" with nothing sent. Fail loudly instead.
                auditService.record(MODULE, "DELIVER_FAILED", "Report", id,
                        "Failed to deliver report " + report.getReportNumber() + " via email to "
                                + finalRecipient + " — " + result.errorMessage(), null, null);
                throw new ApiException(ErrorCode.EXTERNAL_SERVICE_UNAVAILABLE, result.errorMessage());
            }
            report.markDelivered(CurrentUser.username(), normalizedMethod, finalRecipient);
            auditService.record(MODULE, "DELIVER", "Report", id,
                    "Emailed report " + report.getReportNumber() + " to " + finalRecipient, null, null);
            return toDetail(report);
        }

        // What is left genuinely is a record of something done outside the system — handed over a
        // counter, sent by courier, opened in the portal.
        report.markDelivered(CurrentUser.username(), normalizedMethod, finalRecipient);
        auditService.record(MODULE, "DELIVER", "Report", id,
                "Delivered report " + report.getReportNumber() + " via " + normalizedMethod, null, null);
        return toDetail(report);
    }

    /** The released report as a PDF file, for download, email and the portals. */
    @Transactional(readOnly = true)
    public byte[] pdf(Long id, np.com.lims.report.pdf.ReportPdfHtml.PageLayout layout) {
        return pdf(id, layout, null);
    }

    /** Optional {@code letterhead} override lets staff or clients download with or without the lab letterhead. */
    @Transactional(readOnly = true)
    public byte[] pdf(Long id, np.com.lims.report.pdf.ReportPdfHtml.PageLayout layout, Boolean letterhead) {
        Detail detail = get(id);
        return reportPdfService.render(letterhead != null ? detail.withPrintLetterhead(letterhead) : detail, layout);
    }

    /**
     * The same document by public verification token. Carries exactly what the public HTML view
     * carries — notably no critical-callback record, since that is a third party's details and
     * this link is reachable by anyone holding it.
     */
    @Transactional(readOnly = true)
    public byte[] pdfByVerificationToken(String token,
                                         np.com.lims.report.pdf.ReportPdfHtml.PageLayout layout) {
        return pdfByVerificationToken(token, layout, null);
    }

    @Transactional(readOnly = true)
    public byte[] pdfByVerificationToken(String token,
                                         np.com.lims.report.pdf.ReportPdfHtml.PageLayout layout,
                                         Boolean letterhead) {
        return reportPdfService.render(getDocumentByVerificationToken(token, letterhead), layout);
    }

    /** The file name to offer the browser or mail client. */
    public String pdfFileName(Detail report) {
        return reportPdfService.fileName(report);
    }

    private Report load(Long id) {
        return reportRepository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Report", id));
    }

    /** Report block comment = specimen-condition note + technician comment (plus legacy culture narrative only when no structured snapshot). */
    private static String blockComment(TestResult result, boolean hasStructuredCulture) {
        String condition = result.getSample() == null || result.getSample().getCondition() == null
                ? "" : result.getSample().getCondition().summary();
        String comment = result.getComment() == null ? "" : result.getComment().trim();
        java.util.List<String> parts = new java.util.ArrayList<>();
        if (!hasStructuredCulture) {
            String culture = cultureNarrative(result);
            if (!culture.isBlank()) {
                parts.add(culture);
            }
        }
        if (!condition.isBlank()) {
            parts.add("Specimen: " + condition + ".");
        }
        if (!comment.isBlank()) {
            parts.add(comment);
        }
        return parts.isEmpty() ? null : String.join("\n", parts);
    }

    /** Structured JSON snapshot of culture findings for clean table rendering on screen & PDF. */
    private static String buildCultureJson(TestResult result) {
        if (!result.isCulture() || result.getCultureGrowth() == null) {
            return null;
        }
        String resultText = StringUtils.hasText(result.getCultureResultText())
                ? result.getCultureResultText().trim()
                : defaultCultureSummary(result);

        java.util.List<java.util.Map<String, Object>> isolates = new java.util.ArrayList<>();
        for (np.com.lims.result.entity.CultureIsolate iso : result.getCultureIsolates()) {
            java.util.Map<String, Object> isoMap = new java.util.LinkedHashMap<>();
            isoMap.put("sequenceNo", iso.getSequenceNo());
            isoMap.put("organismName", iso.getOrganismName());
            isoMap.put("colonyCount", iso.getColonyCount());
            isoMap.put("significance", iso.getSignificance() == null ? null : iso.getSignificance().name());
            isoMap.put("note", iso.getNote());
            isoMap.put("sensitive", susceptibilityLabels(iso, np.com.lims.result.entity.Susceptibility.S));
            isoMap.put("resistant", susceptibilityLabels(iso, np.com.lims.result.entity.Susceptibility.R));
            isoMap.put("intermediate", susceptibilityLabels(iso, np.com.lims.result.entity.Susceptibility.I));
            isoMap.put("sdd", susceptibilityLabels(iso, np.com.lims.result.entity.Susceptibility.SDD));
            isolates.add(isoMap);
        }

        java.util.Map<String, Object> payload = new java.util.LinkedHashMap<>();
        payload.put("growth", result.getCultureGrowth().name());
        payload.put("growthDescription", result.getCultureGrowth().description());
        payload.put("resultText", resultText);
        payload.put("isolates", isolates);
        try {
            return CULTURE_JSON.writeValueAsString(payload);
        } catch (Exception e) {
            return null;
        }
    }

    private static String defaultCultureSummary(TestResult result) {
        if (result.getCultureGrowth() == np.com.lims.result.entity.CultureGrowth.GROWTH
                && !result.getCultureIsolates().isEmpty()) {
            return result.getCultureIsolates().stream()
                    .map(iso -> StringUtils.hasText(iso.getColonyCount())
                            ? iso.getOrganismName() + " isolated (" + iso.getColonyCount() + ")"
                            : iso.getOrganismName() + " isolated")
                    .collect(java.util.stream.Collectors.joining("; "));
        }
        return result.getCultureGrowth().description();
    }

    private static java.util.List<String> susceptibilityLabels(np.com.lims.result.entity.CultureIsolate iso,
                                                               np.com.lims.result.entity.Susceptibility interpretation) {
        return iso.getSusceptibilities().stream()
                .filter(s -> s.getInterpretation() == interpretation)
                .map(s -> {
                    String name = s.getAntibioticName();
                    if (StringUtils.hasText(s.getZoneMm())) {
                        return name + " (" + s.getZoneMm().trim() + " mm)";
                    }
                    if (StringUtils.hasText(s.getMicValue())) {
                        return name + " (MIC " + s.getMicValue().trim() + ")";
                    }
                    return name;
                })
                .toList();
    }

    /** Plain-text rendering of a culture & sensitivity result for the report block. */
    private static String cultureNarrative(TestResult result) {
        if (result.getCultureGrowth() == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder("CULTURE: ").append(result.getCultureGrowth().description()).append('.');
        for (np.com.lims.result.entity.CultureIsolate iso : result.getCultureIsolates()) {
            sb.append("\n  ").append(iso.getSequenceNo()).append(". ").append(iso.getOrganismName());
            if (StringUtils.hasText(iso.getColonyCount())) {
                sb.append(" — ").append(iso.getColonyCount());
            }
            String sensitive = susceptibilityNames(iso, np.com.lims.result.entity.Susceptibility.S);
            String intermediate = susceptibilityNames(iso, np.com.lims.result.entity.Susceptibility.I);
            String resistant = susceptibilityNames(iso, np.com.lims.result.entity.Susceptibility.R);
            if (!sensitive.isBlank()) {
                sb.append("\n     Sensitive: ").append(sensitive);
            }
            if (!intermediate.isBlank()) {
                sb.append("\n     Intermediate: ").append(intermediate);
            }
            if (!resistant.isBlank()) {
                sb.append("\n     Resistant: ").append(resistant);
            }
        }
        return sb.toString();
    }

    private static String susceptibilityNames(np.com.lims.result.entity.CultureIsolate iso,
                                              np.com.lims.result.entity.Susceptibility interpretation) {
        return iso.getSusceptibilities().stream()
                .filter(s -> s.getInterpretation() == interpretation)
                .map(np.com.lims.result.entity.CultureSusceptibility::getAntibioticName)
                .collect(java.util.stream.Collectors.joining(", "));
    }

    /**
     * Null — not a dash — when a parameter was never resulted. A parameter can only reach a report
     * without a value through a documented incomplete-result override, and a bare "—" beside a
     * reference range reads exactly like a normal finding; the renderer prints an explicit
     * "Not performed" for null instead.
     */
    private static String displayValue(ResultValue value) {
        BigDecimal numeric = value.getValueNumeric();
        if (numeric != null) {
            return numeric.stripTrailingZeros().toPlainString();
        }
        return StringUtils.hasText(value.getValueText()) ? value.getValueText() : null;
    }
}
