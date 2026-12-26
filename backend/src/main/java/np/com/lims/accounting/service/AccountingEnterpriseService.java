package np.com.lims.accounting.service;

import np.com.lims.accounting.dto.AccountingDtos.*;
import np.com.lims.accounting.entity.*;
import np.com.lims.accounting.repository.*;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.*;

/**
 * Enterprise CFO extensions: Cashier Shift Z-Reports, Fixed Asset Register & Nepal Income Tax Act
 * Pool Depreciation (Pools A/B/C/D), Department Budgets vs Actuals, and Recurring Expenses.
 */
@Service
@Transactional
public class AccountingEnterpriseService {

    private static final String MODULE = "ACCOUNTING";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final BigDecimal VAT_RATE = new BigDecimal("0.13");

    private final AccountingService accountingService;
    private final AccountRepository accountRepository;
    private final FiscalYearRepository fiscalYearRepository;
    private final JournalLineRepository journalLineRepository;
    private final CashierShiftRepository shiftRepository;
    private final FixedAssetRepository assetRepository;
    private final AccountBudgetRepository budgetRepository;
    private final RecurringExpenseRepository recurringExpenseRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;

    public AccountingEnterpriseService(
            AccountingService accountingService,
            AccountRepository accountRepository,
            FiscalYearRepository fiscalYearRepository,
            JournalLineRepository journalLineRepository,
            CashierShiftRepository shiftRepository,
            FixedAssetRepository assetRepository,
            AccountBudgetRepository budgetRepository,
            RecurringExpenseRepository recurringExpenseRepository,
            SequenceService sequenceService,
            AuditService auditService) {
        this.accountingService = accountingService;
        this.accountRepository = accountRepository;
        this.fiscalYearRepository = fiscalYearRepository;
        this.journalLineRepository = journalLineRepository;
        this.shiftRepository = shiftRepository;
        this.assetRepository = assetRepository;
        this.budgetRepository = budgetRepository;
        this.recurringExpenseRepository = recurringExpenseRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
    }

    // ==================== CASHIER SHIFT HANDOVER & Z-REPORT ====================

    @Transactional(readOnly = true)
    public List<CashierShiftResponse> listShifts() {
        List<CashierShift> shifts = shiftRepository.findTop50ByOrderByOpenedAtDesc();
        Instant now = Instant.now();
        return shifts.stream().map(s -> {
            if ("OPEN".equals(s.getStatus())) {
                BigDecimal[] live = computeShiftFlows(s.getOpenedAt(), now);
                BigDecimal expCash = s.getOpeningFloat().add(live[0]);
                return new CashierShiftResponse(
                        s.getId(), s.getShiftNumber(), s.getCounterName(),
                        s.getCashierUsername(), s.getCashierName(),
                        s.getOpenedAt(), s.getClosedAt(), s.getStatus(),
                        s.getOpeningFloat(), expCash, live[1], live[2],
                        s.getCountedCash(), s.getVarianceAmount(), s.getDenominationsJson(),
                        s.getVarianceJournalId(), s.getVerifiedBy(), s.getVerifiedAt(), s.getNotes()
                );
            }
            return CashierShiftResponse.from(s);
        }).toList();
    }

    public CashierShiftResponse openShift(OpenShiftRequest req) {
        String username = CurrentUser.username();
        if (shiftRepository.findFirstByCashierUsernameAndStatusOrderByOpenedAtDesc(username, "OPEN").isPresent()) {
            throw ApiException.conflict("You already have an open cashier shift. Close it before opening a new shift.");
        }
        BigDecimal floatAmt = req.openingFloat() != null ? req.openingFloat().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        int year = LocalDate.now().getYear();
        String num = sequenceService.nextOrCreateFormatted("ACC_SHIFT_" + year, "SHF-" + year + "-%04d");

        CashierShift s = new CashierShift();
        s.setShiftNumber(num);
        s.setCounterName(req.counterName().trim());
        s.setCashierUsername(username);
        s.setCashierName(username);
        s.setOpenedAt(Instant.now());
        s.setStatus("OPEN");
        s.setOpeningFloat(floatAmt);
        s.setExpectedCash(floatAmt);
        s.setNotes(req.notes());
        CashierShift saved = shiftRepository.save(s);

        auditService.record(MODULE, "SHIFT_OPEN", "CashierShift", saved.getId(),
                "Opened cashier shift " + num + " at " + saved.getCounterName() + " with float " + floatAmt, null, saved);
        return CashierShiftResponse.from(saved);
    }

