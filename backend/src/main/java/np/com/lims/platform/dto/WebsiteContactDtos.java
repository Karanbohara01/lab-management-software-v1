package np.com.lims.platform.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

public final class WebsiteContactDtos {

    private WebsiteContactDtos() {
    }

    public record TeamContactDto(
            Long id,
            String name,
            String display,
            String digits,
            String leader,
            String badgeLabel,
            int displayOrder
    ) {
    }

    public record WebsiteContactsResponse(
            String whatsappDisplay,
            String whatsappDigits,
            String phoneDisplay,
            String phoneDigits,
            String supportEmail,
            String officeHours,
            String locationLabel,
            List<TeamContactDto> teamContacts
    ) {
    }

    public record TeamContactInput(
            @NotBlank @Size(max = 160) String name,
            @NotBlank @Size(max = 40) String display,
            @Size(max = 24) String digits,
            @Size(max = 80) String leader,
            @Size(max = 40) String badgeLabel
    ) {
    }

    public record UpdateWebsiteContactsRequest(
            @NotBlank @Size(max = 40) String whatsappDisplay,
            @Size(max = 24) String whatsappDigits,
            @NotBlank @Size(max = 40) String phoneDisplay,
            @Size(max = 24) String phoneDigits,
            @NotBlank @Email @Size(max = 160) String supportEmail,
            @Size(max = 120) String officeHours,
            @Size(max = 120) String locationLabel,
            @Valid @Size(max = 12) List<TeamContactInput> teamContacts
    ) {
    }
}
