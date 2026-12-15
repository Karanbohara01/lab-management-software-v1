package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.order.entity.DiscountType;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;

@Entity
@Table(name = "lab_b2b_partner_rate")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabB2bPartnerRate extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "partner_id", nullable = false)
    private LabB2bPartner partner;

    @Column(name = "lab_test_id", nullable = false)
    private Long labTestId;

    /** Contract (patient-facing / billed) price for this client and test. */
    @Column(name = "custom_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal customPrice;

    /**
     * Per-test B2B discount off {@link #customPrice}:
     * null = inherit test catalog B2B discount or client default discount %,
     * NONE = explicit 0% (net ledger rate equals customPrice),
     * PERCENT = percentage off customPrice,
     * AMOUNT = fixed NPR off customPrice.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", length = 16)
    private DiscountType discountType;

    @Column(name = "discount_value", precision = 12, scale = 2)
    private BigDecimal discountValue;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public LabB2bPartner getPartner() { return partner; }
    public void setPartner(LabB2bPartner partner) { this.partner = partner; }
    public Long getLabTestId() { return labTestId; }
    public void setLabTestId(Long labTestId) { this.labTestId = labTestId; }
    public BigDecimal getCustomPrice() { return customPrice; }
    public void setCustomPrice(BigDecimal customPrice) { this.customPrice = customPrice; }
    public DiscountType getDiscountType() { return discountType; }
    public void setDiscountType(DiscountType discountType) { this.discountType = discountType; }
    public BigDecimal getDiscountValue() { return discountValue; }
    public void setDiscountValue(BigDecimal discountValue) { this.discountValue = discountValue; }
}
