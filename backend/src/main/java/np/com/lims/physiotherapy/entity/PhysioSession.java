package np.com.lims.physiotherapy.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.tenant.TenantContext;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "physio_session")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class PhysioSession extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "session_number", nullable = false, length = 60)
    private String sessionNumber;

    @Column(name = "session_date", nullable = false)
    private LocalDate sessionDate;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 50)
    private String patientPhone;

    @Column(name = "plan_id")
    private Long planId;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "session_index")
    private Integer sessionIndex;

    @Column(name = "therapist_id")
    private Long therapistId;

    @Column(name = "therapist_name", nullable = false, length = 160)
    private String therapistName;

    @Column(name = "status", nullable = false, length = 30)
    private String status = "COMPLETED";

    @Column(name = "care_setting", nullable = false, length = 20)
    private String careSetting = "CLINIC";

    @Column(name = "home_visit_address", length = 300)
    private String homeVisitAddress;

    @Column(name = "home_visit_fee", nullable = false, precision = 10, scale = 2)
    private BigDecimal homeVisitFee = BigDecimal.ZERO;

    @Column(name = "covered_by_package", nullable = false)
    private boolean coveredByPackage = false;

    @Column(name = "therapist_commission_pct", nullable = false, precision = 5, scale = 2)
    private BigDecimal therapistCommissionPct = BigDecimal.ZERO;

    @Column(name = "therapist_commission_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal therapistCommissionAmount = BigDecimal.ZERO;

    @Column(name = "pre_vas_pain")
    private Integer preVasPain;

    @Column(name = "post_vas_pain")
    private Integer postVasPain;

    @Column(name = "rom_progress", length = 400)
    private String romProgress;

    @Column(name = "session_notes", columnDefinition = "TEXT")
    private String sessionNotes;

    @Column(name = "concession_type", nullable = false, length = 30)
    private String concessionType = "NONE";

    @Column(name = "concession_percent", nullable = false, precision = 5, scale = 2)
    private BigDecimal concessionPercent = BigDecimal.ZERO;

    @Column(name = "gross_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal grossAmount = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "net_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal netAmount = BigDecimal.ZERO;

    @Column(name = "paid_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(name = "payment_status", nullable = false, length = 20)
    private String paymentStatus = "UNPAID";

    @Column(name = "payment_method", length = 30)
    private String paymentMethod;

    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "invoice_number", length = 32)
    private String invoiceNumber;

    @OneToMany(mappedBy = "session", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @OrderBy("id ASC")
    private List<PhysioSessionItem> items = new ArrayList<>();

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public void addItem(PhysioSessionItem item) {
        item.setSession(this);
        this.items.add(item);
    }

    public Long getOrganizationId() { return organizationId; }
    public void setOrganizationId(Long organizationId) { this.organizationId = organizationId; }
    public String getSessionNumber() { return sessionNumber; }
    public void setSessionNumber(String sessionNumber) { this.sessionNumber = sessionNumber; }
    public LocalDate getSessionDate() { return sessionDate; }
    public void setSessionDate(LocalDate sessionDate) { this.sessionDate = sessionDate; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public Long getPlanId() { return planId; }
    public void setPlanId(Long planId) { this.planId = planId; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Integer getSessionIndex() { return sessionIndex; }
    public void setSessionIndex(Integer sessionIndex) { this.sessionIndex = sessionIndex; }
    public Long getTherapistId() { return therapistId; }
    public void setTherapistId(Long therapistId) { this.therapistId = therapistId; }
    public String getTherapistName() { return therapistName; }
    public void setTherapistName(String therapistName) { this.therapistName = therapistName; }
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getCareSetting() { return careSetting; }
    public void setCareSetting(String careSetting) { this.careSetting = careSetting; }
    public String getHomeVisitAddress() { return homeVisitAddress; }
    public void setHomeVisitAddress(String homeVisitAddress) { this.homeVisitAddress = homeVisitAddress; }
    public BigDecimal getHomeVisitFee() { return homeVisitFee; }
    public void setHomeVisitFee(BigDecimal homeVisitFee) { this.homeVisitFee = homeVisitFee; }
    public boolean isCoveredByPackage() { return coveredByPackage; }
    public void setCoveredByPackage(boolean coveredByPackage) { this.coveredByPackage = coveredByPackage; }
    public BigDecimal getTherapistCommissionPct() { return therapistCommissionPct; }
    public void setTherapistCommissionPct(BigDecimal therapistCommissionPct) { this.therapistCommissionPct = therapistCommissionPct; }
    public BigDecimal getTherapistCommissionAmount() { return therapistCommissionAmount; }
    public void setTherapistCommissionAmount(BigDecimal therapistCommissionAmount) { this.therapistCommissionAmount = therapistCommissionAmount; }
    public Integer getPreVasPain() { return preVasPain; }
    public void setPreVasPain(Integer preVasPain) { this.preVasPain = preVasPain; }
    public Integer getPostVasPain() { return postVasPain; }
    public void setPostVasPain(Integer postVasPain) { this.postVasPain = postVasPain; }
    public String getRomProgress() { return romProgress; }
    public void setRomProgress(String romProgress) { this.romProgress = romProgress; }
    public String getSessionNotes() { return sessionNotes; }
    public void setSessionNotes(String sessionNotes) { this.sessionNotes = sessionNotes; }
    public String getConcessionType() { return concessionType; }
    public void setConcessionType(String concessionType) { this.concessionType = concessionType; }
    public BigDecimal getConcessionPercent() { return concessionPercent; }
    public void setConcessionPercent(BigDecimal concessionPercent) { this.concessionPercent = concessionPercent; }
    public BigDecimal getGrossAmount() { return grossAmount; }
    public void setGrossAmount(BigDecimal grossAmount) { this.grossAmount = grossAmount; }
    public BigDecimal getDiscountAmount() { return discountAmount; }
    public void setDiscountAmount(BigDecimal discountAmount) { this.discountAmount = discountAmount; }
    public BigDecimal getNetAmount() { return netAmount; }
    public void setNetAmount(BigDecimal netAmount) { this.netAmount = netAmount; }
    public BigDecimal getPaidAmount() { return paidAmount; }
    public void setPaidAmount(BigDecimal paidAmount) { this.paidAmount = paidAmount; }
    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }
    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }
    public Long getInvoiceId() { return invoiceId; }
    public void setInvoiceId(Long invoiceId) { this.invoiceId = invoiceId; }
    public String getInvoiceNumber() { return invoiceNumber; }
    public void setInvoiceNumber(String invoiceNumber) { this.invoiceNumber = invoiceNumber; }
    public List<PhysioSessionItem> getItems() { return items; }
    public void setItems(List<PhysioSessionItem> items) { this.items = items; }
}
