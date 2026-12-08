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

    @Column(name = "sample_barcode", nullable = false, length = 80)
    private String sampleBarcode;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "test_name", nullable = false, length = 200)
    private String testName;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "reference_lab_id", nullable = false)
    private LabB2bPartner referenceLab;

    @Column(name = "send_out_cost", nullable = false, precision = 12, scale = 2)
    private BigDecimal sendOutCost = BigDecimal.ZERO;

    @Column(name = "patient_price", nullable = false, precision = 12, scale = 2)
    private BigDecimal patientPrice = BigDecimal.ZERO;

    @Column(name = "courier_tracking", length = 100)
    private String courierTracking;

    @Column(nullable = false, length = 25)
    private String status = "PENDING";

    @Column(name = "dispatched_at")
    private Instant dispatchedAt;

    @Column(name = "received_at")
    private Instant receivedAt;

    @Column(name = "external_report_ref", length = 255)
    private String externalReportRef;

    @Column(length = 500)
    private String notes;

    @PrePersist
    void assignTenant() {
        if (organizationId == null) organizationId = TenantContext.require();
    }

    public Long getOrganizationId() { return organizationId; }
    public String getOutsourceNumber() { return outsourceNumber; }
    public void setOutsourceNumber(String outsourceNumber) { this.outsourceNumber = outsourceNumber; }
    public String getSampleBarcode() { return sampleBarcode; }
    public void setSampleBarcode(String sampleBarcode) { this.sampleBarcode = sampleBarcode; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getTestName() { return testName; }
    public void setTestName(String testName) { this.testName = testName; }
    public LabB2bPartner getReferenceLab() { return referenceLab; }
    public void setReferenceLab(LabB2bPartner referenceLab) { this.referenceLab = referenceLab; }
    public BigDecimal getSendOutCost() { return sendOutCost; }
    public void setSendOutCost(BigDecimal sendOutCost) { this.sendOutCost = sendOutCost; }
    public BigDecimal getPatientPrice() { return patientPrice; }
    public void setPatientPrice(BigDecimal patientPrice) { this.patientPrice = patientPrice; }
    public String getCourierTracking() { return courierTracking; }
    public void setCourierTracking(String courierTracking) { this.courierTracking = courierTracking; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public Instant getDispatchedAt() { return dispatchedAt; }
    public void setDispatchedAt(Instant dispatchedAt) { this.dispatchedAt = dispatchedAt; }
    public Instant getReceivedAt() { return receivedAt; }
    public void setReceivedAt(Instant receivedAt) { this.receivedAt = receivedAt; }
    public String getExternalReportRef() { return externalReportRef; }
    public void setExternalReportRef(String externalReportRef) { this.externalReportRef = externalReportRef; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
