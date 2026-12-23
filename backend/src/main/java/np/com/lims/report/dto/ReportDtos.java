package np.com.lims.report.dto;

import np.com.lims.patient.PatientPrivacy;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportParameter;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.report.entity.ReportTest;
import np.com.lims.result.entity.ResultFlag;
import np.com.lims.settings.entity.LaboratoryProfile;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class ReportDtos {

    private ReportDtos() {
    }

    public record GenerateRequest(
            @NotNull Long orderId,
            boolean preliminary,
            /** Optional subset of approved TestResult IDs to include. Null/empty = all approved results on the order. */
            List<Long> resultIds,
            /** When true, always issues a new standalone report number instead of replacing an existing report. */
            Boolean createNew,
            /** When set, regenerates that specific existing report in place. */
            Long reportId,
            /** Whether to include a footer note listing tests on this order that are still pending (default true when partial). */
            Boolean includePendingNote
    ) {
        public GenerateRequest(Long orderId, boolean preliminary) {
            this(orderId, preliminary, null, null, null, null);
        }
    }

    public record SignReleaseRequest(
            @jakarta.validation.constraints.Size(max = 120) String signerCredentials,
            List<Long> selectedSignatoryIds
    ) {
    }

    public record VerificationResult(
            boolean found,
            String reportNumber,
            int reportVersion,
            String reportType,
            String status,
            String patientMrn,
            String patientNameMasked,
            String patientGender,
            Integer patientAgeYears,
            String orderNumber,
            List<String> testNames,
            String labName,
            String labAddress,
            String labPhone,
            String labEmail,
            String panNumber,
            String accreditationNumber,
            java.time.Instant generatedAt,
            java.time.Instant releasedAt,
            String signedBy,
            String signerCredentials,
            java.time.Instant signedAt,
            String contentHash
    ) {
        public static VerificationResult notFound() {
            return new VerificationResult(false, null, 0, null, null, null, null, null, null, null, List.of(), null, null, null, null, null, null, null, null, null, null, null, null);
        }
    }

    public record DeliverRequest(
            @NotBlank @Size(max = 32) String method,
            @Size(max = 200) String recipient
    ) {
    }

    public record LabHeader(
            String name, String addressLine, String city, String phone, String email,
            String panNumber, String accreditationNumber, String reportFooter, String logoDataUri,
            boolean printLetterhead
    ) {
        static LabHeader from(LaboratoryProfile p) {
            if (p == null) {
                return new LabHeader(null, null, null, null, null, null, null, null, null, false);
            }
            return new LabHeader(p.getName(), p.getAddressLine(), p.getCity(), p.getPhone(), p.getEmail(),
                    p.getPanNumber(), p.getAccreditationNumber(), p.getReportFooter(), p.getLogoDataUri(),
                    p.isPrintReportLetterhead());
        }

        public LabHeader withPrintLetterhead(boolean override) {
            return new LabHeader(name, addressLine, city, phone, email,
                    panNumber, accreditationNumber, reportFooter, logoDataUri, override);
        }
    }

    /** One named signature line printed in the report footer, in the lab's configured order. */
    public record SignatoryLine(
            Long id,
            String title,
            String signatoryName,
            String qualification,
            String councilRegNo,
            String signatureDataUri
    ) {
        static SignatoryLine from(np.com.lims.settings.entity.ReportSignatory s, boolean includeSignature) {
            return new SignatoryLine(
                    s.getId(),
                    s.getTitle(),
                    s.getSignatoryName(),
                    s.getQualification(),
                    s.getCouncilRegNo(),
                    includeSignature ? s.getSignatureDataUri() : null
            );
        }
    }

    public record ParameterLine(
            String name, String unit, String value, ResultFlag flag, String referenceText, String comment,
            String groupHeading
    ) {
        static ParameterLine from(ReportParameter p) {
            return new ParameterLine(p.getName(), p.getUnit(), p.getValueDisplay(), p.getFlag(),
                    p.getReferenceText(), p.getComment(), p.getGroupHeading());
        }
    }

    public record TestBlock(
            Long sourceResultId,
            String testCode, String testName, String departmentName, String method,
            String reportLayout, String cutoffLegendJson, String clinicalInterpretation,
            String cultureJson,
            String stripImageDataUri, String lotNumber, LocalDate incubationDate,
            String specimen,
            String accessionNumber, Instant collectedAt, Instant receivedAt, String comment, String verifiedBy,
            String approvedBy, Instant approvedAt, List<ParameterLine> parameters
    ) {
        public TestBlock(String testCode, String testName, String departmentName, String method,
                         String reportLayout, String cutoffLegendJson, String clinicalInterpretation,
                         String stripImageDataUri, String lotNumber, LocalDate incubationDate,
                         String specimen,
                         String accessionNumber, Instant collectedAt, Instant receivedAt, String comment,
                         String verifiedBy, String approvedBy, Instant approvedAt, List<ParameterLine> parameters) {
            this(null, testCode, testName, departmentName, method, reportLayout, cutoffLegendJson,
                    clinicalInterpretation, null, stripImageDataUri, lotNumber, incubationDate, specimen,
                    accessionNumber, collectedAt, receivedAt, comment, verifiedBy, approvedBy, approvedAt, parameters);
        }

        static TestBlock from(ReportTest t) {
            return new TestBlock(t.getSourceResultId(), t.getTestCode(), t.getTestName(), t.getDepartmentName(), t.getMethod(),
                    t.getReportLayout(), t.getCutoffLegendJson(), t.getClinicalInterpretation(),
                    t.getCultureJson(),
                    t.getStripImageDataUri(), t.getLotNumber(), t.getIncubationDate(),
                    t.getSpecimen(), t.getAccessionNumber(), t.getCollectedAt(), t.getReceivedAt(), t.getComment(),
                    t.getVerifiedBy(), t.getApprovedBy(), t.getApprovedAt(),
                    t.getParameters().stream().map(ParameterLine::from).toList());
        }
    }

    public record ListItem(
            Long id, String reportNumber, Long orderId, String orderNumber,
            Long patientId, String patientName, String patientMrn, String patientPhone,
            ReportStatus status, String reportType, int reportVersion, int testCount,
            List<String> testNames, boolean hasCritical,
            String verificationToken, Instant generatedAt
    ) {
        public static ListItem from(Report r) {
            return new ListItem(r.getId(), r.getReportNumber(), r.getOrder().getId(), r.getOrder().getOrderNumber(),
                    r.getPatient().getId(), PatientPrivacy.displayName(r.getPatient()), r.getPatient().getMrn(),
                    r.getPatient().getPhone(),
                    r.getStatus(), r.getReportType().name(), r.getReportVersion(), r.getTests().size(),
                    r.getTests().stream().map(ReportTest::getTestName).toList(),
                    r.hasCritical(), r.getVerificationToken(), r.getGeneratedAt());
        }
    }

    public record StatusSummary(java.util.Map<String, Long> counts) {
    }

    /**
     * One critical-value callback, printed on the report as the record that the value was
     * communicated.
     *
     * <p>The report already warned that the verbal-notification protocol applies; without this it
     * never said whether anyone followed it, so the document that becomes the legal record was
     * silent on the one action the warning demanded.
     */
    public record CriticalNotice(
            String testName,
            String notifiedName,
            String notifiedRole,
            String contactMethod,
            boolean readBackConfirmed,
            Instant notifiedAt,
            String loggedBy,
            boolean waived,
            String waivedReason
    ) {
        public static CriticalNotice from(np.com.lims.result.entity.CriticalValueCallback c) {
            return new CriticalNotice(
                    c.getResult() == null ? null : c.getResult().getTestName(),
                    c.getNotifiedName(),
                    c.getNotifiedRole(),
                    c.getContactMethod() == null ? null : c.getContactMethod().name(),
                    c.isReadBackConfirmed(),
                    c.getNotifiedAt(),
                    c.getCreatedBy(),
                    c.isWaived(),
                    c.getWaivedReason());
        }
    }

    public record Detail(
            Long id, String reportNumber, Long orderId, String orderNumber,
            Long patientId, String patientName, String patientMrn, String patientGender, Integer patientAgeYears,
            String patientPhone,
            String referringDoctorName,
            ReportStatus status, String reportType, String pendingTestsNote, int reportVersion, boolean hasCritical,
            String verificationToken, String contentHash, String signedBy, String signerCredentials, Instant signedAt,
            Instant generatedAt, String generatedBy,
            Instant releasedAt, String releasedBy,
            Instant deliveredAt, String deliveredBy, String deliveryMethod, String deliveryRecipient,
            LabHeader laboratory,
            List<SignatoryLine> signatories,
            /** Evidence the critical value was communicated; empty when there was nothing critical. */
            List<CriticalNotice> criticalNotices,
            List<TestBlock> tests
    ) {
        public Detail withPrintLetterhead(boolean override) {
            LabHeader nextLab = laboratory != null
                    ? laboratory.withPrintLetterhead(override)
                    : new LabHeader(null, null, null, null, null, null, null, null, null, override);
            return new Detail(
                    id, reportNumber, orderId, orderNumber,
                    patientId, patientName, patientMrn, patientGender, patientAgeYears, patientPhone,
                    referringDoctorName,
                    status, reportType, pendingTestsNote, reportVersion, hasCritical,
                    verificationToken, contentHash, signedBy, signerCredentials, signedAt,
                    generatedAt, generatedBy, releasedAt, releasedBy,
                    deliveredAt, deliveredBy, deliveryMethod, deliveryRecipient,
                    nextLab, signatories, criticalNotices, tests);
        }

        public Detail(
                Long id, String reportNumber, Long orderId, String orderNumber,
                Long patientId, String patientName, String patientMrn, String patientGender, Integer patientAgeYears,
                String patientPhone,
                String referringDoctorName,
                ReportStatus status, String reportType, int reportVersion, boolean hasCritical,
                String verificationToken, String contentHash, String signedBy, String signerCredentials, Instant signedAt,
                Instant generatedAt, String generatedBy,
                Instant releasedAt, String releasedBy,
                Instant deliveredAt, String deliveredBy, String deliveryMethod, String deliveryRecipient,
                LabHeader laboratory,
                List<SignatoryLine> signatories,
                List<CriticalNotice> criticalNotices,
                List<TestBlock> tests) {
            this(id, reportNumber, orderId, orderNumber, patientId, patientName, patientMrn, patientGender,
                    patientAgeYears, patientPhone, referringDoctorName, status, reportType, null, reportVersion,
                    hasCritical, verificationToken, contentHash, signedBy, signerCredentials, signedAt, generatedAt,
                    generatedBy, releasedAt, releasedBy, deliveredAt, deliveredBy, deliveryMethod, deliveryRecipient,
                    laboratory, signatories, criticalNotices, tests);
        }

        public static Detail from(Report r, LaboratoryProfile lab, List<np.com.lims.settings.entity.ReportSignatory> signatories) {
            return from(r, lab, signatories, List.of());
        }

        public static Detail from(Report r, LaboratoryProfile lab,
                                  List<np.com.lims.settings.entity.ReportSignatory> signatories,
                                  List<np.com.lims.result.entity.CriticalValueCallback> callbacks) {
            java.util.Set<Long> selectedIds = parseSelectedSignatoryIds(r.getSelectedSignatoryIds());
            return new Detail(
                    r.getId(), r.getReportNumber(), r.getOrder().getId(), r.getOrder().getOrderNumber(),
                    r.getPatient().getId(), PatientPrivacy.displayName(r.getPatient()), r.getPatient().getMrn(),
                    r.getPatient().getGender().name(), r.getPatient().ageYears(),
                    r.getPatient().getPhone(),
                    r.getReferringDoctorName(),
                    r.getStatus(), r.getReportType().name(), r.getPendingTestsNote(), r.getReportVersion(), r.hasCritical(),
                    r.getVerificationToken(), r.getContentHash(), r.getSignedBy(), r.getSignerCredentials(), r.getSignedAt(),
                    r.getGeneratedAt(), r.getGeneratedBy(),
                    r.getReleasedAt(), r.getReleasedBy(),
                    r.getDeliveredAt(), r.getDeliveredBy(), r.getDeliveryMethod(), r.getDeliveryRecipient(),
                    LabHeader.from(lab),
                    signatories.stream()
                            .map(s -> SignatoryLine.from(s, includeSignatureImage(selectedIds, s.getId())))
                            .toList(),
                    callbacks.stream().map(CriticalNotice::from).toList(),
                    r.getTests().stream().map(TestBlock::from).toList());
        }

        static java.util.Set<Long> parseSelectedSignatoryIds(String raw) {
            if (raw == null) {
                return null;
            }
            java.util.Set<Long> ids = new java.util.HashSet<>();
            for (String part : raw.split(",")) {
                String trimmed = part.trim();
                if (!trimmed.isEmpty()) {
                    try {
                        ids.add(Long.parseLong(trimmed));
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
            return ids;
        }

        /**
         * Whether this signatory's signature IMAGE should print — their name, title and council
         * number are unaffected and always print regardless of this.
         *
         * <p>{@code selectedIds} is null for every report released before this column existed, and
         * for any report where nobody has ever curated a selection since: that must keep showing
         * everyone's image exactly as every report always did before this feature, so null means
         * "include everyone." An empty, non-null set is different — a user explicitly released
         * with every box unchecked — and that deliberate choice means nobody's image shows.
         */
        static boolean includeSignatureImage(java.util.Set<Long> selectedIds, Long signatoryId) {
            return selectedIds == null || selectedIds.contains(signatoryId);
        }
    }
}
