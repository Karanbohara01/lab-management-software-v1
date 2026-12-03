package np.com.lims.dermatology.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class DermatologyDtos {

    private DermatologyDtos() {
    }

    public record DermStatsResponse(
            long totalVisitsToday,
            long activeProcedures,
            long completedSessionsToday,
            long totalPhotos,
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
            String deviceName,
            String wavelengthNm,
            String contraindications,
            Long consumableItemId,
            BigDecimal consumableQty
    ) {
        public CatalogRequest(String code, String name, String category, Integer defaultSessions,
                              Integer durationMinutes, BigDecimal unitPrice, BigDecimal packagePrice,
                              String deviceName, String wavelengthNm, String contraindications) {
            this(code, name, category, defaultSessions, durationMinutes, unitPrice, packagePrice,
                    deviceName, wavelengthNm, contraindications, null, null);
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
            String deviceName,
            String wavelengthNm,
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
            String fitzpatrickType,
            String chiefComplaint,
            BigDecimal consultationFee,
            Boolean collectPaymentNow,
            String paymentMethod
    ) {}

    public record UpdateEmrRequest(
            String fitzpatrickType,
            String skinType,
            String hairScalpType,
            String chiefComplaint,
            String lesionLocation,
            String lesionMorphology,
            String dermoscopyFindings,
            String diagnosis,
            String treatmentPlan,
            String homeCareRegimen,
            String sunscreenAdvice,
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
            String fitzpatrickType,
            String skinType,
            String hairScalpType,
            String chiefComplaint,
            String lesionLocation,
            String lesionMorphology,
            String dermoscopyFindings,
            String diagnosis,
            String treatmentPlan,
            String homeCareRegimen,
            String sunscreenAdvice,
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
            List<SessionResponse> sessions,
            List<PhotoResponse> photos,
            List<PrescriptionLinkResponse> prescriptions
    ) {}

    public record CreateSessionRequest(
            Long visitId,
            @NotNull Long patientId,
            Long procedureId,
            String procedureName,
            String category,
            LocalDate scheduledDate,
            String performedBy,
            String bodyArea,
            String deviceUsed,
            String wavelengthNm,
            Integer totalSessions,
            BigDecimal feeAmount,
            BigDecimal discountAmount,
            Boolean collectPaymentNow,
            String paymentMethod,
            Boolean usePackagePrice,
            String packageCode
    ) {}

    public record UpdateSessionRequest(
            String status,
            String bodyArea,
            String deviceUsed,
            String fluenceJCm2,
            String pulseWidthMs,
            String spotSizeMm,
            String wavelengthNm,
            Integer passesCount,
            String coolingMethod,
            Boolean consentSigned,
            Boolean patchTestDone,
            String performedBy,
            String postCareNotes,
            String adverseReaction,
            Long consumableItemId,
            BigDecimal consumableQty,
            String injectionMapJson
    ) {}

    public record SessionResponse(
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
            LocalDate scheduledDate,
            Instant performedAt,
            String performedBy,
            String status,
            String bodyArea,
            String deviceUsed,
            String fluenceJCm2,
            String pulseWidthMs,
            String spotSizeMm,
            String wavelengthNm,
            Integer passesCount,
            String coolingMethod,
            boolean consentSigned,
            String consentSignatureData,
            Instant consentSignedAt,
            String consentSignedBy,
            boolean patchTestDone,
            String postCareNotes,
            String adverseReaction,
            Long consumableItemId,
            BigDecimal consumableQty,
            boolean consumableDeducted,
            String injectionMapJson,
            BigDecimal feeAmount,
            BigDecimal discountAmount,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber
    ) {}

    public record PhotoResponse(
            Long id,
            Long visitId,
            Long sessionId,
            Long patientId,
            String patientName,
            String patientMrn,
            String phase,
            String bodyArea,
            String caption,
            LocalDate takenDate,
            String fileName,
            String fileType,
            Long fileSizeBytes,
            Instant createdAt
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

    public record CreateDermLabOrderRequest(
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
            String bodyArea,
            String performedBy
    ) {}

    public record DermPrescriptionItemRequest(
            @NotNull Long itemId,
            @NotBlank String dosage,
            String frequency,
            Integer durationDays,
            @NotNull @Positive Integer quantityPrescribed,
            String unitType,
            String instructions
    ) {}

    public record CreateDermPrescriptionRequest(
            String diagnosis,
            LocalDate validUntil,
            String notes,
            @NotEmpty List<DermPrescriptionItemRequest> items
    ) {}

    public record IssueDermInvoiceRequest(
            BigDecimal taxRate,
            String buyerPan,
            String notes
    ) {}

    public record SignConsentRequest(
            @NotBlank String signatureDataUrl,
            String signedBy
    ) {}
}
