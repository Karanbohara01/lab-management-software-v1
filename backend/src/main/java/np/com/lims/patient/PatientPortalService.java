package np.com.lims.patient;

import np.com.lims.billing.InvoiceRepository;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.patient.dto.PatientPortalDtos.PortalDentalTreatmentLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalDentalVisitLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalDermProcedureLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalDermVisitLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalInvoiceLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalLinkResponse;
import np.com.lims.patient.dto.PatientPortalDtos.PortalPhysioExerciseLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalPhysioPlanLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalReportLine;
import np.com.lims.patient.dto.PatientPortalDtos.PortalSummary;
import np.com.lims.patient.entity.Patient;
import np.com.lims.physiotherapy.repository.PhysioTreatmentPlanRepository;
import np.com.lims.physiotherapy.repository.PhysioVisitRepository;
import np.com.lims.report.ReportRepository;
import np.com.lims.report.dto.ReportDtos;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.ReportSignatoryRepository;
import np.com.lims.settings.entity.LaboratoryProfile;
import np.com.lims.settings.entity.ReportSignatory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;

/**
 * Patient self-service portal: a real patient has no LabOS login, so every method here is reached
 * through a durable, unguessable per-patient token (see {@link Patient#getPortalToken()}) rather
 * than Spring Security authentication — the same trust model {@code ReportService.verify} already
 * uses for the report-verification link, just scoped to a whole patient's history instead of one
 * report. Deliberately narrow: only fully authorized reports (RELEASED/DELIVERED, never a
 * preliminary/unreleased GENERATED one) and only non-draft invoices are ever visible here, and
 * every id-scoped lookup double-checks the resolved patient actually owns that report/invoice
 * before returning it — a token is per-patient, not a blanket "any report" key.
 *
 * <p>Since V119 the token also expires ({@link #TOKEN_LIFETIME} from the last time staff fetched
 * the link), so a link forwarded or printed long ago cannot open the patient's whole history for
 * ever; {@link #rotatePortalToken} exists for the case where staff know a link went to the wrong
 * hands and want the old one dead immediately.
 */
@Service
public class PatientPortalService {

    private static final String MODULE = "PATIENT";

    /** How long a portal link stays valid after staff last fetched (or rotated) it. */
    static final Duration TOKEN_LIFETIME = Duration.ofDays(90);

    private final PatientRepository patientRepository;
    private final ReportRepository reportRepository;
    private final InvoiceRepository invoiceRepository;
    private final PhysioTreatmentPlanRepository physioPlanRepository;
    private final PhysioVisitRepository physioVisitRepository;
    private final DentalVisitRepository dentalVisitRepository;
    private final DentalTreatmentSessionRepository dentalTreatmentRepository;
    private final DermVisitRepository dermVisitRepository;
    private final DermProcedureSessionRepository dermProcedureRepository;
    private final LaboratoryProfileService laboratoryProfileService;
    private final ReportSignatoryRepository signatoryRepository;
    private final AuditService auditService;
    private final AppClock clock;
    private final String publicUrl;
    private final SecureRandom random = new SecureRandom();

    private static final EnumSet<ReportStatus> VISIBLE_REPORT_STATUSES =
            EnumSet.of(ReportStatus.RELEASED, ReportStatus.DELIVERED);

    public PatientPortalService(PatientRepository patientRepository, ReportRepository reportRepository,
                                InvoiceRepository invoiceRepository,
                                PhysioTreatmentPlanRepository physioPlanRepository,
                                PhysioVisitRepository physioVisitRepository,
                                DentalVisitRepository dentalVisitRepository,
                                DentalTreatmentSessionRepository dentalTreatmentRepository,
                                DermVisitRepository dermVisitRepository,
                                DermProcedureSessionRepository dermProcedureRepository,
                                LaboratoryProfileService laboratoryProfileService,
                                ReportSignatoryRepository signatoryRepository, AuditService auditService,
                                AppClock clock, @Value("${lims.app.public-url}") String publicUrl) {
        this.patientRepository = patientRepository;
        this.reportRepository = reportRepository;
        this.invoiceRepository = invoiceRepository;
        this.physioPlanRepository = physioPlanRepository;
        this.physioVisitRepository = physioVisitRepository;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dentalTreatmentRepository = dentalTreatmentRepository;
        this.dermVisitRepository = dermVisitRepository;
        this.dermProcedureRepository = dermProcedureRepository;
        this.laboratoryProfileService = laboratoryProfileService;
        this.signatoryRepository = signatoryRepository;
        this.auditService = auditService;
        this.clock = clock;
        this.publicUrl = publicUrl;
    }

