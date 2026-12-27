package np.com.lims.result;

import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.ReflexRuleRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.catalog.entity.ReflexRule;
import np.com.lims.catalog.entity.ReflexTrigger;
import np.com.lims.catalog.entity.TestParameter;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.notification.NotificationService;
import np.com.lims.notification.entity.Notification;
import np.com.lims.patient.entity.Patient;
import np.com.lims.qc.QcService;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.microbiology.AntibioticRepository;
import np.com.lims.microbiology.entity.Antibiotic;
import np.com.lims.result.dto.ResultDtos.AmendRequest;
import np.com.lims.result.dto.ResultDtos.ApproveRequest;
import np.com.lims.result.dto.ResultDtos.CallbackDto;
import np.com.lims.result.dto.ResultDtos.CriticalCallbackRequest;
import np.com.lims.result.dto.ResultDtos.CultureRequest;
import np.com.lims.result.dto.ResultDtos.Detail;
import np.com.lims.result.dto.ResultDtos.IsolateInput;
import np.com.lims.result.dto.ResultDtos.ListItem;
import np.com.lims.result.dto.ResultDtos.SaveValuesRequest;
import np.com.lims.result.dto.ResultDtos.SusceptibilityInput;
import np.com.lims.result.dto.ResultDtos.Summary;
import np.com.lims.result.dto.ResultDtos.ValueInput;
import np.com.lims.result.dto.ResultDtos.VerifyRequest;
import np.com.lims.result.entity.CriticalValueCallback;
import np.com.lims.result.entity.CultureGrowth;
import np.com.lims.result.entity.CultureIsolate;
import np.com.lims.result.entity.CultureSusceptibility;
import np.com.lims.result.entity.OrganismSignificance;
import np.com.lims.result.entity.ResultFlag;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.ResultValue;
import np.com.lims.result.entity.TestResult;
import np.com.lims.sample.entity.Sample;
import np.com.lims.sample.entity.SampleItem;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;

@Service
public class TestResultService {

    private static final String MODULE = "RESULT";

    private final TestResultRepository resultRepository;
    private final CriticalValueCallbackRepository callbackRepository;
    private final QcService qcService;
    private final LabTestRepository labTestRepository;
    private final AntibioticRepository antibioticRepository;
    private final ReferenceRangeResolver rangeResolver;
    private final AuditService auditService;
    private final NotificationService notificationService;
    private final ReflexRuleRepository reflexRuleRepository;
    private final ApplicationEventPublisher eventPublisher;

    public TestResultService(TestResultRepository resultRepository,
                             CriticalValueCallbackRepository callbackRepository,
                             QcService qcService,
                             LabTestRepository labTestRepository,
                             AntibioticRepository antibioticRepository,
                             ReferenceRangeResolver rangeResolver,
                             AuditService auditService,
                             NotificationService notificationService,
                             ReflexRuleRepository reflexRuleRepository,
                             ApplicationEventPublisher eventPublisher) {
        this.resultRepository = resultRepository;
        this.callbackRepository = callbackRepository;
        this.qcService = qcService;
        this.labTestRepository = labTestRepository;
        this.antibioticRepository = antibioticRepository;
        this.rangeResolver = rangeResolver;
        this.auditService = auditService;
        this.notificationService = notificationService;
        this.reflexRuleRepository = reflexRuleRepository;
        this.eventPublisher = eventPublisher;
    }

    /** Creates a pending result (with an empty value per parameter) for every test on a received sample. */
    @Transactional
    public void generateForSample(Sample sample) {
        if (resultRepository.existsBySampleId(sample.getId())) {
            return;
        }
        for (SampleItem item : sample.getItems()) {
            TestResult result = TestResult.create(item, item.getTest().getTurnaroundHours());
            for (TestParameter parameter : item.getTest().getParameters()) {
                if (!parameter.isActive()) continue;
                result.addParameterSlot(parameter);
            }
            resultRepository.save(result);
        }
        auditService.record(MODULE, "GENERATE", "Sample", sample.getId(),
                "Opened result worklist for sample " + sample.getAccessionNumber(), null, null);
    }

    /**
     * What the results queue may be ordered by. Entity paths, because they are spliced into the
     * repository's JPQL — anything outside this set is a bad request, not a server error.
     */
    private static final java.util.Set<String> SORTABLE = java.util.Set.of(
            "testName", "testCode", "departmentName", "status", "priority", "createdAt",
            "patient.fullName", "patient.mrn", "sample.accessionNumber");

