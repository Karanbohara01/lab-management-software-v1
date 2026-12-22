package np.com.lims.encounter.service;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.encounter.entity.Encounter;
import np.com.lims.encounter.entity.EncounterStatus;
import np.com.lims.encounter.entity.EncounterType;
import np.com.lims.encounter.repository.EncounterRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;

/**
 * The lifecycle of an episode of care, and the cross-department reads the spine makes possible.
 *
 * <p>Departments call {@link #openFor} when their own visit or admission begins and
 * {@link #close} when it ends, keeping their existing tables and status vocabularies exactly as
 * they are. Nothing here replaces a department's own workflow; it gives the departments one row to
 * agree on.
 */
@Service
public class EncounterService {

    /**
     * Nepal runs at UTC+05:45, and a date derived with the JVM default zone put a clinic's
     * after-18:15 work on the next day — the bug that sent every clinic's midnight bed charges to
     * the wrong date. Encounter numbers are keyed on the Nepali year, so the zone is explicit.
     */
    private static final ZoneId CLINIC_ZONE = ZoneId.of("Asia/Kathmandu");

    private final EncounterRepository repository;
    private final SequenceService sequenceService;

    public EncounterService(EncounterRepository repository, SequenceService sequenceService) {
        this.repository = repository;
        this.sequenceService = sequenceService;
    }

    /**
     * Opens an episode of care.
     *
     * <p>Refuses a second open episode of the same type for the same patient. The previous model
     * could not express that check at all: with no encounter row, "is this patient currently
     * admitted?" meant scanning {@code ipd_admission} for one of the statuses that happens to mean
     * open, and the other departments had no equivalent question to ask. Returning the existing
     * encounter rather than throwing would be the wrong kindness — two admissions open for one
     * patient is a data error a caller needs told about, not smoothed over.
     */
    @Transactional
    public Encounter openFor(EncounterType type, Long patientId, Instant startedAt,
                             Long attendingDoctorId, Long departmentId, Long branchId) {
        if (patientId != null) {
            repository.findFirstByPatientIdAndTypeAndStatusOrderByStartedAtDesc(
                            patientId, type, EncounterStatus.OPEN)
                    .ifPresent(existing -> {
                        throw new ApiException(ErrorCode.VALIDATION_FAILED,
                                "This patient already has an open " + type + " episode ("
                                        + existing.getEncounterNumber() + "). Close it before opening another.");
                    });
        }
        Instant start = startedAt == null ? Instant.now() : startedAt;
        return repository.save(Encounter.open(nextEncounterNumber(type, start), type, patientId,
                start, attendingDoctorId, departmentId, branchId));
    }

    @Transactional
    public Encounter close(Long encounterId, Instant endedAt) {
        Encounter encounter = require(encounterId);
        encounter.close(endedAt);
        return encounter;
    }

    @Transactional
    public Encounter cancel(Long encounterId) {
        Encounter encounter = require(encounterId);
        encounter.cancel();
        return encounter;
    }

    @Transactional(readOnly = true)
    public Encounter require(Long encounterId) {
        return TenantGuard.owned(repository.findById(encounterId), Encounter::getOrganizationId)
                .orElseThrow(() -> new ApiException(ErrorCode.RESOURCE_NOT_FOUND, "Encounter not found"));
    }

    /** Every episode this patient has had, across every department. */
    @Transactional(readOnly = true)
    public List<Encounter> openEpisodesFor(Long patientId) {
        return repository.findByPatientIdAndStatusOrderByStartedAtDesc(patientId, EncounterStatus.OPEN);
    }

    /**
     * Numbers are per-organization and per-year, drawn from {@code SequenceService} with a
     * {@code UNIQUE (organization_id, encounter_number)} behind them — the standing audit rule,
     * after 17 document-number columns were found using {@code ThreadLocalRandom},
     * {@code millis % 100000}, {@code COUNT(*)+1} and {@code MAX+1} with no constraint at all.
     *
     * <p>The type is part of the sequence name so an OPD episode and an admission number from the
     * same clinic and year do not share a counter. Backfilled encounters are numbered
     * {@code ENC-<ORIGIN>-<id>} by V164 instead and never touch this, so the sequence starts at 1
     * and cannot collide with history.
     */
    private String nextEncounterNumber(EncounterType type, Instant startedAt) {
        String year = String.valueOf(LocalDate.ofInstant(startedAt, CLINIC_ZONE).getYear());
        return sequenceService.nextOrCreateFormatted(
                "ENCOUNTER:" + type.name() + ":" + year,
                "E" + initials(type) + "-" + year + "-%05d");
    }

    /** Short, stable per-type tag for the human-facing number. */
    private static String initials(EncounterType type) {
        return switch (type) {
            case OPD -> "OPD";
            case IPD -> "IPD";
            case EMERGENCY -> "EMG";
            case DAY_CARE -> "DAY";
            case DENTAL -> "DEN";
            case DERMATOLOGY -> "DRM";
            case LAB_ONLY -> "LAB";
        };
    }
}
