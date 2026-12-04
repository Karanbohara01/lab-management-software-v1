package np.com.lims.dental.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class DentalDtos {

    private DentalDtos() {
    }

    public record DentalStatsResponse(
            long totalVisitsToday,
            long activeTreatments,
            long completedTreatmentsToday,
            long activePackages,
            BigDecimal collectedRevenueToday,
            BigDecimal pendingDuesToday
    ) {}

    public record CatalogRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotBlank String category,
            Integer defaultSessions,
            Integer durationMinutes,
            @NotNull BigDecimal unitPrice,
            BigDecimal packagePrice,
            Boolean toothRequired,
            String contraindications,
            Long consumableItemId,
            BigDecimal consumableQty
    ) {
        public CatalogRequest(String code, String name, String category, Integer defaultSessions,
                              Integer durationMinutes, BigDecimal unitPrice, BigDecimal packagePrice,
                              Boolean toothRequired, String contraindications) {
            this(code, name, category, defaultSessions, durationMinutes, unitPrice, packagePrice,
                    toothRequired, contraindications, null, null);
        }
    }

    public record CatalogResponse(
            Long id,
            String code,
            String name,
            String category,
            Integer defaultSessions,
            Integer durationMinutes,
            BigDecimal unitPrice,
            BigDecimal packagePrice,
            boolean toothRequired,
            String contraindications,
            Long consumableItemId,
            BigDecimal consumableQty,
            boolean active
    ) {}

    public record CreateVisitRequest(
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long doctorId,
            String doctorName,
            String visitType,
            String chiefComplaint,
            String medicalAlerts,
            BigDecimal consultationFee,
            Boolean collectPaymentNow,
            String paymentMethod
    ) {}

    public record UpdateEmrRequest(
            String chiefComplaint,
            String medicalAlerts,
            String oralHygieneStatus,
            String periodontalNotes,
            String occlusionType,
            String diagnosis,
            String treatmentPlan,
            String odontogramJson,
            String homeCareAdvice,
            LocalDate followUpDate,
            String status
    ) {}

    public record CollectPaymentRequest(
            @NotNull @Positive BigDecimal amount,
            String paymentMethod
    ) {}

    public record VisitResponse(
            Long id,
            String visitNumber,
            LocalDate visitDate,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long doctorId,
            String doctorName,
            String status,
            String visitType,
            String chiefComplaint,
            String medicalAlerts,
            String oralHygieneStatus,
            String periodontalNotes,
            String occlusionType,
            String diagnosis,
            String treatmentPlan,
            String odontogramJson,
            String homeCareAdvice,
            LocalDate followUpDate,
            BigDecimal consultationFee,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber,
            Instant createdAt
    ) {}

    public record VisitDetailResponse(
            VisitResponse visit,
            List<TreatmentResponse> treatments,
            List<PrescriptionLinkResponse> prescriptions
    ) {}

    public record CreateTreatmentRequest(
            Long visitId,
            @NotNull Long patientId,
            Long procedureId,
            String procedureName,
            String category,
            LocalDate scheduledDate,
            String performedBy,
            String toothNumbers,
            String toothSurfaces,
            String arch,
            Integer totalSessions,
            BigDecimal feeAmount,
            BigDecimal discountAmount,
            Boolean collectPaymentNow,
            String paymentMethod,
            Boolean usePackagePrice,
            String packageCode
    ) {}

    public record UpdateTreatmentRequest(
            String status,
            String toothNumbers,
            String toothSurfaces,
            String arch,
            String anesthesiaUsed,
            String clinicalNotes,
            String postOpInstructions,
            String complications,
            Boolean consentSigned,
            String performedBy,
            Long consumableItemId,
            BigDecimal consumableQty
    ) {}

    public record TreatmentResponse(
            Long id,
            String sessionNumber,
            Long visitId,
            Long patientId,
            String patientName,
            String patientMrn,
            Long procedureId,
            String procedureName,
            String category,
            String packageCode,
            Integer sessionIndex,
            Integer totalSessions,
            String toothNumbers,
            String toothSurfaces,
            String arch,
            LocalDate scheduledDate,
            Instant performedAt,
            String performedBy,
            String status,
            String anesthesiaUsed,
            String clinicalNotes,
            String postOpInstructions,
            String complications,
            boolean consentSigned,
            String consentSignatureData,
            Instant consentSignedAt,
            String consentSignedBy,
            Long consumableItemId,
            BigDecimal consumableQty,
            boolean consumableDeducted,
            BigDecimal feeAmount,
            BigDecimal discountAmount,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber
    ) {}

    public record PrescriptionLinkResponse(
            Long id,
            Long visitId,
            String linkType,
            Long prescriptionId,
            String prescriptionNumber,
            String summary,
            String orderedBy,
            Instant createdAt
    ) {}

    public record CreateDentalLabOrderRequest(
            @NotEmpty List<Long> testIds,
            String priority,
            String clinicalNotes,
            Boolean confirmOrder
    ) {}

    public record LinkPatientRequest(
            @NotNull Long patientId
    ) {}

    public record BookNextPackageSessionRequest(
            LocalDate scheduledDate,
            String toothNumbers,
            String performedBy
    ) {}

    public record DentalPrescriptionItemRequest(
            @NotNull Long itemId,
            @NotBlank String dosage,
            String frequency,
            Integer durationDays,
            @NotNull @Positive Integer quantityPrescribed,
            String unitType,
            String instructions
    ) {}

    public record CreateDentalPrescriptionRequest(
            String diagnosis,
            LocalDate validUntil,
            String notes,
            @NotEmpty List<DentalPrescriptionItemRequest> items
    ) {}

    public record IssueDentalInvoiceRequest(
            BigDecimal taxRate,
            String buyerPan,
            String notes
    ) {}

    public record SignConsentRequest(
            @NotBlank String signatureDataUrl,
            String signedBy
    ) {}
}
