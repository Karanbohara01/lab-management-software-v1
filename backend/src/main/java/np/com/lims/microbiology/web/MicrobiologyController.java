package np.com.lims.microbiology.web;

import jakarta.validation.Valid;
import np.com.lims.microbiology.MicrobiologyService;
import np.com.lims.microbiology.MicrobiologyService.AntibioticDto;
import np.com.lims.microbiology.MicrobiologyService.AntibioticUpsert;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * The antibiotic reference catalogue.
 *
 * <h2>Shared reference data: global reads, platform-only writes</h2>
 * {@code antibiotic} (V23) carries no {@code organization_id}, has no Hibernate tenant
 * {@code @Filter} and holds a globally-unique code. That is deliberate for <em>reads</em> — a drug
 * name and its class are standard medical reference data, like {@code role}, {@code permission} or
 * {@code subscription_plan}, and every clinic wants the same list rather than re-keying ~200 drugs.
 *
 * <p>What was <em>not</em> deliberate is that those other global tables have no tenant-facing write
 * endpoints and this one did: {@code POST}/{@code PUT} here were gated on
 * {@code PERM_TEST_CATALOG_WRITE} alone, which every clinic's own admin roles hold. So one clinic
 * renaming "CIP" to its local abbreviation, reclassifying it, or ticking it inactive silently
 * rewrote the drug names printed on <strong>every other clinic's</strong> culture reports and
 * dropped the drug out of their susceptibility panels — a cross-tenant write through a row nobody
 * owns, with no audit trail the affected clinic could see. {@code existsByCodeIgnoreCase} on the
 * create path is the same leak in miniature: a global existence oracle over a shared key space.
 *
 * <p>The fix keeps the reads global and requires {@code PERM_PLATFORM_MANAGE} <em>in addition to</em>
 * {@code PERM_TEST_CATALOG_WRITE} on both writes, so shared reference data can only be changed by a
 * platform operator — the same rule {@code BackupController} applies to the other whole-instance
 * action. An {@code and}, not an {@code or}: either authority alone is the hole.
 *
 * <p>Adding {@code organization_id} and per-tenant catalogues was considered and rejected here: it
 * is a migration plus a backfill plus a dedup of codes across tenants, and it would end the
 * read-sharing that is the point of the table. If a clinic needs a drug the catalogue lacks, that
 * is a platform-operator request, not a local write.
 */
@RestController
@RequestMapping("/microbiology/antibiotics")
public class MicrobiologyController {

    private final MicrobiologyService service;

    public MicrobiologyController(MicrobiologyService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_RESULT_READ')")
    public List<AntibioticDto> antibiotics(@RequestParam(defaultValue = "true") boolean activeOnly) {
        return service.antibiotics(activeOnly);
    }

    /** Platform-operator only — see the class javadoc: this row is read by every tenant. */
    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_TEST_CATALOG_WRITE') and hasAuthority('PERM_PLATFORM_MANAGE')")
    public AntibioticDto create(@Valid @RequestBody AntibioticUpsert request) {
        return service.save(null, request);
    }

    /** Platform-operator only — see the class javadoc: this row is read by every tenant. */
    @PutMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_TEST_CATALOG_WRITE') and hasAuthority('PERM_PLATFORM_MANAGE')")
    public AntibioticDto update(@PathVariable Long id, @Valid @RequestBody AntibioticUpsert request) {
        return service.save(id, request);
    }
}
