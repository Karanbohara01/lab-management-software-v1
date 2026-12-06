package np.com.lims.pharmacy.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.OneToMany;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.BatchSize;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "pharmacy_ward_indent")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PharmacyWardIndent extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "indent_number", nullable = false, length = 60)
    private String indentNumber;

    @Column(name = "ward_name", nullable = false, length = 100)
    private String wardName;

    @Column(name = "bed_number", length = 50)
    private String bedNumber;

    @Column(name = "patient_name", nullable = false)
    private String patientName;

    @Column(name = "patient_mrn", length = 100)
    private String patientMrn;

    @Column(name = "urgency", nullable = false, length = 30)
    private String urgency = "ROUTINE"; // 'STAT_EMERGENCY', 'URGENT', 'ROUTINE'

    @Column(name = "status", nullable = false, length = 30)
    private String status = "PENDING"; // 'PENDING', 'IN_PROGRESS', 'DISPENSED', 'CANCELLED'

    @Column(name = "requested_by", length = 100)
    private String requestedBy;

    @Column(name = "doctor_name", length = 100)
    private String doctorName;

    @Column(name = "clinical_notes", columnDefinition = "TEXT")
    private String clinicalNotes;

    @Column(name = "total_cost_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalCostAmount = BigDecimal.ZERO;

    @Column(name = "total_bill_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalBillAmount = BigDecimal.ZERO;

    @Column(name = "dispensed_at")
    private Instant dispensedAt;

    @Column(name = "dispensed_by", length = 100)
    private String dispensedBy;

    @BatchSize(size = 50)
    @OneToMany(mappedBy = "indent", cascade = CascadeType.ALL, orphanRemoval = true)
    private List<PharmacyWardIndentItem> items = new ArrayList<>();

    @PrePersist
    public void prePersist() {
        if (organizationId == null) {
            // Fail loudly rather than silently filing the row under organization 1 when no tenant is bound.
            this.organizationId = TenantContext.require();
        }
    }

    public void addItem(PharmacyWardIndentItem item) {
        items.add(item);
        item.setIndent(this);
    }

    public void removeItem(PharmacyWardIndentItem item) {
        items.remove(item);
        item.setIndent(null);
    }

    // Getters and Setters
    public Long getOrganizationId() {
        return organizationId;
    }

    public void setOrganizationId(Long organizationId) {
        this.organizationId = organizationId;
    }

    public String getIndentNumber() {
        return indentNumber;
    }

    public void setIndentNumber(String indentNumber) {
        this.indentNumber = indentNumber;
    }

    public String getWardName() {
        return wardName;
    }

    public void setWardName(String wardName) {
        this.wardName = wardName;
    }

    public String getBedNumber() {
        return bedNumber;
    }

    public void setBedNumber(String bedNumber) {
        this.bedNumber = bedNumber;
    }

    public String getPatientName() {
        return patientName;
    }

    public void setPatientName(String patientName) {
        this.patientName = patientName;
    }

    public String getPatientMrn() {
        return patientMrn;
    }

    public void setPatientMrn(String patientMrn) {
        this.patientMrn = patientMrn;
    }

    public String getUrgency() {
        return urgency;
    }

    public void setUrgency(String urgency) {
        this.urgency = urgency;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getRequestedBy() {
        return requestedBy;
    }

    public void setRequestedBy(String requestedBy) {
        this.requestedBy = requestedBy;
    }

    public String getDoctorName() {
        return doctorName;
    }

    public void setDoctorName(String doctorName) {
        this.doctorName = doctorName;
    }

    public String getClinicalNotes() {
        return clinicalNotes;
    }

    public void setClinicalNotes(String clinicalNotes) {
        this.clinicalNotes = clinicalNotes;
    }

    public BigDecimal getTotalCostAmount() {
        return totalCostAmount;
    }

    public void setTotalCostAmount(BigDecimal totalCostAmount) {
        this.totalCostAmount = totalCostAmount;
    }

    public BigDecimal getTotalBillAmount() {
        return totalBillAmount;
    }

    public void setTotalBillAmount(BigDecimal totalBillAmount) {
        this.totalBillAmount = totalBillAmount;
    }

    public Instant getDispensedAt() {
        return dispensedAt;
    }

    public void setDispensedAt(Instant dispensedAt) {
        this.dispensedAt = dispensedAt;
    }

    public String getDispensedBy() {
        return dispensedBy;
    }

    public void setDispensedBy(String dispensedBy) {
        this.dispensedBy = dispensedBy;
    }

    public List<PharmacyWardIndentItem> getItems() {
        return items;
    }

    public void setItems(List<PharmacyWardIndentItem> items) {
        this.items = items;
    }
}
