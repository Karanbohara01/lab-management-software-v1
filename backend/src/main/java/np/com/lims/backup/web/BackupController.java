package np.com.lims.backup.web;

import np.com.lims.backup.DatabaseBackupService;
import np.com.lims.backup.dto.BackupDtos.ListItem;
import np.com.lims.backup.entity.BackupRun;
import np.com.lims.backup.entity.BackupStatus;
import np.com.lims.common.api.PageResponse;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.web.CurrentUser;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.io.File;

/**
 * Database backup endpoints.
 *
 * <p><strong>Every guard here requires {@code PERM_PLATFORM_MANAGE} on top of the backup
 * permission, and that is not redundant.</strong> What {@link DatabaseBackupService} produces is
 * not a per-clinic export: it enumerates every table in the schema and dumps it whole, with no
 * {@code organization_id} predicate anywhere, so the file spans every tenant's PHI, password
 * hashes, portal/verification tokens and gateway credentials. An artefact that crosses tenant
 * boundaries is a platform-operator action by definition, so no tenant role can be entitled to it
 * however senior that role is inside its own clinic.
 *
 * <p>Until V162 the permissions themselves were held by {@code LAB_ADMINISTRATOR} (granted in V28)
 * and {@code PATHOLOGY_ADMIN} (swept in by V126's grant-everything-but), both ordinary tenant
 * roles handed out to every organization — including ones created through the unauthenticated
 * {@code POST /public/signup}. V162 revokes those rows; these guards are the second lock, so that
 * re-granting {@code BACKUP_*} by accident — a new all-permissions role written in the V126 style,
 * say — does not by itself re-open the breach. Both halves are required: keep the
 * {@code BACKUP_*} authority in the expression so the feature stays separately revocable, and keep
 * {@code PERM_PLATFORM_MANAGE} so only a platform operator can ever reach it. {@code and}, never
 * {@code or} — a disjunction here would mean either half alone suffices, which is the hole.
 *
 * <p>Note also that {@code backup_run} has no {@code organization_id} column, so neither
 * {@link #list} nor {@link #download} could scope its rows to the caller's tenant even if a tenant
 * role were allowed in. Platform-only authorization is what makes that absence safe.
 */
@RestController
@RequestMapping("/backups")
public class BackupController {

    private final DatabaseBackupService service;

    public BackupController(DatabaseBackupService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_BACKUP_READ') and hasAuthority('PERM_PLATFORM_MANAGE')")
    public PageResponse<ListItem> list(
            @PageableDefault(size = 20, sort = "startedAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return PageResponse.from(service.list(pageable).map(ListItem::from));
    }

    /**
     * Runs a backup synchronously and returns once finished. A full-database dump can take a
     * while on a large installation — the caller should expect this request to be slow, not
     * treat a long wait as a failure.
     */
    @PostMapping("/run")
    @PreAuthorize("hasAuthority('PERM_BACKUP_MANAGE') and hasAuthority('PERM_PLATFORM_MANAGE')")
    public ListItem run() {
        return ListItem.from(service.run(CurrentUser.username()));
    }

    @GetMapping("/{id}/download")
    @PreAuthorize("hasAuthority('PERM_BACKUP_MANAGE') and hasAuthority('PERM_PLATFORM_MANAGE')")
    public ResponseEntity<Resource> download(@PathVariable Long id) {
        BackupRun run = service.get(id);
        if (run.getStatus() != BackupStatus.SUCCEEDED || run.getFilePath() == null) {
            throw ApiException.conflict("This backup did not complete successfully — nothing to download");
        }
        File file = new File(run.getFilePath());
        if (!file.exists()) {
            throw ApiException.notFound("Backup file (it may have been moved or deleted on disk)", id);
        }
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_OCTET_STREAM)
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + file.getName() + "\"")
                .body(new FileSystemResource(file));
    }
}
