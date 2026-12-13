package np.com.lims.accounting;

import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.*;
import np.com.lims.accounting.service.AccountingService;
import np.com.lims.billing.InvoiceRepository;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.pathologyops.repository.LabB2bPartnerRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class AccountingServiceTest {

    @Mock private FiscalYearRepository fiscalYearRepository;
    @Mock private AccountRepository accountRepository;
    @Mock private JournalEntryRepository journalEntryRepository;
    @Mock private JournalLineRepository journalLineRepository;
    @Mock private ExpenseRepository expenseRepository;
    @Mock private AccountingBridgeFailureRepository failureRepository;
    @Mock private InvoiceRepository invoiceRepository;
    @Mock private LabB2bPartnerRepository b2bPartnerRepository;
    @Mock private SequenceService sequenceService;
    @Mock private AuditService auditService;

    private AccountingService service;
    private FiscalYear openFy;
    private Account cashAcc;
    private Account revAcc;

    @BeforeEach
    void setUp() {
        TenantContext.set(2L);
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("accountant", "pwd",
                        List.of(new SimpleGrantedAuthority("PERM_ACCOUNTING_WRITE"),
                                new SimpleGrantedAuthority("PERM_ACCOUNTING_POST"))));
        service = new AccountingService(
                fiscalYearRepository, accountRepository, journalEntryRepository,
                journalLineRepository, expenseRepository, failureRepository,
                invoiceRepository, b2bPartnerRepository, sequenceService, auditService);

        openFy = new FiscalYear();
        openFy.setCode("2083/84");
        openFy.setName("FY 2083/84 BS");
        openFy.setStartDate(LocalDate.of(2026, 7, 16));
        openFy.setEndDate(LocalDate.of(2027, 7, 15));
        openFy.setCurrent(true);
        openFy.setClosed(false);

        cashAcc = new Account();
        cashAcc.setCode("1010");
        cashAcc.setName("Cash in Hand");
        cashAcc.setAccountType(AccountType.ASSET);
        cashAcc.setSubType("CASH");
        cashAcc.setNormalBalance(NormalBalance.DEBIT);
        cashAcc.setActive(true);

        revAcc = new Account();
        revAcc.setCode("4010");
        revAcc.setName("Pathology Revenue");
        revAcc.setAccountType(AccountType.INCOME);
        revAcc.setSubType("OPERATING_REVENUE");
        revAcc.setNormalBalance(NormalBalance.CREDIT);
        revAcc.setActive(true);

        // AccountingService reads every account through TenantGuard.owned(...), and organizationId
        // is normally stamped by @PrePersist — which never runs for a fixture that is not
        // persisted. Without this the guard sees null != 2 and the service reports the account as
        // missing, which is exactly how these tests failed once they could run at all.
        ReflectionTestUtils.setField(cashAcc, "organizationId", 2L);
        ReflectionTestUtils.setField(revAcc, "organizationId", 2L);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
        SecurityContextHolder.clearContext();
    }

    @Test
    void createJournal_rejectsUnbalancedVoucher() {
        when(fiscalYearRepository.count()).thenReturn(1L);
        when(accountRepository.count()).thenReturn(1L);
        when(fiscalYearRepository.findAllByOrderByStartDateDesc()).thenReturn(List.of(openFy));
        when(sequenceService.nextOrCreate(anyString())).thenReturn(1L);
        // No account stubs here on purpose: the balance check rejects the voucher before a single
        // account is loaded, and stubbing them would be strict-mode noise.

        JournalCreateRequest req = new JournalCreateRequest(
                VoucherType.JOURNAL,
                LocalDate.of(2026, 12, 8),
                "Test unbalanced",
                null, null, true,
                List.of(
                        new JournalLineRequest(1L, new BigDecimal("1000.00"), BigDecimal.ZERO, "DR", null),
                        new JournalLineRequest(2L, BigDecimal.ZERO, new BigDecimal("900.00"), "CR", null)
                )
        );

        assertThrows(ApiException.class, () -> service.createJournal(req));
        verify(journalEntryRepository, never()).save(any());
    }

    @Test
    void createJournal_acceptsBalancedVoucherAndPosts() {
        when(fiscalYearRepository.count()).thenReturn(1L);
        when(accountRepository.count()).thenReturn(1L);
        when(fiscalYearRepository.findAllByOrderByStartDateDesc()).thenReturn(List.of(openFy));
        when(sequenceService.nextOrCreate(anyString())).thenReturn(42L);
        when(accountRepository.findById(1L)).thenReturn(Optional.of(cashAcc));
        when(accountRepository.findById(2L)).thenReturn(Optional.of(revAcc));
        when(journalEntryRepository.save(any(JournalEntry.class))).thenAnswer(inv -> inv.getArgument(0));

        JournalCreateRequest req = new JournalCreateRequest(
                VoucherType.RECEIPT,
                LocalDate.of(2026, 12, 8),
                "Cash receipt",
                null, null, true,
                List.of(
                        new JournalLineRequest(1L, new BigDecimal("1500.00"), BigDecimal.ZERO, "Cash DR", null),
                        new JournalLineRequest(2L, BigDecimal.ZERO, new BigDecimal("1500.00"), "Rev CR", null)
                )
        );

        JournalDetailResponse res = service.createJournal(req);
        assertEquals(JournalStatus.POSTED, res.status());
        assertEquals("RV-208384-000042", res.voucherNumber());
        assertEquals(new BigDecimal("1500.00"), res.totalDebit());
        assertEquals(new BigDecimal("1500.00"), res.totalCredit());
        assertEquals(2, res.lines().size());
    }

    @Test
    void postJournal_rejectsClosedFiscalYear() {
        openFy.setClosed(true);
        JournalEntry je = new JournalEntry();
        je.setFiscalYear(openFy);
        je.setVoucherNumber("JV-208384-000001");
        je.setStatus(JournalStatus.DRAFT);
        je.setTotalDebit(new BigDecimal("500.00"));
        je.setTotalCredit(new BigDecimal("500.00"));

        when(journalEntryRepository.findDetailedById(10L)).thenReturn(Optional.of(je));

        assertThrows(ApiException.class, () -> service.postJournal(10L));
    }
}
