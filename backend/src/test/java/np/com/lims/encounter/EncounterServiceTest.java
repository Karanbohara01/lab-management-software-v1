package np.com.lims.encounter;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterStatus;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.repository.EncounterRepository;
import np.com.lims.encounter.service.EncounterService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.time.Instant;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.lenient;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Opening an episode of care, and the one question the spine exists to be able to answer.
 *
 * <p>Pure unit test over Mockito collaborators, like {@code PasswordResetSessionRevocationTest};
 * no Spring context and no database.
 */
@ExtendWith(MockitoExtension.class)
class EncounterServiceTest {

    private static final Long ORG_ID = 7L;
    private static final Long PATIENT_ID = 1234L;

    @Mock private EncounterRepository repository;
    @Mock private SequenceService sequenceService;

    private EncounterService service;

    @BeforeEach
    void setUp() {
        TenantContext.set(ORG_ID);
        service = new EncounterService(repository, sequenceService);
        lenient().when(sequenceService.nextOrCreateFormatted(anyString(), anyString()))
                .thenReturn("EIPD-2026-00001");
        lenient().when(repository.save(any(Encounter.class))).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    /**
     * Whether this patient is already admitted is a question the previous model could not ask. With
     * no encounter row it meant scanning {@code ipd_admission} for whichever statuses happen to
     * mean open, and the other departments had no equivalent at all.
     */
    @Test
    void aSecondOpenEpisodeOfTheSameTypeIsRefused() {
        Encounter existing = Encounter.open("EIPD-2026-00009", EncounterType.IPD, PATIENT_ID,
                Instant.now(), null, null, null);
        when(repository.findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
                PATIENT_ID, EncounterType.IPD, EncounterStatus.OPEN)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.openFor(EncounterType.IPD, PATIENT_ID, Instant.now(), null, null, null))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.VALIDATION_FAILED);

        verify(repository, never()).save(any());
    }

    /** The message has to name the episode already open, or the user cannot act on the refusal. */
    @Test
    void theRefusalNamesTheEpisodeAlreadyOpen() {
        Encounter existing = Encounter.open("EIPD-2026-00009", EncounterType.IPD, PATIENT_ID,
                Instant.now(), null, null, null);
        when(repository.findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
                PATIENT_ID, EncounterType.IPD, EncounterStatus.OPEN)).thenReturn(Optional.of(existing));

        assertThatThrownBy(() -> service.openFor(EncounterType.IPD, PATIENT_ID, Instant.now(), null, null, null))
                .hasMessageContaining("EIPD-2026-00009");
    }

    /**
     * The guard is per type, not per patient. An inpatient can legitimately be seen by dentistry
     * during their admission, and a lab order is routine during any episode — blocking those would
     * make the spine an obstruction rather than a record.
     */
    @Test
    void anEpisodeOfADifferentTypeIsAllowedAlongsideAnOpenOne() {
        when(repository.findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
                PATIENT_ID, EncounterType.DENTAL, EncounterStatus.OPEN)).thenReturn(Optional.empty());

        Encounter opened = service.openFor(EncounterType.DENTAL, PATIENT_ID, Instant.now(), null, null, null);

        assertThat(opened.getType()).isEqualTo(EncounterType.DENTAL);
        verify(repository).save(any(Encounter.class));
    }

    /** A walk-in lab order has no patient on file yet in some flows; it must still get an episode. */
    @Test
    void anEpisodeWithNoPatientSkipsTheDuplicateCheck() {
        service.openFor(EncounterType.LAB_ONLY, null, Instant.now(), null, null, null);

        verify(repository, never()).findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
                any(), any(), any());
        verify(repository).save(any(Encounter.class));
    }

    /**
     * Nepal runs at UTC+05:45. An episode opened at 18:30 UTC on 31 December is already 1 January
     * in Kathmandu, so it must number into the new year. Not hypothetical here: the IPD midnight
     * bed-charge job used the JVM default zone and stamped every clinic's charges to the wrong date.
     */
    @Test
    void encounterNumbersUseTheClinicTimezoneNotTheJvmDefault() {
        ArgumentCaptor<String> sequenceName = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<String> pattern = ArgumentCaptor.forClass(String.class);

        service.openFor(EncounterType.IPD, null, Instant.parse("2026-12-31T18:30:00Z"), null, null, null);

        verify(sequenceService).nextOrCreateFormatted(sequenceName.capture(), pattern.capture());
        assertThat(sequenceName.getValue())
                .as("18:30 UTC on 31 Dec is 00:15 on 1 Jan in Kathmandu, so this is the 2027 sequence")
                .isEqualTo("ENCOUNTER:IPD:2027");
        assertThat(pattern.getValue()).isEqualTo("EIPD-2027-%05d");
    }

    /** The type is part of the sequence name so OPD and IPD in one clinic-year never share a counter. */
    @Test
    void eachEncounterTypeHasItsOwnSequence() {
        service.openFor(EncounterType.EMERGENCY, null, Instant.parse("2026-06-01T06:00:00Z"), null, null, null);

        verify(sequenceService).nextOrCreateFormatted("ENCOUNTER:EMERGENCY:2026", "EEMG-2026-%05d");
    }

    /**
     * {@code findById} does not go through the Hibernate tenant filter — Hibernate may serve a
     * primary-key load from the persistence context and does not filter it even when the filter is
     * enabled. {@code TenantGuard.owned} is what closes that, and without it this read would return
     * another clinic's episode.
     */
    @Test
    void anEncounterBelongingToAnotherClinicIsNotFound() {
        Encounter otherClinics = otherTenantEncounter();
        when(repository.findById(99L)).thenReturn(Optional.of(otherClinics));

        assertThatThrownBy(() -> service.require(99L))
                .isInstanceOf(ApiException.class)
                .extracting(e -> ((ApiException) e).errorCode())
                .isEqualTo(ErrorCode.RESOURCE_NOT_FOUND);
    }

    @Test
    void anEncounterInThisClinicIsFound() {
        Encounter mine = Encounter.open("EIPD-2026-00002", EncounterType.IPD, PATIENT_ID,
                Instant.now(), null, null, null);
        when(repository.findById(5L)).thenReturn(Optional.of(mine));

        assertThat(service.require(5L)).isSameAs(mine);
    }

    /** Built under a different tenant so its organizationId genuinely differs from the caller's. */
    private static Encounter otherTenantEncounter() {
        TenantContext.set(ORG_ID + 1);
        try {
            return Encounter.open("EIPD-2026-00404", EncounterType.IPD, 999L, Instant.now(), null, null, null);
        } finally {
            TenantContext.set(ORG_ID);
        }
    }
}
