package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.time.Instant;

@Entity
@Table(name = "lab_analyzer_message")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabAnalyzerMessage extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "analyzer_id", nullable = false)
    private LabAnalyzer analyzer;

    @Column(name = "sample_barcode", nullable = false, length = 80)
    private String sampleBarcode;

    @Column(name = "message_format", nullable = false, length = 20)
    private String messageFormat = "JSON";

    @Column(name = "raw_payload", columnDefinition = "TEXT")
    private String rawPayload;

    @Column(name = "parsed_results_json", nullable = false, columnDefinition = "TEXT")
    private String parsedResultsJson;

    @Column(nullable = false, length = 20)
    private String status = "RECEIVED";

    @Column(name = "status_note", length = 300)
    private String statusNote;

    @Column(name = "matched_sample_id")
    private Long matchedSampleId;

    @Column(name = "matched_patient_name", length = 160)
    private String matchedPatientName;

    @Column(name = "matched_count", nullable = false)
    private int matchedCount = 0;

    @Column(name = "unmatched_codes", columnDefinition = "TEXT")
    private String unmatchedCodes;

    @Column(name = "is_qc", nullable = false)
    private boolean qc = false;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt = Instant.now();

    @Column(name = "applied_at")
    private Instant appliedAt;

    @Column(name = "applied_by", length = 100)
    private String appliedBy;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public LabAnalyzer getAnalyzer() { return analyzer; }
    public void setAnalyzer(LabAnalyzer analyzer) { this.analyzer = analyzer; }
    public String getSampleBarcode() { return sampleBarcode; }
    public void setSampleBarcode(String sampleBarcode) { this.sampleBarcode = sampleBarcode; }
    public String getMessageFormat() { return messageFormat; }
    public void setMessageFormat(String messageFormat) { this.messageFormat = messageFormat; }
    public String getRawPayload() { return rawPayload; }
    public void setRawPayload(String rawPayload) { this.rawPayload = rawPayload; }
    public String getParsedResultsJson() { return parsedResultsJson; }
    public void setParsedResultsJson(String parsedResultsJson) { this.parsedResultsJson = parsedResultsJson; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getStatusNote() { return statusNote; }
    public void setStatusNote(String statusNote) { this.statusNote = statusNote; }
    public Long getMatchedSampleId() { return matchedSampleId; }
    public void setMatchedSampleId(Long matchedSampleId) { this.matchedSampleId = matchedSampleId; }
    public String getMatchedPatientName() { return matchedPatientName; }
    public void setMatchedPatientName(String matchedPatientName) { this.matchedPatientName = matchedPatientName; }
    public int getMatchedCount() { return matchedCount; }
    public void setMatchedCount(int matchedCount) { this.matchedCount = matchedCount; }
    public String getUnmatchedCodes() { return unmatchedCodes; }
    public void setUnmatchedCodes(String unmatchedCodes) { this.unmatchedCodes = unmatchedCodes; }
    public boolean isQc() { return qc; }
    public void setQc(boolean qc) { this.qc = qc; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
    public Instant getAppliedAt() { return appliedAt; }
    public void setAppliedAt(Instant appliedAt) { this.appliedAt = appliedAt; }
    public String getAppliedBy() { return appliedBy; }
    public void setAppliedBy(String appliedBy) { this.appliedBy = appliedBy; }
}
