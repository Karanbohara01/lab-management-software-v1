package np.com.lims.insurance;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.insurance.entity.InsuranceClaim;
import np.com.lims.insurance.repository.InsuranceClaimRepository;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * Nepal Health Insurance Board (HIB / OpenIMIS), Social Security Fund (SSF), and Private Insurance
 * claims lifecycle: Draft → Batch Submit → Approved / Partially Approved / Rejected → Settled.
 */
@Service
public class InsuranceClaimService {

    private static final Set<String> VALID_SCHEMES = Set.of("HIB", "SSF", "PRIVATE_INSURANCE");
    private static final Set<String> VALID_STATUSES = Set.of("DRAFT", "SUBMITTED", "APPROVED", "PARTIALLY_APPROVED", "REJECTED", "SETTLED");

    public record ClaimRow(
            Long id,
            String claimNumber,
            String schemeType,
            String policyNumber,
            String claimCode,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            LocalDate serviceDate,
            String department,
            String diagnosisCode,
            String diagnosisName,
            Long invoiceId,
            String invoiceNumber,
            BigDecimal totalBilled,
            BigDecimal copayPercent,
            BigDecimal patientCopayAmount,
            BigDecimal claimedAmount,
            BigDecimal approvedAmount,
            BigDecimal settledAmount,
            String status,
            String batchNumber,
            Instant submittedAt,
            Instant settledAt,
            String settlementReference,
            String rejectionReason,
            String notes
    ) {
        public static ClaimRow from(InsuranceClaim c) {
            return new ClaimRow(
                    c.getId(), c.getClaimNumber(), c.getSchemeType(), c.getPolicyNumber(), c.getClaimCode(),
                    c.getPatientId(), c.getPatientName(), c.getPatientMrn(), c.getPatientPhone(),
                    c.getServiceDate(), c.getDepartment(), c.getDiagnosisCode(), c.getDiagnosisName(),
                    c.getInvoiceId(), c.getInvoiceNumber(), c.getTotalBilled(), c.getCopayPercent(),
                    c.getPatientCopayAmount(), c.getClaimedAmount(), c.getApprovedAmount(), c.getSettledAmount(),
                    c.getStatus(), c.getBatchNumber(), c.getSubmittedAt(), c.getSettledAt(),
                    c.getSettlementReference(), c.getRejectionReason(), c.getNotes()
            );
        }
    }

    public record ClaimSummary(
            int totalClaims,
            int draftCount,
            int submittedCount,
            int approvedCount,
            int settledCount,
            int rejectedCount,
            BigDecimal totalBilled,
            BigDecimal totalPatientCopay,
            BigDecimal totalClaimed,
            BigDecimal totalApproved,
            BigDecimal totalSettled,
            BigDecimal pendingReceivable,
            int hibCount,
            int ssfCount,
            int privateCount
    ) {
    }

    public record CreateClaimRequest(
            String schemeType,
            String policyNumber,
            String claimCode,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            LocalDate serviceDate,
            String department,
            String diagnosisCode,
            String diagnosisName,
            Long invoiceId,
            String invoiceNumber,
            BigDecimal totalBilled,
            BigDecimal copayPercent,
            String notes
    ) {
    }

    public record UpdateStatusRequest(
            String status,
            BigDecimal approvedAmount,
            BigDecimal settledAmount,
            String batchNumber,
            String settlementReference,
            String rejectionReason,
            String notes
    ) {
    }

    public record BatchSubmitRequest(
            String batchNumber,
            List<Long> claimIds
    ) {
    }

