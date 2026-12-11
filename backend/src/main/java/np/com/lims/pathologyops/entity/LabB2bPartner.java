package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "lab_b2b_partner")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabB2bPartner extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "partner_type", nullable = false, length = 30)
    private String partnerType = "COLLECTION_CENTER";

    @Column(nullable = false, length = 40)
    private String code;

    @Column(nullable = false, length = 180)
    private String name;

    @Column(name = "contact_person", length = 120)
    private String contactPerson;

    @Column(length = 40)
    private String phone;

    @Column(length = 150)
    private String email;

    @Column(length = 100)
    private String city;

    @Column(name = "pan_number", length = 30)
    private String panNumber;

    @Column(name = "discount_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal discountPercent = BigDecimal.ZERO;

    @Column(name = "credit_limit", nullable = false, precision = 14, scale = 2)
    private BigDecimal creditLimit = BigDecimal.ZERO;

    /** Days a client has to pay an invoice; 0 means due on receipt. Drives invoice.due_date. */
    @Column(name = "credit_days", nullable = false)
    private int creditDays = 30;

    @Column(name = "current_balance", nullable = false, precision = 14, scale = 2)
    private BigDecimal currentBalance = BigDecimal.ZERO;

    @Column(nullable = false)
    private boolean active = true;

    @Column(name = "portal_token", length = 64, unique = true)
    private String portalToken;

    @Column(name = "portal_enabled", nullable = false)
    private boolean portalEnabled = true;

    @Column(name = "portal_pin", length = 100)
    private String portalPin;

    @Column(name = "enforce_credit_limit", nullable = false)
    private boolean enforceCreditLimit = false;

    @Column(name = "allow_blank_letterhead", nullable = false)
    private boolean allowBlankLetterhead = true;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getPartnerType() { return partnerType; }
    public void setPartnerType(String partnerType) { this.partnerType = partnerType; }
    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContactPerson() { return contactPerson; }
    public void setContactPerson(String contactPerson) { this.contactPerson = contactPerson; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }
    public String getPanNumber() { return panNumber; }
    public void setPanNumber(String panNumber) { this.panNumber = panNumber; }
    public BigDecimal getDiscountPercent() { return discountPercent; }
    public void setDiscountPercent(BigDecimal discountPercent) { this.discountPercent = discountPercent; }
    public BigDecimal getCreditLimit() { return creditLimit; }
    public void setCreditLimit(BigDecimal creditLimit) { this.creditLimit = creditLimit; }
    public int getCreditDays() { return creditDays; }
    public void setCreditDays(int creditDays) { this.creditDays = Math.max(0, creditDays); }
    public BigDecimal getCurrentBalance() { return currentBalance; }
    public void setCurrentBalance(BigDecimal currentBalance) { this.currentBalance = currentBalance; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getPortalToken() { return portalToken; }
    public void setPortalToken(String portalToken) { this.portalToken = portalToken; }
    public boolean isPortalEnabled() { return portalEnabled; }
    public void setPortalEnabled(boolean portalEnabled) { this.portalEnabled = portalEnabled; }
    public String getPortalPin() { return portalPin; }
    public void setPortalPin(String portalPin) { this.portalPin = portalPin; }
    public boolean isEnforceCreditLimit() { return enforceCreditLimit; }
    public void setEnforceCreditLimit(boolean enforceCreditLimit) { this.enforceCreditLimit = enforceCreditLimit; }
    public boolean isAllowBlankLetterhead() { return allowBlankLetterhead; }
    public void setAllowBlankLetterhead(boolean allowBlankLetterhead) { this.allowBlankLetterhead = allowBlankLetterhead; }
}
