package np.com.lims.dermatology.entity;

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
@Table(name = "derm_hair_transplant")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class DermHairTransplant extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "case_number", nullable = false, length = 60)
    private String caseNumber;

    @Column(name = "patient_id")
    private Long patientId;

    @Column(name = "patient_name", nullable = false, length = 160)
    private String patientName;

    @Column(name = "patient_mrn", length = 60)
    private String patientMrn;

    @Column(name = "patient_phone", length = 50)
    private String patientPhone;

    @Column(name = "visit_id")
    private Long visitId;

    @Column(name = "encounter_id")
    private Long encounterId;

    @Column(name = "procedure_date", nullable = false)
    private LocalDate procedureDate;

    @Column(nullable = false, length = 40)
    private String technique = "FUE";

    @Column(name = "norwood_stage", length = 40)
    private String norwoodStage;

    @Column(name = "lead_surgeon", nullable = false, length = 160)
    private String leadSurgeon;

    @Column(name = "assistant_team", length = 300)
    private String assistantTeam;

    @Column(name = "donor_area", nullable = false, length = 80)
    private String donorArea = "OCCIPITAL_PARIETAL";

    @Column(name = "punch_size_mm", precision = 4, scale = 2)
    private BigDecimal punchSizeMm;

    @Column(name = "anesthesia_type", length = 80)
    private String anesthesiaType = "LOCAL_TUMESCENT";

    @Column(name = "grafts_single", nullable = false)
    private int graftsSingle = 0;

    @Column(name = "grafts_double", nullable = false)
    private int graftsDouble = 0;

    @Column(name = "grafts_triple", nullable = false)
    private int graftsTriple = 0;

    @Column(name = "grafts_quad", nullable = false)
    private int graftsQuad = 0;

    @Column(name = "total_grafts", nullable = false)
    private int totalGrafts = 0;

    @Column(name = "total_hairs", nullable = false)
    private int totalHairs = 0;

    @Column(name = "transection_rate_pct", precision = 5, scale = 2)
    private BigDecimal transectionRatePct;

    @Column(name = "zone_breakdown_json", columnDefinition = "TEXT")
    private String zoneBreakdownJson;

    @Column(name = "extraction_start_time", length = 16)
    private String extractionStartTime;

    @Column(name = "extraction_end_time", length = 16)
    private String extractionEndTime;

    @Column(name = "implantation_start_time", length = 16)
    private String implantationStartTime;

    @Column(name = "implantation_end_time", length = 16)
    private String implantationEndTime;

    @Column(name = "prp_adjunct", nullable = false)
    private boolean prpAdjunct = true;

    @Column(name = "graft_price_per_unit", nullable = false, precision = 12, scale = 2)
    private BigDecimal graftPricePerUnit = BigDecimal.ZERO;

    @Column(name = "package_fee", nullable = false, precision = 14, scale = 2)
    private BigDecimal packageFee = BigDecimal.ZERO;

    @Column(name = "paid_amount", nullable = false, precision = 14, scale = 2)
    private BigDecimal paidAmount = BigDecimal.ZERO;

    @Column(name = "payment_status", nullable = false, length = 24)
    private String paymentStatus = "UNPAID";

    @Column(name = "payment_method", length = 32)
    private String paymentMethod;

    @Column(name = "invoice_id")
    private Long invoiceId;

    @Column(name = "invoice_number", length = 60)
    private String invoiceNumber;

    @Column(nullable = false, length = 30)
    private String status = "PLANNED";

    @Column(name = "operative_notes", columnDefinition = "TEXT")
    private String operativeNotes;

    @Column(name = "post_op_instructions", columnDefinition = "TEXT")
    private String postOpInstructions;

    @PrePersist
    void assignTenant() {
        if (this.organizationId == null) {
            this.organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() { return organizationId; }
    public String getCaseNumber() { return caseNumber; }
    public void setCaseNumber(String caseNumber) { this.caseNumber = caseNumber; }
    public Long getPatientId() { return patientId; }
    public void setPatientId(Long patientId) { this.patientId = patientId; }
    public String getPatientName() { return patientName; }
    public void setPatientName(String patientName) { this.patientName = patientName; }
    public String getPatientMrn() { return patientMrn; }
    public void setPatientMrn(String patientMrn) { this.patientMrn = patientMrn; }
    public String getPatientPhone() { return patientPhone; }
    public void setPatientPhone(String patientPhone) { this.patientPhone = patientPhone; }
    public Long getVisitId() { return visitId; }
    public void setVisitId(Long visitId) { this.visitId = visitId; }
    public Long getEncounterId() { return encounterId; }
    public void setEncounterId(Long encounterId) { this.encounterId = encounterId; }
    public LocalDate getProcedureDate() { return procedureDate; }
    public void setProcedureDate(LocalDate procedureDate) { this.procedureDate = procedureDate; }
    public String getTechnique() { return technique; }
    public void setTechnique(String technique) { this.technique = technique; }
    public String getNorwoodStage() { return norwoodStage; }
    public void setNorwoodStage(String norwoodStage) { this.norwoodStage = norwoodStage; }
    public String getLeadSurgeon() { return leadSurgeon; }
    public void setLeadSurgeon(String leadSurgeon) { this.leadSurgeon = leadSurgeon; }
    public String getAssistantTeam() { return assistantTeam; }
    public void setAssistantTeam(String assistantTeam) { this.assistantTeam = assistantTeam; }
    public String getDonorArea() { return donorArea; }
    public void setDonorArea(String donorArea) { this.donorArea = donorArea; }
    public BigDecimal getPunchSizeMm() { return punchSizeMm; }
    public void setPunchSizeMm(BigDecimal punchSizeMm) { this.punchSizeMm = punchSizeMm; }
    public String getAnesthesiaType() { return anesthesiaType; }
    public void setAnesthesiaType(String anesthesiaType) { this.anesthesiaType = anesthesiaType; }
    public int getGraftsSingle() { return graftsSingle; }
    public void setGraftsSingle(int graftsSingle) { this.graftsSingle = graftsSingle; }
    public int getGraftsDouble() { return graftsDouble; }
    public void setGraftsDouble(int graftsDouble) { this.graftsDouble = graftsDouble; }
    public int getGraftsTriple() { return graftsTriple; }
    public void setGraftsTriple(int graftsTriple) { this.graftsTriple = graftsTriple; }
    public int getGraftsQuad() { return graftsQuad; }
    public void setGraftsQuad(int graftsQuad) { this.graftsQuad = graftsQuad; }
    public int getTotalGrafts() { return totalGrafts; }
    public void setTotalGrafts(int totalGrafts) { this.totalGrafts = totalGrafts; }
    public int getTotalHairs() { return totalHairs; }
    public void setTotalHairs(int totalHairs) { this.totalHairs = totalHairs; }
    public BigDecimal getTransectionRatePct() { return transectionRatePct; }
    public void setTransectionRatePct(BigDecimal transectionRatePct) { this.transectionRatePct = transectionRatePct; }
    public String getZoneBreakdownJson() { return zoneBreakdownJson; }
    public void setZoneBreakdownJson(String zoneBreakdownJson) { this.zoneBreakdownJson = zoneBreakdownJson; }
    public String getExtractionStartTime() { return extractionStartTime; }
    public void setExtractionStartTime(String extractionStartTime) { this.extractionStartTime = extractionStartTime; }
    public String getExtractionEndTime() { return extractionEndTime; }
    public void setExtractionEndTime(String extractionEndTime) { this.extractionEndTime = extractionEndTime; }
    public String getImplantationStartTime() { return implantationStartTime; }
    public void setImplantationStartTime(String implantationStartTime) { this.implantationStartTime = implantationStartTime; }
    public String getImplantationEndTime() { return implantationEndTime; }
    public void setImplantationEndTime(String implantationEndTime) { this.implantationEndTime = implantationEndTime; }
    public boolean isPrpAdjunct() { return prpAdjunct; }
    public void setPrpAdjunct(boolean prpAdjunct) { this.prpAdjunct = prpAdjunct; }
    public BigDecimal getGraftPricePerUnit() { return graftPricePerUnit; }
    public void setGraftPricePerUnit(BigDecimal graftPricePerUnit) { this.graftPricePerUnit = graftPricePerUnit; }
    public BigDecimal getPackageFee() { return packageFee; }
    public void setPackageFee(BigDecimal packageFee) { this.packageFee = packageFee; }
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
    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }
    public String getOperativeNotes() { return operativeNotes; }
    public void setOperativeNotes(String operativeNotes) { this.operativeNotes = operativeNotes; }
    public String getPostOpInstructions() { return postOpInstructions; }
    public void setPostOpInstructions(String postOpInstructions) { this.postOpInstructions = postOpInstructions; }
}
