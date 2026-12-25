package np.com.lims.platform.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;

/**
 * One direct team/company contact row shown inside the "More" dropdown in the public website
 * navbar. Managed by Super Admin alongside Leadership profiles.
 */
@Entity
@Table(name = "platform_team_contact")
public class PlatformTeamContact extends BaseEntity {

    @Column(nullable = false, length = 160)
    private String name;

    @Column(name = "display_phone", nullable = false, length = 40)
    private String displayPhone;

    @Column(nullable = false, length = 24)
    private String digits;

    @Column(name = "leader_first_name", length = 80)
    private String leaderFirstName;

    @Column(name = "badge_label", length = 40)
    private String badgeLabel;

    @Column(name = "display_order", nullable = false)
    private int displayOrder;

    protected PlatformTeamContact() {
    }

    public static PlatformTeamContact create(
            String name,
            String displayPhone,
            String digits,
            String leaderFirstName,
            String badgeLabel,
            int displayOrder
    ) {
        PlatformTeamContact c = new PlatformTeamContact();
        c.name = name;
        c.displayPhone = displayPhone;
        c.digits = digits;
        c.leaderFirstName = leaderFirstName;
        c.badgeLabel = badgeLabel;
        c.displayOrder = displayOrder;
        return c;
    }

    public String getName() {
        return name;
    }

    public String getDisplayPhone() {
        return displayPhone;
    }

    public String getDigits() {
        return digits;
    }

    public String getLeaderFirstName() {
        return leaderFirstName;
    }

    public String getBadgeLabel() {
        return badgeLabel;
    }

    public int getDisplayOrder() {
        return displayOrder;
    }
}