    @Transactional(readOnly = true)
    public Page<ListItem> search(ResultStatus status, Long departmentId, Long sampleId, Long orderId,
                                 Long patientId, Long branchId, boolean criticalOnly, boolean overdueOnly,
                                 boolean criticalPendingOnly, String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        // A branch-restricted user sees only their own branch's bench work, whatever branch the
        // client asked for — the result queue listed every branch's results before this.
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        return resultRepository.search(status, departmentId, sampleId, orderId, patientId, effectiveBranchId,
                criticalOnly, overdueOnly, criticalPendingOnly, normalized,
                np.com.lims.common.api.SortGuard.apply(pageable, SORTABLE)).map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public List<ListItem> forOrder(Long orderId) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return resultRepository.findByOrderIdOrderByIdAsc(orderId).stream()
                .filter(r -> effectiveBranchId == null || r.getOrder() == null || r.getOrder().getBranch() == null
                        || effectiveBranchId.equals(r.getOrder().getBranch().getId()))
                .map(ListItem::from).toList();
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        return detail(load(id));
    }

    private List<CallbackDto> callbacksOf(Long resultId) {
        return callbackRepository.findByResultIdOrderByNotifiedAtDesc(resultId).stream()
                .map(CallbackDto::from).toList();
    }

    /** Detail with critical callbacks, reference-range text, and catalog clinical interpretation. */
    private Detail detail(TestResult result) {
        String clinicalInterpretation = labTestRepository.findById(result.getTestId())
                .map(LabTest::getClinicalInterpretation)
                .orElse(null);
        return Detail.from(result, callbacksOf(result.getId()), referenceHints(result), clinicalInterpretation);
    }

    private Map<Long, ReferenceRangeResolver.Interpretation> referenceHints(TestResult result) {
        Patient patient = result.getPatient();
        Integer ageYears = patient.ageYears();
        Integer ageDays = patient.ageInDays();
        Map<Long, ReferenceRangeResolver.Interpretation> hints = new java.util.HashMap<>();
        for (ResultValue v : result.getValues()) {
            TestParameter param = v.getParameter();
            var interp = rangeResolver.interpret(param, patient.getGender(), ageYears, ageDays,
                    v.getDataType(), null, null);
            if (interp != null) {
                hints.put(param.getId(), interp);
            }
        }
        return hints;
    }

    @Transactional
    public Detail logCriticalCallback(Long id, CriticalCallbackRequest req) {
        TestResult result = load(id);
        callbackRepository.save(CriticalValueCallback.logged(result, req.notifiedName().trim(),
                trimToNull(req.notifiedRole()), req.contactMethod(), req.readBackConfirmed(),
                trimToNull(req.remarks())));
        result.clearCriticalAck();
        audit(result, "CRITICAL_CALLBACK", "Critical value of " + result.getTestCode()
                + " notified to " + req.notifiedName().trim()
                + (req.readBackConfirmed() ? " (read-back confirmed)" : ""));
        return detail(result);
    }

    @Transactional
    public Detail waiveCriticalCallback(Long id, String reason) {
        TestResult result = load(id);
        callbackRepository.save(CriticalValueCallback.waivedFor(result, reason.trim()));
        result.clearCriticalAck();
        audit(result, "CRITICAL_CALLBACK_WAIVED", "Critical-value callback for " + result.getTestCode()
                + " waived: " + reason.trim());
        return detail(result);
    }

    @Transactional(readOnly = true)
    public Summary summary(Long departmentId) {
        Map<String, Long> counts = new TreeMap<>();
        for (ResultStatus status : ResultStatus.values()) {
            counts.put(status.name(), 0L);
        }
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        resultRepository.countByStatus(departmentId, effectiveBranchId)
                .forEach(row -> counts.put(row.getStatus().name(), row.getCount()));
        counts.put("OVERDUE", resultRepository.countOverdue(departmentId, effectiveBranchId));
        counts.put("CRITICAL_PENDING", resultRepository.countCriticalPending(departmentId, effectiveBranchId));
        return new Summary(counts);
    }

