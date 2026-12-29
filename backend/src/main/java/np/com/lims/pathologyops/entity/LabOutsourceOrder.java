package np.com.lims.pathologyops.entity;

import jakarta.persistence.*;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "lab_outsource_order")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabOutsourceOrder extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "outsource_number", nullable = false, length = 50)
    private String outsourceNumber;

    /** OUTBOUND = Main hospital sending sample to a reference lab; INBOUND = Client clinic/hospital sending sample to main hospital. */
    @Column(nullable = false, length = 20)
    private String direction = "OUTBOUND";

    @Column(name = "sample_barcode", nullable = false, length = 80)
    private String sampleBarcode;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_age_sex", length = 40)
    private String patientAgeSex;

    @Column(name = "patient_phone", length = 40)
    private String patientPhone;

    @Column(name = "referring_doctor_id")
    private Long referringDoctorId;

    @Column(name = "referring_doctor_name", length = 160)
    private String referringDoctorName;

    @Column(name = "test_name", nullable = false, length = 500)
    private String testName;

    @Column(name = "requested_test_ids_json", columnDefinition = "TEXT")
    private String requestedTestIdsJson;

    @Column(name = "specimen_type", length = 40)
    private String specimenType;

    @Column(nullable = false, length = 16)
    private String priority = "ROUTINE";

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reference_lab_id", nullable = false)
    private LabB2bPartner referenceLab;

    @Column(name = "send_out_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal sendOutCost = BigDecimal.ZERO;

    @Column(name = "patient_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal patientPrice = BigDecimal.ZERO;

    @Column(name = "courier_name", length = 120)
    private String courierName;

    @Column(name = "courier_tracking", length = 100)
    private String courierTracking;

    @Column(nullable = false, length = 25)
    private String status = "PENDING";

    @Column(name = "dispatched_at")
    private Instant dispatchedAt;

    @Column(name = "received_at")
    private Instant receivedAt;

    @Column(name = "reported_at")
    private Instant reportedAt;

    @Column(name = "external_report_ref", length = 255)
    private String externalReportRef;

    @Column(name = "report_url", length = 500)
    private String reportUrl;

    @Column(name = "report_file_name", length = 180)
    private String reportFileName;

    @Column(name = "report_file_data_uri", columnDefinition = "MEDIUMTEXT")
    private String reportFileDataUri;

    @Column(name = "report_summary", columnDefinition = "TEXT")
    private String reportSummary;

    @Column(name = "linked_report_id")
    private Long linkedReportId;

    @Column(name = "linked_patient_id")
    private Long linkedPatientId;

    @Column(name = "linked_order_id")
    private Long linkedOrderId;

    @Column(name = "linked_order_number", length = 32)
    private String linkedOrderNumber;

    @Column(name = "linked_sample_id")
    private Long linkedSampleId;

    @Column(name = "submitted_by_name", length = 120)
    private String submittedByName;

    @Column(name = "ledger_posted", nullable = false)
    private boolean ledgerPosted = false;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getOutsourceNumber() { return outsourceNumber; }
    public void setOutsourceNumber(String outsourceNumber) { this.outsourceNumber = outsourceNumber; }
    public String getDirection() { return direction; }
    public void setDirection(String direction) { this.direction = direction; }
    public String getSampleBarcode() { return sampleBarcode; }
    public void setSampleBarcode(String sampleBarcode) { this.sampleBarcode = sampleBarcode; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientAgeSex() { return patientAgeSex; }
    public void setPatientAgeSex(String patientAgeSex) { this.patientAgeSex = patientAgeSex; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public Long getReferringDoctorId() { return referringDoctorId; }
    public void setReferringDoctorId(Long referringDoctorId) { this.referringDoctorId = referringDoctorId; }
    public String getReferringDoctorName() { return referringDoctorName; }
    public void setReferringDoctorName(String referringDoctorName) { this.referringDoctorName = referringDoctorName; }
    public String getTestName() { return testName; }
    public void setTestName(String testName) { this.testName = testName; }
    public String getRequestedTestIdsJson() { return requestedTestIdsJson; }
    public void setRequestedTestIdsJson(String requestedTestIdsJson) { this.requestedTestIdsJson = requestedTestIdsJson; }
    public String getSpecimenType() { return specimenType; }
    public void setSpecimenType(String specimenType) { this.specimenType = specimenType; }
    public String getPriority() { return priority; }
    public void setPriority(String priority) { this.priority = priority; }
    public LabB2bPartner getReferenceLab() { return referenceLab; }
    public void setReferenceLab(LabB2bPartner referenceLab) { this.referenceLab = referenceLab; }
    public BigDecimal getSendOutCost() { return sendOutCost; }
    public void setSendOutCost(BigDecimal sendOutCost) { this.sendOutCost = sendOutCost; }
    public BigDecimal getPatientPrice() { return patientPrice; }
    public void setPatientPrice(BigDecimal patientPrice) { this.patientPrice = patientPrice; }
    public String getCourierName() { return courierName; }
    public void setCourierName(String courierName) { this.courierName = courierName; }
    public String getCourierTracking() { return courierTracking; }
    public void setCourierTracking(String courierTracking) { this.courierTracking = courierTracking; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getDispatchedAt() { return dispatchedAt; }
    public void setDispatchedAt(Instant dispatchedAt) { this.dispatchedAt = dispatchedAt; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
    public Instant getReportedAt() { return reportedAt; }
    public void setReportedAt(Instant reportedAt) { this.reportedAt = reportedAt; }
    public String getExternalReportRef() { return externalReportRef; }
    public void setExternalReportRef(String externalReportRef) { this.externalReportRef = externalReportRef; }
    public String getReportUrl() { return reportUrl; }
    public void setReportUrl(String reportUrl) { this.reportUrl = reportUrl; }
    public String getReportFileName() { return reportFileName; }
    public void setReportFileName(String reportFileName) { this.reportFileName = reportFileName; }
    public String getReportFileDataUri() { return reportFileDataUri; }
    public void setReportFileDataUri(String reportFileDataUri) { this.reportFileDataUri = reportFileDataUri; }
    public String getReportSummary() { return reportSummary; }
    public void setReportSummary(String reportSummary) { this.reportSummary = reportSummary; }
    public Long getLinkedReportId() { return linkedReportId; }
    public void setLinkedReportId(Long linkedReportId) { this.linkedReportId = linkedReportId; }
    public Long getLinkedPatientId() { return linkedPatientId; }
    public void setLinkedPatientId(Long linkedPatientId) { this.linkedPatientId = linkedPatientId; }
    public Long getLinkedOrderId() { return linkedOrderId; }
    public void setLinkedOrderId(Long linkedOrderId) { this.linkedOrderId = linkedOrderId; }
    public String getLinkedOrderNumber() { return linkedOrderNumber; }
    public void setLinkedOrderNumber(String linkedOrderNumber) { this.linkedOrderNumber = linkedOrderNumber; }
    public Long getLinkedSampleId() { return linkedSampleId; }
    public void setLinkedSampleId(Long linkedSampleId) { this.linkedSampleId = linkedSampleId; }
    public String getSubmittedByName() { return submittedByName; }
    public void setSubmittedByName(String submittedByName) { this.submittedByName = submittedByName; }
    public boolean isLedgerPosted() { return ledgerPosted; }
    public void setLedgerPosted(boolean ledgerPosted) { this.ledgerPosted = ledgerPosted; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
