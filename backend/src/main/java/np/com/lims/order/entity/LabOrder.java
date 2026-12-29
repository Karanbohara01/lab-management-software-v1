package np.com.lims.order.entity;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import np.com.lims.branch.entity.Branch;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.BaseEntity;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.patient.entity.Patient;
import np.com.lims.patient.entity.PatientDocument;
import org.hibernate.annotations.Filter;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "lab_order")
@Filter(name = "tenantFilter", condition = "organization_id = :tenantId")
public class LabOrder extends BaseEntity {

    @Column(name = "organization_id", nullable = false, updatable = false)
    private Long organizationId;

    @Column(name = "order_number", nullable = false, length = 24, updatable = false)
    private String orderNumber;

    @ManyToOne(fetch = FetchType.EAGER, optional = false)
    @JoinColumn(name = "patient_id", nullable = false)
    private Patient patient;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "referring_doctor_id")
    private Doctor referringDoctor;

    /**
     * The institutional client billed for this order, or null for a self-paying walk-in. Drives
     * which rate card priced the lines; independent of {@link #referringDoctor}, who earns any
     * commission regardless of who pays.
     */
    @Column(name = "bill_to_partner_id")
    private Long billToPartnerId;

    /** Snapshotted so a historical order still names who was billed after a client is renamed. */
    @Column(name = "bill_to_client_name", length = 180)
    private String billToClientName;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "prescription_document_id")
    private PatientDocument prescriptionDocument;

    /** The branch/location this order was placed at. Drives data scoping for branch-restricted staff. */
    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "branch_id")
    private Branch branch;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 24)
    private OrderStatus status = OrderStatus.DRAFT;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private np.com.lims.common.model.Priority priority = np.com.lims.common.model.Priority.ROUTINE;

    @Column(name = "clinical_notes", length = 1000)
    private String clinicalNotes;

    @Column(name = "ipd_admission_id")
    private Long ipdAdmissionId;

    @Column(name = "encounter_id")
    private Long encounterId;

    @Column(name = "ordered_at", nullable = false)
    private Instant orderedAt;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancel_reason", length = 500)
    private String cancelReason;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Enumerated(EnumType.STRING)
    @Column(name = "discount_type", nullable = false, length = 16)
    private DiscountType discountType = DiscountType.NONE;

    @Column(name = "discount_value", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountValue = BigDecimal.ZERO;

    @Column(name = "discount_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal discountAmount = BigDecimal.ZERO;

    @Column(name = "taxable_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal taxableAmount = BigDecimal.ZERO;

    @Column(name = "tax_rate", nullable = false, precision = 6, scale = 3)
    private BigDecimal taxRate = BigDecimal.ZERO;

    @Column(name = "tax_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal taxAmount = BigDecimal.ZERO;

    @Column(name = "total_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal totalAmount = BigDecimal.ZERO;

    @OneToMany(mappedBy = "order", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    private List<LabOrderItem> items = new ArrayList<>();

    protected LabOrder() {
    }

    /** Back-compat overload — no branch (used only by the stateless pricing preview, never persisted). */
    public static LabOrder open(String orderNumber, Patient patient, Doctor referringDoctor, String clinicalNotes) {
        return open(orderNumber, patient, referringDoctor, null, clinicalNotes);
    }

    public static LabOrder open(String orderNumber, Patient patient, Doctor referringDoctor, Branch branch,
                                String clinicalNotes) {
        LabOrder order = new LabOrder();
        order.orderNumber = orderNumber;
        order.patient = patient;
        order.referringDoctor = referringDoctor;
        order.branch = branch;
        order.clinicalNotes = clinicalNotes;
        order.status = OrderStatus.DRAFT;
        order.orderedAt = Instant.now();
        return order;
    }

    public void assertEditable() {
        if (!status.isEditable()) {
            throw ApiException.invalidTransition("Order " + orderNumber + " is " + status + " and can no longer be edited");
        }
    }

    public void updateHeader(Doctor referringDoctor, String clinicalNotes, PatientDocument prescriptionDocument) {
        assertEditable();
        this.referringDoctor = referringDoctor;
        this.clinicalNotes = clinicalNotes;
        this.prescriptionDocument = prescriptionDocument;
    }

    public void updateHeader(Doctor referringDoctor, String clinicalNotes) {
        updateHeader(referringDoctor, clinicalNotes, this.prescriptionDocument);
    }

    public PatientDocument getPrescriptionDocument() {
        return prescriptionDocument;
    }

    public void setPrescriptionDocument(PatientDocument prescriptionDocument) {
        this.prescriptionDocument = prescriptionDocument;
    }

    public void applyPriority(np.com.lims.common.model.Priority priority) {
        this.priority = priority == null ? np.com.lims.common.model.Priority.ROUTINE : priority;
    }

    public np.com.lims.common.model.Priority getPriority() {
        return priority;
    }

    public void clearItems() {
        assertEditable();
        items.clear();
    }

    /**
     * Removes a single test line from a DRAFT or CONFIRMED (uninvoiced, uncollected) order when a
     * patient declines that test at the billing counter.
     */
    public boolean removeItemForBilling(Long itemId) {
        if (status == OrderStatus.CANCELLED) {
            throw ApiException.conflict("Order " + orderNumber + " cannot be modified in status " + status);
        }
        return items.removeIf(i -> itemId.equals(i.getId()));
    }

    public LabOrderItem addItem(LabTest test, int quantity, BigDecimal lineDiscount) {
        return addItem(test, quantity, lineDiscount, null);
    }

    /** {@code contractPrice} null charges the catalogue price (self-pay). */
    public LabOrderItem addItem(LabTest test, int quantity, BigDecimal lineDiscount, BigDecimal contractPrice) {
        return addItem(test, quantity, lineDiscount, contractPrice, BigDecimal.ZERO);
    }

    /**
     * Adds an ordered test priced at {@code contractPrice} (billed amount) while tracking
     * {@code b2bDiscountAmount} separately for the B2B client ledger.
     */
    public LabOrderItem addItem(LabTest test, int quantity, BigDecimal lineDiscount, BigDecimal contractPrice,
                                BigDecimal b2bDiscountAmount) {
        assertEditable();
        LabOrderItem item = new LabOrderItem(this, test, quantity, lineDiscount, contractPrice, b2bDiscountAmount);
        items.add(item);
        return item;
    }

    /** Sum of per-line B2B wholesale discounts on this order (applied on the client ledger, not the bill). */
    public BigDecimal totalB2bDiscount() {
        return items.stream()
                .map(i -> i.getB2bDiscountAmount() == null ? BigDecimal.ZERO : i.getB2bDiscountAmount())
                .reduce(BigDecimal.ZERO, BigDecimal::add)
                .setScale(2, java.math.RoundingMode.HALF_UP);
    }

    /**
     * Sets (or with nulls clears, back to self-pay) the client this order bills to. Only the
     * header changes — callers must re-add the lines afterwards for the new rate card to apply,
     * which is what {@code LabOrderService.update} already does.
     */
    public void assignBillToClient(Long partnerId, String clientName) {
        assertEditable();
        this.billToPartnerId = partnerId;
        this.billToClientName = partnerId == null ? null : clientName;
    }

    /** Overwrites the stored financial snapshot. Callers must pass values from the pricing calculator. */
    public void applyPricing(DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate,
                             BigDecimal subtotal, BigDecimal discountAmount, BigDecimal taxableAmount,
                             BigDecimal taxAmount, BigDecimal totalAmount) {
        this.discountType = discountType;
        this.discountValue = discountValue;
        this.taxRate = taxRate;
        this.subtotal = subtotal;
        this.discountAmount = discountAmount;
        this.taxableAmount = taxableAmount;
        this.taxAmount = taxAmount;
        this.totalAmount = totalAmount;
    }

    public void confirm() {
        transitionTo(OrderStatus.CONFIRMED);
        if (items.isEmpty()) {
            throw ApiException.conflict("Cannot confirm an order with no tests");
        }
        this.confirmedAt = Instant.now();
    }

    public void cancel(String reason) {
        transitionTo(OrderStatus.CANCELLED);
        this.cancelledAt = Instant.now();
        this.cancelReason = reason;
    }

    private void transitionTo(OrderStatus target) {
        if (!status.canTransitionTo(target)) {
            throw ApiException.invalidTransition(
                    "Order " + orderNumber + " cannot move from " + status + " to " + target);
        }
        this.status = target;
    }

    @PrePersist
    private void assignTenant() {
        if (organizationId == null) {
            organizationId = TenantContext.require();
        }
    }

    public Long getOrganizationId() {
        return organizationId;
    }

    public String getOrderNumber() {
        return orderNumber;
    }

    public Patient getPatient() {
        return patient;
    }

    public Branch getBranch() {
        return branch;
    }

    public Doctor getReferringDoctor() {
        return referringDoctor;
    }

    public Long getBillToPartnerId() {
        return billToPartnerId;
    }

    public String getBillToClientName() {
        return billToClientName;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public String getClinicalNotes() {
        return clinicalNotes;
    }

    public Instant getOrderedAt() {
        return orderedAt;
    }

    public Instant getConfirmedAt() {
        return confirmedAt;
    }

    public Instant getCancelledAt() {
        return cancelledAt;
    }

    public String getCancelReason() {
        return cancelReason;
    }

    public BigDecimal getSubtotal() {
        return subtotal;
    }

    public DiscountType getDiscountType() {
        return discountType;
    }

    public BigDecimal getDiscountValue() {
        return discountValue;
    }

    public BigDecimal getDiscountAmount() {
        return discountAmount;
    }

    public BigDecimal getTaxableAmount() {
        return taxableAmount;
    }

    public BigDecimal getTaxRate() {
        return taxRate;
    }

    public BigDecimal getTaxAmount() {
        return taxAmount;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public List<LabOrderItem> getItems() {
        return items;
    }

    public Long getIpdAdmissionId() {
        return ipdAdmissionId;
    }

    public void setIpdAdmissionId(Long ipdAdmissionId) {
        this.ipdAdmissionId = ipdAdmissionId;
    }

    public Long getEncounterId() {
        return encounterId;
    }

    public void setEncounterId(Long encounterId) {
        this.encounterId = encounterId;
    }
}
