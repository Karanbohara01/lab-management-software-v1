package np.com.lims.commission;

import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.Refund;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.commission.dto.CommissionDtos.AdjustmentRequest;
import np.com.lims.commission.dto.CommissionDtos.BulkCatalogRatesRequest;
import np.com.lims.commission.dto.CommissionDtos.CatalogRateUpdateItem;
import np.com.lims.commission.dto.CommissionDtos.CatalogTestCommissionRow;
import np.com.lims.commission.dto.CommissionDtos.CommissionRuleRequest;
import np.com.lims.commission.dto.CommissionDtos.CommissionRuleRow;
import np.com.lims.commission.dto.CommissionDtos.DoctorPortalView;
import np.com.lims.commission.dto.CommissionDtos.DoctorSummary;
import np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRequest;
import np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRow;
import np.com.lims.commission.dto.CommissionDtos.EntryRow;
import np.com.lims.commission.dto.CommissionDtos.PayoutRequest;
import np.com.lims.commission.dto.CommissionDtos.PayoutRow;
import np.com.lims.commission.entity.CommissionCalcType;
import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionEntryType;
import np.com.lims.commission.entity.CommissionPayout;
import np.com.lims.commission.entity.CommissionRule;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.doctor.entity.ReferrerType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.Year;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

@Service
public class CommissionService {

    private static final String MODULE = "COMMISSION";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal DEFAULT_TDS_RATE = new BigDecimal("15.00");

    private final CommissionEntryRepository entryRepository;
    private final CommissionPayoutRepository payoutRepository;
    private final CommissionRuleRepository ruleRepository;
    private final DoctorRepository doctorRepository;
    private final DepartmentRepository departmentRepository;
    private final LabTestRepository labTestRepository;
    private final InvoiceRepository invoiceRepository;
    private final AccountRepository accountRepository;
    private final AuditService auditService;
    private final AccountingBridgeService accountingBridgeService;
    private final SequenceService sequenceService;

    @Autowired
    public CommissionService(CommissionEntryRepository entryRepository,
                             CommissionPayoutRepository payoutRepository,
                             CommissionRuleRepository ruleRepository,
                             DoctorRepository doctorRepository,
                             DepartmentRepository departmentRepository,
                             LabTestRepository labTestRepository,
                             InvoiceRepository invoiceRepository,
                             @Autowired(required = false) AccountRepository accountRepository,
                             AuditService auditService,
                             @Autowired(required = false) AccountingBridgeService accountingBridgeService,
                             @Autowired(required = false) SequenceService sequenceService) {
        this.entryRepository = entryRepository;
        this.payoutRepository = payoutRepository;
        this.ruleRepository = ruleRepository;
        this.doctorRepository = doctorRepository;
        this.departmentRepository = departmentRepository;
        this.labTestRepository = labTestRepository;
        this.invoiceRepository = invoiceRepository;
        this.accountRepository = accountRepository;
        this.auditService = auditService;
        this.accountingBridgeService = accountingBridgeService;
        this.sequenceService = sequenceService;
    }