    /**
     * Generates the patient's portal token the first time it's needed (e.g. a staff member
     * clicking "Copy portal link" on the patient page) and returns the existing one on every
     * later call — never rotates an existing token, since that would silently break any link
     * already shared with the patient. What every call DOES do is push the expiry out to
     * {@link #TOKEN_LIFETIME} from now, so a patient who is still being seen keeps a working
     * link while one nobody has asked for in three months quietly stops opening.
     */
    @Transactional
    public PortalLinkResponse linkFor(Long patientId) {
        Patient patient = requireOwnedPatient(patientId);
        Instant expiresAt = clock.instant().plus(TOKEN_LIFETIME);
        if (patient.getPortalToken() == null) {
            patient.issuePortalToken(newToken(), expiresAt);
            auditService.record(MODULE, "PORTAL_LINK_ISSUE", "Patient", patientId,
                    "Issued portal link for patient " + patient.getMrn(), null, expirySnapshot(expiresAt));
        } else {
            Instant previous = patient.getPortalTokenExpiresAt();
            patient.extendPortalToken(expiresAt);
            auditService.record(MODULE, "PORTAL_LINK_EXTEND", "Patient", patientId,
                    "Extended portal link for patient " + patient.getMrn(),
                    expirySnapshot(previous), expirySnapshot(expiresAt));
        }
        return linkResponse(patient);
    }

    /**
     * Replaces the token outright, invalidating every link previously shared for this patient.
     * The staff-side remedy for "that link went to the wrong number" — distinct from
     * {@link #linkFor}, which must never break a link the patient already holds.
     */
    @Transactional
    public PortalLinkResponse rotatePortalToken(Long patientId) {
        Patient patient = requireOwnedPatient(patientId);
        boolean hadToken = patient.getPortalToken() != null;
        Instant expiresAt = clock.instant().plus(TOKEN_LIFETIME);
        patient.issuePortalToken(newToken(), expiresAt);
        auditService.record(MODULE, "PORTAL_TOKEN_ROTATE", "Patient", patientId,
                (hadToken ? "Rotated" : "Issued") + " portal link for patient " + patient.getMrn()
                        + (hadToken ? " (previous link revoked)" : ""),
                null, expirySnapshot(expiresAt));
        return linkResponse(patient);
    }

    @Transactional(readOnly = true)
    public PortalSummary summary(String token) {
        Patient patient = resolve(token);
        Long orgId = patient.getOrganizationId();
        LaboratoryProfile prof = null;
        try {
            prof = laboratoryProfile(patient);
        } catch (Exception ignored) {}
        List<PortalReportLine> reports = reportRepository
                .findByPatientIdAndStatusInOrderByGeneratedAtDesc(patient.getId(), VISIBLE_REPORT_STATUSES)
                .stream().map(PortalReportLine::from).toList();
        List<PortalInvoiceLine> invoices = invoiceRepository
                .findByPatientIdAndStatusNotOrderByCreatedAtDesc(patient.getId(), InvoiceStatus.DRAFT)
                .stream().map(PortalInvoiceLine::from).toList();
        List<PortalPhysioPlanLine> physioPlans = physioPlanRepository
                .findByPatientIdOrderByStartDateDescIdDesc(patient.getId())
                .stream()
                .filter(p -> orgId.equals(p.getOrganizationId()) && !"DISCONTINUED".equalsIgnoreCase(p.getStatus()))
                .map(PortalPhysioPlanLine::from)
                .toList();
        List<PortalPhysioExerciseLine> physioExercises = physioVisitRepository
                .findByPatientIdOrderByVisitDateDescIdDesc(patient.getId())
                .stream()
                .filter(v -> orgId.equals(v.getOrganizationId()) && !"CANCELLED".equalsIgnoreCase(v.getStatus())
                        && ((v.getHomeExercisePlan() != null && !v.getHomeExercisePlan().isBlank())
                        || (v.getDiagnosis() != null && !v.getDiagnosis().isBlank())))
                .map(PortalPhysioExerciseLine::from)
                .toList();
        List<PortalDentalVisitLine> dentalVisits = dentalVisitRepository
                .findByPatientIdOrderByVisitDateDescIdDesc(patient.getId())
                .stream()
                .filter(v -> orgId.equals(v.getOrganizationId()) && !"CANCELLED".equalsIgnoreCase(v.getStatus())
                        && ((v.getHomeCareAdvice() != null && !v.getHomeCareAdvice().isBlank())
                        || (v.getTreatmentPlan() != null && !v.getTreatmentPlan().isBlank())
                        || (v.getDiagnosis() != null && !v.getDiagnosis().isBlank())))
                .map(PortalDentalVisitLine::from)
                .toList();
        List<PortalDentalTreatmentLine> dentalTreatments = dentalTreatmentRepository
                .findByPatientIdOrderByScheduledDateDescIdDesc(patient.getId())
                .stream()
                .filter(s -> orgId.equals(s.getOrganizationId()) && !"CANCELLED".equalsIgnoreCase(s.getStatus()))
                .map(PortalDentalTreatmentLine::from)
                .toList();
        List<PortalDermVisitLine> dermVisits = dermVisitRepository
                .findByPatientIdOrderByVisitDateDescIdDesc(patient.getId())
                .stream()
                .filter(v -> orgId.equals(v.getOrganizationId()) && !"CANCELLED".equalsIgnoreCase(v.getStatus())
                        && ((v.getHomeCareRegimen() != null && !v.getHomeCareRegimen().isBlank())
                        || (v.getSunscreenAdvice() != null && !v.getSunscreenAdvice().isBlank())
                        || (v.getTreatmentPlan() != null && !v.getTreatmentPlan().isBlank())
                        || (v.getDiagnosis() != null && !v.getDiagnosis().isBlank())))
                .map(PortalDermVisitLine::from)
                .toList();
        List<PortalDermProcedureLine> dermProcedures = dermProcedureRepository
                .findByPatientIdOrderByScheduledDateDescIdDesc(patient.getId())
                .stream()
                .filter(s -> orgId.equals(s.getOrganizationId()) && !"CANCELLED".equalsIgnoreCase(s.getStatus()))
                .map(PortalDermProcedureLine::from)
                .toList();
        return new PortalSummary(
                patient.getFullName(),
                patient.getMrn(),
                prof != null ? prof.getName() : null,
                prof != null ? prof.getPhone() : null,
                reports,
                invoices,
                physioPlans,
                physioExercises,
                dentalVisits,
                dentalTreatments,
                dermVisits,
                dermProcedures);
    }