    @Transactional
    public Detail saveValues(Long id, SaveValuesRequest request) {
        TestResult result = load(id);
        if (!result.getStatus().isValueEditable()) {
            throw ApiException.invalidTransition("Result is " + result.getStatus() + " and can no longer be edited");
        }
        String actor = CurrentUser.username();
        applyValues(result, request.values(), actor, null);
        if (request.comment() != null) {
            result.setComment(trimToNull(request.comment()));
        }
        if (request.stripImageDataUri() != null) {
            result.setStripImageDataUri(trimToNull(request.stripImageDataUri()));
        }
        if (request.lotNumber() != null) {
            result.setLotNumber(trimToNull(request.lotNumber()));
        }
        if (request.incubationDate() != null) {
            result.setIncubationDate(request.incubationDate());
        }
        result.markEntered(actor);
        result.recomputeAbnormalFlags();
        audit(result, "ENTER", "Entered results for " + result.getTestCode());
        maybeAutoVerify(result);
        checkReflexRules(result);
        return detail(result);
    }

    /**
     * Applies readings pushed from a connected LIS analyzer into an editable {@link TestResult}.
     * Reuses the exact same validation, rounding, reference-range flagging, calculated-formula
     * recomputation, delta-check, critical-callback, auto-verify, and reflex-rule pipeline as
     * manual result entry, while attributing authorship to the analyzer (or operator applying it).
     */
    @Transactional
    public Detail applyAnalyzerValues(Long id, List<ValueInput> values, String actorName) {
        TestResult result = load(id);
        if (!result.getStatus().isValueEditable()) {
            throw ApiException.invalidTransition("Result is " + result.getStatus() + " and cannot be overwritten by LIS");
        }
        String actor = StringUtils.hasText(actorName) ? actorName.trim() : "LIS-BRIDGE";
        applyValues(result, values, actor, null);
        result.markEntered(actor);
        result.recomputeAbnormalFlags();
        audit(result, "LIS_APPLY", "Applied " + (values == null ? 0 : values.size())
                + " analyzer reading(s) to " + result.getTestCode() + " via " + actor);
        maybeAutoVerify(result);
        checkReflexRules(result);
        return detail(result);
    }

    /** Enter a microbiology culture & sensitivity result: growth outcome + isolates with AST panels. */
    @Transactional
    public Detail saveCulture(Long id, CultureRequest request) {
        TestResult result = load(id);
        if (!result.isCulture()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    result.getTestCode() + " is not entered as a culture — use the standard result entry.");
        }
        if (!result.getStatus().isValueEditable()) {
            throw ApiException.invalidTransition("Result is " + result.getStatus() + " and can no longer be edited");
        }
        String actor = CurrentUser.username();

        result.applyCultureGrowth(request.growth());
        result.setCultureResultText(trimToNull(request.resultText()));
        if (request.comment() != null) {
            result.setComment(trimToNull(request.comment()));
        }

