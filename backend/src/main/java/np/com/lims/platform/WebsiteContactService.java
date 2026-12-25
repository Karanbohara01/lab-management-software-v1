package np.com.lims.platform;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.platform.dto.WebsiteContactDtos.TeamContactDto;
import np.com.lims.platform.dto.WebsiteContactDtos.TeamContactInput;
import np.com.lims.platform.dto.WebsiteContactDtos.UpdateWebsiteContactsRequest;
import np.com.lims.platform.dto.WebsiteContactDtos.WebsiteContactsResponse;
import np.com.lims.platform.entity.PlatformContactSettings;
import np.com.lims.platform.entity.PlatformTeamContact;
import np.com.lims.platform.repository.PlatformContactSettingsRepository;
import np.com.lims.platform.repository.PlatformTeamContactRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

/**
 * Manages the public website's contact channels (primary WhatsApp, primary phone, support email,
 * office hours, location, and the "More" team contact dropdown). Platform-wide singleton.
 */
@Service
public class WebsiteContactService {

    private static final String DEFAULT_WHATSAPP_DISPLAY = "+977 974-7214634";
    private static final String DEFAULT_WHATSAPP_DIGITS = "9779747214634";
    private static final String DEFAULT_PHONE_DISPLAY = "+977 970-6127862";
    private static final String DEFAULT_PHONE_DIGITS = "9779706127862";
    private static final String DEFAULT_SUPPORT_EMAIL = "support@limssoftwarenepal.com";
    private static final String DEFAULT_OFFICE_HOURS = "Office: 9:00 AM – 6:00 PM NPT";
    private static final String DEFAULT_LOCATION = "Kathmandu, Nepal";

    private final PlatformContactSettingsRepository settingsRepo;
    private final PlatformTeamContactRepository teamRepo;

    public WebsiteContactService(
            PlatformContactSettingsRepository settingsRepo,
            PlatformTeamContactRepository teamRepo
    ) {
        this.settingsRepo = settingsRepo;
        this.teamRepo = teamRepo;
    }

    @Transactional(readOnly = true)
    public WebsiteContactsResponse getContacts() {
        PlatformContactSettings settings = settingsRepo.findFirstByOrderByIdAsc().orElse(null);
        List<TeamContactDto> team = teamRepo.findAllByOrderByDisplayOrderAscIdAsc()
                .stream()
                .map(c -> new TeamContactDto(
                        c.getId(),
                        c.getName(),
                        c.getDisplayPhone(),
                        c.getDigits(),
                        c.getLeaderFirstName(),
                        c.getBadgeLabel(),
                        c.getDisplayOrder()
                ))
                .toList();

        if (settings == null) {
            return new WebsiteContactsResponse(
                    DEFAULT_WHATSAPP_DISPLAY,
                    DEFAULT_WHATSAPP_DIGITS,
                    DEFAULT_PHONE_DISPLAY,
                    DEFAULT_PHONE_DIGITS,
                    DEFAULT_SUPPORT_EMAIL,
                    DEFAULT_OFFICE_HOURS,
                    DEFAULT_LOCATION,
                    team
            );
        }

        return new WebsiteContactsResponse(
                settings.getWhatsappDisplay(),
                settings.getWhatsappDigits(),
                settings.getPhoneDisplay(),
                settings.getPhoneDigits(),
                settings.getSupportEmail(),
                settings.getOfficeHours(),
                settings.getLocationLabel(),
                team
        );
    }

    @Transactional
    public WebsiteContactsResponse updateContacts(UpdateWebsiteContactsRequest req) {
        String waDisplay = requireTrimmed(req.whatsappDisplay(), "Primary WhatsApp number is required.");
        String waDigits = normaliseDigits(req.whatsappDigits(), waDisplay, "Primary WhatsApp number must contain valid digits.");
        String phoneDisplay = requireTrimmed(req.phoneDisplay(), "Primary phone number is required.");
        String phoneDigits = normaliseDigits(req.phoneDigits(), phoneDisplay, "Primary phone number must contain valid digits.");
        String supportEmail = requireTrimmed(req.supportEmail(), "Support email is required.");
        String officeHours = trimToNull(req.officeHours());
        String location = trimToNull(req.locationLabel());

        List<PlatformTeamContact> nextTeam = new ArrayList<>();
        List<TeamContactInput> inputs = req.teamContacts() == null ? List.of() : req.teamContacts();
        for (int i = 0; i < inputs.size(); i++) {
            TeamContactInput item = inputs.get(i);
            String name = requireTrimmed(item.name(), "Each contact must have a name.");
            String display = requireTrimmed(item.display(), "Each contact must have a phone number.");
            String digits = normaliseDigits(item.digits(), display, "Contact '" + name + "' must have valid phone digits.");
            String leader = trimToNull(item.leader());
            String badge = trimToNull(item.badgeLabel());
            nextTeam.add(PlatformTeamContact.create(name, display, digits, leader, badge, i + 1));
        }

        PlatformContactSettings settings = settingsRepo.findFirstByOrderByIdAsc()
                .map(existing -> {
                    existing.update(waDisplay, waDigits, phoneDisplay, phoneDigits, supportEmail, officeHours, location);
                    return existing;
                })
                .orElseGet(() -> PlatformContactSettings.create(
                        waDisplay, waDigits, phoneDisplay, phoneDigits, supportEmail, officeHours, location
                ));
        settingsRepo.save(settings);

        teamRepo.deleteAllInBatch();
        teamRepo.saveAll(nextTeam);

        return getContacts();
    }

    /**
     * Strips formatting characters to produce international digits for tel:/wa.me links. If the
     * admin enters a 10-digit Nepali mobile number (97/98xxxxxxxx), prefixes country code 977.
     */
    static String normaliseDigits(String explicitDigits, String fallbackDisplay, String errorMessage) {
        String raw = trimToNull(explicitDigits) != null ? explicitDigits : fallbackDisplay;
        String digits = raw == null ? "" : raw.replaceAll("[^0-9]", "");
        if (digits.length() == 10 && (digits.startsWith("97") || digits.startsWith("98"))) {
            digits = "977" + digits;
        }
        if (digits.length() < 7 || digits.length() > 20) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, errorMessage);
        }
        return digits;
    }

    private static String requireTrimmed(String value, String errorMessage) {
        String clean = trimToNull(value);
        if (clean == null) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, errorMessage);
        }
        return clean;
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String t = value.trim();
        return t.isEmpty() ? null : t;
    }
}
