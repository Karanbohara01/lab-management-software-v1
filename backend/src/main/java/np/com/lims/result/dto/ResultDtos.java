package np.com.lims.result.dto;

import np.com.lims.patient.PatientPrivacy;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import np.com.lims.catalog.entity.ParameterDataType;
import np.com.lims.result.ReferenceRangeResolver;
import np.com.lims.result.entity.ContactMethod;
import np.com.lims.result.entity.CriticalValueCallback;
import np.com.lims.result.entity.CultureGrowth;
import np.com.lims.result.entity.CultureIsolate;
import np.com.lims.result.entity.CultureSusceptibility;
import np.com.lims.result.entity.OrganismSignificance;
import np.com.lims.result.entity.ResultFlag;
import np.com.lims.result.entity.ResultStatus;
import np.com.lims.result.entity.ResultValue;
import np.com.lims.result.entity.ResultValueHistory;
import np.com.lims.result.entity.Susceptibility;
import np.com.lims.result.entity.SusceptibilityMethod;
import np.com.lims.result.entity.TestResult;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

public final class ResultDtos {

    private ResultDtos() {
    }

    public record ValueInput(
            @NotNull Long parameterId,
            BigDecimal valueNumeric,
            @Size(max = 20000) String valueText,
            @Size(max = 300) String comment
    ) {
    }

    public record SaveValuesRequest(
            @Valid List<ValueInput> values,
            @Size(max = 2000) String comment,
            @Size(max = 4_000_000) String stripImageDataUri,
            @Size(max = 64) String lotNumber,
            LocalDate incubationDate
    ) {
        public SaveValuesRequest(List<ValueInput> values, String comment) {
            this(values, comment, null, null, null);
        }
    }

    public record RejectRequest(@NotBlank @Size(max = 500) String reason) {
    }

    /**
     * Each override reason answers a different 409 from the same endpoint: {@code selfVerifyOverrideReason}
     * for verifying one's own entry (RESOURCE_CONFLICT), {@code incompleteOverrideReason} for a result
     * whose parameters aren't all filled in (RESULT_INCOMPLETE). Both are audited separately.
     */
    public record VerifyRequest(@Size(max = 300) String selfVerifyOverrideReason,
                                @Size(max = 300) String incompleteOverrideReason) {
    }

    public record ApproveRequest(@Size(max = 300) String qcOverrideReason,
                                 @Size(max = 300) String incompleteOverrideReason) {
    }

    public record CriticalCallbackRequest(
            @NotBlank @Size(max = 120) String notifiedName,
            @Size(max = 60) String notifiedRole,
            @NotNull ContactMethod contactMethod,
            boolean readBackConfirmed,
            @Size(max = 500) String remarks
    ) {
    }

    public record CallbackDto(
            Long id, String notifiedName, String notifiedRole, ContactMethod contactMethod,
            boolean readBackConfirmed, String remarks, boolean waived, String waivedReason,
            java.time.Instant notifiedAt, String loggedBy
    ) {
        public static CallbackDto from(CriticalValueCallback c) {
            return new CallbackDto(c.getId(), c.getNotifiedName(), c.getNotifiedRole(), c.getContactMethod(),
                    c.isReadBackConfirmed(), c.getRemarks(), c.isWaived(), c.getWaivedReason(),
                    c.getNotifiedAt(), c.getCreatedBy());
        }
    }

    public record AmendRequest(
            @Valid @NotNull List<ValueInput> values,
            @NotBlank @Size(max = 500) String reason,
            @Size(max = 2000) String comment,
            /** Required only if this amendment would leave a previously-resulted parameter blank. */
            @Size(max = 300) String incompleteOverrideReason
    ) {
    }

    // ----- microbiology culture & sensitivity --------------------------

    public record SusceptibilityInput(
            Long antibioticId,
            @Size(max = 120) String antibioticName,
            @NotNull Susceptibility interpretation,
            @Size(max = 24) String mic,
            @Size(max = 24) String zone,
            SusceptibilityMethod method
    ) {
    }

    public record IsolateInput(
            @NotBlank @Size(max = 160) String organismName,
            @Size(max = 60) String colonyCount,
            OrganismSignificance significance,
            @Size(max = 500) String note,
            @Valid List<SusceptibilityInput> susceptibilities
    ) {
    }

    public record CultureRequest(
            @NotNull CultureGrowth growth,
            @Size(max = 1000) String resultText,
            @Size(max = 2000) String comment,
            @Valid List<IsolateInput> isolates
    ) {
        public CultureRequest(CultureGrowth growth, String comment, List<IsolateInput> isolates) {
            this(growth, null, comment, isolates);
        }
    }

