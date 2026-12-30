package np.com.lims.hmis.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Lob;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "hmis_dhis2_submission")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class HmisDhis2Submission extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "period_code", nullable = false, length = 24)
    private String periodCode;

    @Column(name = "from_date", nullable = false)
    private LocalDate fromDate;

    @Column(name = "to_date", nullable = false)
    private LocalDate toDate;

    @Column(name = "dry_run", nullable = false)
    private boolean dryRun = false;

    @Column(nullable = false, length = 30)
    private String status;

    @Column(name = "http_status")
    private Integer httpStatus;

    @Column(name = "values_sent", nullable = false)
    private int valuesSent = 0;

    @Column(name = "imported_count", nullable = false)
    private int importedCount = 0;

    @Column(name = "updated_count", nullable = false)
    private int updatedCount = 0;

    @Column(name = "ignored_count", nullable = false)
    private int ignoredCount = 0;

    @Column(name = "conflict_count", nullable = false)
    private int conflictCount = 0;

    @Lob
    @Column(name = "request_payload_json", columnDefinition = "LONGTEXT")
    private String requestPayloadJson;

    @Lob
    @Column(name = "response_body_json", columnDefinition = "LONGTEXT")
    private String responseBodyJson;

    @Column(name = "error_message", length = 600)
    private String errorMessage;

    @Column(name = "submitted_by", length = 100)
    private String submittedBy;

    @Column(name = "submitted_at", nullable = false)
    private Instant submittedAt = Instant.now();

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getPeriodCode() { return periodCode; }
    public void setPeriodCode(String periodCode) { this.periodCode = periodCode; }
    public LocalDate getFromDate() { return fromDate; }
    public void setFromDate(LocalDate fromDate) { this.fromDate = fromDate; }
    public LocalDate getToDate() { return toDate; }
    public void setToDate(LocalDate toDate) { this.toDate = toDate; }
    public boolean isDryRun() { return dryRun; }
    public void setDryRun(boolean dryRun) { this.dryRun = dryRun; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Integer getHttpStatus() { return httpStatus; }
    public void setHttpStatus(Integer httpStatus) { this.httpStatus = httpStatus; }
    public int getValuesSent() { return valuesSent; }
    public void setValuesSent(int valuesSent) { this.valuesSent = valuesSent; }
    public int getImportedCount() { return importedCount; }
    public void setImportedCount(int importedCount) { this.importedCount = importedCount; }
    public int getUpdatedCount() { return updatedCount; }
    public void setUpdatedCount(int updatedCount) { this.updatedCount = updatedCount; }
    public int getIgnoredCount() { return ignoredCount; }
    public void setIgnoredCount(int ignoredCount) { this.ignoredCount = ignoredCount; }
    public int getConflictCount() { return conflictCount; }
    public void setConflictCount(int conflictCount) { this.conflictCount = conflictCount; }
    public String getRequestPayloadJson() { return requestPayloadJson; }
    public void setRequestPayloadJson(String requestPayloadJson) { this.requestPayloadJson = requestPayloadJson; }
    public String getResponseBodyJson() { return responseBodyJson; }
    public void setResponseBodyJson(String responseBodyJson) { this.responseBodyJson = responseBodyJson; }
    public String getErrorMessage() { return errorMessage; }
    public void setErrorMessage(String errorMessage) { this.errorMessage = errorMessage; }
    public String getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(String submittedBy) { this.submittedBy = submittedBy; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
}
