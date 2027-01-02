package np.com.lims.ivf.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;

@Entity
@Table(name = "ivf_andrology")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class IvfAndrology extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "couple_id", nullable = false)
    private Long coupleId;

    @Column(name = "cycle_id")
    private Long cycleId;

    @Column(name = "sample_date", nullable = false)
    private LocalDate sampleDate;

    @Column(name = "abstinence_days")
    private Integer abstinenceDays;

    @Column(name = "collection_method", length = 40)
    private String collectionMethod = "MASTURBATION";

    @Column(name = "volume_ml", precision = 5, scale = 2)
    private BigDecimal volumeMl;

    @Column(name = "concentration_million_ml", precision = 7, scale = 2)
    private BigDecimal concentrationMillionMl;

    @Column(name = "total_motility_pct", precision = 5, scale = 2)
    private BigDecimal totalMotilityPct;

    @Column(name = "progressive_motility_pct", precision = 5, scale = 2)
    private BigDecimal progressiveMotilityPct;

    @Column(name = "normal_morphology_pct", precision = 5, scale = 2)
    private BigDecimal normalMorphologyPct;

    @Column(name = "prep_method", length = 40)
    private String prepMethod = "DENSITY_GRADIENT";

    @Column(name = "post_wash_concentration", precision = 7, scale = 2)
    private BigDecimal postWashConcentration;

    @Column(name = "post_wash_motility_pct", precision = 5, scale = 2)
    private BigDecimal postWashMotilityPct;

    @Column(name = "post_wash_volume_ml", precision = 5, scale = 2)
    private BigDecimal postWashVolumeMl;

    @Column(name = "andrologist_name", length = 120)
    private String andrologistName;

    @Column(name = "impression", length = 400)
    private String impression;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public Long getCoupleId() { return coupleId; }
    public void setCoupleId(Long coupleId) { this.coupleId = coupleId; }
    public Long getCycleId() { return cycleId; }
    public void setCycleId(Long cycleId) { this.cycleId = cycleId; }
    public LocalDate getSampleDate() { return sampleDate; }
    public void setSampleDate(LocalDate sampleDate) { this.sampleDate = sampleDate; }
    public Integer getAbstinenceDays() { return abstinenceDays; }
    public void setAbstinenceDays(Integer abstinenceDays) { this.abstinenceDays = abstinenceDays; }
    public String getCollectionMethod() { return collectionMethod; }
    public void setCollectionMethod(String collectionMethod) { this.collectionMethod = collectionMethod; }
    public BigDecimal getVolumeMl() { return volumeMl; }
    public void setVolumeMl(BigDecimal volumeMl) { this.volumeMl = volumeMl; }
    public BigDecimal getConcentrationMillionMl() { return concentrationMillionMl; }
    public void setConcentrationMillionMl(BigDecimal concentrationMillionMl) { this.concentrationMillionMl = concentrationMillionMl; }
    public BigDecimal getTotalMotilityPct() { return totalMotilityPct; }
    public void setTotalMotilityPct(BigDecimal totalMotilityPct) { this.totalMotilityPct = totalMotilityPct; }
    public BigDecimal getProgressiveMotilityPct() { return progressiveMotilityPct; }
    public void setProgressiveMotilityPct(BigDecimal progressiveMotilityPct) { this.progressiveMotilityPct = progressiveMotilityPct; }
    public BigDecimal getNormalMorphologyPct() { return normalMorphologyPct; }
    public void setNormalMorphologyPct(BigDecimal normalMorphologyPct) { this.normalMorphologyPct = normalMorphologyPct; }
    public String getPrepMethod() { return prepMethod; }
    public void setPrepMethod(String prepMethod) { this.prepMethod = prepMethod; }
    public BigDecimal getPostWashConcentration() { return postWashConcentration; }
    public void setPostWashConcentration(BigDecimal postWashConcentration) { this.postWashConcentration = postWashConcentration; }
    public BigDecimal getPostWashMotilityPct() { return postWashMotilityPct; }
    public void setPostWashMotilityPct(BigDecimal postWashMotilityPct) { this.postWashMotilityPct = postWashMotilityPct; }
    public BigDecimal getPostWashVolumeMl() { return postWashVolumeMl; }
    public void setPostWashVolumeMl(BigDecimal postWashVolumeMl) { this.postWashVolumeMl = postWashVolumeMl; }
    public String getAndrologistName() { return andrologistName; }
    public void setAndrologistName(String andrologistName) { this.andrologistName = andrologistName; }
    public String getImpression() { return impression; }
    public void setImpression(String impression) { this.impression = impression; }
}
