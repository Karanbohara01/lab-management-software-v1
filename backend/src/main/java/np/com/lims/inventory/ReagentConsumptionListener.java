package np.com.lims.inventory;

import np.com.lims.common.audit.AuditService;
import np.com.lims.inventory.ReagentConsumptionService.ConsumptionReport;
import np.com.lims.inventory.ReagentConsumptionService.Shortfall;
import np.com.lims.result.TestResultVerifiedEvent;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Deducts a verified result's reagents, once the verification is safely committed.
 *
 * <p>{@code AFTER_COMMIT} is the guarantee: by the time this runs the result is durable, so
 * nothing inventory or the ledger does can undo it. The catch below is what delivers that in
 * practice — an after-commit synchronisation that throws propagates out of {@code commit()} to the
 * caller, so swallowing here is deliberate rather than careless.
 *
 * <p>It is a separate bean from {@link ReagentConsumptionService} on purpose. The catch has to sit
 * <em>outside</em> the transaction boundary: a catch inside a {@code @Transactional} method cannot
 * rescue a transaction that a nested proxy has already marked rollback-only, which is precisely
 * how this went wrong before.
 */
@Component
public class ReagentConsumptionListener {

    private static final Logger log = LoggerFactory.getLogger(ReagentConsumptionListener.class);
    private static final String MODULE = "INVENTORY";

    private final ReagentConsumptionService consumptionService;
    private final AuditService auditService;

    public ReagentConsumptionListener(ReagentConsumptionService consumptionService, AuditService auditService) {
        this.consumptionService = consumptionService;
        this.auditService = auditService;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void onTestResultVerified(TestResultVerifiedEvent event) {
        if (event == null || event.testId() == null) {
            return;
        }
        ConsumptionReport report;
        try {
            report = consumptionService.consumeForVerifiedResult(event);
        } catch (DataIntegrityViolationException duplicate) {
            // The unique key did its job: another invocation for this result got there first.
            log.debug("Reagents for result {} had already been consumed", event.resultId());
            return;
        } catch (RuntimeException ex) {
            log.warn("Reagent auto-consumption failed for test {} on result {}: {}",
                    event.testCode(), event.resultId(), ex.getMessage());
            auditService.record(MODULE, "AUTO_CONSUME_FAILED", "TestResult", event.resultId(),
                    "Could not deduct reagents for verified test " + event.testCode() + ": " + ex.getMessage(),
                    null, null);
            return;
        }
        for (Shortfall shortfall : report.shortfalls()) {
            log.warn("Reagent shortfall on {}: {} short by {} {}",
                    shortfall.testCode(), shortfall.itemCode(), shortfall.shortfall(), shortfall.unit());
            auditService.record(MODULE, "AUTO_CONSUME_SHORTAGE", "InventoryItem", shortfall.itemId(),
                    "Short by " + shortfall.shortfall() + " " + shortfall.unit() + " of "
                            + shortfall.itemCode() + " on verified test " + shortfall.testCode(),
                    null, null);
        }
    }
}
