package np.com.lims.security;

import np.com.lims.microbiology.web.MicrobiologyController;
import np.com.lims.pathologyops.web.PathologyOpsController;
import np.com.lims.patient.web.PatientController;
import np.com.lims.result.web.TestResultController;
import np.com.lims.sample.web.SampleController;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.security.access.prepost.PreAuthorize;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.lang.reflect.Method;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pins the authorization fixes from the December 2026 permission-boundary audit — endpoints whose
 * guard named an authority far weaker than the act behind it. Each row below is one closed hole,
 * and the reasoning for it lives in the handler's own javadoc; the point of asserting the exact
 * expression here is that every one of these is a <em>downgrade</em> away from being a hole again,
 * and a downgrade is a one-token edit that reads as a simplification.
 *
 * <p>Why exact equality rather than "mentions the right authority": a guard of
 * {@code hasAuthority('PERM_RESULT_ENTER') or hasAuthority('PERM_RESULT_READ')} contains the
 * required authority and is the original hole. Same ruling as
 * {@code BackupEndpointAuthorizationTest}, for the same reason.
 *
 * <p>Pure unit test — reflection over the controller classes plus one text read of a service
 * source. No Spring context and no database, deliberately: {@code @SpringBootTest} here would boot
 * against the live dev MySQL.
 */
class SensitiveActionGuardTest {

    /** {@code controller, handler, the expression its @PreAuthorize must be, what it protects}. */
    private static Stream<Arguments> guardedActions() {
        return Stream.of(
                // --- shared, un-tenanted reference data: platform operators only -------------
                // `antibiotic` (V23) has no organization_id and no tenant @Filter, so one clinic's
                // rename, reclassification or deactivation rewrote the drug names on every other
                // clinic's culture reports and dropped drugs from their susceptibility panels.
                Arguments.of(MicrobiologyController.class, "create",
                        "hasAuthority('PERM_TEST_CATALOG_WRITE') and hasAuthority('PERM_PLATFORM_MANAGE')",
                        "adding a row to the globally-shared antibiotic catalogue"),
                Arguments.of(MicrobiologyController.class, "update",
                        "hasAuthority('PERM_TEST_CATALOG_WRITE') and hasAuthority('PERM_PLATFORM_MANAGE')",
                        "editing a row of the globally-shared antibiotic catalogue"),

                // --- minting a patient portal token delegates report access -------------------
                // The token reads the patient's whole released report history and every non-draft
                // invoice, and is bound by neither ReportService.guardDoctorScope nor
                // BranchScope. PERM_PATIENT_READ alone is held by every seeded role.
                Arguments.of(PatientController.class, "portalLink",
                        "hasAuthority('PERM_PATIENT_READ') and hasAuthority('PERM_REPORT_READ')",
                        "issuing a portal token that reads the patient's whole report history"),
                Arguments.of(PatientController.class, "rotatePortalLink",
                        "hasAuthority('PERM_PATIENT_READ') and hasAuthority('PERM_REPORT_READ')",
                        "re-issuing that same token"),

                // --- money and commercial terms need a financial authority --------------------
                // B2bPaymentRequest accepts PAYMENT | CREDIT_NOTE | ADJUSTMENT | CHARGE: an
                // ADJUSTMENT is an arbitrary signed delta against receivables, i.e. a write-off.
                Arguments.of(PathologyOpsController.class, "recordPartnerPayment",
                        "hasAuthority('PERM_PAYMENT_WRITE')",
                        "posting against a client's receivables ledger"),
                Arguments.of(PathologyOpsController.class, "upsertPartnerRate",
                        "hasAuthority('PERM_PAYMENT_WRITE')",
                        "rewriting a negotiated contract price"),
                Arguments.of(PathologyOpsController.class, "deletePartnerRate",
                        "hasAuthority('PERM_PAYMENT_WRITE')",
                        "dropping a negotiated contract price"),

                // --- commercial reads: the same authority /revenue/* uses ---------------------
                // PERM_LAB_ORDER_READ is held by all nine seeded roles, so a sample collector or a
                // referring doctor could read the aged receivables book and every client's prices.
                Arguments.of(PathologyOpsController.class, "listPartnerRates",
                        "hasAuthority('PERM_REPORTING_READ')", "a client's negotiated price list"),
                Arguments.of(PathologyOpsController.class, "clientPriceList",
                        "hasAuthority('PERM_REPORTING_READ')", "the catalogue priced for one client"),
                Arguments.of(PathologyOpsController.class, "getPartnerStatement",
                        "hasAuthority('PERM_REPORTING_READ')", "a client's ledger statement"),
                Arguments.of(PathologyOpsController.class, "clientReceivables",
                        "hasAuthority('PERM_REPORTING_READ')", "the aged receivables book"),
                Arguments.of(PathologyOpsController.class, "clientReceivable",
                        "hasAuthority('PERM_REPORTING_READ')", "one client's ageing"),

                // --- records that are evidence are writes, not reads --------------------------
                // Waiving the callback obligation has always needed PERM_RESULT_APPROVE; recording
                // that the critical value WAS phoned through needed only a read authority.
                Arguments.of(TestResultController.class, "logCriticalCallback",
                        "hasAuthority('PERM_RESULT_ENTER')",
                        "the medico-legal record that a critical value was phoned through"),
                // Both branches are writes over the specimen: RECEIVE is the bench that takes it
                // in, COLLECT the phlebotomist who drew it. SAMPLE_COLLECTION_STAFF holds only
                // COLLECT, and it is the collector who witnesses what a custody note records.
                Arguments.of(SampleController.class, "addNote",
                        "hasAnyAuthority('PERM_SAMPLE_COLLECT','PERM_SAMPLE_RECEIVE')",
                        "a sample's chain-of-custody note"));
    }