    public record SusceptibilityDto(
            Long antibioticId,
            String antibioticName,
            Susceptibility interpretation,
            String label,
            String mic,
            String zone,
            SusceptibilityMethod method
    ) {
        static SusceptibilityDto from(CultureSusceptibility s) {
            return new SusceptibilityDto(
                    s.getAntibiotic() == null ? null : s.getAntibiotic().getId(),
                    s.getAntibioticName(), s.getInterpretation(), s.getInterpretation().label(),
                    s.getMicValue(), s.getZoneMm(), s.getMethod());
        }
    }

    public record IsolateDto(
            Long id,
            int sequenceNo,
            String organismName,
            String colonyCount,
            OrganismSignificance significance,
            String note,
            List<SusceptibilityDto> susceptibilities
    ) {
        static IsolateDto from(CultureIsolate i) {
            return new IsolateDto(i.getId(), i.getSequenceNo(), i.getOrganismName(), i.getColonyCount(),
                    i.getSignificance(), i.getNote(),
                    i.getSusceptibilities().stream().map(SusceptibilityDto::from).toList());
        }
    }

    public record CultureDto(
            CultureGrowth growth,
            String growthDescription,
            String resultText,
            List<IsolateDto> isolates
    ) {
        static CultureDto from(TestResult r) {
            if (r.getCultureGrowth() == null) {
                return null;
            }
            return new CultureDto(r.getCultureGrowth(), r.getCultureGrowth().description(),
                    r.getCultureResultText(),
                    r.getCultureIsolates().stream().map(IsolateDto::from).toList());
        }
    }

    public record ValueDto(
            Long id,
            Long parameterId,
            String parameterCode,
            String parameterName,
            String unit,
            ParameterDataType dataType,
            int displayOrder,
            BigDecimal valueNumeric,
            String valueText,
            ResultFlag flag,
            String referenceText,
            boolean calculated,
            Integer decimalPlaces,
            String calculationFormula,
            java.util.List<String> allowedValues,
            String method,
            String groupHeading,
            BigDecimal lowValue,
            BigDecimal highValue,
            BigDecimal criticalLow,
            BigDecimal criticalHigh,
            BigDecimal previousValue,
            BigDecimal deltaPercent,
            boolean deltaBreach,
            BigDecimal deltaCheckPercent,
            String comment
    ) {
        static ValueDto from(ResultValue v) {
            return from(v, null);
        }

        /** {@code rangeHint} provides resolved clinical reference boundaries and range text for the patient. */
        static ValueDto from(ResultValue v, ReferenceRangeResolver.Interpretation rangeHint) {
            var p = v.getParameter();
            String reference = v.getReferenceText() != null ? v.getReferenceText()
                    : (rangeHint != null ? rangeHint.referenceText() : null);
            BigDecimal low = rangeHint != null ? rangeHint.lowValue() : null;
            BigDecimal high = rangeHint != null ? rangeHint.highValue() : null;
            BigDecimal critLow = rangeHint != null ? rangeHint.criticalLow() : null;
            BigDecimal critHigh = rangeHint != null ? rangeHint.criticalHigh() : null;

            return new ValueDto(v.getId(), p.getId(), p.getCode(), v.getParameterName(), v.getParameterUnit(),
                    v.getDataType(), v.getDisplayOrder(), v.getValueNumeric(), v.getValueText(),
                    v.getFlag(), reference,
                    p.isCalculated(), p.getDecimalPlaces(), p.getCalculationFormula(), p.allowedValueList(),
                    p.getMethod(), p.getGroupHeading(),
                    low, high, critLow, critHigh,
                    v.getPreviousValue(), v.getDeltaPercent(), v.isDeltaBreach(), p.getDeltaCheckPercent(),
                    v.getComment());
        }
    }

    public record HistoryDto(
            Long id,
            String parameterName,
            String oldValue,
            String newValue,
            String reason,
            String changedBy,
            Instant changedAt
    ) {
        static HistoryDto from(ResultValueHistory h) {
            return new HistoryDto(h.getId(), h.getParameterName(), h.getOldValue(), h.getNewValue(),
                    h.getReason(), h.getChangedBy(), h.getChangedAt());
        }
    }

