package np.com.lims.inventory.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

@Entity
@Table(name = "supplier")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class Supplier extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(nullable = false, length = 200)
    private String name;

    @Column(name = "contact_person", length = 160)
    private String contactPerson;

    @Column(length = 48)
    private String phone;

    @Column(length = 160)
    private String email;

    @Column(length = 300)
    private String address;

    @Column(name = "pan_number", length = 40)
    private String panNumber;

    /** What this supplier was already owed when the lab moved onto this system. */
    @Column(name = "opening_balance", nullable = false, precision = 14, scale = 2)
    private java.math.BigDecimal openingBalance = java.math.BigDecimal.ZERO;

    /**
     * What is owed right now. Denormalised from {@code supplier_ledger_entry} so a list of
     * suppliers can show balances without summing a ledger per row, exactly as
     * {@code LabB2bPartner.currentBalance} does for the receivable side.
     */
    @Column(name = "current_balance", nullable = false, precision = 14, scale = 2)
    private java.math.BigDecimal currentBalance = java.math.BigDecimal.ZERO;

    /** Agreed days to pay; null means no term was recorded. */
    @Column(name = "credit_days")
    private Integer creditDays;

    @Column(nullable = false)
    private boolean active = true;

    protected Supplier() {
    }

    public static Supplier create(String name) {
        Supplier s = new Supplier();
        s.name = name;
        s.active = true;
        return s;
    }

    public void update(String name, String contactPerson, String phone, String email, String address, String panNumber) {
        this.name = name;
        this.contactPerson = contactPerson;
        this.phone = phone;
        this.email = email;
        this.address = address;
        this.panNumber = panNumber;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public String getName() {
        return name;
    }

    public String getContactPerson() {
        return contactPerson;
    }

    public String getPhone() {
        return phone;
    }

    public String getEmail() {
        return email;
    }

    public String getAddress() {
        return address;
    }

    public String getPanNumber() {
        return panNumber;
    }

    public boolean isActive() {
        return active;
    }

    public java.math.BigDecimal getOpeningBalance() { return openingBalance; }
    public void setOpeningBalance(java.math.BigDecimal openingBalance) { this.openingBalance = openingBalance; }
    public java.math.BigDecimal getCurrentBalance() { return currentBalance; }
    public void setCurrentBalance(java.math.BigDecimal currentBalance) { this.currentBalance = currentBalance; }
    public Integer getCreditDays() { return creditDays; }
    public void setCreditDays(Integer creditDays) { this.creditDays = creditDays; }
}