    @Transactional(readOnly = true)
    public ReportDtos.Detail report(String token, Long reportId) {
        Patient patient = resolve(token);
        Report report = reportRepository.findDetailedById(reportId)
                .orElseThrow(() -> ApiException.notFound("Report", reportId));
        if (!patient.getId().equals(report.getPatient().getId()) || !VISIBLE_REPORT_STATUSES.contains(report.getStatus())) {
            throw ApiException.notFound("Report", reportId);
        }
        return ReportDtos.Detail.from(report, laboratoryProfile(patient), reportSignatories(patient));
    }

    @Transactional(readOnly = true)
    public BillingDtos.Detail invoice(String token, Long invoiceId) {
        Patient patient = resolve(token);
        Invoice invoice = invoiceRepository.findDetailedById(invoiceId)
                .orElseThrow(() -> ApiException.notFound("Invoice", invoiceId));
        if (!patient.getId().equals(invoice.getPatient().getId()) || invoice.getStatus() == InvoiceStatus.DRAFT) {
            throw ApiException.notFound("Invoice", invoiceId);
        }
        return BillingDtos.Detail.from(invoice, laboratoryProfile(patient));
    }

    /**
     * An expired token is reported exactly like an unknown one: the portal is unauthenticated, so
     * distinguishing "never existed" from "existed, lapsed" would tell a guesser which strings were
     * once real credentials.
     */
    private Patient resolve(String token) {
        if (token == null || token.isBlank()) {
            throw ApiException.notFound("Patient portal link", token);
        }
        Patient patient = patientRepository.findByPortalToken(token)
                .orElseThrow(() -> ApiException.notFound("Patient portal link", token));
        if (!patient.isPortalTokenValidAt(clock.instant())) {
            throw ApiException.notFound("Patient portal link", token);
        }
        return patient;
    }

    /**
     * Staff-side loads go by primary key, which bypasses the Hibernate tenant filter (see
     * {@link TenantGuard}) — without this guard a clinic could mint a portal link, and so read the
     * full history, for any other clinic's patient by guessing a numeric id.
     */
    private Patient requireOwnedPatient(Long patientId) {
        return TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));
    }

    private PortalLinkResponse linkResponse(Patient patient) {
        return new PortalLinkResponse(publicUrl.replaceAll("/+$", "") + "/portal/" + patient.getPortalToken(),
                patient.getPortalTokenExpiresAt());
    }

    /** Audit snapshot: the expiry only — the token itself is a credential and must never be logged. */
    private static Map<String, Object> expirySnapshot(Instant expiresAt) {
        return expiresAt == null ? null : Map.of("portalTokenExpiresAt", expiresAt.toString());
    }

    /**
     * {@code LaboratoryProfileService.require()} reads the caller's organization from
     * {@link np.com.lims.common.tenant.TenantContext}, which is only ever populated by
     * {@code TenantFilterInterceptor} from an authenticated principal — this portal path is
     * deliberately unauthenticated, so nothing sets it. Scope it manually here, just for this one
     * lookup, from the already-resolved (and already ownership-checked) patient's own
     * organization — never left set afterward, since this thread is pooled and reused.
     */
    private LaboratoryProfile laboratoryProfile(Patient patient) {
        np.com.lims.common.tenant.TenantContext.set(patient.getOrganizationId());
        try {
            return laboratoryProfileService.require();
        } finally {
            np.com.lims.common.tenant.TenantContext.clear();
        }
    }

    /**
     * Signature lines for the report, by the patient's organization explicitly. The Hibernate
     * tenant filter is only enabled per authenticated request, so on this unauthenticated path the
     * unscoped finder returned every clinic's signatories and the report printed with other
     * clinics' pathologists under it — the org-scoped finder is what {@code ReportService} uses for
     * the equally unauthenticated verification link.
     */
    private List<ReportSignatory> reportSignatories(Patient patient) {
        return signatoryRepository.findAllByOrganizationIdOrderByDisplayOrderAscIdAsc(patient.getOrganizationId());
    }

    private String newToken() {
        byte[] b = new byte[16];
        random.nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format("%02x", x));
        return sb.toString();
    }
}
