package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.JournalCreateRequest;
import np.com.lims.accounting.dto.AccountingDtos.JournalDetailResponse;
import np.com.lims.accounting.dto.AccountingDtos.JournalLineRequest;
import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.entity.AccountType;
import np.com.lims.accounting.entity.NormalBalance;
import np.com.lims.accounting.repository.AccountRepository;
import np.com.lims.accounting.repository.AccountingBridgeFailureRepository;
import np.com.lims.accounting.repository.JournalEntryRepository;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionEntryType;
import np.com.lims.commission.entity.CommissionPayout;
import org.junit.jupiter.api.Test;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class AccountingBridgeCommissionTest {

    @Test
    void postsBalanced3LineTdsPayoutAndReversingClawbackGl() throws Exception {
        AccountingService acctService = mock(AccountingService.class);
        AccountRepository accRepo = mock(AccountRepository.class);
        JournalEntryRepository jeRepo = mock(JournalEntryRepository.class);
        AccountingBridgeFailureRepository failRepo = mock(AccountingBridgeFailureRepository.class);

        // A real no-op manager rather than a mock: the bridge writes its failure rows through a
        // TransactionTemplate, and a mocked manager would hand it a null TransactionStatus.
        PlatformTransactionManager txManager = new PlatformTransactionManager() {
            @Override
            public TransactionStatus getTransaction(TransactionDefinition definition) {
                return new SimpleTransactionStatus();
            }

            @Override
            public void commit(TransactionStatus status) {
                // nothing to commit — this test holds no database
            }

            @Override
            public void rollback(TransactionStatus status) {
                // nothing to roll back
            }
        };

        AccountingBridgeService bridge =
                new AccountingBridgeService(acctService, accRepo, jeRepo, failRepo, txManager);

        Account payable2200 = makeAccount(22L, "2200", "Doctor Commission Payable", AccountType.LIABILITY, NormalBalance.CREDIT);
        Account exp5040 = makeAccount(54L, "5040", "Doctor Commission Expense", AccountType.EXPENSE, NormalBalance.DEBIT);
        Account tds2110 = makeAccount(21L, "2110", "TDS Payable", AccountType.LIABILITY, NormalBalance.CREDIT);
        Account bank1020 = makeAccount(12L, "1020", "Nabil Bank Current", AccountType.ASSET, NormalBalance.DEBIT);

        when(jeRepo.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(any(), any(), any())).thenReturn(Optional.empty());
        when(accRepo.findByCode("2200")).thenReturn(Optional.of(payable2200));
        when(accRepo.findByCode("5040")).thenReturn(Optional.of(exp5040));
        when(accRepo.findById(12L)).thenReturn(Optional.of(bank1020));
        when(acctService.ensureSystemAccount(eq("2110"), anyString(), any(), anyString(), any(), anyString())).thenReturn(tds2110);

        // A real record, not a mock: JournalDetailResponse is final, and only its id is read here.
        JournalDetailResponse postedJe = new JournalDetailResponse(777L, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, java.util.List.of());
        when(acctService.createSystemJournal(any())).thenReturn(postedJe);

        // 1. Payout with 15% TDS: DR 2200 = 10000, CR 2110 = 1500, CR 1020 = 8500
        CommissionPayout payout = CommissionPayout.recordWithTds(
                10L, "CMP-2026-0001", new BigDecimal("10000.00"), new BigDecimal("15.00"),
                PaymentMethod.BANK_TRANSFER, 12L, "1020 - Nabil Bank Current", "IPS-99", null, "accountant");
        setField(payout, "id", 55L);

        Long jeId = bridge.onCommissionPaid(payout, "Dr. Ram Sharma");
        assertThat(jeId).isEqualTo(777L);

        ArgumentCaptor<JournalCreateRequest> jeCap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService).createSystemJournal(jeCap.capture());
        var lines = jeCap.getValue().lines();
        assertThat(lines).hasSize(3);
        BigDecimal totalDr = lines.stream().map(JournalLineRequest::debitAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCr = lines.stream().map(JournalLineRequest::creditAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(totalDr).isEqualByComparingTo("10000.00");
        assertThat(totalCr).isEqualByComparingTo("10000.00");
        assertThat(lines.get(0).accountId()).isEqualTo(22L);
        assertThat(lines.get(0).debitAmount()).isEqualByComparingTo("10000.00");
        assertThat(lines.get(1).accountId()).isEqualTo(21L);
        assertThat(lines.get(1).creditAmount()).isEqualByComparingTo("1500.00");
        assertThat(lines.get(2).accountId()).isEqualTo(12L);
        assertThat(lines.get(2).creditAmount()).isEqualByComparingTo("8500.00");

        // 2. Negative Clawback entry: DR 2200 Payable / CR 5040 Expense
        CommissionEntry clawback = CommissionEntry.reversal(
                CommissionEntryType.CLAWBACK, 10L, 200L, "INV-1", 80L, "ORD-1", "Test Patient",
                new BigDecimal("3000.00"), new BigDecimal("10.00"), new BigDecimal("300.00"), "CANCEL:INV-1", "Cancelled");
        setField(clawback, "id", 56L);

        bridge.onCommissionEarned(clawback, "Dr. Ram Sharma");
        ArgumentCaptor<JournalCreateRequest> revCap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService, times(2)).createSystemJournal(revCap.capture());
        var revLines = revCap.getAllValues().get(1).lines();
        assertThat(revLines).hasSize(2);
        assertThat(revLines.get(0).accountId()).isEqualTo(22L);
        assertThat(revLines.get(0).debitAmount()).isEqualByComparingTo("300.00");
        assertThat(revLines.get(1).accountId()).isEqualTo(54L);
        assertThat(revLines.get(1).creditAmount()).isEqualByComparingTo("300.00");
    }

    private static Account makeAccount(Long id, String code, String name, AccountType type, NormalBalance nb) throws Exception {
        Account a = new Account();
        setField(a, "id", id);
        a.setCode(code);
        a.setName(name);
        a.setAccountType(type);
        a.setNormalBalance(nb);
        return a;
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
