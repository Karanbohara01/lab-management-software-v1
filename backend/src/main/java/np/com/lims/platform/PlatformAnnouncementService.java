package np.com.lims.platform;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationType;
import np.com.lims.platform.entity.PlatformAnnouncement;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Set;

@Service
public class PlatformAnnouncementService {

    private static final Set<String> VALID_SEVERITIES = Set.of("INFO", "WARNING", "CRITICAL");

    public record CreateAnnouncementRequest(
            @NotBlank @Size(max = 160) String title,
            @NotBlank @Size(max = 1000) String message,
            String severity,
            OrganizationType targetType,
            Instant startsAt,
            Instant endsAt
    ) {
    }

    public record AnnouncementDto(
            Long id,
            String title,
            String message,
            String severity,
            OrganizationType targetType,
            Instant startsAt,
            Instant endsAt,
            boolean active,
            boolean liveNow,
            String createdBy,
            Instant createdAt
    ) {
        public static AnnouncementDto from(PlatformAnnouncement a, Instant now) {
            return new AnnouncementDto(
                    a.getId(), a.getTitle(), a.getMessage(), a.getSeverity(),
                    a.getTargetType(), a.getStartsAt(), a.getEndsAt(),
                    a.isActive(), a.isLiveAt(now), a.getCreatedBy(), a.getCreatedAt());
        }
    }

    private final PlatformAnnouncementRepository repository;
    private final OrganizationRepository organizationRepository;
    private final AuditService auditService;

    public PlatformAnnouncementService(PlatformAnnouncementRepository repository,
                                       OrganizationRepository organizationRepository,
                                       AuditService auditService) {
        this.repository = repository;
        this.organizationRepository = organizationRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<AnnouncementDto> listAll() {
        Instant now = Instant.now();
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .map(a -> AnnouncementDto.from(a, now))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<AnnouncementDto> activeForCurrentTenant() {
        Instant now = Instant.now();
        Long tenantId = TenantContext.get();
        OrganizationType orgType = tenantId == null ? null
                : organizationRepository.findById(tenantId).map(Organization::getOrganizationType).orElse(null);

        return repository.findByActiveTrueOrderByCreatedAtDesc().stream()
                .filter(a -> a.isLiveAt(now))
                .filter(a -> a.getTargetType() == null || a.getTargetType() == orgType)
                .map(a -> AnnouncementDto.from(a, now))
                .toList();
    }

    @Transactional
    public AnnouncementDto create(CreateAnnouncementRequest req) {
        String sev = req.severity() == null || req.severity().isBlank()
                ? "INFO" : req.severity().trim().toUpperCase();
        if (!VALID_SEVERITIES.contains(sev)) {
            throw ApiException.badRequest("Severity must be INFO, WARNING, or CRITICAL");
        }
        PlatformAnnouncement a = new PlatformAnnouncement();
        a.setTitle(req.title().trim());
        a.setMessage(req.message().trim());
        a.setSeverity(sev);
        a.setTargetType(req.targetType());
        a.setStartsAt(req.startsAt());
        a.setEndsAt(req.endsAt());
        a.setActive(true);
        PlatformAnnouncement saved = repository.save(a);
        auditService.record("PLATFORM", "ANNOUNCEMENT_CREATE", "PlatformAnnouncement", saved.getId(),
                "Published platform announcement: " + saved.getTitle()
                        + (saved.getTargetType() != null ? " (target: " + saved.getTargetType() + ")" : " (all clinics)"),
                null, null);
        return AnnouncementDto.from(saved, Instant.now());
    }

    @Transactional
    public AnnouncementDto toggle(Long id) {
        PlatformAnnouncement a = repository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Announcement", id));
        a.setActive(!a.isActive());
        PlatformAnnouncement saved = repository.save(a);
        auditService.record("PLATFORM", "ANNOUNCEMENT_TOGGLE", "PlatformAnnouncement", saved.getId(),
                (saved.isActive() ? "Enabled" : "Disabled") + " platform announcement: " + saved.getTitle(),
                null, null);
        return AnnouncementDto.from(saved, Instant.now());
    }

    @Transactional
    public void delete(Long id) {
        PlatformAnnouncement a = repository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Announcement", id));
        repository.delete(a);
        auditService.record("PLATFORM", "ANNOUNCEMENT_DELETE", "PlatformAnnouncement", id,
                "Deleted platform announcement: " + a.getTitle(), null, null);
    }
}
