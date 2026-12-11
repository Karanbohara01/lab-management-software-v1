package np.com.lims.pathologyops.web;

import np.com.lims.common.exception.ApiException;
import np.com.lims.pathologyops.entity.LabHistopathReport;
import np.com.lims.pathologyops.repository.LabHistopathReportRepository;
import np.com.lims.settings.LaboratoryProfileRepository;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.time.LocalDate;

@RestController
@RequestMapping("/public/pathology-cases")
public class PublicPathologyCaseController {

    private final LabHistopathReportRepository repository;
    private final LaboratoryProfileRepository labProfileRepository;

    public PublicPathologyCaseController(
            LabHistopathReportRepository repository,
            LaboratoryProfileRepository labProfileRepository) {
        this.repository = repository;
        this.labProfileRepository = labProfileRepository;
    }

    public record PublicCaseVerificationResponse(
            boolean valid,
            String caseNumber,
            String reportCategory,
            String accessionNumber,
            String maskedPatientName,
            String patientAgeSex,
            String specimenType,
            String panelName,
            String impression,
            String pathologistName,
            String pathologistQualification,
            String pathologistCouncilNo,
            String status,
            LocalDate receiptDate,
            LocalDate dispatchDate,
            Instant finalizedAt,
            String laboratoryName,
            String laboratoryAddress,
            String laboratoryPhone
    ) {}

    @GetMapping("/{token}")
    @Transactional(readOnly = true)
    public PublicCaseVerificationResponse verifyCase(@PathVariable String token) {
        // Looked up by an unguessable per-report token (minted only once FINALIZED, never by the
        // sequential case number) — a DRAFT report, which has no token yet, is never reachable here.
        LabHistopathReport r = repository.findByVerificationToken(token.trim())
                .orElseThrow(() -> ApiException.notFound("PathologyCase", token));

        LaboratoryProfile lab = labProfileRepository.findByOrganizationId(r.getOrganizationId()).orElse(null);

        return new PublicCaseVerificationResponse(
                true,
                r.getCaseNumber(),
                r.getReportCategory(),
                r.getAccessionNumber(),
                maskName(r.getPatientName()),
                r.getPatientAgeSex(),
                r.getSpecimenType(),
                r.getPanelName(),
                r.getImpression(),
                r.getPathologistName(),
                r.getPathologistQualification(),
                r.getPathologistCouncilNo(),
                r.getStatus(),
                r.getReceiptDate(),
                r.getDispatchDate(),
                r.getFinalizedAt(),
                lab != null ? lab.getName() : null,
                lab != null ? lab.getAddressLine() : null,
                lab != null ? lab.getPhone() : null
        );
    }

    private static String maskName(String name) {
        if (name == null || name.isBlank()) return "—";
        String[] parts = name.trim().split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < parts.length; i++) {
            String p = parts[i];
            if (i > 0) sb.append(' ');
            if (p.length() <= 2) {
                sb.append(p.charAt(0)).append('*');
            } else {
                sb.append(p.charAt(0)).append("*".repeat(Math.min(4, p.length() - 1)));
            }
        }
        return sb.toString();
    }
}
