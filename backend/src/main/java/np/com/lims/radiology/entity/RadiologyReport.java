package np.com.lims.radiology.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "radiology_report")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class RadiologyReport extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "study_id", nullable = false)
    private Long studyId;

    @Column(name = "order_id", nullable = false)
    private Long orderId;

    @Column(name = "report_number", nullable = false, length = 60)
    private String reportNumber;

    @Column(name = "radiologist_id")
    private Long radiologistId;

    @Column(name = "radiologist_name", nullable = false, length = 150)
    private String radiologistName;

    @Column(name = "radiologist_nmc_no", length = 50)
    private String radiologistNmcNo;

    @Column(name = "clinical_history", columnDefinition = "TEXT")
    private String clinicalHistory;

    @Column(columnDefinition = "TEXT")
    private String technique;

    @Column(columnDefinition = "TEXT")
    private String comparison;

    @Column(nullable = false, columnDefinition = "LONGTEXT")
    private String findings;

    @Column(nullable = false, columnDefinition = "LONGTEXT")
    private String impression;

    @Column(columnDefinition = "TEXT")
    private String recommendations;

    @Column(name = "bi_rads_score", length = 30)
    private String biRadsScore;

    @Column(name = "is_critical", nullable = false)
    private Boolean isCritical = false;

    @Column(name = "critical_notified_to", length = 150)
    private String criticalNotifiedTo;

    @Column(name = "critical_notified_at")
    private Instant criticalNotifiedAt;

    @Column(nullable = false, length = 30)
    private String status = "FINAL"; // DRAFT, PRELIMINARY, FINAL, ADDENDUM

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            Long tenant = TenantContext.get();
            this.organizationId = tenant != null ? tenant : 1L;
        }
        if (verifiedAt == null && "FINAL".equalsIgnoreCase(status)) {
            this.verifiedAt = Instant.now();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public Long getStudyId() {
        return studyId;
    }

    public void setStudyId(Long studyId) {
        this.studyId = studyId;
    }

    public Long getOrderId() {
        return orderId;
    }

    public void setOrderId(Long orderId) {
        this.orderId = orderId;
    }

    public String getReportNumber() {
        return reportNumber;
    }

    public void setReportNumber(String reportNumber) {
        this.reportNumber = reportNumber;
    }

    public Long getRadiologistId() {
        return radiologistId;
    }

    public void setRadiologistId(Long radiologistId) {
        this.radiologistId = radiologistId;
    }

    public String getRadiologistName() {
        return radiologistName;
    }

    public void setRadiologistName(String radiologistName) {
        this.radiologistName = radiologistName;
    }

    public String getRadiologistNmcNo() {
        return radiologistNmcNo;
    }

    public void setRadiologistNmcNo(String radiologistNmcNo) {
        this.radiologistNmcNo = radiologistNmcNo;
    }

    public String getClinicalHistory() {
        return clinicalHistory;
    }

    public void setClinicalHistory(String clinicalHistory) {
        this.clinicalHistory = clinicalHistory;
    }

    public String getTechnique() {
        return technique;
    }

    public void setTechnique(String technique) {
        this.technique = technique;
    }

    public String getComparison() {
        return comparison;
    }

    public void setComparison(String comparison) {
        this.comparison = comparison;
    }

    public String getFindings() {
        return findings;
    }

    public void setFindings(String findings) {
        this.findings = findings;
    }

    public String getImpression() {
        return impression;
    }

    public void setImpression(String impression) {
        this.impression = impression;
    }

    public String getRecommendations() {
        return recommendations;
    }

    public void setRecommendations(String recommendations) {
        this.recommendations = recommendations;
    }

    public String getBiRadsScore() {
        return biRadsScore;
    }

    public void setBiRadsScore(String biRadsScore) {
        this.biRadsScore = biRadsScore;
    }

    public Boolean getIsCritical() {
        return isCritical;
    }

    public void setIsCritical(Boolean isCritical) {
        this.isCritical = isCritical;
    }

    public String getCriticalNotifiedTo() {
        return criticalNotifiedTo;
    }

    public void setCriticalNotifiedTo(String criticalNotifiedTo) {
        this.criticalNotifiedTo = criticalNotifiedTo;
    }

    public Instant getCriticalNotifiedAt() {
        return criticalNotifiedAt;
    }

    public void setCriticalNotifiedAt(Instant criticalNotifiedAt) {
        this.criticalNotifiedAt = criticalNotifiedAt;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public Instant getVerifiedAt() {
        return verifiedAt;
    }

    public void setVerifiedAt(Instant verifiedAt) {
        this.verifiedAt = verifiedAt;
    }
}