    @ParameterizedTest(name = "{1} guards {3}")
    @MethodSource("guardedActions")
    void guardIsExactlyTheExpressionTheActionNeeds(Class<?> controller, String handler,
                                                   String expected, String protects) {
        PreAuthorize guard = handler(controller, handler).getAnnotation(PreAuthorize.class);
        assertThat(guard).as("@PreAuthorize on %s.%s", controller.getSimpleName(), handler).isNotNull();
        assertThat(guard.value())
                .as("the guard on %s.%s, which authorizes %s. It has to BE this expression: an "
                        + "extra `or` branch satisfies any substring check while letting the weaker "
                        + "authority through on its own, which is the hole this closed.",
                        controller.getSimpleName(), handler, protects)
                .isEqualTo(expected);
    }

    /**
     * {@code NotificationSweeper.sweepOrg} is {@code @Transactional(REQUIRES_NEW)}, so Spring opens
     * an {@code EntityManager} that {@code TenantFilterInterceptor} never touched and every read
     * inside runs with {@code tenantFilter} off. That mattered because
     * {@code NotificationService.publish} dedups on {@code (type, reference)} with no organization
     * predicate of its own, and {@code sweepResultBacklog}'s reference is {@code "backlog:" + today}
     * — identical in every organization. One clinic therefore got the daily "results awaiting
     * verification" alert and every other clinic's was read as a duplicate and dropped.
     *
     * <p>Asserted as text because the alternative is a Spring context against the live dev MySQL.
     * It is the call's presence in that method that is load-bearing, nothing subtler.
     */
    @Test
    void theNotificationSweepEnablesTheTenantFilterOnItsOwnTransaction() {
        String body = methodBody("notification/NotificationSweeper.java", "public void sweepOrg(");
        assertThat(body)
                .as("NotificationSweeper.sweepOrg must enable the tenant filter on its REQUIRES_NEW "
                        + "session, exactly as SmsBalanceSweep.sweepOrg does — without it the dedup "
                        + "in NotificationService.publish spans every tenant and all but one "
                        + "clinic's backlog alert is silently swallowed.")
                .contains("TenantFilterSession.enable(entityManager);");
    }

    /** The reference implementation this copies, so the comparison in that javadoc stays true. */
    @Test
    void theSmsBalanceSweepStillDoesTheSameThing() {
        assertThat(methodBody("communication/SmsBalanceSweep.java", "public void sweepOrg("))
                .as("SmsBalanceSweep.sweepOrg is the pattern NotificationSweeper was made to match")
                .contains("TenantFilterSession.enable(entityManager);");
    }

    /**
     * {@code X-Active-Branch} is a client header. {@code QcService.recordRun} and
     * {@code PathologyOpsService.createHistopathReport} wrote {@code ActiveBranch.current()}
     * straight onto a new row with no ownership check, so an id naming another organization's
     * branch was stamped verbatim — mis-filing the record out of its own lab's branch-scoped views
     * for a reason nothing on the screen explains. Both now go through {@code BranchStamp}, which
     * applies {@code LabOrderService.resolveBranch}'s {@code TenantGuard} check.
     */
    @Test
    void newRecordsAreNotStampedWithAnUnvalidatedBranchHeader() {
        for (String source : List.of("qc/QcService.java", "pathologyops/service/PathologyOpsService.java")) {
            assertThat(read(mainSourceRoot().resolve("np/com/lims/" + source)))
                    .as("%s must not stamp a new record with the raw X-Active-Branch selection; "
                            + "use BranchStamp.current(), which refuses a branch this tenant does "
                            + "not own (the pattern LabOrderService.resolveBranch has used since "
                            + "ff5d779).", source)
                    .doesNotContain("setBranchId(np.com.lims.common.web.ActiveBranch.current())")
                    .doesNotContain("setBranchId(ActiveBranch.current())")
                    .contains("branchStamp.current()");
        }
    }

    // ----- plumbing --------------------------------------------------------

    private static Method handler(Class<?> controller, String name) {
        return Stream.of(controller.getDeclaredMethods())
                .filter(m -> m.getName().equals(name))
                .findFirst()
                .orElseThrow(() -> new AssertionError(controller.getSimpleName()
                        + " no longer declares " + name + "() — was it renamed, or moved to a "
                        + "controller without the guard this test pins?"));
    }

    /**
     * The source text from {@code signature} to the end of the enclosing class, which is enough to
     * assert that a call appears inside a method and far simpler than a brace matcher. Scoped by
     * the signature being unique in the file, which the assertion checks.
     */
    private static String methodBody(String relativeSource, String signature) {
        String source = read(mainSourceRoot().resolve("np/com/lims/" + relativeSource));
        int at = source.indexOf(signature);
        assertThat(at).as("`%s` in %s — an absent signature would make the assertion below pass on "
                + "an empty string rather than check anything", signature, relativeSource)
                .isNotNegative();
        assertThat(source.indexOf(signature, at + 1))
                .as("`%s` appears once in %s", signature, relativeSource).isNegative();
        return source.substring(at);
    }

    /**
     * Surefire runs with the module directory as its working directory; the walk up covers running
     * from the repository root or from an IDE whose working directory is somewhere above.
     */
    private static Path mainSourceRoot() {
        Path here = Path.of("").toAbsolutePath();
        for (Path candidate = here; candidate != null; candidate = candidate.getParent()) {
            for (String prefix : List.of("", "backend")) {
                Path root = candidate.resolve(Path.of(prefix, "src", "main", "java"));
                if (Files.isDirectory(root)) {
                    return root;
                }
            }
        }
        throw new IllegalStateException("Cannot find src/main/java from " + here);
    }

    private static String read(Path file) {
        try {
            return Files.readString(file, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + file, e);
        }
    }
}
