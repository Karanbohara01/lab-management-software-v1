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
import np.com.lims.pharmacy.entity.PharmacyPurchase;
import np.com.lims.pharmacy.entity.PharmacySale;
import np.com.lims.pharmacy.entity.PharmacySaleReturn;
import np.com.lims.pharmacy.entity.PharmacySupplierReturn;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.TransactionStatus;
import org.springframework.transaction.support.SimpleTransactionStatus;

import java.lang.reflect.Field;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Verifies balanced double-entry journal postings across all newly wired hospital modules:
 * OPD, IPD (deposits + final settlement), Radiology, Pharmacy (POS + VAT + COGS + Credit + Returns
 * + Supplier Returns + IPD-billed no-double-count), Lab Supplier Payments, Dental Specialist Payouts,
 * and Dental Prosthetics Lab Cases.
 */
@ExtendWith(MockitoExtension.class)
class AccountingBridgeAllModulesTest {

    private AccountingService acctService;
    private AccountRepository accRepo;
    private JournalEntryRepository jeRepo;
    private AccountingBridgeFailureRepository failRepo;
    private AccountingBridgeService bridge;
    private final Map<String, Account> accounts = new HashMap<>();

    @BeforeEach
    void setUp() throws Exception {
        acctService = mock(AccountingService.class);
        accRepo = mock(AccountRepository.class);
        jeRepo = mock(JournalEntryRepository.class);
        failRepo = mock(AccountingBridgeFailureRepository.class);

        PlatformTransactionManager txManager = new PlatformTransactionManager() {
            @Override public TransactionStatus getTransaction(TransactionDefinition definition) { return new SimpleTransactionStatus(); }
            @Override public void commit(TransactionStatus status) {}
            @Override public void rollback(TransactionStatus status) {}
        };
        bridge = new AccountingBridgeService(acctService, accRepo, jeRepo, failRepo, txManager);

        register(1010L, "1010", "Cash in Hand", AccountType.ASSET, NormalBalance.DEBIT);
        register(1020L, "1020", "Bank Accounts", AccountType.ASSET, NormalBalance.DEBIT);
        register(1030L, "1030", "Digital Wallets", AccountType.ASSET, NormalBalance.DEBIT);
        register(1100L, "1100", "Accounts Receivable", AccountType.ASSET, NormalBalance.DEBIT);
        register(1160L, "1160", "Employee Salary Advances", AccountType.ASSET, NormalBalance.DEBIT);
        register(1200L, "1200", "Pharmacy & Lab Inventory", AccountType.ASSET, NormalBalance.DEBIT);
        register(2010L, "2010", "Accounts Payable", AccountType.LIABILITY, NormalBalance.CREDIT);
        register(2100L, "2100", "VAT Payable", AccountType.LIABILITY, NormalBalance.CREDIT);
        register(2110L, "2110", "TDS Payable", AccountType.LIABILITY, NormalBalance.CREDIT);
        register(2400L, "2400", "Patient Advance Deposits", AccountType.LIABILITY, NormalBalance.CREDIT);
        register(4020L, "4020", "OPD Revenue", AccountType.INCOME, NormalBalance.CREDIT);
        register(4030L, "4030", "IPD Revenue", AccountType.INCOME, NormalBalance.CREDIT);
        register(4040L, "4040", "Pharmacy Revenue", AccountType.INCOME, NormalBalance.CREDIT);
        register(4050L, "4050", "Radiology Revenue", AccountType.INCOME, NormalBalance.CREDIT);
        register(5010L, "5010", "Pharmacy COGS", AccountType.EXPENSE, NormalBalance.DEBIT);
        register(5025L, "5025", "Dental Lab Cost", AccountType.EXPENSE, NormalBalance.DEBIT);
        register(5030L, "5030", "Staff Salaries & Benefits", AccountType.EXPENSE, NormalBalance.DEBIT);
        register(5045L, "5045", "Visiting Specialist Payouts", AccountType.EXPENSE, NormalBalance.DEBIT);

        lenient().when(jeRepo.findFirstByReferenceTypeAndReferenceIdAndStatusOrderByIdDesc(any(), any(), any()))
                .thenReturn(Optional.empty());
        lenient().when(accRepo.findByCode(anyString()))
                .thenAnswer(inv -> Optional.ofNullable(accounts.get(inv.getArgument(0))));
        lenient().when(accRepo.findByOrganizationIdAndCode(any(), anyString()))
                .thenAnswer(inv -> Optional.ofNullable(accounts.get(inv.getArgument(1))));
        lenient().when(acctService.ensureSystemAccount(anyString(), anyString(), any(), anyString(), any(), anyString()))
                .thenAnswer(inv -> accounts.get(inv.getArgument(0)));

        JournalDetailResponse ok = new JournalDetailResponse(901L, null, null, null, null,
                null, null, null, null, null, null, null, null, null, null, List.of());
        lenient().when(acctService.createSystemJournal(any())).thenReturn(ok);
    }

