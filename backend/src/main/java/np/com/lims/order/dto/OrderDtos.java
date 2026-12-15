package np.com.lims.order.dto;

import np.com.lims.patient.PatientPrivacy;
import np.com.lims.patient.entity.Gender;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import np.com.lims.order.OrderPricingCalculator;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderItemStatus;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.common.model.Priority;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public final class OrderDtos {

    private OrderDtos() {
    }

    // ----- requests -----------------------------------------------------

    public record ItemRequest(
            @NotNull Long testId,
            @Min(1) int quantity,
            @PositiveOrZero BigDecimal lineDiscount
    ) {
    }

    public record SaveRequest(
            @NotNull Long patientId,
            Long referringDoctorId,
            /**
             * The institutional client to bill, whose negotiated rate card prices every line.
             * Null charges the catalogue price (self-pay/walk-in). Independent of
             * {@code referringDoctorId}, which only decides who earns commission.
             */
            Long billToClientId,
            Long branchId,
            Long prescriptionDocumentId,
            @Size(max = 1000) String clinicalNotes,
            Priority priority,
            @NotEmpty @Valid List<ItemRequest> items,
            @NotNull DiscountType discountType,
            @PositiveOrZero @DecimalMin("0.0") BigDecimal discountValue,
            @PositiveOrZero @DecimalMin("0.0") BigDecimal taxRate,
            boolean confirm,
            Boolean chargeToIpd,
            Long ipdAdmissionId
    ) {
        /**
         * Self-pay overload for the in-house department flows (OPD, dental, dermatology, IPD) that
         * raise lab orders for their own patient: the patient is the payer there, so there is no
         * client rate card to apply.
         */
        public SaveRequest(Long patientId, Long referringDoctorId, Long branchId, Long prescriptionDocumentId,
                           String clinicalNotes, Priority priority, List<ItemRequest> items, DiscountType discountType,
                           BigDecimal discountValue, BigDecimal taxRate, boolean confirm, Boolean chargeToIpd,
                           Long ipdAdmissionId) {
            this(patientId, referringDoctorId, null, branchId, prescriptionDocumentId, clinicalNotes, priority, items,
                    discountType, discountValue, taxRate, confirm, chargeToIpd, ipdAdmissionId);
        }

        public SaveRequest(Long patientId, Long referringDoctorId, Long branchId, Long prescriptionDocumentId,
                           String clinicalNotes, Priority priority, List<ItemRequest> items, DiscountType discountType,
                           BigDecimal discountValue, BigDecimal taxRate, boolean confirm) {
            this(patientId, referringDoctorId, null, branchId, prescriptionDocumentId, clinicalNotes, priority, items,
                    discountType, discountValue, taxRate, confirm, null, null);
        }

        public SaveRequest(Long patientId, Long referringDoctorId, Long branchId, String clinicalNotes, Priority priority,
                           List<ItemRequest> items, DiscountType discountType, BigDecimal discountValue, BigDecimal taxRate, boolean confirm) {
            this(patientId, referringDoctorId, null, branchId, null, clinicalNotes, priority, items, discountType, discountValue, taxRate, confirm, null, null);
        }
    }

    public record PreviewRequest(
            @NotEmpty @Valid List<ItemRequest> items,
            @NotNull DiscountType discountType,
            @PositiveOrZero BigDecimal discountValue,
            @PositiveOrZero BigDecimal taxRate,
            /** Prices the preview against this client's rate card; null previews self-pay. */
            Long billToClientId
    ) {
        public PreviewRequest(List<ItemRequest> items, DiscountType discountType, BigDecimal discountValue,
                              BigDecimal taxRate) {
            this(items, discountType, discountValue, taxRate, null);
        }
    }

    public record CancelRequest(
            @Size(max = 500) String reason
    ) {
    }

    // ----- responses --------------------------------------------------

    /**
     * What one test resolved to, so the order builder can show "catalogue 500 → client 300" without
     * re-implementing the rate-card formula in the browser. The server stays the only place that
     * decides a price.
     */
    public record PricingLine(
            Long testId,
            BigDecimal unitPrice,
            BigDecimal catalogPrice,
            BigDecimal lineDiscount,
            BigDecimal lineTotal,
            BigDecimal b2bDiscount
    ) {
        public PricingLine(Long testId, BigDecimal unitPrice, BigDecimal catalogPrice) {
            this(testId, unitPrice, catalogPrice, BigDecimal.ZERO, unitPrice, BigDecimal.ZERO);
        }

        public static PricingLine from(LabOrderItem i) {
            return new PricingLine(i.getTest().getId(), i.getUnitPrice(), i.getCatalogPrice(),
                    i.getLineDiscount(), i.getLineTotal(), i.getB2bDiscountAmount());
        }
    }

    public record Pricing(
            BigDecimal subtotal,
            DiscountType discountType,
            BigDecimal discountValue,
            BigDecimal discountAmount,
            BigDecimal taxableAmount,
            BigDecimal taxRate,
            BigDecimal taxAmount,
            BigDecimal totalAmount,
            BigDecimal b2bDiscountAmount,
            BigDecimal netLedgerAmount,
            List<PricingLine> lines
    ) {
        public static Pricing from(LabOrder o) {
            BigDecimal b2bDisc = o.totalB2bDiscount();
            BigDecimal netLedger = o.getTotalAmount().subtract(b2bDisc.min(o.getTotalAmount()));
            return new Pricing(o.getSubtotal(), o.getDiscountType(), o.getDiscountValue(), o.getDiscountAmount(),
                    o.getTaxableAmount(), o.getTaxRate(), o.getTaxAmount(), o.getTotalAmount(),
                    b2bDisc, netLedger,
                    o.getItems().stream().map(PricingLine::from).toList());
        }

        public static Pricing from(OrderPricingCalculator.Result r) {
            return from(r, List.of(), BigDecimal.ZERO);
        }

        public static Pricing from(OrderPricingCalculator.Result r, List<PricingLine> lines) {
            return from(r, lines, BigDecimal.ZERO);
        }

        public static Pricing from(OrderPricingCalculator.Result r, List<PricingLine> lines, BigDecimal b2bDiscountAmount) {
            BigDecimal b2b = b2bDiscountAmount == null ? BigDecimal.ZERO : b2bDiscountAmount.max(BigDecimal.ZERO);
            BigDecimal netLedger = r.totalAmount().subtract(b2b.min(r.totalAmount()));
            return new Pricing(r.subtotal(), r.discountType(), r.discountValue(), r.discountAmount(),
                    r.taxableAmount(), r.taxRate(), r.taxAmount(), r.totalAmount(),
                    b2b, netLedger, lines);
        }
    }

    public record ItemResponse(
            Long id,
            Long testId,
            String testCode,
            String testName,
            String departmentName,
            BigDecimal unitPrice,
            /** Catalogue price when the line was created; differs from unitPrice on client rates. */
            BigDecimal catalogPrice,
            int quantity,
            BigDecimal lineDiscount,
            BigDecimal b2bDiscount,
            BigDecimal lineTotal,
            OrderItemStatus status
    ) {
        static ItemResponse from(LabOrderItem i) {
            return new ItemResponse(i.getId(), i.getTest().getId(), i.getTestCode(), i.getTestName(),
                    i.getDepartmentName(), i.getUnitPrice(), i.getCatalogPrice(), i.getQuantity(), i.getLineDiscount(),
                    i.getB2bDiscountAmount(), i.getLineTotal(), i.getStatus());
        }
    }

    public record PrescriptionSummary(
            Long id,
            String title,
            String fileName,
            String fileType,
            long fileSizeBytes,
            String documentType,
            String documentDate,
            String doctorOrFacility
    ) {
        public static PrescriptionSummary from(np.com.lims.patient.entity.PatientDocument doc) {
            if (doc == null) return null;
            return new PrescriptionSummary(
                    doc.getId(),
                    doc.getTitle(),
                    doc.getFileName(),
                    doc.getFileType(),
                    doc.getFileSizeBytes(),
                    doc.getDocumentType() == null ? null : doc.getDocumentType().name(),
                    doc.getDocumentDate() == null ? null : doc.getDocumentDate().toString(),
                    doc.getDoctorOrFacility()
            );
        }
    }

    public record ListItem(
            Long id,
            String orderNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            Long branchId,
            String branchName,
            OrderStatus status,
            String priority,
            boolean hasPrescription,
            int itemCount,
            BigDecimal totalAmount,
            Instant orderedAt
    ) {
        public static ListItem from(LabOrder o) {
            return new ListItem(o.getId(), o.getOrderNumber(), o.getPatient().getId(), PatientPrivacy.displayName(o.getPatient()),
                    o.getPatient().getMrn(), o.getBranch() == null ? null : o.getBranch().getId(),
                    o.getBranch() == null ? null : o.getBranch().getName(),
                    o.getStatus(), o.getPriority().name(), o.getPrescriptionDocument() != null,
                    o.getItems().size(), o.getTotalAmount(), o.getOrderedAt());
        }
    }

    public record Detail(
            Long id,
            String orderNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            Gender patientGender,
            Integer patientAgeYears,
            String patientPhone,
            Long branchId,
            String branchName,
            Long referringDoctorId,
            String referringDoctorName,
            Long billToClientId,
            String billToClientName,
            PrescriptionSummary prescription,
            OrderStatus status,
            String priority,
            String clinicalNotes,
            Instant orderedAt,
            Instant confirmedAt,
            Instant cancelledAt,
            String cancelReason,
            Long ipdAdmissionId,
            List<ItemResponse> items,
            Pricing pricing
    ) {
        public static Detail from(LabOrder o) {
            return new Detail(
                    o.getId(), o.getOrderNumber(), o.getPatient().getId(), PatientPrivacy.displayName(o.getPatient()),
                    o.getPatient().getMrn(),
                    o.getPatient().getGender(), o.getPatient().ageYears(), o.getPatient().getPhone(),
                    o.getBranch() == null ? null : o.getBranch().getId(),
                    o.getBranch() == null ? null : o.getBranch().getName(),
                    o.getReferringDoctor() == null ? null : o.getReferringDoctor().getId(),
                    o.getReferringDoctor() == null ? null : o.getReferringDoctor().getFullName(),
                    o.getBillToPartnerId(), o.getBillToClientName(),
                    PrescriptionSummary.from(o.getPrescriptionDocument()),
                    o.getStatus(), o.getPriority().name(), o.getClinicalNotes(), o.getOrderedAt(), o.getConfirmedAt(),
                    o.getCancelledAt(), o.getCancelReason(), o.getIpdAdmissionId(),
                    o.getItems().stream().map(ItemResponse::from).toList(),
                    Pricing.from(o));
        }
    }

    public record StatusSummary(
            long total,
            long draft,
            long confirmed,
            long cancelled,
            long urgent
    ) {
    }
}
