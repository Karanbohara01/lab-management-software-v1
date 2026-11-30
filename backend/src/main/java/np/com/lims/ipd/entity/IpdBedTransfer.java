package np.com.lims.ipd.entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "ipd_bed_transfer")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IpdBedTransfer extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "admission_id", nullable = false)
    @JsonIgnore
    private IpdAdmission admission;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "from_ward_id", nullable = false)
    private IpdWard fromWard;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "from_bed_id", nullable = false)
    private IpdBed fromBed;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "to_ward_id", nullable = false)
    private IpdWard toWard;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "to_bed_id", nullable = false)
    private IpdBed toBed;

    @Column(name = "transfer_reason", nullable = false, length = 255)
    private String transferReason;

    @Column(name = "transferred_by", nullable = false, length = 100)
    private String transferredBy;

    @Column(name = "transferred_at")
    private Instant transferredAt = Instant.now();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
        if (transferredAt == null) {
            this.transferredAt = Instant.now();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public IpdAdmission getAdmission() {
        return admission;
    }

    public void setAdmission(IpdAdmission admission) {
        this.admission = admission;
    }

    public IpdWard getFromWard() {
        return fromWard;
    }

    public void setFromWard(IpdWard fromWard) {
        this.fromWard = fromWard;
    }

    public IpdBed getFromBed() {
        return fromBed;
    }

    public void setFromBed(IpdBed fromBed) {
        this.fromBed = fromBed;
    }

    public IpdWard getToWard() {
        return toWard;
    }

    public void setToWard(IpdWard toWard) {
        this.toWard = toWard;
    }

    public IpdBed getToBed() {
        return toBed;
    }

    public void setToBed(IpdBed toBed) {
        this.toBed = toBed;
    }

    public String getTransferReason() {
        return transferReason;
    }

    public void setTransferReason(String transferReason) {
        this.transferReason = transferReason;
    }

    public String getTransferredBy() {
        return transferredBy;
    }

    public void setTransferredBy(String transferredBy) {
        this.transferredBy = transferredBy;
    }

    public Instant getTransferredAt() {
        return transferredAt;
    }

    public void setTransferredAt(Instant transferredAt) {
        this.transferredAt = transferredAt;
    }
}
