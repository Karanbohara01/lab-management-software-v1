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

    /**
     * Opens an episode <em>without</em> the one-open-episode-per-type check.
     *
     * <p>This exists for migration safety, not as a design preference. V164 backfills every
     * {@code ipd_admission} whose status is ADMITTED or TRANSFERRED as an OPEN encounter — and in
     * practice clinics leave admissions in ADMITTED long after the patient has gone home, because
     * formally discharging in the system is the step that gets skipped. Enforcing the rule from
     * day one would therefore reject the re-admission of any such patient, turning a latent data
     * problem into a ward clerk who cannot admit someone standing in front of them. That is the
     * "reads as tightening, lands as an outage" shape, and it is not worth the invariant.
     *
     * <p>The sequence to get there instead: attach encounters (this), then count patients holding
     * more than one open episode of a type, clean those up, then switch the callers to
     * {@link #openFor}. Until then the rule is available to new code that starts clean.
     */
    @Transactional
    public Encounter openUnchecked(EncounterType type, Long patientId, Instant startedAt,
                                   Long attendingDoctorId, Long departmentId, Long branchId) {
        Instant start = startedAt == null ? Instant.now() : startedAt;
        return repository.save(Encounter.open(nextEncounterNumber(type, start), type, patientId,
                start, attendingDoctorId, departmentId, branchId));
    }

    /**
     * Closes the episode an existing record points at, if it points at one. A no-op for a null id
     * so a department can call this unconditionally without first checking whether its row
     * predates V164 — the alternative is the same null check copied into every caller.
     */
    @Transactional
    public void closeIfPresent(Long encounterId, Instant endedAt) {
        if (encounterId == null) {
            return;
        }
        TenantGuard.owned(repository.findById(encounterId), Encounter::getOrganizationId)
                .ifPresent(encounter -> encounter.close(endedAt));
    }

    /**
     * Cancels the episode an existing record points at, if it points at an open one.
     * Tolerates null (rows predating V164) and ignores an already-closed episode so a late
     * department cancellation never throws unexpectedly.
     */
    @Transactional
    public void cancelIfPresent(Long encounterId) {
        if (encounterId == null) {
            return;
        }
        TenantGuard.owned(repository.findById(encounterId), Encounter::getOrganizationId)
                .filter(Encounter::isOpen)
                .ifPresent(Encounter::cancel);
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