    public CashierShiftResponse closeShift(Long id, CloseShiftRequest req) {
        CashierShift s = TenantGuard.owned(shiftRepository.findById(id), CashierShift::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("CashierShift", id));
        if (!"OPEN".equals(s.getStatus())) {
            throw ApiException.conflict("Shift " + s.getShiftNumber() + " is already " + s.getStatus());
        }
        Instant now = Instant.now();
        BigDecimal[] flows = computeShiftFlows(s.getOpenedAt(), now);
        BigDecimal expectedCash = s.getOpeningFloat().add(flows[0]);
        BigDecimal counted = req.countedCash().max(BigDecimal.ZERO);
        BigDecimal variance = counted.subtract(expectedCash);

        s.setClosedAt(now);
        s.setExpectedCash(expectedCash);
        s.setExpectedBank(flows[1]);
        s.setExpectedWallet(flows[2]);
        s.setCountedCash(counted);
        s.setVarianceAmount(variance);
        s.setDenominationsJson(req.denominationsJson());
        if (req.notes() != null && !req.notes().isBlank()) {
            s.setNotes(req.notes().trim());
        }
        s.setStatus("CLOSED");

        if (variance.signum() != 0 && Boolean.TRUE.equals(req.postVarianceJournal())) {
            accountingService.ensureInitialized();
            Account cashAcc = findAccount("1010")
                    .orElseThrow(() -> ApiException.badRequest("Cash in Hand (1010) account not found"));
            Account varianceAcc = accountingService.ensureSystemAccount(
                    "5075", "Cash Over / Short Variance", AccountType.EXPENSE, "OPERATING_EXPENSE",
                    NormalBalance.DEBIT, "Cashier shift drawer shortage/overage adjustments");
            BigDecimal absVar = variance.abs();
            boolean shortage = variance.signum() < 0;
            List<JournalLineRequest> lines = shortage
                    ? List.of(
                            new JournalLineRequest(varianceAcc.getId(), absVar, BigDecimal.ZERO,
                                    "Cash drawer shortage on " + s.getShiftNumber(), "ADMIN"),
                            new JournalLineRequest(cashAcc.getId(), BigDecimal.ZERO, absVar,
                                    "Adjust cash drawer to counted balance (" + s.getShiftNumber() + ")", "ADMIN"))
                    : List.of(
                            new JournalLineRequest(cashAcc.getId(), absVar, BigDecimal.ZERO,
                                    "Cash drawer overage on " + s.getShiftNumber(), "ADMIN"),
                            new JournalLineRequest(varianceAcc.getId(), BigDecimal.ZERO, absVar,
                                    "Cash over/short credit (" + s.getShiftNumber() + ")", "ADMIN"));
            JournalDetailResponse je = accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    LocalDate.now(),
                    "Cashier shift " + s.getShiftNumber() + (shortage ? " cash shortage" : " cash overage")
                            + " (" + s.getCounterName() + ")",
                    "CASHIER_SHIFT",
                    s.getId(),
                    true,
                    lines
            ));
            s.setVarianceJournalId(je.id());
        }

        CashierShift saved = shiftRepository.save(s);
        auditService.record(MODULE, "SHIFT_CLOSE", "CashierShift", saved.getId(),
                "Closed cashier shift " + saved.getShiftNumber() + ": expected=" + expectedCash
                        + ", counted=" + counted + ", variance=" + variance, null, saved);
        return CashierShiftResponse.from(saved);
    }

    public CashierShiftResponse verifyShift(Long id) {
        CashierShift s = TenantGuard.owned(shiftRepository.findById(id), CashierShift::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("CashierShift", id));
        if (!"CLOSED".equals(s.getStatus())) {
            throw ApiException.conflict("Only closed shifts can be verified by a supervisor.");
        }
        s.setStatus("VERIFIED");
        s.setVerifiedBy(CurrentUser.username());
        s.setVerifiedAt(Instant.now());
        CashierShift saved = shiftRepository.save(s);
        auditService.record(MODULE, "SHIFT_VERIFY", "CashierShift", saved.getId(),
                "Supervisor verified shift " + saved.getShiftNumber(), null, saved);
        return CashierShiftResponse.from(saved);
    }

    private BigDecimal[] computeShiftFlows(Instant from, Instant to) {
        BigDecimal cash = BigDecimal.ZERO;
        BigDecimal bank = BigDecimal.ZERO;
        BigDecimal wallet = BigDecimal.ZERO;
        for (var row : journalLineRepository.sumCashFlowsBetweenInstants(from, to)) {
            BigDecimal net = row.getTotalDebit().subtract(row.getTotalCredit());
            switch (row.getAccountCode()) {
                case "1010" -> cash = net;
                case "1020" -> bank = net;
                case "1030" -> wallet = net;
            }
        }
        return new BigDecimal[]{cash, bank, wallet};
    }

    // ==================== FIXED ASSETS & NEPAL POOL DEPRECIATION ====================

    @Transactional(readOnly = true)
    public FixedAssetSummaryResponse listFixedAssets() {
        List<FixedAsset> list = assetRepository.findAllByOrderByPurchaseDateDescIdDesc();
        BigDecimal totalCost = BigDecimal.ZERO;
        BigDecimal totalAcc = BigDecimal.ZERO;
        BigDecimal totalNbv = BigDecimal.ZERO;
        int active = 0;
        for (FixedAsset a : list) {
            if (!"DISPOSED".equals(a.getStatus())) {
                totalCost = totalCost.add(a.getPurchaseCost());
                totalAcc = totalAcc.add(a.getAccumulatedDepreciation());
                totalNbv = totalNbv.add(a.getNetBookValue());
                if ("ACTIVE".equals(a.getStatus())) active++;
            }
        }
        return new FixedAssetSummaryResponse(
                totalCost, totalAcc, totalNbv, active,
                list.stream().map(FixedAssetResponse::from).toList()
        );
    }

    public FixedAssetResponse createFixedAsset(FixedAssetRequest req) {
        if (req.purchaseCost() == null || req.purchaseCost().signum() <= 0) {
            throw ApiException.badRequest("Purchase cost must be greater than zero");
        }
        String pool = req.depreciationPool().trim().toUpperCase();
        BigDecimal rate = req.depreciationRate() != null && req.depreciationRate().signum() > 0
                ? req.depreciationRate()
                : defaultPoolRate(pool);
        BigDecimal salvage = req.salvageValue() != null ? req.salvageValue().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        if (salvage.compareTo(req.purchaseCost()) >= 0) {
            throw ApiException.badRequest("Salvage value must be less than purchase cost");
        }
        String code = sequenceService.nextOrCreateFormatted("ACC_FIXED_ASSET", "FA-%04d");

        FixedAsset a = new FixedAsset();
        a.setAssetCode(code);
        a.setName(req.name().trim());
        a.setDepreciationPool(pool);
        a.setDepreciationRate(rate);
        a.setPurchaseDate(req.purchaseDate());
        a.setPurchaseCost(req.purchaseCost());
        a.setSalvageValue(salvage);
        a.setAccumulatedDepreciation(BigDecimal.ZERO);
        a.setNetBookValue(req.purchaseCost());
        a.setDepartmentCode(req.departmentCode() != null && !req.departmentCode().isBlank()
                ? req.departmentCode().trim().toUpperCase() : "ADMIN");
        a.setVendorName(req.vendorName());
        a.setSerialNumber(req.serialNumber());
        a.setStatus("ACTIVE");
        a.setNotes(req.notes());
        FixedAsset saved = assetRepository.save(a);

        if (Boolean.TRUE.equals(req.capitalizeToGl())) {
            accountingService.ensureInitialized();
            Account assetAcc = findAccount("1500")
                    .orElseGet(() -> accountingService.ensureSystemAccount(
                            "1500", "Medical Equipment & Fixed Assets", AccountType.ASSET, "FIXED_ASSET",
                            NormalBalance.DEBIT, "Analyzers, imaging machines, dental chairs, furniture"));
            String creditCode = switch ((req.paymentMethod() != null ? req.paymentMethod() : "BANK_TRANSFER").toUpperCase()) {
                case "CASH" -> "1010";
                case "AP", "CREDIT" -> "2010";
                case "WALLET", "DIGITAL_WALLET" -> "1030";
                default -> "1020";
            };
            Account creditAcc = findAccount(creditCode)
                    .orElseThrow(() -> ApiException.badRequest("Funding account " + creditCode + " not found"));
            accountingService.createSystemJournal(new JournalCreateRequest(
                    VoucherType.JOURNAL,
                    saved.getPurchaseDate(),
                    "Capitalize fixed asset " + saved.getAssetCode() + ": " + saved.getName(),
                    "FIXED_ASSET_CAP",
                    saved.getId(),
                    true,
                    List.of(
                            new JournalLineRequest(assetAcc.getId(), saved.getPurchaseCost(), BigDecimal.ZERO,
                                    "Capitalize " + saved.getAssetCode() + " (" + pool + ")", saved.getDepartmentCode()),
                            new JournalLineRequest(creditAcc.getId(), BigDecimal.ZERO, saved.getPurchaseCost(),
                                    "Asset acquisition funding: " + saved.getName(), saved.getDepartmentCode())
                    )
            ));
        }

        auditService.record(MODULE, "ASSET_CREATE", "FixedAsset", saved.getId(),
                "Registered fixed asset " + saved.getAssetCode() + " (" + saved.getName() + ", " + pool + " @ " + rate + "%)",
                null, saved);
        return FixedAssetResponse.from(saved);
    }

    public DepreciationRunResult runDepreciation(RunDepreciationRequest req) {
        LocalDate runDate = req != null && req.asOfDate() != null ? req.asOfDate() : LocalDate.now();
        int months = (req != null && req.months() != null && req.months() >= 1 && req.months() <= 12) ? req.months() : 1;

        List<FixedAsset> activeAssets = assetRepository.findByStatusOrderByPurchaseDateAsc("ACTIVE");
        if (activeAssets.isEmpty()) {
            throw ApiException.badRequest("No active depreciable fixed assets found.");
        }

        Map<String, BigDecimal> depByDept = new LinkedHashMap<>();
        BigDecimal totalDep = BigDecimal.ZERO;
        int count = 0;

        for (FixedAsset a : activeAssets) {
            if (a.getPurchaseDate().isAfter(runDate)) continue;
            BigDecimal depreciableFloor = a.getNetBookValue().subtract(a.getSalvageValue());
            if (depreciableFloor.signum() <= 0) {
                a.setStatus("FULLY_DEPRECIATED");
                assetRepository.save(a);
                continue;
            }
            // Nepal Income Tax Act Diminishing Balance formula: NBV * (rate / 100) * (months / 12)
            BigDecimal periodDep = a.getNetBookValue()
                    .multiply(a.getDepreciationRate())
                    .divide(HUNDRED, 6, RoundingMode.HALF_UP)
                    .multiply(BigDecimal.valueOf(months))
                    .divide(BigDecimal.valueOf(12), 2, RoundingMode.HALF_UP);
            if (periodDep.compareTo(depreciableFloor) > 0) {
                periodDep = depreciableFloor;
            }
            if (periodDep.signum() <= 0) continue;

            a.setAccumulatedDepreciation(a.getAccumulatedDepreciation().add(periodDep));
            a.setNetBookValue(a.getNetBookValue().subtract(periodDep));
            a.setLastDepreciationDate(runDate);
            if (a.getNetBookValue().compareTo(a.getSalvageValue()) <= 0) {
                a.setStatus("FULLY_DEPRECIATED");
            }
            assetRepository.save(a);

            String dept = (a.getDepartmentCode() != null && !a.getDepartmentCode().isBlank()) ? a.getDepartmentCode() : "ADMIN";
            depByDept.merge(dept, periodDep, BigDecimal::add);
            totalDep = totalDep.add(periodDep);
            count++;
        }

        if (totalDep.signum() <= 0) {
            throw ApiException.badRequest("No depreciation amount due for the selected period.");
        }

        accountingService.ensureInitialized();
        Account depExp = accountingService.ensureSystemAccount(
                "5080", "Depreciation Expense", AccountType.EXPENSE, "OPERATING_EXPENSE",
                NormalBalance.DEBIT, "Periodic depreciation on medical equipment, buildings, IT & vehicles");
        Account accumDep = accountingService.ensureSystemAccount(
                "1510", "Accumulated Depreciation", AccountType.ASSET, "FIXED_ASSET",
                NormalBalance.CREDIT, "Contra-asset cumulative depreciation on fixed assets");

        List<JournalLineRequest> lines = new ArrayList<>();
        for (var entry : depByDept.entrySet()) {
            lines.add(new JournalLineRequest(depExp.getId(), entry.getValue(), BigDecimal.ZERO,
                    "Depreciation (" + months + "M as of " + runDate + ") — " + entry.getKey(), entry.getKey()));
        }
        lines.add(new JournalLineRequest(accumDep.getId(), BigDecimal.ZERO, totalDep,
                "Accumulated depreciation (" + count + " asset(s) as of " + runDate + ")", "ADMIN"));

        JournalDetailResponse je = accountingService.createSystemJournal(new JournalCreateRequest(
                VoucherType.JOURNAL,
                runDate,
                "Depreciation run (" + months + " month(s)) as of " + runDate + " — " + count + " asset(s)",
                "DEPRECIATION_RUN",
                null,
                true,
                lines
        ));

        auditService.record(MODULE, "DEPRECIATION_RUN", "FixedAsset", je.id(),
                "Posted " + months + "M depreciation of " + totalDep + " across " + count + " asset(s) (JV #" + je.voucherNumber() + ")",
                null, je);
        return new DepreciationRunResult(runDate, months, count, totalDep, je.id());
    }

    public FixedAssetResponse disposeFixedAsset(Long id, DisposeAssetRequest req) {
        FixedAsset a = TenantGuard.owned(assetRepository.findById(id), FixedAsset::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("FixedAsset", id));
        if ("DISPOSED".equals(a.getStatus())) {
            throw ApiException.conflict("Asset " + a.getAssetCode() + " is already disposed.");
        }
        LocalDate dDate = req.disposedDate() != null ? req.disposedDate() : LocalDate.now();
        BigDecimal proceeds = req.disposalValue() != null ? req.disposalValue().max(BigDecimal.ZERO) : BigDecimal.ZERO;

        accountingService.ensureInitialized();
        Account assetAcc = findAccount("1500").orElseThrow(() -> ApiException.badRequest("Fixed Assets (1500) not found"));
        Account accumDep = accountingService.ensureSystemAccount(
                "1510", "Accumulated Depreciation", AccountType.ASSET, "FIXED_ASSET",
                NormalBalance.CREDIT, "Contra-asset cumulative depreciation on fixed assets");

        List<JournalLineRequest> lines = new ArrayList<>();
        if (proceeds.signum() > 0) {
            String cashCode = "CASH".equalsIgnoreCase(req.paymentMethod()) ? "1010" : "1020";
            Account cashAcc = findAccount(cashCode).orElseThrow(() -> ApiException.badRequest("Account " + cashCode + " not found"));
            lines.add(new JournalLineRequest(cashAcc.getId(), proceeds, BigDecimal.ZERO,
                    "Disposal proceeds: " + a.getAssetCode(), a.getDepartmentCode()));
        }
        if (a.getAccumulatedDepreciation().signum() > 0) {
            lines.add(new JournalLineRequest(accumDep.getId(), a.getAccumulatedDepreciation(), BigDecimal.ZERO,
                    "Reverse accumulated depreciation: " + a.getAssetCode(), a.getDepartmentCode()));
        }
        BigDecimal gainOrLoss = proceeds.subtract(a.getNetBookValue());
        if (gainOrLoss.signum() < 0) {
            Account lossAcc = findAccount("5070").orElseThrow(() -> ApiException.badRequest("Admin Expense (5070) not found"));
            lines.add(new JournalLineRequest(lossAcc.getId(), gainOrLoss.abs(), BigDecimal.ZERO,
                    "Loss on disposal: " + a.getAssetCode(), a.getDepartmentCode()));
        } else if (gainOrLoss.signum() > 0) {
            Account gainAcc = findAccount("4090").orElseThrow(() -> ApiException.badRequest("Other Income (4090) not found"));
            lines.add(new JournalLineRequest(gainAcc.getId(), BigDecimal.ZERO, gainOrLoss,
                    "Gain on disposal: " + a.getAssetCode(), a.getDepartmentCode()));
        }
        lines.add(new JournalLineRequest(assetAcc.getId(), BigDecimal.ZERO, a.getPurchaseCost(),
                "Derecognize fixed asset " + a.getAssetCode(), a.getDepartmentCode()));

        accountingService.createSystemJournal(new JournalCreateRequest(
                VoucherType.JOURNAL,
                dDate,
                "Dispose fixed asset " + a.getAssetCode() + ": " + a.getName(),
                "FIXED_ASSET_DISPOSE",
                a.getId(),
                true,
                lines
        ));

        a.setStatus("DISPOSED");
        a.setDisposedDate(dDate);
        a.setDisposalValue(proceeds);
        if (req.notes() != null) a.setNotes(req.notes());
        FixedAsset saved = assetRepository.save(a);
        return FixedAssetResponse.from(saved);
    }

    private static BigDecimal defaultPoolRate(String pool) {
        return switch (pool) {
            case "POOL_A" -> new BigDecimal("5.00");
            case "POOL_B" -> new BigDecimal("25.00");
            case "POOL_C" -> new BigDecimal("20.00");
            default -> new BigDecimal("15.00");
        };
    }

    // ==================== BUDGETS VS ACTUALS ====================

    @Transactional(readOnly = true)
    public List<BudgetVsActualRow> listBudgets(Long fiscalYearId) {
        FiscalYear fy = resolveFiscalYear(fiscalYearId);
        List<AccountBudget> budgets = budgetRepository.findByFiscalYearIdOrderByIdAsc(fy.getId());
        if (budgets.isEmpty()) return List.of();

        Map<Long, Account> accMap = new HashMap<>();
        for (Account a : accountRepository.findAll()) accMap.put(a.getId(), a);

        var movements = journalLineRepository.sumPostedByAccountAndDepartmentBetween(fy.getStartDate(), fy.getEndDate());
        Map<String, BigDecimal[]> byAccDept = new HashMap<>();
        Map<Long, BigDecimal[]> byAccTotal = new HashMap<>();
        for (var m : movements) {
            String key = m.getAccountId() + ":" + m.getDepartmentCode().toUpperCase();
            byAccDept.merge(key, new BigDecimal[]{m.getTotalDebit(), m.getTotalCredit()},
                    (x, y) -> new BigDecimal[]{x[0].add(y[0]), x[1].add(y[1])});
            byAccTotal.merge(m.getAccountId(), new BigDecimal[]{m.getTotalDebit(), m.getTotalCredit()},
                    (x, y) -> new BigDecimal[]{x[0].add(y[0]), x[1].add(y[1])});
        }

        List<BudgetVsActualRow> rows = new ArrayList<>();
        for (AccountBudget b : budgets) {
            Account a = accMap.get(b.getAccountId());
            if (a == null) continue;
            String dept = b.getDepartmentCode() != null && !b.getDepartmentCode().isBlank()
                    ? b.getDepartmentCode().toUpperCase() : "ALL";
            BigDecimal[] mv = "ALL".equals(dept)
                    ? byAccTotal.getOrDefault(a.getId(), new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO})
                    : byAccDept.getOrDefault(a.getId() + ":" + dept, new BigDecimal[]{BigDecimal.ZERO, BigDecimal.ZERO});
            BigDecimal actual = a.getNormalBalance() == NormalBalance.DEBIT
                    ? mv[0].subtract(mv[1]).max(BigDecimal.ZERO)
                    : mv[1].subtract(mv[0]).max(BigDecimal.ZERO);
            BigDecimal budget = b.getBudgetAmount() != null ? b.getBudgetAmount() : BigDecimal.ZERO;
            BigDecimal variance = budget.subtract(actual);
            BigDecimal pct = budget.signum() > 0
                    ? actual.multiply(HUNDRED).divide(budget, 1, RoundingMode.HALF_UP)
                    : BigDecimal.ZERO;
            String status = pct.compareTo(HUNDRED) > 0 ? "OVER_BUDGET"
                    : (pct.compareTo(new BigDecimal("80")) >= 0 ? "WARNING" : "ON_TRACK");
            rows.add(new BudgetVsActualRow(
                    b.getId(), b.getFiscalYearId(), a.getId(), a.getCode(), a.getName(), a.getAccountType(),
                    dept, b.getPeriodMonth(), budget, actual, variance, pct, status, b.getNotes()
            ));
        }
        return rows;
    }

    public BudgetVsActualRow saveBudget(BudgetRequest req) {
        if (req.budgetAmount() == null || req.budgetAmount().signum() <= 0) {
            throw ApiException.badRequest("Budget amount must be greater than zero");
        }
        FiscalYear fy = resolveFiscalYear(req.fiscalYearId());
        Account acc = TenantGuard.owned(accountRepository.findById(req.accountId()), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", req.accountId()));
        String dept = req.departmentCode() != null && !req.departmentCode().isBlank()
                ? req.departmentCode().trim().toUpperCase() : "ALL";

        AccountBudget b = new AccountBudget();
        b.setFiscalYearId(fy.getId());
        b.setAccountId(acc.getId());
        b.setDepartmentCode(dept);
        b.setPeriodMonth(req.periodMonth() != null ? req.periodMonth() : 0);
        b.setBudgetAmount(req.budgetAmount());
        b.setNotes(req.notes());
        AccountBudget saved = budgetRepository.save(b);
        auditService.record(MODULE, "BUDGET_CREATE", "AccountBudget", saved.getId(),
                "Set budget " + saved.getBudgetAmount() + " for " + acc.getCode() + " " + acc.getName() + " (" + dept + ")",
                null, saved);
        return listBudgets(fy.getId()).stream()
                .filter(r -> r.id().equals(saved.getId()))
                .findFirst()
                .orElseThrow();
    }

    public void deleteBudget(Long id) {
        AccountBudget b = TenantGuard.owned(budgetRepository.findById(id), AccountBudget::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("AccountBudget", id));
        budgetRepository.delete(b);
    }

    // ==================== RECURRING MONTHLY EXPENSES ====================

    @Transactional(readOnly = true)
    public List<RecurringExpenseResponse> listRecurringExpenses() {
        Map<Long, Account> accMap = new HashMap<>();
        for (Account a : accountRepository.findAll()) accMap.put(a.getId(), a);
        LocalDate today = LocalDate.now();
        return recurringExpenseRepository.findAllByOrderByActiveDescNextRunDateAsc().stream()
                .map(r -> toRecurringResponse(r, accMap.get(r.getExpenseAccountId()), today))
                .toList();
    }

    public RecurringExpenseResponse createRecurringExpense(RecurringExpenseRequest req) {
        if (req.subtotal() == null || req.subtotal().signum() <= 0) {
            throw ApiException.badRequest("Subtotal must be greater than zero");
        }
        Account acc = TenantGuard.owned(accountRepository.findById(req.expenseAccountId()), Account::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Account", req.expenseAccountId()));
        BigDecimal vat = req.vatApplicable()
                ? req.subtotal().multiply(VAT_RATE).setScale(2, RoundingMode.HALF_UP) : BigDecimal.ZERO;
        BigDecimal tdsRate = req.tdsRate() != null && req.tdsRate().signum() > 0 ? req.tdsRate() : BigDecimal.ZERO;
        BigDecimal tdsAmt = req.subtotal().multiply(tdsRate).divide(HUNDRED, 2, RoundingMode.HALF_UP);
        BigDecimal total = req.subtotal().add(vat);

        String freq = req.frequency() != null && !req.frequency().isBlank()
                ? req.frequency().trim().toUpperCase() : "MONTHLY";
        int dom = req.dayOfMonth() != null ? Math.max(1, Math.min(28, req.dayOfMonth())) : 1;
        LocalDate next = req.nextRunDate() != null ? req.nextRunDate() : LocalDate.now();

        RecurringExpense r = new RecurringExpense();
        r.setTemplateName(req.templateName().trim());
        r.setVendorName(req.vendorName().trim());
        r.setVendorPan(req.vendorPan());
        r.setExpenseAccountId(acc.getId());
        r.setDepartmentCode(req.departmentCode() != null && !req.departmentCode().isBlank()
                ? req.departmentCode().trim().toUpperCase() : "ADMIN");
        r.setSubtotal(req.subtotal());
        r.setVatApplicable(req.vatApplicable());
        r.setVatAmount(vat);
        r.setTdsRate(tdsRate);
        r.setTdsAmount(tdsAmt);
        r.setTotalAmount(total);
        r.setFrequency(freq);
        r.setDayOfMonth(dom);
        r.setNextRunDate(next);
        r.setActive(true);
        r.setNotes(req.notes());
        RecurringExpense saved = recurringExpenseRepository.save(r);
        auditService.record(MODULE, "RECURRING_EXPENSE_CREATE", "RecurringExpense", saved.getId(),
                "Created recurring bill template: " + saved.getTemplateName() + " (" + saved.getFrequency() + ")",
                null, saved);
        return toRecurringResponse(saved, acc, LocalDate.now());
    }

    public RecurringExpenseResponse toggleRecurringExpense(Long id) {
        RecurringExpense r = TenantGuard.owned(recurringExpenseRepository.findById(id), RecurringExpense::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("RecurringExpense", id));
        r.setActive(!r.isActive());
        RecurringExpense saved = recurringExpenseRepository.save(r);
        Account acc = accountRepository.findById(saved.getExpenseAccountId()).orElse(null);
        return toRecurringResponse(saved, acc, LocalDate.now());
    }

    public ExpenseResponse generateRecurringExpenseBill(Long id) {
        RecurringExpense r = TenantGuard.owned(recurringExpenseRepository.findById(id), RecurringExpense::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("RecurringExpense", id));
        LocalDate billDate = r.getNextRunDate() != null ? r.getNextRunDate() : LocalDate.now();
        String ref = "REC-" + billDate.getYear() + "-" + String.format("%02d", billDate.getMonthValue()) + "-" + r.getId();

        ExpenseResponse created = accountingService.createExpense(new ExpenseRequest(
                billDate,
                billDate.plusDays(15),
                r.getVendorName(),
                r.getVendorPan(),
                r.getExpenseAccountId(),
                null,
                r.getSubtotal(),
                r.getVatAmount(),
                r.isVatApplicable(),
                r.getTdsAmount(),
                null,
                ref,
                "Auto-generated from recurring template: " + r.getTemplateName()
                        + (r.getNotes() != null && !r.getNotes().isBlank() ? " — " + r.getNotes() : ""),
                null,
                null,
                false
        ));

        r.setLastRunDate(billDate);
        LocalDate next = switch (r.getFrequency()) {
            case "QUARTERLY" -> billDate.plusMonths(3);
            case "YEARLY" -> billDate.plusYears(1);
            default -> billDate.plusMonths(1);
        };
        r.setNextRunDate(next);
        recurringExpenseRepository.save(r);
        return created;
    }

    public void deleteRecurringExpense(Long id) {
        RecurringExpense r = TenantGuard.owned(recurringExpenseRepository.findById(id), RecurringExpense::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("RecurringExpense", id));
        recurringExpenseRepository.delete(r);
    }

    // ==================== HELPERS ====================

    private FiscalYear resolveFiscalYear(Long fiscalYearId) {
        accountingService.ensureInitialized();
        if (fiscalYearId != null) {
            return TenantGuard.owned(fiscalYearRepository.findById(fiscalYearId), FiscalYear::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("FiscalYear", fiscalYearId));
        }
        return fiscalYearRepository.findByIsCurrentTrue()
                .orElseGet(() -> fiscalYearRepository.findAllByOrderByStartDateDesc().stream()
                        .findFirst()
                        .orElseThrow(() -> ApiException.badRequest("No active fiscal year configured")));
    }

    private Optional<Account> findAccount(String code) {
        Long org = TenantContext.get();
        if (org != null) {
            Optional<Account> scoped = accountRepository.findByOrganizationIdAndCode(org, code);
            if (scoped.isPresent()) return scoped;
        }
        return accountRepository.findByCode(code);
    }

    private static RecurringExpenseResponse toRecurringResponse(RecurringExpense r, Account acc, LocalDate today) {
        String label = acc != null ? (acc.getCode() + " · " + acc.getName()) : ("Account #" + r.getExpenseAccountId());
        boolean dueNow = r.isActive() && r.getNextRunDate() != null && !r.getNextRunDate().isAfter(today);
        return new RecurringExpenseResponse(
                r.getId(), r.getTemplateName(), r.getVendorName(), r.getVendorPan(),
                r.getExpenseAccountId(), label, r.getDepartmentCode(),
                r.getSubtotal(), r.isVatApplicable(), r.getVatAmount(),
                r.getTdsRate(), r.getTdsAmount(), r.getTotalAmount(),
                r.getFrequency(), r.getDayOfMonth(), r.getNextRunDate(), r.getLastRunDate(),
                r.isActive(), dueNow, r.getNotes()
        );
    }
}
