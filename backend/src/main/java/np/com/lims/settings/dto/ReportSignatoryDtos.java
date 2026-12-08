package np.com.lims.settings.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import np.com.lims.settings.entity.ReportSignatory;

public final class ReportSignatoryDtos {

    private ReportSignatoryDtos() {
    }

    public record UpsertRequest(
            @NotBlank @Size(max = 80) String title,
            @Size(max = 120) String signatoryName,
            @Size(max = 160) String qualification,
            @Size(max = 80) String councilRegNo,
            @Size(max = 2_000_000) String signatureDataUri,
            int displayOrder
    ) {
        public UpsertRequest(String title, String signatureDataUri, int displayOrder) {
            this(title, null, null, null, signatureDataUri, displayOrder);
        }
    }

    public record Response(
            Long id,
            String title,
            String signatoryName,
            String qualification,
            String councilRegNo,
            String signatureDataUri,
            int displayOrder
    ) {
        public static Response from(ReportSignatory s) {
            return new Response(
                    s.getId(),
                    s.getTitle(),
                    s.getSignatoryName(),
                    s.getQualification(),
                    s.getCouncilRegNo(),
                    s.getSignatureDataUri(),
                    s.getDisplayOrder()
            );
        }
    }
}
