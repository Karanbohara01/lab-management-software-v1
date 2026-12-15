package np.com.lims.commission;

import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.billing.entity.Refund;
import np.com.lims.catalog.LabTestRepository;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.commission.dto.CommissionDtos.AdjustmentRequest;
import np.com.lims.commission.dto.CommissionDtos.PayoutRequest;
import np.com.lims.commission.dto.CommissionDtos.PayoutRow;
import np.com.lims.commission.entity.CommissionCalcType;
import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionEntryType;
import np.com.lims.commission.entity.CommissionPayout;
import np.com.lims.commission.entity.CommissionRule;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.department.DepartmentRepository;
import np.com.lims.department.entity.Department;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.patient.entity.Patient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class CommissionServiceTest {

    @Mock private CommissionEntryRepository entryRepository;
    @Mock private CommissionPayoutRepository payoutRepository;
    @Mock private CommissionRuleRepository ruleRepository;
    @Mock private DoctorRepository doctorRepository;
    @Mock private DepartmentRepository departmentRepository;
    @Mock private LabTestRepository labTestRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private AuditService auditService;
    @Mock private AccountingBridgeService accountingBridgeService;
    @Mock private SequenceService sequenceService;

    private CommissionService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(1L);
        service = new CommissionService(
                entryRepository, payoutRepository, ruleRepository,
                doctorRepository, departmentRepository, labTestRepository,
                invoiceRepository, accountRepository, auditService,
                accountingBridgeService, sequenceService);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void tieredRulesPrecedence_andProportionalDiscountAllocation() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Ram Sharma", new BigDecimal("10.00"), new BigDecimal("15.00"), true);
        Department biochem = makeDept(1L, "BIO", "Biochemistry");
        Department hema = makeDept(2L, "HEM", "Hematology");

        LabTest lft = makeTest(101L, "LFT", "Liver Function Test", biochem, new BigDecimal("1000.00"), false);
        LabTest cbc = makeTest(102L, "CBC", "Complete Blood Count", hema, new BigDecimal("500.00"), false);
        LabTest thyroid = makeTest(103L, "TFT", "Thyroid Panel", biochem, new BigDecimal("1500.00"), false);

        // Total lines = 3000, invoice discount = 10% -> taxableAmount = 2700 (each line net taxable = 90% of lineTotal)
        // Rules:
        //  - Org + Biochem dept = 15%
        //  - Doctor + Biochem dept = 20% (overrides Org+Dept for LFT -> 900 * 20% = 180.00)
        //  - Doctor + TFT specific test = FIXED NPR 250.00 (overrides Doctor+Dept -> 250.00)
        //  - CBC has no rule -> falls back to Doctor default 10% (450 * 10% = 45.00)
        // Expected total commission = 180.00 + 250.00 + 45.00 = 475.00
        CommissionRule orgBiochem = CommissionRule.create(null, 1L, null, CommissionCalcType.PERCENTAGE, new BigDecimal("15.00"), false, null);
        CommissionRule docBiochem = CommissionRule.create(10L, 1L, null, CommissionCalcType.PERCENTAGE, new BigDecimal("20.00"), false, null);
        CommissionRule docTftFixed = CommissionRule.create(10L, null, 103L, CommissionCalcType.FIXED_AMOUNT, new BigDecimal("250.00"), false, null);

        List<LabOrderItem> orderItems = List.of(
                mockItem(lft, "LFT", 1, new BigDecimal("1000.00")),
                mockItem(cbc, "CBC", 1, new BigDecimal("500.00")),
                mockItem(thyroid, "TFT", 1, new BigDecimal("1500.00"))
        );
        LabOrder order = mock(LabOrder.class);
        when(order.getId()).thenReturn(50L);
        when(order.getOrderNumber()).thenReturn("ORD-2083-001");
        when(order.getReferringDoctor()).thenReturn(doc);
        when(order.getItems()).thenReturn(orderItems);

        Invoice invoice = mockInvoice(99L, "INV-2083-001", order, new BigDecimal("2700.00"), new BigDecimal("2700.00"));
        when(entryRepository.existsByInvoiceIdAndEntryType(99L, CommissionEntryType.EARNED)).thenReturn(false);
        when(ruleRepository.findByActiveTrue()).thenReturn(List.of(orgBiochem, docBiochem, docTftFixed));
        when(entryRepository.save(any(CommissionEntry.class))).thenAnswer(inv -> {
            CommissionEntry e = inv.getArgument(0);
            setField(e, "id", 500L);
            return e;
        });
        when(accountingBridgeService.onCommissionEarned(any(), anyString())).thenReturn(901L);

        service.earnOnInvoiceIssued(invoice);

        ArgumentCaptor<CommissionEntry> captor = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository).save(captor.capture());
        CommissionEntry saved = captor.getValue();
        assertThat(saved.getEntryType()).isEqualTo(CommissionEntryType.EARNED);
        assertThat(saved.getCommissionAmount()).isEqualByComparingTo("475.00");
        assertThat(saved.getBaseAmount()).isEqualByComparingTo("2700.00");
        assertThat(saved.getJournalEntryId()).isEqualTo(901L);
    }

    @Test
    void outsourcedReferralTestExcluded_whenDoctorGuardEnabled() throws Exception {
        Doctor doc = makeDoctor(11L, "Dr. Sita Gurung", new BigDecimal("15.00"), new BigDecimal("15.00"), true);
        Department dept = makeDept(3L, "IMM", "Immunology");
        LabTest inHouse = makeTest(201L, "CRP", "C-Reactive Protein", dept, new BigDecimal("1000.00"), false);
        LabTest outsourced = makeTest(202L, "ANA-EURO", "ANA Euroline Profile", dept, new BigDecimal("4000.00"), true);

        List<LabOrderItem> orderItems = List.of(
                mockItem(inHouse, "CRP", 1, new BigDecimal("1000.00")),
                mockItem(outsourced, "ANA-EURO", 1, new BigDecimal("4000.00"))
        );
        LabOrder order = mock(LabOrder.class);
        when(order.getId()).thenReturn(60L);
        when(order.getOrderNumber()).thenReturn("ORD-2083-002");
        when(order.getReferringDoctor()).thenReturn(doc);
        when(order.getItems()).thenReturn(orderItems);

        Invoice invoice = mockInvoice(100L, "INV-2083-002", order, new BigDecimal("5000.00"), new BigDecimal("5000.00"));
        when(entryRepository.existsByInvoiceIdAndEntryType(100L, CommissionEntryType.EARNED)).thenReturn(false);
        when(ruleRepository.findByActiveTrue()).thenReturn(List.of());
        when(entryRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.earnOnInvoiceIssued(invoice);

        ArgumentCaptor<CommissionEntry> captor = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository).save(captor.capture());
        CommissionEntry saved = captor.getValue();
        // Only in-house CRP (1000 * 15% = 150.00) should earn commission; outsourced ANA-EURO (4000) excluded!
        assertThat(saved.getBaseAmount()).isEqualByComparingTo("1000.00");
        assertThat(saved.getCommissionAmount()).isEqualByComparingTo("150.00");
        assertThat(saved.getDescription()).contains("1 outsourced test(s) excluded");
    }

    @Test
    void testCatalogBuiltinCommission_overridesOrgDeptAndDoctorDefault_evenWhenDoctorHasNoDefaultRate() throws Exception {
        // Doctor has NULL default commission rate -> still earns per-test catalog commission!
        Doctor doc = makeDoctor(15L, "Dr. Catalog Test", null, new BigDecimal("15.00"), true);
        Department biochem = makeDept(1L, "BIO", "Biochemistry");
        Department hema = makeDept(2L, "HEM", "Hematology");

        LabTest cbc = makeTest(301L, "CBC", "Complete Blood Count", hema, new BigDecimal("500.00"), false);
        cbc.updateCommission(CommissionCalcType.PERCENTAGE, new BigDecimal("10.00")); // 500 * 10% = 50.00

        LabTest lipid = makeTest(302L, "LIPID", "Lipid Profile", biochem, new BigDecimal("800.00"), false);
        lipid.updateCommission(CommissionCalcType.PERCENTAGE, new BigDecimal("20.00")); // overrides 15% org Biochem rule -> 800 * 20% = 160.00

        LabTest thyroid = makeTest(303L, "THYROID", "Thyroid Profile", biochem, new BigDecimal("900.00"), false);
        thyroid.updateCommission(CommissionCalcType.FIXED_AMOUNT, new BigDecimal("180.00")); // fixed 180.00

        LabTest ana = makeTest(304L, "ANA", "ANA Profile", biochem, new BigDecimal("4000.00"), false);
        ana.updateCommission(CommissionCalcType.PERCENTAGE, BigDecimal.ZERO); // explicit 0% catalog exclusion -> 0.00

        CommissionRule orgBiochem15 = CommissionRule.create(null, 1L, null, CommissionCalcType.PERCENTAGE, new BigDecimal("15.00"), false, null);

        List<LabOrderItem> orderItems = List.of(
                mockItem(cbc, "CBC", 1, new BigDecimal("500.00")),
                mockItem(lipid, "LIPID", 1, new BigDecimal("800.00")),
                mockItem(thyroid, "THYROID", 1, new BigDecimal("900.00")),
                mockItem(ana, "ANA", 1, new BigDecimal("4000.00"))
        );
        LabOrder order = mock(LabOrder.class);
        when(order.getId()).thenReturn(70L);
        when(order.getOrderNumber()).thenReturn("ORD-2083-CAT");
        when(order.getReferringDoctor()).thenReturn(doc);
        when(order.getItems()).thenReturn(orderItems);

        Invoice invoice = mockInvoice(150L, "INV-2083-CAT", order, new BigDecimal("6200.00"), new BigDecimal("6200.00"));
        when(entryRepository.existsByInvoiceIdAndEntryType(150L, CommissionEntryType.EARNED)).thenReturn(false);
        when(ruleRepository.findByActiveTrue()).thenReturn(List.of(orgBiochem15));
        when(entryRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.earnOnInvoiceIssued(invoice);

        ArgumentCaptor<CommissionEntry> captor = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository).save(captor.capture());
        CommissionEntry saved = captor.getValue();
        // 50 + 160 + 180 + 0 = 390.00
        assertThat(saved.getCommissionAmount()).isEqualByComparingTo("390.00");
        assertThat(saved.getDescription()).contains("CBC:10.00% (catalog)");
        assertThat(saved.getDescription()).contains("LIPID:20.00% (catalog)");
        assertThat(saved.getDescription()).contains("THYROID:NPR 180.00 (catalog)");
        assertThat(saved.getDescription()).contains("ANA:0% (catalog)");
    }

    @Test
    void complimentaryZeroTaxableInvoice_earnsZeroEvenWithFixedRule() throws Exception {
        Doctor doc = makeDoctor(12L, "Dr. Free Test", new BigDecimal("20.00"), new BigDecimal("15.00"), false);
        LabOrder order = mock(LabOrder.class);
        when(order.getReferringDoctor()).thenReturn(doc);
        Invoice invoice = mock(Invoice.class);
        when(invoice.getOrder()).thenReturn(order);
        when(invoice.getTaxableAmount()).thenReturn(BigDecimal.ZERO);

        service.earnOnInvoiceIssued(invoice);

        verify(entryRepository, never()).save(any());
    }

    @Test
    void partialRefundThenFullRefundThenCancel_reversesProportionallyWithZeroDoubleClawback() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Ram Sharma", new BigDecimal("10.00"), new BigDecimal("15.00"), true);
        when(doctorRepository.findById(10L)).thenReturn(Optional.of(doc));

        // Original earned: 500.00 on invoice total 5000.00
        CommissionEntry earned = CommissionEntry.earnCalculated(
                10L, 200L, "INV-2083-010", 80L, "ORD-2083-010", "Hari Thapa",
                new BigDecimal("5000.00"), new BigDecimal("10.00"), new BigDecimal("500.00"), "Default 10%");
        setField(earned, "id", 1L);

        Invoice invoice = mock(Invoice.class);
        when(invoice.getId()).thenReturn(200L);
        when(invoice.getInvoiceNumber()).thenReturn("INV-2083-010");
        when(invoice.getTotalAmount()).thenReturn(new BigDecimal("5000.00"));

        // Refund #1: 2000 / 5000 = 40% -> expected clawback -200.00
        Refund refund1 = mock(Refund.class);
        when(refund1.getId()).thenReturn(301L);
        when(refund1.getInvoice()).thenReturn(invoice);
        when(refund1.getAmount()).thenReturn(new BigDecimal("2000.00"));
        when(refund1.getReason()).thenReturn("Patient dropped one panel");

        when(entryRepository.findByInvoiceIdOrderByEarnedAtAsc(200L)).thenReturn(List.of(earned));
        when(entryRepository.save(any())).thenAnswer(inv -> {
            CommissionEntry e = inv.getArgument(0);
            setField(e, "id", 2L);
            return e;
        });
        when(accountingBridgeService.onCommissionEarned(any(), anyString())).thenReturn(950L);

        service.reverseOnRefundApproved(refund1);

        ArgumentCaptor<CommissionEntry> cap1 = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository).save(cap1.capture());
        CommissionEntry rev1 = cap1.getValue();
        assertThat(rev1.getEntryType()).isEqualTo(CommissionEntryType.REFUND_ADJUSTMENT);
        assertThat(rev1.getCommissionAmount()).isEqualByComparingTo("-200.00");
        assertThat(rev1.getJournalEntryId()).isEqualTo(950L);

        // Refund #2: remaining 3000 / 5000 = 60% -> expected clawback -300.00
        Refund refund2 = mock(Refund.class);
        when(refund2.getId()).thenReturn(302L);
        when(refund2.getInvoice()).thenReturn(invoice);
        when(refund2.getAmount()).thenReturn(new BigDecimal("3000.00"));
        when(refund2.getReason()).thenReturn("Full refund before cancel");
        when(entryRepository.findByInvoiceIdOrderByEarnedAtAsc(200L)).thenReturn(List.of(earned, rev1));

        service.reverseOnRefundApproved(refund2);

        ArgumentCaptor<CommissionEntry> cap2 = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository, times(2)).save(cap2.capture());
        CommissionEntry rev2 = cap2.getAllValues().get(1);
        assertThat(rev2.getCommissionAmount()).isEqualByComparingTo("-300.00");

        // Now invoice is cancelled -> remaining commission is 500 - 200 - 300 = 0.00 -> MUST NOT double-clawback!
        when(entryRepository.findByInvoiceIdOrderByEarnedAtAsc(200L)).thenReturn(List.of(earned, rev1, rev2));
        service.reverseOnInvoiceCancelled(invoice, "Cancelled after full refund");

        // Still only 2 saves total (no 3rd clawback!)
        verify(entryRepository, times(2)).save(any());
        assertThat(service.commissionForInvoice(200L)).isEqualByComparingTo("0.00");
    }

    @Test
    void unpaidInvoiceCancelledDirectly_clawsBackFullCommission() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Ram Sharma", new BigDecimal("10.00"), new BigDecimal("15.00"), true);
        when(doctorRepository.findById(10L)).thenReturn(Optional.of(doc));

        CommissionEntry earned = CommissionEntry.earnCalculated(
                10L, 201L, "INV-2083-011", 81L, "ORD-2083-011", "Sita Rai",
                new BigDecimal("3000.00"), new BigDecimal("10.00"), new BigDecimal("300.00"), "Default 10%");

        Invoice invoice = mock(Invoice.class);
        when(invoice.getId()).thenReturn(201L);
        when(invoice.getInvoiceNumber()).thenReturn("INV-2083-011");

        when(entryRepository.findByInvoiceIdOrderByEarnedAtAsc(201L)).thenReturn(List.of(earned));
        when(entryRepository.save(any())).thenAnswer(inv -> inv.getArgument(0));

        service.reverseOnInvoiceCancelled(invoice, "Wrong patient selected");

        ArgumentCaptor<CommissionEntry> captor = ArgumentCaptor.forClass(CommissionEntry.class);
        verify(entryRepository).save(captor.capture());
        CommissionEntry clawback = captor.getValue();
        assertThat(clawback.getEntryType()).isEqualTo(CommissionEntryType.CLAWBACK);
        assertThat(clawback.getCommissionAmount()).isEqualByComparingTo("-300.00");
        verify(accountingBridgeService).onCommissionEarned(eq(clawback), eq("Dr. Ram Sharma"));
    }

    @Test
    void recordPayout_computesExactNepal15PercentTdsSplit_rejectsCreditAndOverPayout() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Ram Sharma", new BigDecimal("10.00"), new BigDecimal("15.00"), true);
        doc.updateFinancialProfile("601234567", new BigDecimal("15.00"), "Nabil Bank", "0101017500123", true);

        // 1. CREDIT payment method MUST be blocked
        assertThatThrownBy(() -> service.recordPayout(new PayoutRequest(
                10L, new BigDecimal("5000.00"), PaymentMethod.CREDIT, null, null, null, null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("CREDIT");

        // 2. Over-payout MUST be blocked
        // findWithLockById, not findById: recordPayout takes a pessimistic lock on the doctor row
        // so two concurrent payouts cannot race past the outstanding-balance check. Stubbing the
        // wrong lookup left the doctor unfound and this assertion saw "Doctor not found" instead.
        when(doctorRepository.findWithLockById(10L)).thenReturn(Optional.of(doc));
        when(entryRepository.sumEarnedByDoctor(10L)).thenReturn(new BigDecimal("10000.00"));
        when(payoutRepository.sumPaidByDoctor(10L)).thenReturn(new BigDecimal("2000.00")); // outstanding = 8000

        assertThatThrownBy(() -> service.recordPayout(new PayoutRequest(
                10L, new BigDecimal("8500.00"), PaymentMethod.BANK_TRANSFER, null, null, "IPS-1", null)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("exceeds");

        // 3. Valid payout of 8000.00 at doctor's default 15% TDS -> TDS 1200.00, Net 6800.00
        when(sequenceService.nextOrCreate(anyString())).thenReturn(7L);
        when(payoutRepository.save(any(CommissionPayout.class))).thenAnswer(inv -> {
            CommissionPayout p = inv.getArgument(0);
            setField(p, "id", 77L);
            return p;
        });
        when(accountingBridgeService.onCommissionPaid(any(), eq("Dr. Ram Sharma"))).thenReturn(1200L);

        PayoutRow row = service.recordPayout(new PayoutRequest(
                10L, new BigDecimal("8000.00"), PaymentMethod.BANK_TRANSFER, null, null, "IPS-2026-009", "Monthly payout"));

        assertThat(row.amount()).isEqualByComparingTo("8000.00");
        assertThat(row.tdsRate()).isEqualByComparingTo("15.00");
        assertThat(row.tdsAmount()).isEqualByComparingTo("1200.00");
        assertThat(row.netPaidAmount()).isEqualByComparingTo("6800.00");
        assertThat(row.tdsAmount().add(row.netPaidAmount())).isEqualByComparingTo(row.amount());
        assertThat(row.voucherNumber()).endsWith("-0007");
        assertThat(row.journalEntryId()).isEqualTo(1200L);
        assertThat(row.doctorPan()).isEqualTo("601234567");
    }

    @Test
    void manualBonusAndDeduction_postSignedAmountsAndGlBridge() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Ram Sharma", new BigDecimal("10.00"), new BigDecimal("15.00"), true);
        when(doctorRepository.findById(10L)).thenReturn(Optional.of(doc));
        when(entryRepository.save(any(CommissionEntry.class))).thenAnswer(inv -> {
            CommissionEntry e = inv.getArgument(0);
            setField(e, "id", 88L);
            return e;
        });
        when(accountingBridgeService.onCommissionEarned(any(), eq("Dr. Ram Sharma"))).thenReturn(555L);

        var bonus = service.createManualAdjustment(new AdjustmentRequest(
                10L, CommissionEntryType.MANUAL_BONUS, new BigDecimal("1500.00"), "Q1-TOP", "Quarterly volume bonus", null));
        assertThat(bonus.commissionAmount()).isEqualByComparingTo("1500.00");
        assertThat(bonus.journalEntryId()).isEqualTo(555L);

        var deduction = service.createManualAdjustment(new AdjustmentRequest(
                10L, CommissionEntryType.MANUAL_DEDUCTION, new BigDecimal("400.00"), "ADJ-1", "Duplicate bill correction", null));
        assertThat(deduction.commissionAmount()).isEqualByComparingTo("-400.00");
    }

    @Test
    void upsertDoctorTestRate_createsAndUpdatesInPlaceWithoutDuplicates() throws Exception {
        Doctor doc = makeDoctor(10L, "Dr. Sita KC", new BigDecimal("12.00"), new BigDecimal("15.00"), true);
        Department hema = makeDept(2L, "HEM", "Hematology");
        LabTest aptt = makeTest(201L, "APTT", "APTT", hema, new BigDecimal("800.00"), false);
        setField(aptt, "organizationId", 1L);

        when(doctorRepository.findById(10L)).thenReturn(Optional.of(doc));
        when(labTestRepository.findById(201L)).thenReturn(Optional.of(aptt));
        when(ruleRepository.findFirstByDoctorIdAndLabTestId(10L, 201L)).thenReturn(Optional.empty());
        when(ruleRepository.save(any(CommissionRule.class))).thenAnswer(inv -> {
            CommissionRule r = inv.getArgument(0);
            setField(r, "id", 77L);
            return r;
        });

        var created = service.upsertDoctorTestRate(10L, new np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRequest(
                201L, CommissionCalcType.PERCENTAGE, new BigDecimal("20.00"), null));

        assertThat(created.ruleId()).isEqualTo(77L);
        assertThat(created.testCode()).isEqualTo("APTT");
        assertThat(created.estimatedIncentive()).isEqualByComparingTo("160.00");

        // Second upsert for the same doctor + test updates existing rule rather than duplicating
        CommissionRule existing = CommissionRule.create(10L, null, 201L, CommissionCalcType.PERCENTAGE,
                new BigDecimal("20.00"), true, null);
        setField(existing, "id", 77L);
        when(ruleRepository.findFirstByDoctorIdAndLabTestId(10L, 201L)).thenReturn(Optional.of(existing));

        var updated = service.upsertDoctorTestRate(10L, new np.com.lims.commission.dto.CommissionDtos.DoctorTestRateRequest(
                201L, CommissionCalcType.FIXED_AMOUNT, new BigDecimal("125.00"), "Custom fixed"));

        assertThat(updated.ruleId()).isEqualTo(77L);
        assertThat(updated.calcType()).isEqualTo(CommissionCalcType.FIXED_AMOUNT);
        assertThat(updated.estimatedIncentive()).isEqualByComparingTo("125.00");
        verify(ruleRepository, times(1)).save(any(CommissionRule.class));
    }

    // ---- Test builders ----

    private static Doctor makeDoctor(Long id, String name, BigDecimal commRate, BigDecimal tdsRate, boolean excludeRef) throws Exception {
        Doctor d = Doctor.create(name);
        setField(d, "id", id);
        setField(d, "organizationId", 1L);
        d.update(name, "Internal Medicine", "MD", "NMC-1234", "9800000000", "doc@test.com", "Hospital", commRate);
        d.updateFinancialProfile(null, tdsRate, null, null, excludeRef);
        return d;
    }

    private static Department makeDept(Long id, String code, String name) throws Exception {
        Department d = Department.create(code, name);
        setField(d, "id", id);
        return d;
    }

    private static LabTest makeTest(Long id, String code, String name, Department dept, BigDecimal price, boolean referral) throws Exception {
        LabTest t = LabTest.create(code, name, dept);
        setField(t, "id", id);
        t.updateDetails(name, dept, null, null, null, null, price, 4);
        t.updateSpecimenHandling(null, null, null, false, null, referral, referral ? "Reference Lab" : null);
        return t;
    }

    private static LabOrderItem mockItem(LabTest test, String code, int qty, BigDecimal lineTotal) {
        LabOrderItem item = mock(LabOrderItem.class);
        when(item.getTest()).thenReturn(test);
        lenient().when(item.getTestCode()).thenReturn(code);
        lenient().when(item.getQuantity()).thenReturn(qty);
        when(item.getLineTotal()).thenReturn(lineTotal);
        return item;
    }

    private static Invoice mockInvoice(Long id, String number, LabOrder order, BigDecimal taxable, BigDecimal total) {
        Invoice inv = mock(Invoice.class);
        Patient p = mock(Patient.class);
        when(p.getFullName()).thenReturn("Patient Test");
        when(inv.getId()).thenReturn(id);
        when(inv.getInvoiceNumber()).thenReturn(number);
        when(inv.getOrder()).thenReturn(order);
        when(inv.getPatient()).thenReturn(p);
        when(inv.getTaxableAmount()).thenReturn(taxable);
        return inv;
    }

    private static void setField(Object target, String name, Object value) throws Exception {
        Class<?> clazz = target.getClass();
        while (clazz != null) {
            try {
                Field f = clazz.getDeclaredField(name);
                f.setAccessible(true);
                f.set(target, value);
                return;
            } catch (NoSuchFieldException ignored) {
                clazz = clazz.getSuperclass();
            }
        }
        throw new NoSuchFieldException(name);
    }
}
