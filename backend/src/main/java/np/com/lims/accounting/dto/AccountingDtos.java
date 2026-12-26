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

    public record FiscalYearLockRequest(
            LocalDate lockThroughDate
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
            String closedBy,
            Long closingJournalEntryId,
            LocalDate booksLockedThrough
    ) {
        public static FiscalYearResponse from(FiscalYear fy) {
            return new FiscalYearResponse(
                    fy.getId(), fy.getCode(), fy.getName(),
                    fy.getStartDate(), fy.getEndDate(),
                    fy.isCurrent(), fy.isClosed(),
                    fy.getClosedAt(), fy.getClosedBy(),
                    fy.getClosingJournalEntryId(),
                    fy.getBooksLockedThrough()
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
            String departmentCode,
            boolean reconciled,
            LocalDate reconciledDate,
            String bankStatementRef
    ) {
        public static JournalLineResponse from(JournalLine l) {
            return new JournalLineResponse(
                    l.getId(), l.getLineNo(),
                    l.getAccount().getId(), l.getAccount().getCode(), l.getAccount().getName(),
                    l.getAccount().getAccountType(),
                    l.getDebitAmount(), l.getCreditAmount(),
                    l.getDescription(), l.getDepartmentCode(),
                    l.isReconciled(), l.getReconciledDate(), l.getBankStatementRef()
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
            LocalDate dueDate,
            @NotBlank String vendorName,
            String vendorPan,
            @NotNull Long categoryAccountId,
            Long paymentAccountId,
            @NotNull @DecimalMin("0.01") BigDecimal subtotal,
            @DecimalMin("0.00") BigDecimal vatAmount,
            Boolean vatRecoverable,
            @DecimalMin("0.00") BigDecimal tdsAmount,
            String paymentMethod,
            String billReference,
            String notes,
            String attachmentFileName,
            String attachmentDataUri,
            boolean payImmediately
    ) {}

    public record ExpensePayRequest(
            @NotNull Long paymentAccountId,
            String paymentMethod,
            BigDecimal amount,
            LocalDate paymentDate,
            String paymentReference
    ) {
        public ExpensePayRequest(Long paymentAccountId, String paymentMethod) {
            this(paymentAccountId, paymentMethod, null, null, null);
        }
    }

    public record ExpenseResponse(
            Long id,
            String expenseNumber,
            LocalDate expenseDate,
            LocalDate dueDate,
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
            boolean vatRecoverable,
            BigDecimal tdsAmount,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal remainingBalance,
            ExpenseStatus status,
            String paymentMethod,
            String paymentReference,
            String billReference,
            String notes,
            String attachmentFileName,
            String attachmentDataUri,
            Long journalEntryId,
            String approvedBy,
            Instant approvedAt
    ) {
        public static ExpenseResponse from(Expense e) {
            BigDecimal netPayable = e.getTotalAmount().subtract(e.getTdsAmount());
            BigDecimal remaining = netPayable.subtract(e.getPaidAmount()).max(BigDecimal.ZERO);
            return new ExpenseResponse(
                    e.getId(), e.getExpenseNumber(), e.getExpenseDate(),
                    e.getDueDate() != null ? e.getDueDate() : e.getExpenseDate(),
                    e.getVendorName(), e.getVendorPan(),
                    e.getCategoryAccount().getId(), e.getCategoryAccount().getCode(), e.getCategoryAccount().getName(),
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getId() : null,
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getCode() : null,
                    e.getPaymentAccount() != null ? e.getPaymentAccount().getName() : null,
                    e.getSubtotal(), e.getVatAmount(), e.isVatRecoverable(), e.getTdsAmount(),
                    e.getTotalAmount(), e.getPaidAmount(),
                    e.getStatus() == ExpenseStatus.CANCELLED ? BigDecimal.ZERO : remaining,
                    e.getStatus(),
                    e.getPaymentMethod(), e.getPaymentReference(), e.getBillReference(), e.getNotes(),
                    e.getAttachmentFileName(), e.getAttachmentDataUri(),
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
            BigDecimal totalClosingCredit,
            boolean balanced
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
            BigDecimal totalEquityAndEarnings,
            boolean balanced,
            BigDecimal difference
    ) {}

    public record LedgerLineRow(
            Long lineId,
            Long journalEntryId,
            String voucherNumber,
            VoucherType voucherType,
            LocalDate entryDate,
            String narration,
            String lineDescription,
            BigDecimal debitAmount,
            BigDecimal creditAmount,
            BigDecimal runningBalance,
            boolean reconciled,
            LocalDate reconciledDate,
            String bankStatementRef
    ) {}

    public record AccountLedgerReport(
            AccountResponse account,
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal openingBalance,
            BigDecimal closingBalance,
            List<LedgerLineRow> lines
    ) {}

    // --- Enterprise CA & IRD Reports ---

    public record DepartmentPlRow(
            String departmentCode,
            BigDecimal revenue,
            BigDecimal expense,
            BigDecimal netProfit,
            BigDecimal marginPercent
    ) {}

    public record DepartmentPlReport(
            LocalDate fromDate,
            LocalDate toDate,
            List<DepartmentPlRow> rows,
            BigDecimal totalRevenue,
            BigDecimal totalExpense,
            BigDecimal totalNetProfit
    ) {}

    public record CashFlowLine(
            String section,
            String label,
            BigDecimal amount
    ) {}

    public record CashFlowReport(
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal openingCash,
            List<CashFlowLine> operatingLines,
            BigDecimal netOperating,
            List<CashFlowLine> investingLines,
            BigDecimal netInvesting,
            List<CashFlowLine> financingLines,
            BigDecimal netFinancing,
            BigDecimal netChangeInCash,
            BigDecimal closingCash
    ) {}

    public record AgingItemRow(
            String partyType,
            String referenceNumber,
            String partyName,
            LocalDate billDate,
            LocalDate dueDate,
            long daysOverdue,
            String bucket,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            BigDecimal balanceDue
    ) {}

    public record AgingSummary(
            BigDecimal current0To30,
            BigDecimal days31To60,
            BigDecimal days61To90,
            BigDecimal over90Days,
            BigDecimal totalDue,
            List<AgingItemRow> items
    ) {}

    public record AgingReport(
            LocalDate asOfDate,
            AgingSummary receivableAging,
            AgingSummary payableAging
    ) {}

    public record TdsRegisterRow(
            Long expenseId,
            String expenseNumber,
            LocalDate expenseDate,
            String vendorName,
            String vendorPan,
            String billReference,
            BigDecimal grossAmount,
            BigDecimal vatAmount,
            BigDecimal tdsAmount,
            BigDecimal netPayable,
            String status
    ) {}

    public record InputVatRegisterRow(
            String sourceType,
            String referenceNumber,
            LocalDate billDate,
            String vendorName,
            String vendorPan,
            String billReference,
            BigDecimal taxableAmount,
            BigDecimal vatAmount,
            BigDecimal totalAmount,
            boolean recoverableItc
    ) {}

    public record TaxSummaryReport(
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal outputVatCollected,
            BigDecimal inputVatCredit,
            BigDecimal netVatPayable,
            BigDecimal vendorTdsWithheld,
            BigDecimal payrollTdsWithheld,
            BigDecimal totalTdsPayable,
            List<TdsRegisterRow> tdsRegister,
            List<InputVatRegisterRow> vatPurchaseRegister
    ) {
        public TaxSummaryReport(
                LocalDate fromDate,
                LocalDate toDate,
                BigDecimal outputVatCollected,
                BigDecimal inputVatCredit,
                BigDecimal netVatPayable,
                BigDecimal vendorTdsWithheld,
                BigDecimal payrollTdsWithheld,
                BigDecimal totalTdsPayable,
                List<TdsRegisterRow> tdsRegister) {
            this(fromDate, toDate, outputVatCollected, inputVatCredit, netVatPayable,
                    vendorTdsWithheld, payrollTdsWithheld, totalTdsPayable, tdsRegister, List.of());
        }
    }

    public record ReconcileToggleRequest(
            @NotNull Long lineId,
            boolean reconciled,
            LocalDate reconciledDate,
            String bankStatementRef
    ) {}

    public record BankReconciliationReport(
            AccountResponse account,
            LocalDate asOfDate,
            BigDecimal bookBalance,
            BigDecimal clearedBalance,
            BigDecimal unclearedDeposits,
            BigDecimal unclearedPayments,
            long reconciledCount,
            long unreconciledCount,
            List<LedgerLineRow> lines
    ) {}

    public record BridgeFailureResponse(
            Long id,
            String sourceModule,
            String referenceType,
            Long referenceId,
            String referenceLabel,
            BigDecimal amount,
            String errorMessage,
            boolean resolved,
            Instant createdAt
    ) {
        public static BridgeFailureResponse from(AccountingBridgeFailure f) {
            return new BridgeFailureResponse(
                    f.getId(), f.getSourceModule(), f.getReferenceType(), f.getReferenceId(),
                    f.getReferenceLabel(), f.getAmount(), f.getErrorMessage(),
                    f.isResolved(), f.getCreatedAt()
            );
        }
    }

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
            BigDecimal openingBalanceDifference,
            long unresolvedBridgeFailures,
            List<JournalSummaryResponse> recentVouchers
    ) {}

    // --- Executive Financial Analytics ---

    public record MonthlyTrendPoint(
            String monthKey,
            String label,
            BigDecimal income,
            BigDecimal expense,
            BigDecimal netProfit
    ) {}

    public record LiquidityAccountPoint(
            Long accountId,
            String code,
            String name,
            String subType,
            BigDecimal balance
    ) {}

    public record CategoryBreakdownPoint(
            Long accountId,
            String code,
            String name,
            BigDecimal amount,
            BigDecimal percent
    ) {}

    public record AccountingAnalyticsResponse(
            int months,
            String fiscalYearCode,
            BigDecimal totalCashAndBank,
            BigDecimal ytdIncome,
            BigDecimal ytdExpense,
            BigDecimal ytdNetProfit,
            List<MonthlyTrendPoint> monthlyTrend,
            List<LiquidityAccountPoint> liquidityAccounts,
            List<CategoryBreakdownPoint> incomeBreakdown,
            List<CategoryBreakdownPoint> expenseBreakdown
    ) {}

    // --- Cashier Shift Handover & Z-Report ---

    public record OpenShiftRequest(
            @NotBlank String counterName,
            @NotNull BigDecimal openingFloat,
            String notes
    ) {}

    public record CloseShiftRequest(
            @NotNull BigDecimal countedCash,
            String denominationsJson,
            Boolean postVarianceJournal,
            String notes
    ) {}

    public record CashierShiftResponse(
            Long id,
            String shiftNumber,
            String counterName,
            String cashierUsername,
            String cashierName,
            Instant openedAt,
            Instant closedAt,
            String status,
            BigDecimal openingFloat,
            BigDecimal expectedCash,
            BigDecimal expectedBank,
            BigDecimal expectedWallet,
            BigDecimal countedCash,
            BigDecimal varianceAmount,
            String denominationsJson,
            Long varianceJournalId,
            String verifiedBy,
            Instant verifiedAt,
            String notes
    ) {
        public static CashierShiftResponse from(CashierShift s) {
            return new CashierShiftResponse(
                    s.getId(), s.getShiftNumber(), s.getCounterName(),
                    s.getCashierUsername(), s.getCashierName(),
                    s.getOpenedAt(), s.getClosedAt(), s.getStatus(),
                    s.getOpeningFloat(), s.getExpectedCash(), s.getExpectedBank(), s.getExpectedWallet(),
                    s.getCountedCash(), s.getVarianceAmount(), s.getDenominationsJson(),
                    s.getVarianceJournalId(), s.getVerifiedBy(), s.getVerifiedAt(), s.getNotes()
            );
        }
    }

    // --- Fixed Asset Register & Nepal Pool Depreciation ---

    public record FixedAssetRequest(
            @NotBlank String name,
            @NotBlank String depreciationPool,
            BigDecimal depreciationRate,
            @NotNull LocalDate purchaseDate,
            @NotNull BigDecimal purchaseCost,
            BigDecimal salvageValue,
            String departmentCode,
            String vendorName,
            String serialNumber,
            Boolean capitalizeToGl,
            String paymentMethod,
            String notes
    ) {}

    public record RunDepreciationRequest(
            LocalDate asOfDate,
            Integer months
    ) {}

    public record DisposeAssetRequest(
            LocalDate disposedDate,
            @NotNull BigDecimal disposalValue,
            String paymentMethod,
            String notes
    ) {}

    public record FixedAssetResponse(
            Long id,
            String assetCode,
            String name,
            String depreciationPool,
            BigDecimal depreciationRate,
            LocalDate purchaseDate,
            BigDecimal purchaseCost,
            BigDecimal salvageValue,
            BigDecimal accumulatedDepreciation,
            BigDecimal netBookValue,
            LocalDate lastDepreciationDate,
            String departmentCode,
            String vendorName,
            String serialNumber,
            String status,
            LocalDate disposedDate,
            BigDecimal disposalValue,
            String notes
    ) {
        public static FixedAssetResponse from(FixedAsset a) {
            return new FixedAssetResponse(
                    a.getId(), a.getAssetCode(), a.getName(),
                    a.getDepreciationPool(), a.getDepreciationRate(),
                    a.getPurchaseDate(), a.getPurchaseCost(), a.getSalvageValue(),
                    a.getAccumulatedDepreciation(), a.getNetBookValue(), a.getLastDepreciationDate(),
                    a.getDepartmentCode(), a.getVendorName(), a.getSerialNumber(),
                    a.getStatus(), a.getDisposedDate(), a.getDisposalValue(), a.getNotes()
            );
        }
    }

    public record FixedAssetSummaryResponse(
            BigDecimal totalPurchaseCost,
            BigDecimal totalAccumulatedDepreciation,
            BigDecimal totalNetBookValue,
            int activeCount,
            List<FixedAssetResponse> assets
    ) {}

    public record DepreciationRunResult(
            LocalDate runDate,
            int months,
            int assetsDepreciated,
            BigDecimal totalDepreciationPosted,
            Long journalEntryId
    ) {}

    // --- Budgets vs Actuals ---

    public record BudgetRequest(
            Long fiscalYearId,
            @NotNull Long accountId,
            String departmentCode,
            Integer periodMonth,
            @NotNull BigDecimal budgetAmount,
            String notes
    ) {}

    public record BudgetVsActualRow(
            Long id,
            Long fiscalYearId,
            Long accountId,
            String accountCode,
            String accountName,
            AccountType accountType,
            String departmentCode,
            int periodMonth,
            BigDecimal budgetAmount,
            BigDecimal actualAmount,
            BigDecimal varianceAmount,
            BigDecimal utilizationPct,
            String status,
            String notes
    ) {}

    // --- Recurring Expenses ---

    public record RecurringExpenseRequest(
            @NotBlank String templateName,
            @NotBlank String vendorName,
            String vendorPan,
            @NotNull Long expenseAccountId,
            String departmentCode,
            @NotNull BigDecimal subtotal,
            boolean vatApplicable,
            BigDecimal tdsRate,
            String frequency,
            Integer dayOfMonth,
            LocalDate nextRunDate,
            String notes
    ) {}

    public record RecurringExpenseResponse(
            Long id,
            String templateName,
            String vendorName,
            String vendorPan,
            Long expenseAccountId,
            String expenseAccountLabel,
            String departmentCode,
            BigDecimal subtotal,
            boolean vatApplicable,
            BigDecimal vatAmount,
            BigDecimal tdsRate,
            BigDecimal tdsAmount,
            BigDecimal totalAmount,
            String frequency,
            int dayOfMonth,
            LocalDate nextRunDate,
            LocalDate lastRunDate,
            boolean active,
            boolean dueNow,
            String notes
    ) {}
}