    @Test
    void opdAndRadiologyPaymentsPostBalancedCashToDepartmentRevenue() {
        bridge.onOpdFeeCollected(11L, "OPD-2026-00011", "Sita Rai", new BigDecimal("600.00"), "CASH");
        bridge.onRadiologyPaymentReceived(22L, "RAD-2026-00022", "Ram Thapa", new BigDecimal("2500.00"), "ESEWA");

        ArgumentCaptor<JournalCreateRequest> cap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService, times(2)).createSystemJournal(cap.capture());

        var opd = cap.getAllValues().get(0);
        assertBalanced(opd, "600.00");
        assertThat(opd.lines().get(0).accountId()).isEqualTo(1010L);
        assertThat(opd.lines().get(1).accountId()).isEqualTo(4020L);

        var rad = cap.getAllValues().get(1);
        assertBalanced(rad, "2500.00");
        assertThat(rad.lines().get(0).accountId()).isEqualTo(1030L);
        assertThat(rad.lines().get(1).accountId()).isEqualTo(4050L);
    }

    @Test
    void ipdDepositsAndFinalSettlementRecognizeRevenueWithoutDoubleCounting() {
        bridge.onIpdDepositReceived(101L, "IPD-RCPT-001", "IPD-2026-00001", "Hari Kc", new BigDecimal("10000.00"), "BANK_TRANSFER");
        // Final bill net 8500 against 10000 deposit -> applies 8500 from 2400 to 4030, leaving 1500 refundable in 2400
        bridge.onIpdBillSettled(501L, "IPD-INV-001", "IPD-2026-00001", "Hari Kc", new BigDecimal("8500.00"), new BigDecimal("10000.00"));

        ArgumentCaptor<JournalCreateRequest> cap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService, times(2)).createSystemJournal(cap.capture());

        var dep = cap.getAllValues().get(0);
        assertBalanced(dep, "10000.00");
        assertThat(dep.lines().get(0).accountId()).isEqualTo(1020L);
        assertThat(dep.lines().get(1).accountId()).isEqualTo(2400L);

        var settle = cap.getAllValues().get(1);
        assertBalanced(settle, "8500.00");
        assertThat(settle.lines().get(0).accountId()).isEqualTo(2400L);
        assertThat(settle.lines().get(0).debitAmount()).isEqualByComparingTo("8500.00");
        assertThat(settle.lines().get(1).accountId()).isEqualTo(4030L);
        assertThat(settle.lines().get(1).creditAmount()).isEqualByComparingTo("8500.00");
    }

    @Test
    void pharmacyRetailPostsRevenueVatArAndCogsWhileIpdBilledPostsOnlyCogs() throws Exception {
        // 1. Partial-paid retail sale with VAT: Net 1130 (Base 1000 + VAT 130), paid 500 cash -> 630 AR; COGS 620
        PharmacySale retail = new PharmacySale();
        setField(retail, "id", 301L);
        retail.setInvoiceNumber("PH-2083/84-000001");
        retail.setCustomerName("Walk-in");
        retail.setPaymentMethod("CASH");
        retail.setStatus("CREDIT_DUE");
        retail.setNetTotal(new BigDecimal("1130.00"));
        retail.setVatAmount(new BigDecimal("130.00"));
        retail.setPaidAmount(new BigDecimal("500.00"));

        bridge.onPharmacySaleDispensed(retail, new BigDecimal("620.00"));

        // 2. IPD-billed pharmacy sale: MUST post ONLY COGS (400), NEVER duplicate revenue!
        PharmacySale ipdSale = new PharmacySale();
        setField(ipdSale, "id", 302L);
        ipdSale.setInvoiceNumber("PH-2083/84-000002");
        ipdSale.setCustomerName("IPD Patient");
        ipdSale.setPaymentMethod("IPD_FOLIO");
        ipdSale.setStatus("BILLED_TO_IPD");
        ipdSale.setNetTotal(new BigDecimal("900.00"));
        ipdSale.setVatAmount(BigDecimal.ZERO);
        ipdSale.setPaidAmount(BigDecimal.ZERO);

        bridge.onPharmacySaleDispensed(ipdSale, new BigDecimal("400.00"));

        // 3. Subsequent collection on retail credit due
        bridge.onPharmacySalePaymentCollected(retail, new BigDecimal("630.00"), "KHALTI");

        ArgumentCaptor<JournalCreateRequest> cap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService, times(4)).createSystemJournal(cap.capture());

        var saleJe = cap.getAllValues().get(0);
        assertThat(saleJe.referenceType()).isEqualTo("PHARMACY_SALE");
        assertBalanced(saleJe, "1130.00");
        assertThat(saleJe.lines()).hasSize(4);

        var cogsJe = cap.getAllValues().get(1);
        assertThat(cogsJe.referenceType()).isEqualTo("PHARMACY_COGS");
        assertBalanced(cogsJe, "620.00");
        assertThat(cogsJe.lines().get(0).accountId()).isEqualTo(5010L);
        assertThat(cogsJe.lines().get(1).accountId()).isEqualTo(1200L);

        var ipdCogsOnly = cap.getAllValues().get(2);
        assertThat(ipdCogsOnly.referenceType()).isEqualTo("PHARMACY_COGS");
        assertBalanced(ipdCogsOnly, "400.00");

        var receiptJe = cap.getAllValues().get(3);
        assertThat(receiptJe.referenceType()).isEqualTo("PHARMACY_RECEIPT");
        assertBalanced(receiptJe, "630.00");
        assertThat(receiptJe.lines().get(0).accountId()).isEqualTo(1030L);
        assertThat(receiptJe.lines().get(1).accountId()).isEqualTo(1100L);
    }

    @Test
    void pharmacyReturnsSupplierPaymentAndDentalBridgesPostBalancedEntries() throws Exception {
        PharmacySaleReturn saleRet = new PharmacySaleReturn();
        setField(saleRet, "id", 401L);
        saleRet.setCreditNoteNumber("PCN-001");
        saleRet.setOriginalInvoiceNumber("PH-001");
        saleRet.setRefundMethod("CASH");
        saleRet.setNetRefundAmount(new BigDecimal("226.00"));
        saleRet.setVatAmount(new BigDecimal("26.00"));
        bridge.onPharmacySaleReturned(saleRet, new BigDecimal("110.00"));

        PharmacySupplierReturn supRet = new PharmacySupplierReturn();
        setField(supRet, "id", 402L);
        supRet.setDebitNoteNumber("PDN-001");
        supRet.setWholesalerName("MedDist Pvt Ltd");
        supRet.setTotalAmount(new BigDecimal("3500.00"));
        bridge.onPharmacySupplierReturned(supRet);

        bridge.onSupplierPaymentRecorded(501L, "Sahil Surgical", new BigDecimal("15000.00"),
                LocalDate.of(2026, 12, 26), "CHQ-8821", "Cheque settlement");

        bridge.onDentalSpecialistPayoutSettled(601L, "DPAY-001", "Dr. Aarav Sharma",
                new BigDecimal("12000.00"), "BANK_TRANSFER", LocalDate.of(2026, 12, 26));

        bridge.onDentalLabCaseReceived(701L, "DLAB-001", "Kathmandu Dental Lab",
                new BigDecimal("4500.00"), LocalDate.of(2026, 12, 26));

        PharmacyPurchase grn = new PharmacyPurchase();
        setField(grn, "id", 801L);
        grn.setPurchaseNumber("GRN-2026-0001");
        grn.setWholesalerInvoiceNo("WS-991");
        bridge.onPharmacyPurchasePaid(grn, new BigDecimal("20000.00"), new BigDecimal("300.00"), "BANK_TRANSFER", "IPS-55");

        bridge.onExitSettlementPaid(901L, "FNF-2026-0001", "Nurse Rita Shrestha", "IPD",
                new BigDecimal("50000.00"), new BigDecimal("5000.00"), new BigDecimal("1500.00"),
                new BigDecimal("43500.00"), "BANK_TRANSFER", LocalDate.of(2026, 12, 26));

        ArgumentCaptor<JournalCreateRequest> cap = ArgumentCaptor.forClass(JournalCreateRequest.class);
        verify(acctService, times(8)).createSystemJournal(cap.capture());

        assertBalanced(cap.getAllValues().get(0), "226.00");   // PHARMACY_SALE_RETURN
        assertBalanced(cap.getAllValues().get(1), "110.00");   // PHARMACY_RETURN_COGS
        assertBalanced(cap.getAllValues().get(2), "3500.00");  // PHARMACY_SUPPLIER_RETURN
        var supPay = cap.getAllValues().get(3);
        assertBalanced(supPay, "15000.00");
        assertThat(supPay.lines().get(0).accountId()).isEqualTo(2010L);
        assertThat(supPay.lines().get(1).accountId()).isEqualTo(1020L);
        var dentalPay = cap.getAllValues().get(4);
        assertBalanced(dentalPay, "12000.00");
        assertThat(dentalPay.lines().get(0).accountId()).isEqualTo(5045L);
        assertThat(dentalPay.lines().get(1).accountId()).isEqualTo(1020L);
        var dentalLab = cap.getAllValues().get(5);
        assertBalanced(dentalLab, "4500.00");
        assertThat(dentalLab.lines().get(0).accountId()).isEqualTo(5025L);
        assertThat(dentalLab.lines().get(1).accountId()).isEqualTo(2010L);
        var pharmPay = cap.getAllValues().get(6);
        assertBalanced(pharmPay, "20000.00");
        assertThat(pharmPay.lines()).hasSize(3);
        assertThat(pharmPay.lines().get(0).accountId()).isEqualTo(2010L);
        assertThat(pharmPay.lines().get(1).accountId()).isEqualTo(2110L);
        assertThat(pharmPay.lines().get(1).creditAmount()).isEqualByComparingTo("300.00");
        assertThat(pharmPay.lines().get(2).accountId()).isEqualTo(1020L);
        assertThat(pharmPay.lines().get(2).creditAmount()).isEqualByComparingTo("19700.00");
        var fnf = cap.getAllValues().get(7);
        assertBalanced(fnf, "50000.00");
        assertThat(fnf.lines()).hasSize(4);
        assertThat(fnf.lines().get(0).accountId()).isEqualTo(5030L);
        assertThat(fnf.lines().get(1).accountId()).isEqualTo(1160L);
        assertThat(fnf.lines().get(2).accountId()).isEqualTo(2110L);
        assertThat(fnf.lines().get(3).accountId()).isEqualTo(1020L);

        verify(failRepo, never()).save(any());
    }

    private void register(Long id, String code, String name, AccountType type, NormalBalance nb) throws Exception {
        Account a = new Account();
        setField(a, "id", id);
        a.setCode(code);
        a.setName(name);
        a.setAccountType(type);
        a.setNormalBalance(nb);
        accounts.put(code, a);
    }

    private static void assertBalanced(JournalCreateRequest req, String expected) {
        BigDecimal dr = req.lines().stream().map(JournalLineRequest::debitAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal cr = req.lines().stream().map(JournalLineRequest::creditAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        assertThat(dr).isEqualByComparingTo(expected);
        assertThat(cr).isEqualByComparingTo(expected);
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
