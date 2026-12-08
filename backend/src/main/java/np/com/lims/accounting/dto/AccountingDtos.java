package np.com.lims.accounting.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import np.com.lims.accounting.entity.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class AccountingDtos {

    private AccountingDtos() {}

    // --- Fiscal Year ---
    public record FiscalYearRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotNull LocalDate startDate,
            @NotNull LocalDate endDate
    ) {}

    public record FiscalYearResponse(
            Long id,
            String code,
            String name,
            LocalDate startDate,
            LocalDate endDate,
            boolean isCurrent,
            boolean isClosed,
            Instant closedAt,
            String closedBy
    ) {
        public static FiscalYearResponse from(FiscalYear fy) {
            return new FiscalYearResponse(
                    fy.getId(), fy.getCode(), fy.getName(),
                    fy.getStartDate(), fy.getEndDate(),
                    fy.isCurrent(), fy.isClosed(),
                    fy.getClosedAt(), fy.getClosedBy()
            );
        }
    }

    // --- Chart of Accounts ---
    public record AccountRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotNull AccountType accountType,
            @NotBlank String subType,
            NormalBalance normalBalance,
            Long parentId,
            BigDecimal openingBalance,
            String description
    ) {}

    public record AccountResponse(
            Long id,
            String code,
            String name,
            AccountType accountType,
            String subType,
            NormalBalance normalBalance,
            Long parentId,
            boolean isSystem,
            boolean active,
            BigDecimal openingBalance,
            String description
    ) {
        public static AccountResponse from(Account a) {
            return new AccountResponse(
                    a.getId(), a.getCode(), a.getName(),
                    a.getAccountType(), a.getSubType(), a.getNormalBalance(),
                    a.getParentId(), a.isSystem(), a.isActive(),
                    a.getOpeningBalance(), a.getDescription()
            );
        }
    }

    // --- Journal Vouchers ---
    public record JournalLineRequest(
            @NotNull Long accountId,
            @DecimalMin("0.00") BigDecimal debitAmount,
            @DecimalMin("0.00") BigDecimal creditAmount,
            String description,
            String departmentCode
    ) {}

    public record JournalCreateRequest(
            @NotNull VoucherType voucherType,
            @NotNull LocalDate entryDate,
            @NotBlank String narration,
            String referenceType,
            Long referenceId,
            boolean postImmediately,
            @NotEmpty @Valid List<JournalLineRequest> lines
    ) {}

    public record JournalLineResponse(
            Long id,
            int lineNo,
            Long accountId,
            String accountCode,
            String accountName,
            AccountType accountType,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            String description,
            String departmentCode
    ) {
        public static JournalLineResponse from(JournalLine l) {
            return new JournalLineResponse(
                    l.getId(), l.getLineNo(),
                    l.getAccount().getId(), l.getAccount().getCode(), l.getAccount().getName(),
                    l.getAccount().getAccountType(),
                    l.getDebitAmount(), l.getCreditAmount(),
                    l.getDescription(), l.getDepartmentCode()
            );
        }
    }

    public record JournalSummaryResponse(
            Long id,
            String fiscalYearCode,
            String voucherNumber,
            VoucherType voucherType,
            LocalDate entryDate,
            String referenceType,
            Long referenceId,
            String narration,
            JournalStatus status,
            BigDecimal totalDebit,
            BigDecimal totalCredit,
            Instant postedAt,
            String postedBy,
            String createdBy
    ) {
        public static JournalSummaryResponse from(JournalEntry j) {
            return new JournalSummaryResponse(
                    j.getId(),
                    j.getFiscalYear() != null ? j.getFiscalYear().getCode() : null,
                    j.getVoucherNumber(), j.getVoucherType(), j.getEntryDate(),
                    j.getReferenceType(), j.getReferenceId(),
                    j.getNarration(), j.getStatus(),
                    j.getTotalDebit(), j.getTotalCredit(),
                    j.getPostedAt(), j.getPostedBy(), j.getCreatedBy()
            );
        }
    }

    public record JournalDetailResponse(
            Long id,
            String fiscalYearCode,
            String voucherNumber,
            VoucherType voucherType,
            LocalDate entryDate,
            String referenceType,
            Long referenceId,
            String narration,
            JournalStatus status,
            BigDecimal totalDebit,
            BigDecimal totalCredit,
            Long reversedEntryId,
            Instant postedAt,
            String postedBy,
            String createdBy,
            List<JournalLineResponse> lines
    ) {
        public static JournalDetailResponse from(JournalEntry j) {
            return new JournalDetailResponse(
                    j.getId(),
                    j.getFiscalYear() != null ? j.getFiscalYear().getCode() : null,
                    j.getVoucherNumber(), j.getVoucherType(), j.getEntryDate(),
                    j.getReferenceType(), j.getReferenceId(),
                    j.getNarration(), j.getStatus(),
                    j.getTotalDebit(), j.getTotalCredit(),
                    j.getReversedEntryId(), j.getPostedAt(), j.getPostedBy(), j.getCreatedBy(),
                    j.getLines().stream().map(JournalLineResponse::from).toList()
            );
        }
    }

    // --- Expenses ---
    public record ExpenseRequest(
            @NotNull LocalDate expenseDate,
            @NotBlank String vendorName,
            String vendorPan,
            @NotNull Long categoryAccountId,
            Long paymentAccountId,
            @NotNull @DecimalMin("0.01") BigDecimal subtotal,
            @DecimalMin("0.00") BigDecimal vatAmount,
            @DecimalMin("0.00") BigDecimal tdsAmount,
            String paymentMethod,
            String billReference,
            String notes,
            boolean payImmediately
    ) {}

    public record ExpensePayRequest(
            @NotNull Long paymentAccountId,
            String paymentMethod
    ) {}

    public record ExpenseResponse(
            Long id,
            String expenseNumber,
            LocalDate expenseDate,
            String vendorName,
            String vendorPan,
            Long categoryAccountId,
            String categoryAccountCode,
            String categoryAccountName,
            Long paymentAccountId,
            String paymentAccountCode,
            String paymentAccountName,
            BigDecimal subtotal,
            BigDecimal vatAmount,
            BigDecimal tdsAmount,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            ExpenseStatus status,
            String paymentMethod,
            String billReference,
            String notes,
            Long journalEntryId,
            String approvedBy,
            Instant approvedAt
    ) {
        public static ExpenseResponse from(Expense e) {
            return new ExpenseResponse(
                    e.getId(), e.getExpenseNumber(), e.getExpenseDate(),
                    e.getVendorName(), e.getVendorPan(),
                    e.getCategoryAccount().getId(), e.getCategoryAccount().getCode(), e.getCategoryAccount().getName(),
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getId() : null,
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getCode() : null,
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getName() : null,
                    e.getSubtotal(), e.getVatAmount(), e.getTdsAmount(),
                    e.getTotalAmount(), e.getPaidAmount(), e.getStatus(),
                    e.getPaymentMethod(), e.getBillReference(), e.getNotes(),
                    e.getJournalEntryId(), e.getApprovedBy(), e.getApprovedAt()
            );
        }
    }

    // --- Financial Reports & Overview ---
    public record TrialBalanceRow(
            Long accountId,
            String code,
            String name,
            AccountType accountType,
            NormalBalance normalBalance,
            BigDecimal openingDebit,
            BigDecimal openingCredit,
            BigDecimal periodDebit,
            BigDecimal periodCredit,
            BigDecimal closingDebit,
            BigDecimal closingCredit
    ) {}

    public record TrialBalanceReport(
            LocalDate fromDate,
            LocalDate toDate,
            List<TrialBalanceRow> rows,
            BigDecimal totalOpeningDebit,
            BigDecimal totalOpeningCredit,
            BigDecimal totalPeriodDebit,
            BigDecimal totalPeriodCredit,
            BigDecimal totalClosingDebit,
            BigDecimal totalClosingCredit
    ) {}

    public record StatementRow(
            Long accountId,
            String code,
            String name,
            String subType,
            BigDecimal amount
    ) {}

    public record ProfitLossReport(
            LocalDate fromDate,
            LocalDate toDate,
            List<StatementRow> incomeRows,
            List<StatementRow> expenseRows,
            BigDecimal totalIncome,
            BigDecimal totalExpense,
            BigDecimal netProfit
    ) {}

    public record BalanceSheetReport(
            LocalDate asOfDate,
            List<StatementRow> assetRows,
            List<StatementRow> liabilityRows,
            List<StatementRow> equityRows,
            BigDecimal currentEarnings,
            BigDecimal totalAssets,
            BigDecimal totalLiabilities,
            BigDecimal totalEquityAndEarnings
    ) {}

    public record LedgerLineRow(
            Long journalEntryId,
            String voucherNumber,
            VoucherType voucherType,
            LocalDate entryDate,
            String narration,
            String lineDescription,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            BigDecimal runningBalance
    ) {}

    public record AccountLedgerReport(
            AccountResponse account,
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal openingBalance,
            BigDecimal closingBalance,
            List<LedgerLineRow> lines
    ) {}

    public record AccountingOverview(
            String currentFiscalYear,
            BigDecimal cashAndBankBalance,
            BigDecimal accountsReceivable,
            BigDecimal accountsPayable,
            BigDecimal periodIncome,
            BigDecimal periodExpense,
            BigDecimal netProfit,
            long draftVouchersCount,
            long pendingExpensesCount,
            List<JournalSummaryResponse> recentVouchers
    ) {}
}