    /**
     * Called from {@code InvoiceService.issue()} right after an invoice is minted.
     * Computes line-item commission using the Tiered Rules Engine:
     *   1. Doctor + LabTest
     *   2. Doctor + Department
     *   3. Org-wide + LabTest
     *   4. Org-wide + Department
     *   5. Doctor fallback default commissionRate
     * Protects lab margins by excluding outsourced/referral tests when {@code doctor.isExcludeReferralTests()}
     * unless overridden by an explicit rule.
     */
    @Transactional
    public void earnOnInvoiceIssued(Invoice invoice) {
        LabOrder order = invoice.getOrder();
        if (order == null) {
            return;
        }
        Doctor doctor = order.getReferringDoctor();
        if (doctor == null) {
            return;
        }
        if (invoice.getTaxableAmount() == null || invoice.getTaxableAmount().signum() <= 0) {
            return;
        }
        if (entryRepository.existsByInvoiceIdAndEntryType(invoice.getId(), CommissionEntryType.EARNED)) {
            return;
        }

        List<CommissionRule> activeRules = ruleRepository != null ? ruleRepository.findByActiveTrue() : List.of();
        CalculationResult calc = calculateForOrder(doctor, invoice, order, activeRules);
        if (calc.commissionAmount().signum() <= 0) {
            return;
        }

        String patientName = invoice.getPatient() != null ? invoice.getPatient().getFullName() : null;
        CommissionEntry entry = CommissionEntry.earnCalculated(
                doctor.getId(),
                invoice.getId(),
                invoice.getInvoiceNumber(),
                order.getId(),
                order.getOrderNumber(),
                patientName,
                calc.eligibleBase(),
                calc.effectiveRate(),
                calc.commissionAmount(),
                calc.description());

        CommissionEntry savedEntry = entryRepository.save(entry);
        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onCommissionEarned(savedEntry, doctor.getFullName());
            if (jeId != null) {
                savedEntry.linkJournalEntry(jeId);
            }
        }
        auditService.record(MODULE, "EARN", "CommissionEntry", savedEntry.getId(),
                "Earned " + savedEntry.getCommissionAmount() + " commission for " + doctor.getFullName()
                        + " on invoice " + invoice.getInvoiceNumber() + " (" + savedEntry.getRate() + "%)",
                null, null);
    }

    /**
     * Automatically reverses all remaining earned commission on an invoice when it is cancelled.
     * Safe against double-clawback if the invoice was already partially or fully refunded beforehand.
     */
    @Transactional
    public void reverseOnInvoiceCancelled(Invoice invoice, String reason) {
        if (invoice == null || invoice.getId() == null) {
            return;
        }
        List<CommissionEntry> existing = entryRepository.findByInvoiceIdOrderByEarnedAtAsc(invoice.getId());
        if (existing.isEmpty()) {
            return;
        }
        BigDecimal remaining = existing.stream()
                .map(CommissionEntry::getCommissionAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (remaining.signum() <= 0) {
            return;
        }

        CommissionEntry original = existing.stream()
                .filter(e -> e.getEntryType() == CommissionEntryType.EARNED)
                .findFirst()
                .orElse(existing.get(0));

        BigDecimal remainingBase = existing.stream()
                .map(CommissionEntry::getBaseAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .max(BigDecimal.ZERO);

        String desc = "Auto-clawback on cancelled invoice " + invoice.getInvoiceNumber()
                + (reason != null && !reason.isBlank() ? ": " + reason : "");
        CommissionEntry reversal = CommissionEntry.reversal(
                CommissionEntryType.CLAWBACK,
                original.getDoctorId(),
                invoice.getId(),
                invoice.getInvoiceNumber(),
                original.getOrderId(),
                original.getOrderNumber(),
                original.getPatientName(),
                remainingBase,
                original.getRate(),
                remaining,
                "CANCEL:" + invoice.getInvoiceNumber(),
                desc);

        CommissionEntry saved = entryRepository.save(reversal);
        Doctor doctor = TenantGuard.owned(doctorRepository.findById(original.getDoctorId()), Doctor::getOrganizationId).orElse(null);
        String doctorName = doctor != null ? doctor.getFullName() : "Doctor #" + original.getDoctorId();
        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onCommissionEarned(saved, doctorName);
            if (jeId != null) {
                saved.linkJournalEntry(jeId);
            }
        }
        auditService.record(MODULE, "CLAWBACK", "CommissionEntry", saved.getId(),
                "Clawed back " + remaining + " commission from " + doctorName
                        + " due to cancelled invoice " + invoice.getInvoiceNumber(),
                null, null);
    }

    /**
     * Automatically posts a proportional negative REFUND_ADJUSTMENT when a refund is approved,
     * capped to the remaining net commission on the invoice so multiple partial refunds never over-reverse.
     */
    @Transactional
    public void reverseOnRefundApproved(Refund refund) {
        if (refund == null || refund.getInvoice() == null || refund.getInvoice().getId() == null
                || refund.getAmount() == null || refund.getAmount().signum() <= 0) {
            return;
        }
        Invoice invoice = refund.getInvoice();
        if (invoice.getTotalAmount() == null || invoice.getTotalAmount().signum() <= 0) {
            return;
        }
        List<CommissionEntry> existing = entryRepository.findByInvoiceIdOrderByEarnedAtAsc(invoice.getId());
        if (existing.isEmpty()) {
            return;
        }
        BigDecimal remaining = existing.stream()
                .map(CommissionEntry::getCommissionAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        if (remaining.signum() <= 0) {
            return;
        }

        CommissionEntry original = existing.stream()
                .filter(e -> e.getEntryType() == CommissionEntryType.EARNED)
                .findFirst()
                .orElse(existing.get(0));

        // Proportional clawback = originalEarned * (refundAmount / invoiceTotalAmount), capped to remaining
        BigDecimal rawClawback = original.getCommissionAmount()
                .multiply(refund.getAmount())
                .divide(invoice.getTotalAmount(), 2, RoundingMode.HALF_UP);
        BigDecimal clawback = rawClawback.min(remaining);
        if (clawback.signum() <= 0) {
            return;
        }

        BigDecimal proportionalBase = original.getBaseAmount()
                .multiply(refund.getAmount())
                .divide(invoice.getTotalAmount(), 2, RoundingMode.HALF_UP);

        String refCode = refund.getId() != null ? "REF-" + refund.getId() : "REFUND";
        String desc = "Proportional refund clawback on " + invoice.getInvoiceNumber()
                + " (Refund NPR " + refund.getAmount() + "/" + invoice.getTotalAmount() + ")"
                + (refund.getReason() != null && !refund.getReason().isBlank() ? " — " + refund.getReason() : "");

        CommissionEntry reversal = CommissionEntry.reversal(
                CommissionEntryType.REFUND_ADJUSTMENT,
                original.getDoctorId(),
                invoice.getId(),
                invoice.getInvoiceNumber(),
                original.getOrderId(),
                original.getOrderNumber(),
                original.getPatientName(),
                proportionalBase,
                original.getRate(),
                clawback,
                refCode,
                desc);

        CommissionEntry saved = entryRepository.save(reversal);
        Doctor doctor = TenantGuard.owned(doctorRepository.findById(original.getDoctorId()), Doctor::getOrganizationId).orElse(null);
        String doctorName = doctor != null ? doctor.getFullName() : "Doctor #" + original.getDoctorId();
        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onCommissionEarned(saved, doctorName);
            if (jeId != null) {
                saved.linkJournalEntry(jeId);
            }
        }
        auditService.record(MODULE, "REFUND_CLAWBACK", "CommissionEntry", saved.getId(),
                "Reversed " + clawback + " commission from " + doctorName
                        + " on approved refund for invoice " + invoice.getInvoiceNumber(),
                null, null);
    }

    /** Net commission currently accrued on an invoice (null if this invoice never had commission entries). */
    @Transactional(readOnly = true)
    public BigDecimal commissionForInvoice(Long invoiceId) {
        List<CommissionEntry> entries = entryRepository.findByInvoiceIdOrderByEarnedAtAsc(invoiceId);
        if (entries.isEmpty()) {
            return null;
        }
        return entries.stream()
                .map(CommissionEntry::getCommissionAmount)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    @Transactional(readOnly = true)
    public List<EntryRow> entriesForDoctor(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        Long scoped = enforceDoctorScope(doctorId);
        Doctor doctor = findDoctor(scoped);
        List<CommissionEntry> entries = (fromDate == null && toDate == null)
                ? entryRepository.findByDoctorIdOrderByEarnedAtDesc(scoped)
                : entryRepository.findByDoctorIdAndDateRange(scoped, startOfDay(fromDate), endExclusive(toDate));
        Map<Long, Invoice> invoiceMap = loadInvoicesForEntries(entries);
        return entries.stream()
                .map(e -> EntryRow.from(e, doctor.getFullName(), invoiceStatusLabel(invoiceMap.get(e.getInvoiceId()))))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<EntryRow> entriesForDoctor(Long doctorId) {
        return entriesForDoctor(doctorId, null, null);
    }

    @Transactional(readOnly = true)
    public List<PayoutRow> payoutsForDoctor(Long doctorId, LocalDate fromDate, LocalDate toDate) {
        Long scoped = enforceDoctorScope(doctorId);
        Doctor doctor = findDoctor(scoped);
        List<CommissionPayout> payouts = (fromDate == null && toDate == null)
                ? payoutRepository.findByDoctorIdOrderByPaidAtDesc(scoped)
                : payoutRepository.findByDoctorIdAndDateRange(scoped, startOfDay(fromDate), endExclusive(toDate));
        return payouts.stream().map(p -> PayoutRow.from(p, doctor)).toList();
    }

    @Transactional(readOnly = true)
    public List<PayoutRow> payoutsForDoctor(Long doctorId) {
        return payoutsForDoctor(doctorId, null, null);
    }

    /** Full Payout & Nepal IRD e-TDS Register across all doctors (or scoped to self for DOCTOR role). */
    @Transactional(readOnly = true)
    public List<PayoutRow> listAllPayouts(LocalDate fromDate, LocalDate toDate) {
        Long selfDoctorId = CurrentUser.doctorId();
        if (selfDoctorId != null) {
            return payoutsForDoctor(selfDoctorId, fromDate, toDate);
        }
        List<CommissionPayout> payouts = payoutRepository.findAllInDateRange(startOfDay(fromDate), endExclusive(toDate));
        Set<Long> docIds = payouts.stream().map(CommissionPayout::getDoctorId).collect(Collectors.toSet());
        Map<Long, Doctor> doctors = doctorRepository.findAllById(docIds).stream()
                .collect(Collectors.toMap(Doctor::getId, d -> d));
        return payouts.stream().map(p -> PayoutRow.from(p, doctors.get(p.getDoctorId()))).toList();
    }

    /** Doctor Self-Service Portal view for authenticated DOCTOR users. */
    @Transactional(readOnly = true)
    public DoctorPortalView myPortal(LocalDate fromDate, LocalDate toDate) {
        Long doctorId = CurrentUser.doctorId();
        if (doctorId == null) {
            throw ApiException.conflict("Your user account is not linked to a referring doctor profile");
        }
        List<DoctorSummary> summaries = summary(fromDate, toDate);
        DoctorSummary mySummary = summaries.stream()
                .filter(s -> s.doctorId().equals(doctorId))
                .findFirst()
                .orElseGet(() -> emptySummary(findDoctor(doctorId)));
        return new DoctorPortalView(
                mySummary,
                entriesForDoctor(doctorId, fromDate, toDate),
                payoutsForDoctor(doctorId, fromDate, toDate));
    }

    @Transactional(readOnly = true)
    public List<DoctorSummary> summary() {
        return summary(null, null);
    }

    /**
     * Enterprise commission summary per doctor, optionally filtered by period (fromDate..toDate).
     * Always computes {@code outstanding} from the true all-time ledger so settlements can never overpay.
     */
    @Transactional(readOnly = true)
    public List<DoctorSummary> summary(LocalDate fromDate, LocalDate toDate) {
        Long selfDoctorId = CurrentUser.doctorId();

        // All-time running totals for authoritative payable balance
        Map<Long, BigDecimal> allTimeEarned = new HashMap<>();
        entryRepository.sumEarnedByDoctorGrouped().forEach(t -> allTimeEarned.put(t.getDoctorId(), t.getTotal()));
        Map<Long, BigDecimal> allTimePaid = new HashMap<>();
        payoutRepository.sumPaidByDoctorGrouped().forEach(t -> allTimePaid.put(t.getDoctorId(), t.getTotal()));

        // Period-scoped entries and payouts
        List<CommissionEntry> entries = (selfDoctorId != null)
                ? entryRepository.findByDoctorIdAndDateRange(selfDoctorId, startOfDay(fromDate), endExclusive(toDate))
                : entryRepository.findAllInDateRange(startOfDay(fromDate), endExclusive(toDate));
        List<CommissionPayout> payouts = (selfDoctorId != null)
                ? payoutRepository.findByDoctorIdAndDateRange(selfDoctorId, startOfDay(fromDate), endExclusive(toDate))
                : payoutRepository.findAllInDateRange(startOfDay(fromDate), endExclusive(toDate));

        Set<Long> doctorIds = new HashSet<>();
        if (selfDoctorId != null) {
            doctorIds.add(selfDoctorId);
        } else {
            entries.forEach(e -> doctorIds.add(e.getDoctorId()));
            payouts.forEach(p -> doctorIds.add(p.getDoctorId()));
            if (fromDate == null && toDate == null) {
                doctorIds.addAll(allTimeEarned.keySet());
                doctorIds.addAll(allTimePaid.keySet());
            }
        }
        if (doctorIds.isEmpty()) {
            return List.of();
        }

        Map<Long, Doctor> doctors = doctorRepository.findAllById(doctorIds).stream()
                .collect(Collectors.toMap(Doctor::getId, d -> d));
        Map<Long, Invoice> invoiceMap = loadInvoicesForEntries(entries);

        Map<Long, List<CommissionEntry>> entriesByDoctor = entries.stream()
                .collect(Collectors.groupingBy(CommissionEntry::getDoctorId));
        Map<Long, List<CommissionPayout>> payoutsByDoctor = payouts.stream()
                .collect(Collectors.groupingBy(CommissionPayout::getDoctorId));

        return doctorIds.stream()
                .map(docId -> {
                    Doctor d = doctors.get(docId);
                    List<CommissionEntry> docEntries = entriesByDoctor.getOrDefault(docId, List.of());
                    List<CommissionPayout> docPayouts = payoutsByDoctor.getOrDefault(docId, List.of());

                    BigDecimal grossEarned = BigDecimal.ZERO;
                    BigDecimal totalClawbacks = BigDecimal.ZERO;
                    long referralCount = 0;

                    Map<Long, BigDecimal> netByInvoice = new HashMap<>();
                    BigDecimal manualNet = BigDecimal.ZERO;

                    for (CommissionEntry e : docEntries) {
                        BigDecimal amt = e.getCommissionAmount() != null ? e.getCommissionAmount() : BigDecimal.ZERO;
                        if (amt.signum() >= 0) {
                            grossEarned = grossEarned.add(amt);
                        } else {
                            totalClawbacks = totalClawbacks.add(amt.abs());
                        }
                        if (e.getEntryType() == CommissionEntryType.EARNED) {
                            referralCount++;
                        }
                        if (e.getInvoiceId() != null) {
                            netByInvoice.merge(e.getInvoiceId(), amt, BigDecimal::add);
                        } else {
                            manualNet = manualNet.add(amt);
                        }
                    }

                    BigDecimal netEarned = grossEarned.subtract(totalClawbacks);
                    BigDecimal collected = manualNet.max(BigDecimal.ZERO);
                    for (Map.Entry<Long, BigDecimal> invEntry : netByInvoice.entrySet()) {
                        BigDecimal invNetComm = invEntry.getValue();
                        if (invNetComm.signum() <= 0) continue;
                        Invoice inv = invoiceMap.get(invEntry.getKey());
                        if (inv == null) {
                            collected = collected.add(invNetComm);
                        } else if (inv.getStatus() == InvoiceStatus.CANCELLED) {
                            // Cancelled invoice is never collected
                        } else if (inv.getTotalAmount() != null && inv.getTotalAmount().signum() > 0) {
                            BigDecimal netPaid = inv.netPaid().max(BigDecimal.ZERO).min(inv.getTotalAmount());
                            BigDecimal collectedShare = invNetComm.multiply(netPaid)
                                    .divide(inv.getTotalAmount(), 2, RoundingMode.HALF_UP);
                            collected = collected.add(collectedShare);
                        }
                    }
                    collected = collected.min(netEarned.max(BigDecimal.ZERO));
                    BigDecimal uncollected = netEarned.subtract(collected).max(BigDecimal.ZERO);

                    BigDecimal totalPaid = docPayouts.stream()
                            .map(CommissionPayout::getAmount)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    BigDecimal totalTds = docPayouts.stream()
                            .map(p -> p.getTdsAmount() != null ? p.getTdsAmount() : BigDecimal.ZERO)
                            .reduce(BigDecimal.ZERO, BigDecimal::add);
                    BigDecimal totalNetPaid = docPayouts.stream()
                            .map(p -> p.getNetPaidAmount() != null && p.getNetPaidAmount().signum() > 0
                                    ? p.getNetPaidAmount()
                                    : p.getAmount().subtract(p.getTdsAmount() != null ? p.getTdsAmount() : BigDecimal.ZERO))
                            .reduce(BigDecimal.ZERO, BigDecimal::add);

                    BigDecimal trueOutstanding = allTimeEarned.getOrDefault(docId, BigDecimal.ZERO)
                            .subtract(allTimePaid.getOrDefault(docId, BigDecimal.ZERO));

                    return new DoctorSummary(
                            docId,
                            d != null ? d.getReferrerType() : ReferrerType.DOCTOR,
                            d != null ? d.getFullName() : "Unknown",
                            d != null ? d.getSpecialization() : null,
                            d != null ? d.getNmcNumber() : null,
                            d != null ? d.getPanNumber() : null,
                            d != null ? d.getBankName() : null,
                            d != null ? d.getBankAccountNumber() : null,
                            d != null ? d.getCommissionRate() : null,
                            d != null ? d.getTdsRate() : DEFAULT_TDS_RATE,
                            d == null || d.isExcludeReferralTests(),
                            referralCount,
                            grossEarned,
                            totalClawbacks,
                            netEarned,
                            totalPaid,
                            totalTds,
                            totalNetPaid,
                            trueOutstanding,
                            collected,
                            uncollected
                    );
                })
                .sorted(Comparator.comparing(DoctorSummary::outstanding).reversed()
                        .thenComparing(DoctorSummary::doctorName))
                .toList();
    }

    /**
     * Records a commission settlement payout with Nepal IRD Section 88 TDS withholding,
     * sequential voucher number, payment GL account, and 3-line balanced GL journal.
     */
    @Transactional
    public PayoutRow recordPayout(PayoutRequest request) {
        if (request.method() == PaymentMethod.CREDIT) {
            throw ApiException.conflict("Commission payouts cannot be recorded as CREDIT; select Cash, Bank Transfer, Cheque, Digital Wallet, or Card");
        }
        // Pessimistic lock on the doctor row serializes concurrent payout requests for the same
        // doctor, so the outstanding-balance check below can never race two payouts past each
        // other and overpay — the second request blocks here until the first transaction commits.
        Doctor doctor = TenantGuard.owned(doctorRepository.findWithLockById(request.doctorId()), Doctor::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Doctor", request.doctorId()));
        BigDecimal outstanding = entryRepository.sumEarnedByDoctor(doctor.getId())
                .subtract(payoutRepository.sumPaidByDoctor(doctor.getId()));
        if (request.amount().compareTo(outstanding) > 0) {
            throw ApiException.conflict("Payout of " + request.amount() + " exceeds " + doctor.getFullName()
                    + "'s outstanding commission balance of " + outstanding);
        }

        BigDecimal effectiveTdsRate = request.tdsRate() != null
                ? request.tdsRate()
                : (doctor.getTdsRate() != null ? doctor.getTdsRate() : DEFAULT_TDS_RATE);

        String paymentAccountName = null;
        if (request.paymentAccountId() != null && accountRepository != null) {
            Account acct = TenantGuard.owned(accountRepository.findById(request.paymentAccountId()), Account::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Account", request.paymentAccountId()));
            paymentAccountName = acct.getCode() + " - " + acct.getName();
        }

        String voucherNo = nextVoucherNumber();
        CommissionPayout payout = CommissionPayout.recordWithTds(
                doctor.getId(),
                voucherNo,
                request.amount(),
                effectiveTdsRate,
                request.method(),
                request.paymentAccountId(),
                paymentAccountName,
                trimToNull(request.reference()),
                trimToNull(request.note()),
                CurrentUser.username());

        CommissionPayout saved = payoutRepository.save(payout);
        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onCommissionPaid(saved, doctor.getFullName());
            if (jeId != null) {
                saved.linkJournalEntry(jeId);
            }
        }
        auditService.record(MODULE, "PAYOUT", "CommissionPayout", saved.getId(),
                "Paid gross " + saved.getAmount() + " (TDS " + saved.getTdsAmount() + " @ " + saved.getTdsRate()
                        + "%, Net " + saved.getNetPaidAmount() + ") to " + doctor.getFullName()
                        + " [" + voucherNo + "] via " + request.method(),
                null, null);
        return PayoutRow.from(saved, doctor);
    }

    /**
     * Records a manual bonus or clawback/deduction ledger entry with matching Accounting GL posting.
     */
    @Transactional
    public EntryRow createManualAdjustment(AdjustmentRequest request) {
        if (request.entryType() != CommissionEntryType.MANUAL_BONUS
                && request.entryType() != CommissionEntryType.MANUAL_DEDUCTION
                && request.entryType() != CommissionEntryType.OPENING_BALANCE) {
            throw ApiException.conflict(
                    "Manual adjustment type must be MANUAL_BONUS, MANUAL_DEDUCTION or OPENING_BALANCE");
        }
        Doctor doctor = findDoctor(request.doctorId());
        if (request.entryType() == CommissionEntryType.OPENING_BALANCE) {
            // One per doctor, by definition: a balance brought forward is a single statement of
            // what was owed on the day the lab started, not something you top up later.
            boolean alreadyCarried = entryRepository.findByDoctorIdOrderByEarnedAtDesc(doctor.getId()).stream()
                    .anyMatch(e -> e.getEntryType() == CommissionEntryType.OPENING_BALANCE);
            if (alreadyCarried) {
                throw ApiException.conflict(
                        "An opening balance has already been recorded for " + doctor.getFullName()
                                + ". Use a bonus or deduction to correct it, so the trail stays visible.");
            }
        }
        java.time.Instant effectiveAt = request.effectiveDate() == null ? null
                : request.effectiveDate().atStartOfDay(java.time.ZoneOffset.UTC).toInstant();
        CommissionEntry entry = CommissionEntry.manualAdjustment(
                doctor.getId(),
                request.entryType(),
                request.amount(),
                trimToNull(request.reference()),
                request.description().trim(),
                effectiveAt);
        CommissionEntry saved = entryRepository.save(entry);
        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onCommissionEarned(saved, doctor.getFullName());
            if (jeId != null) {
                saved.linkJournalEntry(jeId);
            }
        }
        auditService.record(MODULE, request.entryType().name(), "CommissionEntry", saved.getId(),
                request.entryType() + " of " + saved.getCommissionAmount() + " for " + doctor.getFullName()
                        + ": " + saved.getDescription(),
                null, null);
        return EntryRow.from(saved, doctor.getFullName(), null);
    }

    // ---- Tiered Commission Rules CRUD ----------------------------------------

    @Transactional(readOnly = true)
    public List<CommissionRuleRow> listRules() {
        List<CommissionRule> rules = ruleRepository.findAllByOrderByActiveDescDoctorIdAscDepartmentIdAscLabTestIdAsc();
        Set<Long> docIds = rules.stream().map(CommissionRule::getDoctorId).filter(Objects::nonNull).collect(Collectors.toSet());
        Set<Long> deptIds = rules.stream().map(CommissionRule::getDepartmentId).filter(Objects::nonNull).collect(Collectors.toSet());
        Set<Long> testIds = rules.stream().map(CommissionRule::getLabTestId).filter(Objects::nonNull).collect(Collectors.toSet());

        Map<Long, Doctor> doctors = docIds.isEmpty() ? Map.of()
                : doctorRepository.findAllById(docIds).stream().collect(Collectors.toMap(Doctor::getId, d -> d));
        Map<Long, Department> depts = deptIds.isEmpty() ? Map.of()
                : departmentRepository.findAllById(deptIds).stream().collect(Collectors.toMap(Department::getId, d -> d));
        Map<Long, LabTest> tests = testIds.isEmpty() ? Map.of()
                : labTestRepository.findAllById(testIds).stream().collect(Collectors.toMap(LabTest::getId, t -> t));

        return rules.stream().map(r -> toRuleRow(r, doctors, depts, tests)).toList();
    }

    @Transactional
    public CommissionRuleRow createRule(CommissionRuleRequest req) {
        validateRuleRequest(req);
        if (req.doctorId() != null && req.labTestId() != null) {
            Optional<CommissionRule> existing = ruleRepository.findFirstByDoctorIdAndLabTestId(req.doctorId(), req.labTestId());
            if (existing.isPresent()) {
                CommissionRule rule = existing.get();
                rule.update(req.doctorId(), null, req.labTestId(), req.calcType(), req.rateValue(),
                        req.appliesToReferralTests(), req.active() != null ? req.active() : true, trimToNull(req.notes()));
                auditService.record(MODULE, "RULE_UPDATE", "CommissionRule", rule.getId(),
                        "Updated doctor test commission rule (" + rule.getCalcType() + " " + rule.getRateValue() + ")",
                        null, null);
                return resolveRuleRow(rule);
            }
        }
        CommissionRule rule = CommissionRule.create(
                req.doctorId(),
                req.labTestId() != null ? null : req.departmentId(),
                req.labTestId(),
                req.calcType(),
                req.rateValue(),
                req.appliesToReferralTests(),
                trimToNull(req.notes()));
        if (req.active() != null) {
            rule.setActive(req.active());
        }
        CommissionRule saved = ruleRepository.save(rule);
        auditService.record(MODULE, "RULE_CREATE", "CommissionRule", saved.getId(),
                "Created tiered commission rule (" + saved.getCalcType() + " " + saved.getRateValue() + ")",
                null, null);
        return resolveRuleRow(saved);
    }

    @Transactional
    public CommissionRuleRow updateRule(Long id, CommissionRuleRequest req) {
        validateRuleRequest(req);
        CommissionRule rule = TenantGuard.owned(ruleRepository.findById(id), CommissionRule::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("CommissionRule", id));
        rule.update(
                req.doctorId(),
                req.labTestId() != null ? null : req.departmentId(),
                req.labTestId(),
                req.calcType(),
                req.rateValue(),
                req.appliesToReferralTests(),
                req.active() != null ? req.active() : rule.isActive(),
                trimToNull(req.notes()));
        auditService.record(MODULE, "RULE_UPDATE", "CommissionRule", id,
                "Updated tiered commission rule #" + id, null, null);
        return resolveRuleRow(rule);
    }

    @Transactional
    public void deleteRule(Long id) {
        CommissionRule rule = TenantGuard.owned(ruleRepository.findById(id), CommissionRule::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("CommissionRule", id));
        ruleRepository.delete(rule);
        auditService.record(MODULE, "RULE_DELETE", "CommissionRule", id,
                "Deleted tiered commission rule #" + id, null, null);
    }

    // ---- Test Catalog Built-in Commission Rate Sheet -------------------------

    @Transactional(readOnly = true)
    public List<CatalogTestCommissionRow> listCatalogRates() {
        return labTestRepository.findAllByOrderByNameAsc().stream()
                .filter(LabTest::isActive)
                .sorted(Comparator.comparing((LabTest t) -> t.getDepartment().getName())
                        .thenComparing(LabTest::getName))
                .map(CatalogTestCommissionRow::from)
                .toList();
    }

    @Transactional
    public List<CatalogTestCommissionRow> bulkUpdateCatalogRates(BulkCatalogRatesRequest request) {
        int updatedCount = 0;
        for (CatalogRateUpdateItem item : request.items()) {
            LabTest test = TenantGuard.owned(labTestRepository.findById(item.labTestId()), LabTest::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("LabTest", item.labTestId()));
            if (item.commissionRate() != null) {
                CommissionCalcType type = item.commissionCalcType() != null
                        ? item.commissionCalcType()
                        : CommissionCalcType.PERCENTAGE;
                if (type == CommissionCalcType.PERCENTAGE && item.commissionRate().compareTo(HUNDRED) > 0) {
                    throw ApiException.conflict("Percentage commission for " + test.getCode() + " cannot exceed 100%");
                }
                test.updateCommission(type, item.commissionRate());
            } else {
                test.updateCommission(null, null);
            }
            updatedCount++;
        }
        auditService.record(MODULE, "CATALOG_RATES_BULK_UPDATE", "LabTest", null,
                "Updated test-catalog referral commission rates on " + updatedCount + " test(s)", null, null);
        return listCatalogRates();
    }

    // ---- Per-Doctor Catalog-Wise Commission Rates ---------------------------

    @Transactional(readOnly = true)
    public List<DoctorTestRateRow> listDoctorTestRates(Long doctorId) {
        findDoctor(doctorId);
        List<CommissionRule> rules = ruleRepository.findByDoctorIdAndLabTestIdIsNotNullOrderByIdAsc(doctorId).stream()
                .filter(CommissionRule::isActive)
                .toList();
        if (rules.isEmpty()) {
            return List.of();
        }
        Set<Long> testIds = rules.stream().map(CommissionRule::getLabTestId).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, LabTest> tests = labTestRepository.findAllById(testIds).stream()
                .collect(Collectors.toMap(LabTest::getId, t -> t));
        return rules.stream()
                .filter(r -> tests.containsKey(r.getLabTestId()))
                .map(r -> DoctorTestRateRow.from(r, tests.get(r.getLabTestId())))
                .sorted(Comparator.comparing(r -> r.testName() != null ? r.testName() : ""))
                .toList();
    }

    @Transactional
    public DoctorTestRateRow upsertDoctorTestRate(Long doctorId, DoctorTestRateRequest req) {
        Doctor doctor = findDoctor(doctorId);
        LabTest test = TenantGuard.owned(labTestRepository.findById(req.labTestId()), LabTest::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("LabTest", req.labTestId()));
        CommissionCalcType calcType = req.calcType() != null ? req.calcType() : CommissionCalcType.PERCENTAGE;
        if (calcType == CommissionCalcType.PERCENTAGE && req.rateValue().compareTo(HUNDRED) > 0) {
            throw ApiException.conflict("Percentage commission rate for " + test.getCode() + " cannot exceed 100%");
        }

        CommissionRule rule = ruleRepository.findFirstByDoctorIdAndLabTestId(doctorId, test.getId())
                .map(existing -> {
                    existing.update(doctorId, null, test.getId(), calcType, req.rateValue(),
                            true, true, trimToNull(req.notes()));
                    return existing;
                })
                .orElseGet(() -> ruleRepository.save(CommissionRule.create(
                        doctorId, null, test.getId(), calcType, req.rateValue(), true, trimToNull(req.notes()))));

        auditService.record(MODULE, "DOCTOR_TEST_RATE_UPSERT", "CommissionRule", rule.getId(),
                "Set " + doctor.getFullName() + " commission for " + test.getCode() + " to "
                        + (calcType == CommissionCalcType.FIXED_AMOUNT ? "NPR " + req.rateValue() : req.rateValue() + "%"),
                null, null);
        return DoctorTestRateRow.from(rule, test);
    }

    @Transactional
    public void deleteDoctorTestRate(Long doctorId, Long labTestId) {
        Doctor doctor = findDoctor(doctorId);
        List<CommissionRule> matching = ruleRepository.findByDoctorIdAndLabTestIdIsNotNullOrderByIdAsc(doctorId).stream()
                .filter(r -> Objects.equals(r.getLabTestId(), labTestId))
                .toList();
        if (!matching.isEmpty()) {
            ruleRepository.deleteAll(matching);
            auditService.record(MODULE, "DOCTOR_TEST_RATE_DELETE", "CommissionRule", matching.get(0).getId(),
                    "Removed custom test #" + labTestId + " commission rate for " + doctor.getFullName(),
                    null, null);
        }
    }

    @Transactional
    public List<DoctorTestRateRow> bulkUpdateDoctorTestRates(Long doctorId, BulkCatalogRatesRequest request) {
        Doctor doctor = findDoctor(doctorId);
        int updated = 0;
        int removed = 0;
        for (CatalogRateUpdateItem item : request.items()) {
            LabTest test = TenantGuard.owned(labTestRepository.findById(item.labTestId()), LabTest::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("LabTest", item.labTestId()));
            if (item.commissionRate() == null) {
                List<CommissionRule> matching = ruleRepository.findByDoctorIdAndLabTestIdIsNotNullOrderByIdAsc(doctorId)
                        .stream()
                        .filter(r -> Objects.equals(r.getLabTestId(), test.getId()))
                        .toList();
                if (!matching.isEmpty()) {
                    ruleRepository.deleteAll(matching);
                    removed++;
                }
            } else {
                CommissionCalcType type = item.commissionCalcType() != null
                        ? item.commissionCalcType()
                        : CommissionCalcType.PERCENTAGE;
                if (type == CommissionCalcType.PERCENTAGE && item.commissionRate().compareTo(HUNDRED) > 0) {
                    throw ApiException.conflict("Percentage commission for " + test.getCode() + " cannot exceed 100%");
                }
                CommissionRule existing = ruleRepository.findFirstByDoctorIdAndLabTestId(doctorId, test.getId()).orElse(null);
                if (existing != null) {
                    existing.update(doctorId, null, test.getId(), type, item.commissionRate(), true, true, existing.getNotes());
                } else {
                    ruleRepository.save(CommissionRule.create(doctorId, null, test.getId(), type, item.commissionRate(), true, null));
                }
                updated++;
            }
        }
        auditService.record(MODULE, "DOCTOR_TEST_RATES_BULK_UPDATE", "Doctor", doctorId,
                "Updated " + updated + " and cleared " + removed + " catalog-wise commission rate(s) for " + doctor.getFullName(),
                null, null);
        return listDoctorTestRates(doctorId);
    }

    // ---- Internal Tiered Calculation Engine ---------------------------------

    record CalculationResult(BigDecimal eligibleBase, BigDecimal effectiveRate, BigDecimal commissionAmount, String description) {
    }

    CalculationResult calculateForOrder(Doctor doctor, Invoice invoice, LabOrder order, List<CommissionRule> activeRules) {
        BigDecimal taxableAmount = invoice.getTaxableAmount() != null ? invoice.getTaxableAmount() : BigDecimal.ZERO;
        if (taxableAmount.signum() <= 0) {
            return new CalculationResult(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "Zero taxable amount");
        }

        List<LabOrderItem> items = order.getItems();
        if (items == null || items.isEmpty()) {
            BigDecimal rate = doctor.getCommissionRate();
            if (rate == null || rate.signum() <= 0) {
                return new CalculationResult(BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, "No rate configured");
            }
            BigDecimal amt = taxableAmount.multiply(rate).divide(HUNDRED, 2, RoundingMode.HALF_UP);
            return new CalculationResult(taxableAmount, rate, amt, "Default " + rate + "% on taxable " + taxableAmount);
        }

        BigDecimal totalLineSum = items.stream()
                .map(LabOrderItem::getLineTotal)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);

        BigDecimal totalCommission = BigDecimal.ZERO;
        BigDecimal totalEligibleBase = BigDecimal.ZERO;
        List<String> notes = new ArrayList<>();
        int excludedReferralCount = 0;

        for (LabOrderItem item : items) {
            BigDecimal lineTotal = item.getLineTotal() != null ? item.getLineTotal() : BigDecimal.ZERO;
            if (lineTotal.signum() <= 0 || totalLineSum.signum() <= 0) {
                continue;
            }
            // Allocate invoice-level discount proportionally across lines so commission is strictly on net pre-VAT revenue
            BigDecimal lineNetTaxable = lineTotal.multiply(taxableAmount)
                    .divide(totalLineSum, 4, RoundingMode.HALF_UP);

            LabTest test = item.getTest();
            Long testId = test != null ? test.getId() : null;
            Long deptId = (test != null && test.getDepartment() != null) ? test.getDepartment().getId() : null;
            boolean isReferralTest = test != null && test.isReferral();

            // Precedence:
            //  P1: Doctor + LabTest rule
            //  P2: Doctor + Department rule
            //  P3: Org-wide + LabTest rule
            //  P4: LabTest built-in catalog commissionRate
            //  P5: Org-wide + Department rule
            //  P6: Doctor default commissionRate
            Optional<CommissionRule> priorityRule = findHighPriorityRule(activeRules, doctor.getId(), deptId, testId);
            boolean hasCatalogRate = priorityRule.isEmpty() && test != null && test.getCommissionRate() != null;
            Optional<CommissionRule> orgDeptRule = (priorityRule.isEmpty() && !hasCatalogRate)
                    ? findOrgDeptRule(activeRules, deptId)
                    : Optional.empty();
            Optional<CommissionRule> matchedRule = priorityRule.isPresent() ? priorityRule : orgDeptRule;

            if (isReferralTest) {
                boolean explicitlyAllowed = hasCatalogRate
                        || (matchedRule.isPresent()
                        && (matchedRule.get().isAppliesToReferralTests() || matchedRule.get().getLabTestId() != null));
                if (!explicitlyAllowed && doctor.isExcludeReferralTests()) {
                    excludedReferralCount++;
                    continue;
                }
            }

            BigDecimal itemCommission;
            if (matchedRule.isPresent()) {
                CommissionRule rule = matchedRule.get();
                if (rule.getCalcType() == CommissionCalcType.FIXED_AMOUNT) {
                    itemCommission = rule.getRateValue()
                            .multiply(BigDecimal.valueOf(Math.max(1, item.getQuantity())))
                            .setScale(2, RoundingMode.HALF_UP);
                } else {
                    itemCommission = lineNetTaxable.multiply(rule.getRateValue())
                            .divide(HUNDRED, 2, RoundingMode.HALF_UP);
                }
                if (itemCommission.signum() > 0) {
                    totalEligibleBase = totalEligibleBase.add(lineNetTaxable);
                    totalCommission = totalCommission.add(itemCommission);
                    notes.add(item.getTestCode() + ":" + (rule.getCalcType() == CommissionCalcType.FIXED_AMOUNT
                            ? "NPR " + rule.getRateValue()
                            : rule.getRateValue() + "%"));
                } else {
                    notes.add(item.getTestCode() + ":0% (rule)");
                }
            } else if (hasCatalogRate) {
                CommissionCalcType calcType = test.getCommissionCalcType() != null
                        ? test.getCommissionCalcType()
                        : CommissionCalcType.PERCENTAGE;
                BigDecimal rateVal = test.getCommissionRate();
                if (calcType == CommissionCalcType.FIXED_AMOUNT) {
                    itemCommission = rateVal
                            .multiply(BigDecimal.valueOf(Math.max(1, item.getQuantity())))
                            .setScale(2, RoundingMode.HALF_UP);
                } else {
                    itemCommission = lineNetTaxable.multiply(rateVal)
                            .divide(HUNDRED, 2, RoundingMode.HALF_UP);
                }
                if (itemCommission.signum() > 0) {
                    totalEligibleBase = totalEligibleBase.add(lineNetTaxable);
                    totalCommission = totalCommission.add(itemCommission);
                    notes.add(item.getTestCode() + ":" + (calcType == CommissionCalcType.FIXED_AMOUNT
                            ? "NPR " + rateVal
                            : rateVal + "%") + " (catalog)");
                } else {
                    notes.add(item.getTestCode() + ":0% (catalog)");
                }
            } else if (doctor.getCommissionRate() != null && doctor.getCommissionRate().signum() > 0) {
                itemCommission = lineNetTaxable.multiply(doctor.getCommissionRate())
                        .divide(HUNDRED, 2, RoundingMode.HALF_UP);
                totalEligibleBase = totalEligibleBase.add(lineNetTaxable);
                totalCommission = totalCommission.add(itemCommission);
            }
        }

        BigDecimal roundedBase = totalEligibleBase.setScale(2, RoundingMode.HALF_UP);
        BigDecimal roundedComm = totalCommission.setScale(2, RoundingMode.HALF_UP);
        BigDecimal effectiveRate = roundedBase.signum() > 0
                ? roundedComm.multiply(HUNDRED).divide(roundedBase, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;

        StringBuilder desc = new StringBuilder();
        if (!notes.isEmpty()) {
            desc.append("Rules: ").append(String.join(", ", notes));
        } else if (doctor.getCommissionRate() != null) {
            desc.append("Default ").append(doctor.getCommissionRate()).append("%");
        }
        if (excludedReferralCount > 0) {
            if (!desc.isEmpty()) desc.append(" · ");
            desc.append(excludedReferralCount).append(" outsourced test(s) excluded");
        }

        return new CalculationResult(roundedBase, effectiveRate, roundedComm, desc.toString());
    }

    private Optional<CommissionRule> findHighPriorityRule(List<CommissionRule> rules, Long doctorId, Long deptId, Long testId) {
        if (rules == null || rules.isEmpty()) return Optional.empty();
        // Priority 1: Doctor + LabTest
        if (doctorId != null && testId != null) {
            var r = rules.stream().filter(x -> x.isActive()
                    && Objects.equals(x.getDoctorId(), doctorId)
                    && Objects.equals(x.getLabTestId(), testId)).findFirst();
            if (r.isPresent()) return r;
        }
        // Priority 2: Doctor + Department (no specific test)
        if (doctorId != null && deptId != null) {
            var r = rules.stream().filter(x -> x.isActive()
                    && Objects.equals(x.getDoctorId(), doctorId)
                    && x.getLabTestId() == null
                    && Objects.equals(x.getDepartmentId(), deptId)).findFirst();
            if (r.isPresent()) return r;
        }
        // Priority 3: Org-wide (doctorId == null) + LabTest
        if (testId != null) {
            var r = rules.stream().filter(x -> x.isActive()
                    && x.getDoctorId() == null
                    && Objects.equals(x.getLabTestId(), testId)).findFirst();
            if (r.isPresent()) return r;
        }
        return Optional.empty();
    }

    private Optional<CommissionRule> findOrgDeptRule(List<CommissionRule> rules, Long deptId) {
        if (rules == null || rules.isEmpty() || deptId == null) return Optional.empty();
        return rules.stream().filter(x -> x.isActive()
                && x.getDoctorId() == null
                && x.getLabTestId() == null
                && Objects.equals(x.getDepartmentId(), deptId)).findFirst();
    }

    // ---- Helpers ------------------------------------------------------------

    private void validateRuleRequest(CommissionRuleRequest req) {
        if (req.departmentId() == null && req.labTestId() == null) {
            throw ApiException.conflict("Select either a Department or a Specific Lab Test for a tiered commission rule");
        }
        if (req.calcType() == CommissionCalcType.PERCENTAGE && req.rateValue().compareTo(HUNDRED) > 0) {
            throw ApiException.conflict("Percentage commission rate cannot exceed 100%");
        }
        if (req.doctorId() != null) {
            findDoctor(req.doctorId());
        }
        if (req.departmentId() != null && departmentRepository != null) {
            TenantGuard.owned(departmentRepository.findById(req.departmentId()), Department::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Department", req.departmentId()));
        }
        if (req.labTestId() != null && labTestRepository != null) {
            TenantGuard.owned(labTestRepository.findById(req.labTestId()), LabTest::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("LabTest", req.labTestId()));
        }
    }

    private CommissionRuleRow resolveRuleRow(CommissionRule r) {
        Doctor doc = r.getDoctorId() != null
                ? TenantGuard.owned(doctorRepository.findById(r.getDoctorId()), Doctor::getOrganizationId).orElse(null) : null;
        Department dept = (r.getDepartmentId() != null && departmentRepository != null)
                ? TenantGuard.owned(departmentRepository.findById(r.getDepartmentId()), Department::getOrganizationId).orElse(null) : null;
        LabTest test = (r.getLabTestId() != null && labTestRepository != null)
                ? TenantGuard.owned(labTestRepository.findById(r.getLabTestId()), LabTest::getOrganizationId).orElse(null) : null;
        return CommissionRuleRow.from(r,
                doc != null ? doc.getFullName() : null,
                dept != null ? dept.getName() : null,
                test != null ? test.getCode() : null,
                test != null ? test.getName() : null);
    }

    private CommissionRuleRow toRuleRow(CommissionRule r, Map<Long, Doctor> doctors,
                                        Map<Long, Department> depts, Map<Long, LabTest> tests) {
        Doctor doc = r.getDoctorId() != null ? doctors.get(r.getDoctorId()) : null;
        Department dept = r.getDepartmentId() != null ? depts.get(r.getDepartmentId()) : null;
        LabTest test = r.getLabTestId() != null ? tests.get(r.getLabTestId()) : null;
        return CommissionRuleRow.from(r,
                doc != null ? doc.getFullName() : null,
                dept != null ? dept.getName() : null,
                test != null ? test.getCode() : null,
                test != null ? test.getName() : null);
    }

    private DoctorSummary emptySummary(Doctor d) {
        return new DoctorSummary(
                d.getId(), d.getReferrerType(), d.getFullName(), d.getSpecialization(), d.getNmcNumber(),
                d.getPanNumber(), d.getBankName(), d.getBankAccountNumber(),
                d.getCommissionRate(), d.getTdsRate(), d.isExcludeReferralTests(),
                0L, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO, BigDecimal.ZERO,
                BigDecimal.ZERO, BigDecimal.ZERO);
    }

    private Map<Long, Invoice> loadInvoicesForEntries(List<CommissionEntry> entries) {
        if (invoiceRepository == null || entries.isEmpty()) return Map.of();
        Set<Long> invIds = entries.stream()
                .map(CommissionEntry::getInvoiceId)
                .filter(Objects::nonNull)
                .collect(Collectors.toSet());
        if (invIds.isEmpty()) return Map.of();
        return invoiceRepository.findAllById(invIds).stream()
                .collect(Collectors.toMap(Invoice::getId, i -> i));
    }

    private static String invoiceStatusLabel(Invoice inv) {
        if (inv == null) return null;
        if (inv.getStatus() == InvoiceStatus.CANCELLED) return "CANCELLED";
        return inv.paymentStatus().name();
    }

    private String nextVoucherNumber() {
        if (sequenceService == null) {
            // No ad-hoc fallback: a timestamp/random suffix here could collide across concurrent
            // payouts with nothing in the schema to catch it (see commission_payout's unique
            // constraint, which is keyed on this number) — fail loudly instead of risking a
            // silently duplicate voucher on the Nepal IRD TDS register.
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Commission payout numbering is unavailable (SequenceService not wired)");
        }
        int year = Year.now(ZoneOffset.UTC).getValue();
        long seq = sequenceService.nextOrCreate("COMMISSION_PAYOUT:" + year);
        return "CMP-" + year + "-" + String.format("%04d", seq);
    }

    private Long enforceDoctorScope(Long requestedDoctorId) {
        Long selfDoctorId = CurrentUser.doctorId();
        if (selfDoctorId != null && !selfDoctorId.equals(requestedDoctorId)) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Doctors can only view their own commission ledger");
        }
        return selfDoctorId != null ? selfDoctorId : requestedDoctorId;
    }

    private Doctor findDoctor(Long id) {
        return TenantGuard.owned(doctorRepository.findById(id), Doctor::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Doctor", id));
    }

    private static Instant startOfDay(LocalDate date) {
        return date == null ? null : date.atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    private static Instant endExclusive(LocalDate date) {
        return date == null ? null : date.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();
    }

    private static String trimToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
