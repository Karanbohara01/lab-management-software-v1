package np.com.lims.platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;

/**
 * Platform-level contact channels shown across the public landing site (top navbar strip, floating
 * WhatsApp button, demo request CTA, and footer). Single row managed by Super Admin.
 */
@Entity
@Table(name = "platform_contact_settings")
public class PlatformContactSettings extends BaseEntity {

    @Column(name = "whatsapp_display", nullable = false, length = 40)
    private String whatsappDisplay;

    @Column(name = "whatsapp_digits", nullable = false, length = 24)
    private String whatsappDigits;

    @Column(name = "phone_display", nullable = false, length = 40)
    private String phoneDisplay;

    @Column(name = "phone_digits", nullable = false, length = 24)
    private String phoneDigits;

    @Column(name = "support_email", nullable = false, length = 160)
    private String supportEmail;

    @Column(name = "office_hours", length = 120)
    private String officeHours;

    @Column(name = "location_label", length = 120)
    private String locationLabel;

    protected PlatformContactSettings() {
    }

    public static PlatformContactSettings create(
            String whatsappDisplay,
            String whatsappDigits,
            String phoneDisplay,
            String phoneDigits,
            String supportEmail,
            String officeHours,
            String locationLabel
    ) {
        PlatformContactSettings s = new PlatformContactSettings();
        s.update(whatsappDisplay, whatsappDigits, phoneDisplay, phoneDigits, supportEmail, officeHours, locationLabel);
        return s;
    }

    public void update(
            String whatsappDisplay,
            String whatsappDigits,
            String phoneDisplay,
            String phoneDigits,
            String supportEmail,
            String officeHours,
            String locationLabel
    ) {
        this.whatsappDisplay = whatsappDisplay;
        this.whatsappDigits = whatsappDigits;
        this.phoneDisplay = phoneDisplay;
        this.phoneDigits = phoneDigits;
        this.supportEmail = supportEmail;
        this.officeHours = officeHours;
        this.locationLabel = locationLabel;
    }

    public String getWhatsappDisplay() {
        return whatsappDisplay;
    }

    public String getWhatsappDigits() {
        return whatsappDigits;
    }

    public String getPhoneDisplay() {
        return phoneDisplay;
    }

    public String getPhoneDigits() {
        return phoneDigits;
    }

    public String getSupportEmail() {
        return supportEmail;
    }

    public String getOfficeHours() {
        return officeHours;
    }

    public String getLocationLabel() {
        return locationLabel;
    }
}