    private final InsuranceClaimRepository repository;
    private final PatientRepository patientRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public InsuranceClaimService(InsuranceClaimRepository repository,
                                 PatientRepository patientRepository,
                                 SequenceService sequenceService,
                                 AuditService auditService) {
        this.repository = repository;
        this.patientRepository = patientRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public ClaimSummary summary(LocalDate from, LocalDate to) {
        List<InsuranceClaim> all = repository.search(null, null, from, to, null);
        int draft = 0, submitted = 0, approved = 0, settled = 0, rejected = 0;
        int hib = 0, ssf = 0, priv = 0;
        BigDecimal billed = BigDecimal.ZERO, copay = BigDecimal.ZERO, claimed = BigDecimal.ZERO,
                approvedAmt = BigDecimal.ZERO, settledAmt = BigDecimal.ZERO;

        for (InsuranceClaim c : all) {
            billed = billed.add(nvl(c.getTotalBilled()));
            copay = copay.add(nvl(c.getPatientCopayAmount()));
            claimed = claimed.add(nvl(c.getClaimedAmount()));
            approvedAmt = approvedAmt.add(nvl(c.getApprovedAmount()));
            settledAmt = settledAmt.add(nvl(c.getSettledAmount()));

            switch (c.getStatus()) {
                case "DRAFT" -> draft++;
                case "SUBMITTED" -> submitted++;
                case "APPROVED", "PARTIALLY_APPROVED" -> approved++;
                case "SETTLED" -> settled++;
                case "REJECTED" -> rejected++;
                default -> {}
            }
            switch (c.getSchemeType()) {
                case "HIB" -> hib++;
                case "SSF" -> ssf++;
                default -> priv++;
            }
        }
        BigDecimal pendingReceivable = claimed.subtract(settledAmt).max(BigDecimal.ZERO);
        return new ClaimSummary(
                all.size(), draft, submitted, approved, settled, rejected,
                billed, copay, claimed, approvedAmt, settledAmt, pendingReceivable,
                hib, ssf, priv
        );
    }

    @Transactional(readOnly = true)
    public List<ClaimRow> list(String schemeType, String status, LocalDate from, LocalDate to, String query) {
        return repository.search(
                StringUtils.hasText(schemeType) ? schemeType.trim().toUpperCase() : null,
                StringUtils.hasText(status) ? status.trim().toUpperCase() : null,
                from, to,
                StringUtils.hasText(query) ? query.trim() : null
        ).stream().map(ClaimRow::from).toList();
    }

    @Transactional
    public ClaimRow create(CreateClaimRequest req) {
        String scheme = StringUtils.hasText(req.schemeType()) ? req.schemeType().trim().toUpperCase() : "HIB";
        if (!VALID_SCHEMES.contains(scheme)) {
            throw ApiException.badRequest("Invalid insurance scheme: " + scheme);
        }
        if (!StringUtils.hasText(req.policyNumber())) {
            throw ApiException.badRequest("Policy / Insurance ID number is required.");
        }
        BigDecimal total = nvl(req.totalBilled()).setScale(2, RoundingMode.HALF_UP);
        if (total.signum() <= 0) {
            throw ApiException.badRequest("Total billed amount must be greater than zero.");
        }

        Patient patient = req.patientId() != null ? patientRepository.findById(req.patientId()).orElse(null) : null;
        String pName = patient != null ? patient.getFullName() : (req.patientName() != null ? req.patientName().trim() : "");
        if (!StringUtils.hasText(pName)) {
            throw ApiException.badRequest("Patient is required.");
        }

        BigDecimal defaultCopay = "SSF".equals(scheme) ? new BigDecimal("20.00") : new BigDecimal("10.00");
        BigDecimal copayPct = req.copayPercent() != null
                ? req.copayPercent().max(BigDecimal.ZERO).min(new BigDecimal("100")).setScale(2, RoundingMode.HALF_UP)
                : defaultCopay;
        BigDecimal copayAmt = total.multiply(copayPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        BigDecimal claimedAmt = total.subtract(copayAmt).max(BigDecimal.ZERO);

        LocalDate svcDate = req.serviceDate() != null ? req.serviceDate() : LocalDate.now();
        InsuranceClaim c = new InsuranceClaim();
        c.setClaimNumber("CLM-" + svcDate.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("INSURANCE_CLAIM")));
        c.setSchemeType(scheme);
        c.setPolicyNumber(req.policyNumber().trim());
        c.setClaimCode(StringUtils.hasText(req.claimCode()) ? req.claimCode().trim() : null);
        c.setPatientId(patient != null ? patient.getId() : req.patientId());
        c.setPatientName(pName);
        c.setPatientMrn(patient != null ? patient.getMrn() : req.patientMrn());
        c.setPatientPhone(patient != null ? patient.getPhone() : req.patientPhone());
        c.setServiceDate(svcDate);
        c.setDepartment(StringUtils.hasText(req.department()) ? req.department().trim().toUpperCase() : "OPD");
        c.setDiagnosisCode(StringUtils.hasText(req.diagnosisCode()) ? req.diagnosisCode().trim().toUpperCase() : null);
        c.setDiagnosisName(StringUtils.hasText(req.diagnosisName()) ? req.diagnosisName().trim() : null);
        c.setInvoiceId(req.invoiceId());
        c.setInvoiceNumber(StringUtils.hasText(req.invoiceNumber()) ? req.invoiceNumber().trim() : null);
        c.setTotalBilled(total);
        c.setCopayPercent(copayPct);
        c.setPatientCopayAmount(copayAmt);
        c.setClaimedAmount(claimedAmt);
        c.setStatus("DRAFT");
        c.setNotes(StringUtils.hasText(req.notes()) ? req.notes().trim() : null);

        InsuranceClaim saved = repository.save(c);
        auditService.record("INSURANCE", "CLAIM_CREATE", "InsuranceClaim", saved.getId(),
                "Created " + scheme + " claim " + saved.getClaimNumber() + " for " + pName + " (Claimed NPR " + claimedAmt + ")",
                null, null);
        return ClaimRow.from(saved);
    }

    @Transactional
    public ClaimRow updateStatus(Long id, UpdateStatusRequest req) {
        InsuranceClaim c = TenantGuard.owned(repository.findById(id), InsuranceClaim::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("InsuranceClaim", id));
        String nextStatus = StringUtils.hasText(req.status()) ? req.status().trim().toUpperCase() : c.getStatus();
        if (!VALID_STATUSES.contains(nextStatus)) {
            throw ApiException.badRequest("Unsupported claim status: " + nextStatus);
        }
        c.setStatus(nextStatus);
        if (StringUtils.hasText(req.batchNumber())) c.setBatchNumber(req.batchNumber().trim());
        if ("SUBMITTED".equals(nextStatus) && c.getSubmittedAt() == null) {
            c.setSubmittedAt(Instant.now());
        }
        if ("APPROVED".equals(nextStatus)) {
            c.setApprovedAmount(req.approvedAmount() != null ? req.approvedAmount() : c.getClaimedAmount());
        } else if ("PARTIALLY_APPROVED".equals(nextStatus) && req.approvedAmount() != null) {
            c.setApprovedAmount(req.approvedAmount());
        } else if ("SETTLED".equals(nextStatus)) {
            BigDecimal settle = req.settledAmount() != null
                    ? req.settledAmount()
                    : (c.getApprovedAmount().signum() > 0 ? c.getApprovedAmount() : c.getClaimedAmount());
            if (c.getApprovedAmount().signum() == 0) c.setApprovedAmount(settle);
            c.setSettledAmount(settle);
            c.setSettledAt(Instant.now());
            if (StringUtils.hasText(req.settlementReference())) {
                c.setSettlementReference(req.settlementReference().trim());
            }
        } else if ("REJECTED".equals(nextStatus)) {
            c.setApprovedAmount(BigDecimal.ZERO);
            c.setRejectionReason(StringUtils.hasText(req.rejectionReason()) ? req.rejectionReason().trim() : null);
        }
        if (req.notes() != null) c.setNotes(req.notes().trim());

        InsuranceClaim saved = repository.save(c);
        auditService.record("INSURANCE", "CLAIM_STATUS", "InsuranceClaim", saved.getId(),
                "Updated claim " + saved.getClaimNumber() + " to " + nextStatus, null, null);
        return ClaimRow.from(saved);
    }

    @Transactional
    public List<ClaimRow> batchSubmit(BatchSubmitRequest req) {
        if (req.claimIds() == null || req.claimIds().isEmpty()) {
            throw ApiException.badRequest("Select at least one claim to batch submit.");
        }
        String batch = StringUtils.hasText(req.batchNumber())
                ? req.batchNumber().trim()
                : ("BATCH-" + LocalDate.now().toString().replace("-", ""));
        Instant now = Instant.now();
        List<InsuranceClaim> claims = repository.findAllById(req.claimIds());
        for (InsuranceClaim c : claims) {
            if ("DRAFT".equals(c.getStatus())) {
                c.setStatus("SUBMITTED");
                c.setBatchNumber(batch);
                c.setSubmittedAt(now);
            }
        }
        List<InsuranceClaim> saved = repository.saveAll(claims);
        auditService.record("INSURANCE", "CLAIM_BATCH_SUBMIT", "InsuranceClaim", null,
                "Batch-submitted " + saved.size() + " insurance claims under " + batch, null, null);
        return saved.stream().map(ClaimRow::from).toList();
    }

    private static BigDecimal nvl(BigDecimal v) {
        return v != null ? v : BigDecimal.ZERO;
    }
}