    public record ListItem(
            Long id,
            Long orderId,
            String orderNumber,
            Long sampleId,
            String accessionNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String testCode,
            String testName,
            String departmentName,
            String resultMode,
            ResultStatus status,
            String priority,
            Instant dueAt,
            boolean overdue,
            boolean autoVerified,
            boolean criticalAckRequired,
            boolean hasAbnormal,
            boolean hasCritical,
            boolean complete,
            Instant createdAt
    ) {
        public static ListItem from(TestResult r) {
            return new ListItem(r.getId(), r.getOrder().getId(), r.getOrder().getOrderNumber(),
                    r.getSample().getId(), r.getSample().getAccessionNumber(),
                    r.getPatient().getId(), PatientPrivacy.displayName(r.getPatient()), r.getPatient().getMrn(),
                    r.getTestCode(), r.getTestName(), r.getDepartmentName(), r.getResultMode().name(), r.getStatus(),
                    r.getPriority().name(), r.getDueAt(), r.isOverdue(), r.isAutoVerified(),
                    r.isCriticalAckRequired(), r.isHasAbnormal(), r.isHasCritical(), r.isComplete(), r.getCreatedAt());
        }
    }

    public record Detail(
            Long id,
            Long orderId,
            String orderNumber,
            Long sampleId,
            String accessionNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientGender,
            Integer patientAgeYears,
            Long testId,
            String testCode,
            String testName,
            String departmentName,
            String resultMode,
            ResultStatus status,
            String priority,
            Instant dueAt,
            boolean overdue,
            boolean autoVerified,
            String sampleCondition,
            np.com.lims.order.dto.OrderDtos.PrescriptionSummary prescription,
            boolean criticalAckRequired,
            List<CallbackDto> criticalCallbacks,
            String comment,
            String clinicalInterpretation,
            String stripImageDataUri,
            String lotNumber,
            LocalDate incubationDate,
            boolean hasAbnormal,
            boolean hasCritical,
            /** False while any non-calculated parameter is still blank — see {@code TestResult#isComplete}. */
            boolean complete,
            /** Names of the blank parameters, in display order; empty when complete. */
            List<String> missingParameters,
            String rejectionReason,
            Instant enteredAt, String enteredBy,
            Instant verifiedAt, String verifiedBy,
            Instant approvedAt, String approvedBy,
            Instant amendedAt, String amendedBy,
            List<ValueDto> values,
            CultureDto culture,
            List<HistoryDto> history
    ) {
        public static Detail from(TestResult r) {
            return from(r, List.of());
        }

        public static Detail from(TestResult r, List<CallbackDto> callbacks) {
            return from(r, callbacks, Map.of());
        }

        public static Detail from(TestResult r, List<CallbackDto> callbacks, Map<Long, ReferenceRangeResolver.Interpretation> referenceHints) {
            return from(r, callbacks, referenceHints, null);
        }

        public static Detail from(TestResult r, List<CallbackDto> callbacks,
                                  Map<Long, ReferenceRangeResolver.Interpretation> referenceHints,
                                  String clinicalInterpretation) {
            return new Detail(
                    r.getId(), r.getOrder().getId(), r.getOrder().getOrderNumber(),
                    r.getSample().getId(), r.getSample().getAccessionNumber(),
                    r.getPatient().getId(), PatientPrivacy.displayName(r.getPatient()), r.getPatient().getMrn(),
                    r.getPatient().getGender().name(), r.getPatient().ageYears(),
                    r.getTestId(), r.getTestCode(), r.getTestName(), r.getDepartmentName(),
                    r.getResultMode().name(),
                    r.getStatus(), r.getPriority().name(), r.getDueAt(), r.isOverdue(), r.isAutoVerified(),
                    sampleCondSummary(r),
                    np.com.lims.order.dto.OrderDtos.PrescriptionSummary.from(r.getOrder().getPrescriptionDocument()),
                    r.isCriticalAckRequired(), callbacks,
                    r.getComment(), clinicalInterpretation, r.getStripImageDataUri(), r.getLotNumber(), r.getIncubationDate(),
                    r.isHasAbnormal(), r.isHasCritical(),
                    r.isComplete(), r.missingValues().stream().map(ResultValue::getParameterName).toList(),
                    r.getRejectionReason(),
                    r.getEnteredAt(), r.getEnteredBy(), r.getVerifiedAt(), r.getVerifiedBy(),
                    r.getApprovedAt(), r.getApprovedBy(), r.getAmendedAt(), r.getAmendedBy(),
                    r.getValues().stream()
                            .map(v -> ValueDto.from(v, referenceHints.get(v.getParameter().getId())))
                            .toList(),
                    CultureDto.from(r),
                    r.getHistory().stream().map(HistoryDto::from).toList());
        }
    }

    private static String sampleCondSummary(TestResult r) {
        String sum = r.getSample() == null || r.getSample().getCondition() == null
                ? "" : r.getSample().getCondition().summary();
        return sum.isBlank() ? null : sum;
    }

    public record Summary(Map<String, Long> counts) {
    }
}
