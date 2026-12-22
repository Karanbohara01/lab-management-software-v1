package np.com.lims.encounter;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterStatus;
import np.com.lims.encounter.entity.EncounterType;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;

import java.time.Instant;
import java.time.temporal.ChronoUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * The encounter is the row the product never had: an episode of care that every department's work
 * can point at. Its state machine is small on purpose, because the departments keep their own
 * detailed statuses — but the three transitions it does own have to be right, since a closed
 * episode is what reports count and what billing totals.
 *
 * <p>Pure unit test — no Spring context, no database.
 */
class EncounterLifecycleTest {

    private static final Long ORG_ID = 7L;
    private static final Long PATIENT_ID = 1234L;

    @BeforeEach
    void setUp() {
        TenantContext.set(ORG_ID);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    void anOpenedEncounterBelongsToTheCurrentTenantAndIsOpen() {
        Instant start = Instant.parse("2026-12-22T04:15:00Z");
        Encounter e = Encounter.open("EIPD-2026-00001", EncounterType.IPD, PATIENT_ID, start, 9L, 3L, 2L);

        assertThat(e.getStatus()).isEqualTo(EncounterStatus.OPEN);
        assertThat(e.isOpen()).isTrue();
        assertThat(e.getStartedAt()).isEqualTo(start);
        assertThat(e.getEndedAt()).isNull();
        assertThat(e.getPatientId()).isEqualTo(PATIENT_ID);
        assertThat(e.getType()).isEqualTo(EncounterType.IPD);
    }

    /**
     * The organization is taken from {@code TenantContext}, never from an argument. The standing
     * audit rule after 33 files were found using {@code tenant != null ? tenant : 1L}: a
     * tenant-owned write must not let a caller name the clinic it writes into.
     */
    @Test
    void theOrganizationComesFromTheTenantContextNotTheCaller() {
        Encounter e = Encounter.open("ELAB-2026-00001", EncounterType.LAB_ONLY, PATIENT_ID,
                Instant.now(), null, null, null);

        assertThat(e.getOrganizationId()).isEqualTo(ORG_ID);
    }

    @Test
    void anEncounterOpenedWithNoStartTimeStartsNow() {
        Instant before = Instant.now().minus(1, ChronoUnit.SECONDS);
        Encounter e = Encounter.open("EOPD-2026-00001", EncounterType.OPD, PATIENT_ID, null, null, null, null);

        assertThat(e.getStartedAt()).isAfterOrEqualTo(before);
    }

    @Test
    void closingRecordsWhenCareEnded() {
        Encounter e = open();
        Instant discharged = Instant.parse("2026-12-24T09:30:00Z");

        e.close(discharged);

        assertThat(e.getStatus()).isEqualTo(EncounterStatus.CLOSED);
        assertThat(e.getEndedAt()).isEqualTo(discharged);
        assertThat(e.isOpen()).isFalse();
    }

    /**
     * The first close is when care actually ended. A discharge summary corrected or re-saved later
     * must not silently rewrite the clinical timeline — and because a department's own "discharge"
     * action may fire more than once, this has to be idempotent rather than merely tolerated.
     */
    @Test
    void closingTwiceDoesNotMoveTheEndTime() {
        Encounter e = open();
        Instant firstClose = Instant.parse("2026-12-24T09:30:00Z");
        e.close(firstClose);

        e.close(Instant.parse("2026-12-26T17:00:00Z"));

        assertThat(e.getEndedAt()).isEqualTo(firstClose);
    }

    /**
     * Cancelled means the episode never happened, so it must not be countable as care delivered.
     * Closing one would put it back into activity and revenue reports.
     */
    @Test
    void aCancelledEncounterCannotBeClosed() {
        Encounter e = open();
        e.cancel();

        assertThatThrownBy(() -> e.close(Instant.now()))
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).errorCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);

        assertThat(e.getStatus()).isEqualTo(EncounterStatus.CANCELLED);
    }

    /**
     * The other direction matters more. Work is recorded against an encounter — charges, lab
     * orders, imaging — and cancelling after it closed would strand all of it on an episode the
     * reports no longer count, which is how revenue silently goes missing.
     */
    @Test
    void aClosedEncounterCannotBeCancelled() {
        Encounter e = open();
        e.close(Instant.now());

        assertThatThrownBy(e::cancel)
                .isInstanceOf(ApiException.class)
                .extracting(ex -> ((ApiException) ex).errorCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);

        assertThat(e.getStatus()).isEqualTo(EncounterStatus.CLOSED);
    }

    /**
     * Every type must be openable. LAB_ONLY in particular: it is what a pathology clinic's walk-in
     * order gets, and the whole point of including it is that the clinics paying for this product
     * are describable in the same vocabulary as a hospital rather than being made to pretend they
     * run an outpatient department.
     */
    @ParameterizedTest(name = "{0} is a valid episode of care")
    @EnumSource(EncounterType.class)
    void everyEncounterTypeCanBeOpened(EncounterType type) {
        Encounter e = Encounter.open("E-" + type.name(), type, PATIENT_ID, Instant.now(), null, null, null);

        assertThat(e.getType()).isEqualTo(type);
        assertThat(e.getStatus()).isEqualTo(EncounterStatus.OPEN);
    }

    private static Encounter open() {
        return Encounter.open("EIPD-2026-00001", EncounterType.IPD, PATIENT_ID,
                Instant.parse("2026-12-22T04:15:00Z"), 9L, 3L, 2L);
    }
}
