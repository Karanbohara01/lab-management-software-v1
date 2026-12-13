package np.com.lims.inventory;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import np.com.lims.common.tenant.TenantFilterSession;
import np.com.lims.inventory.entity.ConsumptionStatus;
import np.com.lims.inventory.entity.InventoryTestBom;
import np.com.lims.inventory.entity.InventoryTestConsumption;
import np.com.lims.inventory.dto.InventoryDtos.ConsumptionShortfallRow;
import np.com.lims.result.TestResultVerifiedEvent;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Takes a verified result's reagents off the shelf.
 *
 * <p>Runs in its own transaction, started after the verification has already committed. That split
 * is the whole point: this work used to join the verifying transaction, and because
 * {@code InventoryItemService} is a separate bean behind its own transactional proxy, any
 * exception down here — a reagent out of stock, a missing GL account — marked that shared
 * transaction rollback-only. The old listener caught the exception, {@code verify()} returned
 * happily, and then the commit failed and took the clinical verification with it.
 */
@Service
public class ReagentConsumptionService {

    private final InventoryTestBomRepository bomRepository;
    private final InventoryTestConsumptionRepository consumptionRepository;
    private final InventoryItemService itemService;

    @PersistenceContext
    private EntityManager entityManager;

    public ReagentConsumptionService(InventoryTestBomRepository bomRepository,
                                     InventoryTestConsumptionRepository consumptionRepository,
                                     InventoryItemService itemService) {
        this.bomRepository = bomRepository;
        this.consumptionRepository = consumptionRepository;
        this.itemService = itemService;
    }

    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public ConsumptionReport consumeForVerifiedResult(TestResultVerifiedEvent event) {
        // REQUIRES_NEW suspends the request's EntityManager and opens a fresh one, on which nothing
        // has enabled the tenant filter — every read below would otherwise span all organizations.
        // See TenantFilterSession's javadoc; SmsMessageService.send does this for the same reason.
        TenantFilterSession.enable(entityManager);

        List<InventoryTestBom> boms = bomRepository.findByLabTestId(event.testId());
        if (boms.isEmpty()) {
            return ConsumptionReport.empty();
        }

        // One read, not one per line: a panel with five reagents should not cost five queries.
        Set<Long> alreadyConsumed = new HashSet<>();
        for (InventoryTestConsumption previous : consumptionRepository.findByTestResultId(event.resultId())) {
            alreadyConsumed.add(previous.getItem().getId());
        }

        List<Shortfall> shortfalls = new ArrayList<>();
        int consumedLines = 0;

        for (InventoryTestBom bom : boms) {
            if (!bom.isAutoDeductOnVerify() || bom.getQuantityPerTest() == null
                    || bom.getQuantityPerTest().signum() <= 0) {
                continue;
            }
            // A send-back is a clerical correction of the same bench run, not a second run.
            if (alreadyConsumed.contains(bom.getItem().getId())) {
                continue;
            }

            String reason = "Auto-consumed on test verify: " + event.testCode() + " (" + event.testName() + ")";
            String reference = event.accessionNumber() != null ? event.accessionNumber() : "RES-" + event.resultId();

            // Saved and flushed before the stock moves, so a duplicate invocation trips the unique
            // key on (organization, result, item) before anything leaves the shelf.
            InventoryTestConsumption ledger = consumptionRepository.saveAndFlush(new InventoryTestConsumption(
                    event.resultId(), bom.getLabTest(), bom.getItem(), bom.getId(),
                    bom.getQuantityPerTest(), event.accessionNumber(), event.testCode(),
                    event.departmentName()));

            InventoryItemService.IssueOutcome outcome = itemService.issuePartialWithReference(
                    bom.getItem().getId(), bom.getQuantityPerTest(), reason,
                    "TEST_RESULT", event.resultId(), reference, event.departmentName());

            String message = outcome.shortfall().signum() > 0
                    ? "Short by " + outcome.shortfall() + " " + bom.getItem().getUnit()
                            + " of usable stock"
                    : null;
            ledger.settle(outcome.issued(), outcome.shortfall(), outcome.costAmount(),
                    outcome.lastTransactionId(), message);
            consumedLines++;

            if (ledger.getStatus() != ConsumptionStatus.FULL) {
                shortfalls.add(new Shortfall(bom.getItem().getId(), bom.getItem().getCode(),
                        bom.getItem().getName(), outcome.shortfall(), bom.getItem().getUnit(),
                        event.testCode(), ledger.getStatus()));
            }
        }
        return new ConsumptionReport(consumedLines, shortfalls);
    }

    /**
     * Lines that came up short recently, newest first.
     *
     * <p>The operational half of never blocking a verification: without somewhere to see these,
     * "we let the result through" quietly becomes "we under-report what we used".
     */
    @Transactional(readOnly = true)
    public List<ConsumptionShortfallRow> recentShortfalls(int days) {
        TenantFilterSession.enable(entityManager);
        Instant since = Instant.now().minus(Math.max(1, Math.min(days, 90)), ChronoUnit.DAYS);
        return consumptionRepository
                .findByStatusInAndConsumedAtAfterOrderByConsumedAtDesc(
                        List.of(ConsumptionStatus.PARTIAL, ConsumptionStatus.UNAVAILABLE), since)
                .stream()
                .map(c -> new ConsumptionShortfallRow(c.getId(), c.getAccessionNumber(), c.getTestCode(),
                        c.getItem().getCode(), c.getItem().getName(), c.getItem().getUnit(),
                        c.getRequestedQty(), c.getIssuedQty(), c.getShortfallQty(),
                        c.getStatus().name(), c.getDepartmentName(), c.getConsumedAt()))
                .toList();
    }

    /**
     * What the caller needs to alert on, returned rather than raised from in here.
     *
     * <p>Publishing a notification inside this method would mean calling another transactional bean
     * from inside this transaction — the very shape that caused the original defect.
     */
    public record ConsumptionReport(int linesConsumed, List<Shortfall> shortfalls) {
        static ConsumptionReport empty() {
            return new ConsumptionReport(0, List.of());
        }
    }

    public record Shortfall(Long itemId, String itemCode, String itemName, BigDecimal shortfall,
                            String unit, String testCode, ConsumptionStatus status) {
    }
}