        List<IsolateInput> isolates = request.isolates() == null ? List.of() : request.isolates();
        if (request.growth() == CultureGrowth.GROWTH && isolates.isEmpty() && trimToNull(request.resultText()) == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "Write the culture result or record at least one isolate, or change the outcome to no growth / normal flora / mixed flora.");
        }
        if (request.growth() != CultureGrowth.GROWTH && !isolates.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "Isolates can only be recorded when the outcome is significant growth.");
        }

        int seq = 1;
        for (IsolateInput in : isolates) {
            CultureIsolate isolate = result.addCultureIsolate(new CultureIsolate(result, seq++,
                    in.organismName().trim(), trimToNull(in.colonyCount()),
                    in.significance() == null ? OrganismSignificance.PATHOGEN : in.significance(),
                    trimToNull(in.note())));
            List<SusceptibilityInput> panel =
                    in.susceptibilities() == null ? List.of() : in.susceptibilities();
            int abSeq = 1;
            for (SusceptibilityInput s : panel) {
                Antibiotic antibiotic = s.antibioticId() == null ? null
                        : antibioticRepository.findById(s.antibioticId())
                        .orElseThrow(() -> ApiException.notFound("Antibiotic", s.antibioticId()));
                String name = antibiotic != null ? antibiotic.getName() : trimToNull(s.antibioticName());
                if (name == null) {
                    throw new ApiException(ErrorCode.VALIDATION_FAILED,
                            "Each susceptibility row needs an antibiotic (from the list or a free-text name).");
                }
                isolate.addSusceptibility(new CultureSusceptibility(antibiotic, name, abSeq++,
                        s.interpretation(), trimToNull(s.mic()), trimToNull(s.zone()), s.method()));
            }
        }

        result.markEntered(actor);
        result.recomputeAbnormalFlags();
        audit(result, "ENTER_CULTURE", "Entered culture for " + result.getTestCode() + " — " + request.growth()
                + (result.getCultureIsolates().isEmpty()
                        ? "" : " (" + result.getCultureIsolates().size() + " isolate(s))"));
        checkReflexRules(result);
        return detail(result);
    }

    /**
     * Maker-checker: the person who entered a result may not also verify it. Verifying as the
     * same person who entered it is blocked with a 409 unless a documented override reason is
     * supplied (audited). Auto-verification bypasses this — it never runs as a human actor.
     *
     * <p>An incomplete result (a parameter still blank) is likewise blocked — with its own
     * {@link ErrorCode#RESULT_INCOMPLETE} — unless the verifier documents why the panel is being
     * reported partial. Checked first: a blank panel is the more fundamental problem, and the
     * client needs to ask one question at a time.
     */
    @Transactional
    public Detail verify(Long id, VerifyRequest request) {
        TestResult result = load(id);
        String actor = CurrentUser.username();
        String incompleteReason = request == null ? null : trimToNull(request.incompleteOverrideReason());
        List<ResultValue> missing = requireCompleteOrOverride(result, incompleteReason, "verify");
        boolean selfVerify = result.getEnteredBy() != null && result.getEnteredBy().equalsIgnoreCase(actor);
        String overrideReason = request == null ? null : trimToNull(request.selfVerifyOverrideReason());
        if (selfVerify && overrideReason == null) {
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT,
                    "You entered this result — verification must be performed by a different person. "
                            + "Provide a documented reason to verify it yourself.");
        }
        result.verify(actor);
        if (!missing.isEmpty()) {
            audit(result, "INCOMPLETE_VERIFY_OVERRIDE", "Verified " + result.getTestCode() + " with "
                    + missing.size() + " parameter(s) not resulted (" + names(missing) + ") — " + incompleteReason);
        }
        if (selfVerify) {
            audit(result, "SELF_VERIFY_OVERRIDE",
                    "Verified own entry for " + result.getTestCode() + " — " + overrideReason);
        } else {
            audit(result, "VERIFY", "Verified results for " + result.getTestCode());
        }
        publishVerifiedEvent(result, actor);
        return detail(result);
    }

    @Transactional
    public Detail approve(Long id, ApproveRequest request) {
        TestResult result = load(id);
        // The pathologist's sign-off is the last gate before a report, so an incomplete panel is
        // re-challenged here even if the verifier already overrode it — their reason was theirs.
        String incompleteReason = request == null ? null : trimToNull(request.incompleteOverrideReason());
        List<ResultValue> missing = requireCompleteOrOverride(result, incompleteReason, "approve");
        if (qcService.isLocked(result.getTestId())
                && (request == null || request.qcOverrideReason() == null || request.qcOverrideReason().isBlank())) {
            throw new ApiException(np.com.lims.common.exception.ErrorCode.RESOURCE_CONFLICT,
                    "Internal QC for " + result.getTestCode() + " is out of control. "
                            + "Resolve the QC failure, or approve with a documented override reason.");
        }
        result.approve(CurrentUser.username());
        if (!missing.isEmpty()) {
            audit(result, "INCOMPLETE_APPROVE_OVERRIDE", "Approved " + result.getTestCode() + " with "
                    + missing.size() + " parameter(s) not resulted (" + names(missing) + ") — " + incompleteReason);
        }
        if (request != null && request.qcOverrideReason() != null && !request.qcOverrideReason().isBlank()) {
            audit(result, "QC_OVERRIDE", "Approved " + result.getTestCode()
                    + " despite out-of-control QC - reason: " + request.qcOverrideReason().trim());
        }
        audit(result, "APPROVE", "Approved results for " + result.getTestCode()
                + (result.isHasCritical() ? " (CRITICAL values present)" : ""));
        if (result.isHasCritical()) {
            notificationService.publish(Notification.Type.CRITICAL_RESULT, Notification.Severity.CRITICAL,
                    "Critical result approved",
                    result.getTestName() + " for " + result.getPatient().getFullName()
                            + " (" + result.getPatient().getMrn() + ") — follow the critical-value protocol",
                    "/results/" + result.getId(), "RESULT_READ", "result:" + result.getId());
        }
        return detail(result);
    }

    @Transactional
    public Detail reject(Long id, String reason) {
        TestResult result = load(id);
        result.sendBackForCorrection(CurrentUser.username(), reason.trim());
        audit(result, "REJECT", "Sent " + result.getTestCode() + " results back for correction – " + reason);
        return detail(result);
    }

    /**
     * An amendment can legitimately touch an already-partial result (e.g. correcting a typo in a
     * test that was verified/approved as partial) without re-litigating the blanks nobody has
     * fixed yet — only requeries the person when the amendment itself newly blanks something that
     * had a value before. Without this, a fully-resulted, approved result could be made silently
     * incomplete through this one screen alone, bypassing every other guard in this class.
     */
    @Transactional
    public Detail amend(Long id, AmendRequest request) {
        TestResult result = load(id);
        if (result.getStatus() != ResultStatus.APPROVED) {
            throw ApiException.invalidTransition("Only approved results can be amended");
        }
        String actor = CurrentUser.username();
        List<String> missingBefore = result.missingValues().stream().map(ResultValue::getParameterName).toList();
        applyValues(result, request.values(), actor, request.reason().trim());
        List<ResultValue> newlyMissing = result.missingValues().stream()
                .filter(v -> !missingBefore.contains(v.getParameterName())).toList();
        String incompleteReason = trimToNull(request.incompleteOverrideReason());
        if (!newlyMissing.isEmpty() && incompleteReason == null) {
            throw new ApiException(ErrorCode.RESULT_INCOMPLETE,
                    "This amendment would leave " + newlyMissing.size() + " parameter(s) with no value that had one "
                            + "before (" + names(newlyMissing) + "). Enter a value, or amend with a documented reason "
                            + "to report this result as partial.");
        }
        if (request.comment() != null) {
            result.setComment(trimToNull(request.comment()));
        }
        result.amend(actor);
        result.recomputeAbnormalFlags();
        result.refreshCriticalAck();
        audit(result, "AMEND", "Amended approved results for " + result.getTestCode() + " – " + request.reason()
                + (result.isHasCritical() ? " (CRITICAL values present)" : ""));
        if (!newlyMissing.isEmpty()) {
            audit(result, "INCOMPLETE_AMEND_OVERRIDE", "Amendment left " + newlyMissing.size()
                    + " previously-resulted parameter(s) with no value on " + result.getTestCode()
                    + " (" + names(newlyMissing) + ") — " + incompleteReason);
        }
        if (result.isHasCritical()) {
            notificationService.publish(Notification.Type.CRITICAL_RESULT, Notification.Severity.CRITICAL,
                    "Critical result amended",
                    result.getTestName() + " for " + result.getPatient().getFullName()
                            + " (" + result.getPatient().getMrn() + ") — follow the critical-value protocol",
                    "/results/" + result.getId(), "RESULT_READ", "result:" + result.getId());
        }
        checkReflexRules(result);
        return detail(result);
    }

    // ----- value application ----------------------------------------

    /**
     * Writes the supplied values onto the result: validates plausibility and allowed values, rounds to
     * the parameter's decimal places, resolves each parameter's reference range and flag, then computes
     * any calculated (formula) parameters. A history entry is recorded whenever a value that already
     * held content changes, or on any change when an amendment reason is supplied.
     */
    private void applyValues(TestResult result, List<ValueInput> inputs, String actor, String amendReason) {
        Patient patient = result.getPatient();
        Integer ageYears = patient.ageYears();
        Integer ageDays = patient.ageInDays();
        Map<Long, ValueInput> byParameter = (inputs == null ? List.<ValueInput>of() : inputs).stream()
                .collect(java.util.stream.Collectors.toMap(ValueInput::parameterId, v -> v, (a, b) -> b));

        // 1. manually entered values
        for (ResultValue value : result.getValues()) {
            TestParameter param = value.getParameter();
            if (param.isCalculated()) {
                continue;
            }
            ValueInput input = byParameter.get(param.getId());
            if (input == null) {
                continue;
            }
            String oldDisplay = value.displayValue();
            BigDecimal numeric = null;
            String text = null;
            if (value.getDataType() == ParameterDataType.NUMERIC) {
                numeric = input.valueNumeric();
                if (numeric != null) {
                    assertPlausible(param, numeric);
                    numeric = round(param, numeric);
                }
            } else {
                text = trimToNull(input.valueText());
                assertAllowed(param, text);
            }
            var interp = rangeResolver.interpret(param, patient.getGender(), ageYears, ageDays,
                    value.getDataType(), numeric, text);
            value.setValue(numeric, text, interp.flag(), interp.referenceText());
            if (input.comment() != null) {
                value.setComment(trimToNull(input.comment()));
            }
            recordIfChanged(result, value, oldDisplay, amendReason, actor);
        }

        // 2. calculated (formula) values
        computeDerived(result, patient, ageYears, ageDays, amendReason, actor);

        // 3. delta checks against the patient's previous approved result
        applyDeltaChecks(result);
    }

    private void applyDeltaChecks(TestResult result) {
        for (ResultValue v : result.getValues()) {
            BigDecimal threshold = v.getParameter().getDeltaCheckPercent();
            if (threshold == null || v.getValueNumeric() == null) {
                v.clearDelta();
                continue;
            }
            List<BigDecimal> prev = resultRepository.previousNumericValues(
                    result.getPatient().getId(), result.getTestId(), v.getParameterName(), result.getId(),
                    org.springframework.data.domain.PageRequest.of(0, 1));
            if (prev.isEmpty() || prev.get(0).signum() == 0) {
                v.clearDelta();
                continue;
            }
            BigDecimal previous = prev.get(0);
            BigDecimal deltaPct = v.getValueNumeric().subtract(previous).abs()
                    .divide(previous.abs(), 6, java.math.RoundingMode.HALF_UP)
                    .multiply(BigDecimal.valueOf(100))
                    .setScale(2, java.math.RoundingMode.HALF_UP);
            v.setDelta(previous, deltaPct, deltaPct.compareTo(threshold) > 0);
        }
    }

    /**
     * Verifies a result automatically when its test allows it, every parameter has been resulted,
     * and every value is normal, in range, with no delta breach. Runs after ENTER; a pathologist
     * still approves.
     *
     * <p>Completeness is a hard requirement here, not an override-able one: there is no human in
     * this path to document why a blank parameter is acceptable. An earlier version only looked at
     * the values that <em>were</em> filled in, so a panel with most of its parameters still blank
     * sailed through to approval and printed as dashes on the report.
     */
    private void maybeAutoVerify(TestResult result) {
        if (result.getStatus() != ResultStatus.ENTERED) {
            return;
        }
        LabTest test = TenantGuard.owned(labTestRepository.findById(result.getTestId()), LabTest::getOrganizationId)
                .orElse(null);
        if (test == null || !test.isAutoVerifyEnabled()) {
            return;
        }
        if (!result.isComplete()) {
            return;
        }
        if (result.isHasAbnormal() || result.isHasCritical() || result.hasDeltaBreach()) {
            return;
        }
        boolean allNumericInterpreted = result.getValues().stream()
                .filter(v -> v.getDataType() == ParameterDataType.NUMERIC && !v.getParameter().isCalculated())
                .allMatch(v -> v.getFlag() != ResultFlag.NONE);
        if (!allNumericInterpreted) {
            return;
        }
        result.verify("auto-verify");
        result.markAutoVerified();
        audit(result, "AUTO_VERIFY", "Auto-verified " + result.getTestCode()
                + " — every parameter resulted, all values normal and in range, no delta breach");
        publishVerifiedEvent(result, "auto-verify");
    }

    private void publishVerifiedEvent(TestResult result, String actor) {
        if (eventPublisher == null) return;
        String accession = result.getSample() != null ? result.getSample().getAccessionNumber() : null;
        String dept = result.getDepartmentName();
        eventPublisher.publishEvent(new TestResultVerifiedEvent(
                result.getId(), result.getTestId(), result.getTestCode(), result.getTestName(),
                accession, dept, actor
        ));
    }

    /**
     * The parameters still without a value (empty when the result is complete). Throws
     * {@link ErrorCode#RESULT_INCOMPLETE} when there are any and no override reason was given, naming
     * them so the person can either go fill them in or decide, knowingly, to report a partial panel.
     */
    private static List<ResultValue> requireCompleteOrOverride(TestResult result, String overrideReason, String action) {
        List<ResultValue> missing = result.missingValues();
        if (missing.isEmpty() || overrideReason != null) {
            return missing;
        }
        throw new ApiException(ErrorCode.RESULT_INCOMPLETE,
                missing.size() + " of " + result.getValues().size() + " parameters have no value (" + names(missing) + "). "
                        + "Enter them, or " + action + " with a documented reason to report this result as partial.");
    }

    private static String names(List<ResultValue> values) {
        return values.stream().map(ResultValue::getParameterName).collect(java.util.stream.Collectors.joining(", "));
    }

    /**
     * Reflex testing (e.g. an abnormal TSH suggesting a reflex Free T4) — suggestion only, never
     * auto-orders or auto-bills the target test; a human must explicitly place that order the same
     * as any other test they add. Publishes one notification per matching rule, deduped per
     * result+rule so re-entering the same result doesn't spam, targeted at whoever can act
     * (LAB_ORDER_WRITE — the same permission needed to add a test to an order).
     */
    private void checkReflexRules(TestResult result) {
        if (!result.isHasAbnormal() && !result.isHasCritical()) {
            return;
        }
        for (ReflexRule rule : reflexRuleRepository.findBySourceTestIdAndActiveTrue(result.getTestId())) {
            boolean matches = rule.getTrigger() == ReflexTrigger.CRITICAL ? result.isHasCritical() : result.isHasAbnormal();
            if (!matches) {
                continue;
            }
            LabTest target = labTestRepository.findById(rule.getTargetTestId()).orElse(null);
            if (target == null) {
                continue;
            }
            notificationService.publish(Notification.Type.REFLEX_SUGGESTED, Notification.Severity.WARNING,
                    "Reflex test suggested: " + target.getName(),
                    result.getTestName() + " for " + result.getPatient().getFullName()
                            + " (" + result.getPatient().getMrn() + ") came back "
                            + (rule.getTrigger() == ReflexTrigger.CRITICAL ? "critical" : "abnormal")
                            + " — consider ordering " + target.getName()
                            + (rule.getNote() != null ? " (" + rule.getNote() + ")" : ""),
                    "/orders/" + result.getOrder().getId(), "LAB_ORDER_WRITE",
                    "reflex:" + result.getId() + ":" + rule.getId());
        }
    }

    /**
     * Backfills any calculated parameters whose stored value is still blank (e.g. when a catalog
     * formula was added or edited after a result was already entered or approved). Never overwrites
     * an already-stored calculated value.
     */
    @Transactional
    public boolean backfillMissingCalculatedValues(TestResult result) {
        if (result == null) return false;
        boolean hasBlankCalculated = result.getValues().stream()
                .anyMatch(v -> v.getParameter() != null
                        && v.getParameter().isCalculated()
                        && v.getValueNumeric() == null
                        && !StringUtils.hasText(v.getValueText()));
        if (!hasBlankCalculated) {
            return false;
        }
        Patient patient = result.getPatient();
        if (patient == null) {
            return false;
        }
        Integer ageYears = patient.ageYears();
        Integer ageDays = patient.ageInDays();

        Map<String, BigDecimal> vars = new java.util.HashMap<>();
        for (ResultValue v : result.getValues()) {
            if (v.getParameter() != null && v.getParameter().getCode() != null && v.getValueNumeric() != null) {
                vars.put(v.getParameter().getCode(), v.getValueNumeric());
            }
        }
        if (ageYears != null) vars.put("age", BigDecimal.valueOf(ageYears));
        if (ageDays != null) vars.put("ageDays", BigDecimal.valueOf(ageDays));
        var gender = patient.getGender();
        vars.put("sexM", BigDecimal.valueOf(gender == np.com.lims.patient.entity.Gender.MALE ? 1 : 0));
        vars.put("sexF", BigDecimal.valueOf(gender == np.com.lims.patient.entity.Gender.FEMALE ? 1 : 0));

        boolean anyUpdated = false;
        for (int pass = 0; pass < 4; pass++) {
            boolean changed = false;
            for (ResultValue v : result.getValues()) {
                TestParameter p = v.getParameter();
                if (p == null || !p.isCalculated()) continue;
                if (v.getValueNumeric() != null || StringUtils.hasText(v.getValueText())) continue;

                BigDecimal computed = np.com.lims.common.formula.FormulaEvaluator
                        .evaluate(p.getCalculationFormula(), vars);
                if (computed != null) {
                    computed = round(p, computed);
                    var interp = rangeResolver.interpret(p, gender, ageYears, ageDays,
                            ParameterDataType.NUMERIC, computed, null);
                    v.setValue(computed, null, interp.flag(), interp.referenceText());
                    if (p.getCode() != null) {
                        vars.put(p.getCode(), computed);
                    }
                    changed = true;
                    anyUpdated = true;
                }
            }
            if (!changed) break;
        }
        if (anyUpdated) {
            resultRepository.save(result);
        }
        return anyUpdated;
    }

    private void computeDerived(TestResult result, Patient patient, Integer ageYears, Integer ageDays,
                                String amendReason, String actor) {
        boolean anyCalculated = result.getValues().stream().anyMatch(v -> v.getParameter().isCalculated());
        if (!anyCalculated) {
            return;
        }
        Map<String, BigDecimal> vars = new java.util.HashMap<>();
        for (ResultValue v : result.getValues()) {
            if (v.getParameter().getCode() != null && v.getValueNumeric() != null) {
                vars.put(v.getParameter().getCode(), v.getValueNumeric());
            }
        }
        if (ageYears != null) vars.put("age", BigDecimal.valueOf(ageYears));
        if (ageDays != null) vars.put("ageDays", BigDecimal.valueOf(ageDays));
        var gender = patient.getGender();
        vars.put("sexM", BigDecimal.valueOf(gender == np.com.lims.patient.entity.Gender.MALE ? 1 : 0));
        vars.put("sexF", BigDecimal.valueOf(gender == np.com.lims.patient.entity.Gender.FEMALE ? 1 : 0));

        Map<Long, String> oldDisplays = new java.util.HashMap<>();
        result.getValues().stream().filter(v -> v.getParameter().isCalculated())
                .forEach(v -> oldDisplays.put(v.getParameter().getId(), v.displayValue()));

        for (int pass = 0; pass < 4; pass++) {
            boolean changed = false;
            for (ResultValue v : result.getValues()) {
                TestParameter p = v.getParameter();
                if (!p.isCalculated()) {
                    continue;
                }
                BigDecimal computed = np.com.lims.common.formula.FormulaEvaluator
                        .evaluate(p.getCalculationFormula(), vars);
                if (computed != null) {
                    computed = round(p, computed);
                }
                var interp = rangeResolver.interpret(p, gender, ageYears, ageDays,
                        ParameterDataType.NUMERIC, computed, null);
                v.setValue(computed, null, interp.flag(), interp.referenceText());
                if (p.getCode() != null) {
                    BigDecimal prev = vars.put(p.getCode(), computed);
                    if (!java.util.Objects.equals(prev, computed)) {
                        changed = true;
                    }
                }
            }
            if (!changed) {
                break;
            }
        }

        for (ResultValue v : result.getValues()) {
            if (v.getParameter().isCalculated()) {
                recordIfChanged(result, v, oldDisplays.get(v.getParameter().getId()), amendReason, actor);
            }
        }
    }

    private void recordIfChanged(TestResult result, ResultValue value, String oldDisplay,
                                 String amendReason, String actor) {
        String newDisplay = value.displayValue();
        boolean changed = !java.util.Objects.equals(oldDisplay, newDisplay);
        if (changed && (oldDisplay != null || amendReason != null)) {
            result.recordChange(value.getParameterName(), oldDisplay, newDisplay, amendReason, actor);
        }
    }

    private static BigDecimal round(TestParameter param, BigDecimal value) {
        if (value == null || param.getDecimalPlaces() == null) {
            return value;
        }
        return value.setScale(param.getDecimalPlaces(), java.math.RoundingMode.HALF_UP);
    }

    private static void assertPlausible(TestParameter param, BigDecimal value) {
        boolean tooLow = param.getAbsurdLow() != null && value.compareTo(param.getAbsurdLow()) < 0;
        boolean tooHigh = param.getAbsurdHigh() != null && value.compareTo(param.getAbsurdHigh()) > 0;
        if (tooLow || tooHigh) {
            throw new ApiException(np.com.lims.common.exception.ErrorCode.VALIDATION_FAILED,
                    param.getName() + ": " + value.stripTrailingZeros().toPlainString()
                            + " is outside the plausible range for this parameter. Re-check the entry.");
        }
    }

    private static void assertAllowed(TestParameter param, String text) {
        if (text == null) {
            return;
        }
        List<String> allowed = param.allowedValueList();
        if (!allowed.isEmpty() && allowed.stream().noneMatch(a -> a.equalsIgnoreCase(text))) {
            throw new ApiException(np.com.lims.common.exception.ErrorCode.VALIDATION_FAILED,
                    param.getName() + ": \"" + text + "\" is not an allowed value (" + String.join(", ", allowed) + ").");
        }
    }

    private void audit(TestResult result, String action, String summary) {
        auditService.record(MODULE, action, "TestResult", result.getId(), summary, null, Detail.from(result));
    }

    /**
     * Refuses a record outside a branch-restricted user's own branch, read or write.
     *
     * <p>Placed on the loader rather than on each read, so a restricted user cannot reach another
     * branch's record by id at all — the branch filters on the listings never covered that, and
     * every mutation below goes through here too.
     */
    private TestResult load(Long id) {
        TestResult loaded = resultRepository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Result", id));
        np.com.lims.common.web.BranchScope.assertVisible(loaded.getOrder() == null || loaded.getOrder().getBranch() == null ? null : loaded.getOrder().getBranch().getId(), "Result", id);
        return loaded;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
