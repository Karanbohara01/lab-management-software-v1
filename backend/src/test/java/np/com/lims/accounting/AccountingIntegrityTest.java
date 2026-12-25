package np.com.lims.accounting;

import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.*;
import np.com.lims.accounting.service.AccountingService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.pathologyops.repository.LabB2bPartnerRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.MockMakers;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

class AccountingIntegrityTest {

    private FiscalYearRepository fyRepo;
    private AccountRepository accountRepo;
    private JournalEntryRepository jeRepo;
    private JournalLineRepository jlRepo;
    private ExpenseRepository expenseRepo;
    private AccountingBridgeFailureRepository failureRepo;
    private InvoiceRepository invoiceRepo;
    private LabB2bPartnerRepository partnerRepo;
    private SequenceService sequenceService;
    private AuditService auditService;
    private AccountingService service;

    private FiscalYear openFy;
    private Account cashAcc;
    private Account vatInputAcc;
    private Account apAcc;
    private Account tdsAcc;
    private Account rentExpAcc;
    private Account openingEqAcc;
    private final List<JournalEntry> savedJournals = new ArrayList<>();

    private static <T> T subMock(Class<T> cls) {
        return mock(cls, withSettings().mockMaker(MockMakers.SUBCLASS));
    }

    @BeforeEach
    void setUp() {
        TenantContext.set(1L);
        fyRepo = subMock(FiscalYearRepository.class);
        accountRepo = subMock(AccountRepository.class);
        jeRepo = subMock(JournalEntryRepository.class);
        jlRepo = subMock(JournalLineRepository.class);
        expenseRepo = subMock(ExpenseRepository.class);
        failureRepo = subMock(AccountingBridgeFailureRepository.class);
        invoiceRepo = subMock(InvoiceRepository.class);
        partnerRepo = subMock(LabB2bPartnerRepository.class);
        sequenceService = subMock(SequenceService.class);
        auditService = subMock(AuditService.class);

        service = new AccountingService(
                fyRepo, accountRepo, jeRepo, jlRepo, expenseRepo,
                failureRepo, invoiceRepo, partnerRepo, sequenceService, auditService
        );

        openFy = new FiscalYear();
        ReflectionTestUtils.setField(openFy, "id", 1L);
        openFy.setCode("2083/84");
        openFy.setName("FY 2083/84 BS");
        openFy.setStartDate(LocalDate.of(2026, 7, 16));
        openFy.setEndDate(LocalDate.of(2027, 7, 15));
        openFy.setCurrent(true);
        openFy.setClosed(false);

        cashAcc = acc(1L, "1010", "Cash in Hand", AccountType.ASSET, "CASH", NormalBalance.DEBIT);
        vatInputAcc = acc(2L, "1150", "VAT Input Credit", AccountType.ASSET, "TAX_RECEIVABLE", NormalBalance.DEBIT);
        apAcc = acc(3L, "2010", "Accounts Payable", AccountType.LIABILITY, "PAYABLE", NormalBalance.CREDIT);
        tdsAcc = acc(4L, "2110", "TDS Payable", AccountType.LIABILITY, "TAX_PAYABLE", NormalBalance.CREDIT);
        rentExpAcc = acc(5L, "5050", "Rent Expense", AccountType.EXPENSE, "OPERATING_EXPENSE", NormalBalance.DEBIT);
        openingEqAcc = acc(6L, "3090", "Opening Balance Equity", AccountType.EQUITY, "CAPITAL", NormalBalance.CREDIT);

        when(fyRepo.count()).thenReturn(1L);
        when(accountRepo.count()).thenReturn(6L);
        when(fyRepo.findByIsCurrentTrue()).thenReturn(Optional.of(openFy));
        when(fyRepo.findAllByOrderByStartDateDesc()).thenReturn(List.of(openFy));
        when(sequenceService.nextOrCreate(anyString())).thenAnswer(inv -> (long) (savedJournals.size() + 1));

        for (Account a : List.of(cashAcc, vatInputAcc, apAcc, tdsAcc, rentExpAcc, openingEqAcc)) {
            when(accountRepo.findById(a.getId())).thenReturn(Optional.of(a));
            when(accountRepo.findByCode(a.getCode())).thenReturn(Optional.of(a));
        }

        when(jeRepo.save(any(JournalEntry.class))).thenAnswer(inv -> {
            JournalEntry je = inv.getArgument(0);
            if (je.getId() == null) {
                ReflectionTestUtils.setField(je, "id", (long) (savedJournals.size() + 100));
            }
            savedJournals.add(je);
            return je;
        });
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    private void authenticate(String... authorities) {
        var auths = java.util.Arrays.stream(authorities).map(SimpleGrantedAuthority::new).toList();
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("accountant", "pwd", auths));
    }

