package np.com.lims.encounter.web;

import np.com.lims.encounter.dto.EncounterDtos.EncounterListItem;
import np.com.lims.encounter.dto.EncounterDtos.EncounterSummaryResponse;
import np.com.lims.encounter.service.EncounterRollupService;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/encounters")
public class EncounterController {

    private final EncounterRollupService rollupService;

    public EncounterController(EncounterRollupService rollupService) {
        this.rollupService = rollupService;
    }

    @GetMapping("/patient/{patientId}")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public List<EncounterListItem> listForPatient(@PathVariable Long patientId) {
        return rollupService.listForPatient(patientId);
    }

    @GetMapping("/{id}/summary")
    @PreAuthorize("hasAuthority('PERM_PATIENT_READ')")
    public EncounterSummaryResponse getSummary(@PathVariable Long id) {
        return rollupService.getSummary(id);
    }
}