    private static Account acc(Long id, String code, String name, AccountType type, String sub, NormalBalance nb) {
        Account a = new Account();
        ReflectionTestUtils.setField(a, "id", id);
        // TenantContext.set(1L) is active for the whole test (see setUp()); a real Account row
        // always gets this stamped by @PrePersist, but a hand-built fixture never goes through
        // that, so it must be set here or TenantGuard.owned() (correctly) filters it out as not
        // belonging to the current tenant.
        ReflectionTestUtils.setField(a, "organizationId", 1L);
        a.setCode(code);
        a.setName(name);
        a.setAccountType(type);
        a.setSubType(sub);
        a.setNormalBalance(nb);
        a.setActive(true);
        a.setOpeningBalance(BigDecimal.ZERO);
        return a;
    }

    @Test
    void blocksDirectPostingWithoutAccountingPostPermission() {
        authenticate("PERM_ACCOUNTING_WRITE");
        JournalCreateRequest req = new JournalCreateRequest(
                VoucherType.JOURNAL, LocalDate.of(2026, 8, 1), "Test entry", null, null, true,
                List.of(
                        new JournalLineRequest(rentExpAcc.getId(), new BigDecimal("1000.00"), BigDecimal.ZERO, "Rent", "ADMIN"),
                        new JournalLineRequest(cashAcc.getId(), BigDecimal.ZERO, new BigDecimal("1000.00"), "Cash", "ADMIN")
                ));

        assertThatThrownBy(() -> service.createJournal(req))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).errorCode()).isEqualTo(ErrorCode.ACCESS_DENIED));
    }

    @Test
    void expenseApprovalSplitsRecoverableInputVatAndTdsProperly() {
        authenticate("PERM_ACCOUNTING_WRITE", "PERM_ACCOUNTING_POST");
        Expense exp = new Expense();
        ReflectionTestUtils.setField(exp, "id", 10L);
        exp.setExpenseNumber("EXP-208384-00001");
        exp.setExpenseDate(LocalDate.of(2026, 8, 10));
        exp.setVendorName("Nepal Biotech");
        exp.setCategoryAccount(rentExpAcc);
        exp.setSubtotal(new BigDecimal("10000.00"));
        exp.setVatAmount(new BigDecimal("1300.00"));
        exp.setVatRecoverable(true);
        exp.setTdsAmount(new BigDecimal("150.00"));
        exp.setTotalAmount(new BigDecimal("11300.00"));
        exp.setPaidAmount(BigDecimal.ZERO);
        exp.setStatus(ExpenseStatus.DRAFT);

        when(expenseRepo.findDetailedById(10L)).thenReturn(Optional.of(exp));

        ExpenseResponse res = service.approveExpense(10L);

        assertThat(res.status()).isEqualTo(ExpenseStatus.APPROVED);
        assertThat(res.remainingBalance()).isEqualByComparingTo("11150.00");
        assertThat(savedJournals).hasSize(1);
        JournalEntry je = savedJournals.get(0);
        assertThat(je.getTotalDebit()).isEqualByComparingTo("11300.00");
        assertThat(je.getTotalCredit()).isEqualByComparingTo("11300.00");
        // Verify 1150 VAT Input Credit got debited 1300 and Expense got debited 10000 (not 11300!)
        assertThat(je.getLines()).anyMatch(l -> l.getAccount().getCode().equals("5050")
                && l.getDebitAmount().compareTo(new BigDecimal("10000.00")) == 0);
        assertThat(je.getLines()).anyMatch(l -> l.getAccount().getCode().equals("1150")
                && l.getDebitAmount().compareTo(new BigDecimal("1300.00")) == 0);
        assertThat(je.getLines()).anyMatch(l -> l.getAccount().getCode().equals("2010")
                && l.getCreditAmount().compareTo(new BigDecimal("11150.00")) == 0);
        assertThat(je.getLines()).anyMatch(l -> l.getAccount().getCode().equals("2110")
                && l.getCreditAmount().compareTo(new BigDecimal("150.00")) == 0);
    }

    @Test
    void partialThenFinalExpensePaymentTracksStatusAndBlocksOverpay() {
        authenticate("PERM_ACCOUNTING_POST");
        Expense exp = new Expense();
        ReflectionTestUtils.setField(exp, "id", 11L);
        exp.setExpenseNumber("EXP-208384-00002");
        exp.setExpenseDate(LocalDate.of(2026, 8, 12));
        exp.setVendorName("Lab Supply House");
        exp.setCategoryAccount(rentExpAcc);
        exp.setSubtotal(new BigDecimal("5000.00"));
        exp.setVatAmount(BigDecimal.ZERO);
        exp.setTdsAmount(BigDecimal.ZERO);
        exp.setTotalAmount(new BigDecimal("5000.00"));
        exp.setPaidAmount(BigDecimal.ZERO);
        exp.setStatus(ExpenseStatus.APPROVED);
        when(expenseRepo.findDetailedById(11L)).thenReturn(Optional.of(exp));

        ExpenseResponse partial = service.payExpense(11L, new ExpensePayRequest(
                cashAcc.getId(), "CASH", new BigDecimal("2000.00"), LocalDate.of(2026, 8, 15), "CHQ-1"));
        assertThat(partial.status()).isEqualTo(ExpenseStatus.PARTIALLY_PAID);
        assertThat(partial.paidAmount()).isEqualByComparingTo("2000.00");
        assertThat(partial.remainingBalance()).isEqualByComparingTo("3000.00");

        assertThatThrownBy(() -> service.payExpense(11L, new ExpensePayRequest(
                cashAcc.getId(), "CASH", new BigDecimal("4000.00"), LocalDate.of(2026, 8, 16), "CHQ-2")))
                .isInstanceOf(ApiException.class);

        ExpenseResponse full = service.payExpense(11L, new ExpensePayRequest(
                cashAcc.getId(), "BANK_TRANSFER", new BigDecimal("3000.00"), LocalDate.of(2026, 8, 17), "IPS-99"));
        assertThat(full.status()).isEqualTo(ExpenseStatus.PAID);
        assertThat(full.remainingBalance()).isEqualByComparingTo("0.00");
    }

    @Test
    void reversalCreatesExactMirrorLinesSoNetEffectIsZero() {
        authenticate("PERM_ACCOUNTING_POST");
        JournalEntry orig = new JournalEntry();
        ReflectionTestUtils.setField(orig, "id", 50L);
        orig.setFiscalYear(openFy);
        orig.setVoucherNumber("JV-208384-000001");
        orig.setVoucherType(VoucherType.JOURNAL);
        orig.setEntryDate(LocalDate.of(2026, 8, 1));
        orig.setNarration("Original entry");
        orig.setStatus(JournalStatus.POSTED);
        orig.setTotalDebit(new BigDecimal("2500.00"));
        orig.setTotalCredit(new BigDecimal("2500.00"));

        JournalLine l1 = new JournalLine();
        l1.setLineNo(1);
        l1.setAccount(rentExpAcc);
        l1.setDebitAmount(new BigDecimal("2500.00"));
        l1.setCreditAmount(BigDecimal.ZERO);
        orig.addLine(l1);

        JournalLine l2 = new JournalLine();
        l2.setLineNo(2);
        l2.setAccount(cashAcc);
        l2.setDebitAmount(BigDecimal.ZERO);
        l2.setCreditAmount(new BigDecimal("2500.00"));
        orig.addLine(l2);

        when(jeRepo.findDetailedById(50L)).thenReturn(Optional.of(orig));

        JournalDetailResponse rev = service.reverseJournal(50L, "Duplicate");
        assertThat(orig.getStatus()).isEqualTo(JournalStatus.REVERSED);
        assertThat(orig.getReversedEntryId()).isEqualTo(rev.id());
        assertThat(rev.status()).isEqualTo(JournalStatus.POSTED);

        // Sum DR - CR across BOTH orig (REVERSED) and rev (POSTED) for Cash => must be exact 0.00!
        BigDecimal cashDr = l2.getDebitAmount().add(
                rev.lines().stream().filter(l -> l.accountCode().equals("1010")).map(JournalLineResponse::debitAmount).reduce(BigDecimal.ZERO, BigDecimal::add));
        BigDecimal cashCr = l2.getCreditAmount().add(
                rev.lines().stream().filter(l -> l.accountCode().equals("1010")).map(JournalLineResponse::creditAmount).reduce(BigDecimal.ZERO, BigDecimal::add));
        assertThat(cashDr.subtract(cashCr)).isEqualByComparingTo("0.00");
    }

    @Test
    void balanceOpeningBalancesSetsOpeningBalanceEquityToOffsetNetDebit() {
        cashAcc.setOpeningBalance(new BigDecimal("500000.00"));
        apAcc.setOpeningBalance(new BigDecimal("120000.00"));
        when(accountRepo.findAllByOrderByCodeAsc()).thenReturn(List.of(cashAcc, apAcc, openingEqAcc));

        AccountResponse offset = service.balanceOpeningBalances();
        assertThat(offset.code()).isEqualTo("3090");
        assertThat(offset.openingBalance()).isEqualByComparingTo("380000.00");
    }

    @Test
    void profitAndLossMatchesBalanceSheetWhenExpenseHasOpeningBalance() {
        Account revAcc = acc(7L, "4010", "Pathology Revenue", AccountType.INCOME, "OPERATING_REVENUE", NormalBalance.CREDIT);
        rentExpAcc.setOpeningBalance(new BigDecimal("29324.30"));
        openingEqAcc.setOpeningBalance(new BigDecimal("29324.30"));
        when(accountRepo.findAllByOrderByCodeAsc()).thenReturn(List.of(cashAcc, openingEqAcc, revAcc, rentExpAcc));

        JournalLineRepository.AccountMovement revMove = new JournalLineRepository.AccountMovement() {
            @Override public Long getAccountId() { return 7L; }
            @Override public BigDecimal getTotalDebit() { return BigDecimal.ZERO; }
            @Override public BigDecimal getTotalCredit() { return new BigDecimal("100000.00"); }
        };
        JournalLineRepository.AccountMovement cashMove = new JournalLineRepository.AccountMovement() {
            @Override public Long getAccountId() { return 1L; }
            @Override public BigDecimal getTotalDebit() { return new BigDecimal("100000.00"); }
            @Override public BigDecimal getTotalCredit() { return BigDecimal.ZERO; }
        };
        when(jlRepo.sumPostedByAccountBetween(any(), any(), anyBoolean())).thenReturn(List.of(revMove, cashMove));

        ProfitLossReport pl = service.profitAndLoss(openFy.getStartDate(), LocalDate.of(2026, 12, 25));
        BalanceSheetReport bs = service.balanceSheet(LocalDate.of(2026, 12, 25));

        assertThat(pl.totalExpense()).isEqualByComparingTo("29324.30");
        assertThat(pl.netProfit()).isEqualByComparingTo("70675.70");
        assertThat(bs.currentEarnings()).isEqualByComparingTo(pl.netProfit());
        assertThat(bs.balanced()).isTrue();
    }

    @Test
    void agingReportExcludesClientBilledInvoicesToPreventDoubleCounting() {
        np.com.lims.billing.entity.Invoice walkInInv = mock(np.com.lims.billing.entity.Invoice.class);
        when(walkInInv.isClientBilled()).thenReturn(false);
        when(walkInInv.balance()).thenReturn(new BigDecimal("5000.00"));
        when(walkInInv.payableAmount()).thenReturn(new BigDecimal("5000.00"));
        when(walkInInv.getAmountPaid()).thenReturn(BigDecimal.ZERO);
        when(walkInInv.getAmountRefunded()).thenReturn(BigDecimal.ZERO);
        when(walkInInv.getInvoiceNumber()).thenReturn("GMD-1");

        np.com.lims.billing.entity.Invoice b2bInv = mock(np.com.lims.billing.entity.Invoice.class);
        when(b2bInv.isClientBilled()).thenReturn(true);

        np.com.lims.pathologyops.entity.LabB2bPartner partner = new np.com.lims.pathologyops.entity.LabB2bPartner();
        partner.setCode("P1");
        partner.setName("Partner Lab");
        partner.setCurrentBalance(new BigDecimal("58022.50"));

        when(invoiceRepo.search(any(), any(), any(), eq(true), any(), any()))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of(walkInInv, b2bInv)));
        when(partnerRepo.findAllByOrderByNameAsc()).thenReturn(List.of(partner));
        when(expenseRepo.findByStatusInOrderByExpenseDateAsc(any())).thenReturn(List.of());

        AgingReport report = service.agingReport(LocalDate.of(2026, 12, 25));

        assertThat(report.receivableAging().totalDue()).isEqualByComparingTo("63022.50");
        assertThat(report.receivableAging().items()).hasSize(2);
    }
}
