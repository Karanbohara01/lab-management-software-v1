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
            String injectionMapJson,
            String safetyChecklistJson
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
            String safetyChecklistJson,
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

    // ================= ENTERPRISE ANALYTICS, HAIR TRANSPLANT & PROVIDER PAYOUTS =================

    public record CategoryRevenueRow(
            String category,
            long sessions,
            BigDecimal collected,
            BigDecimal dues
    ) {}

    public record ProcedurePerformanceRow(
            String procedureName,
            String category,
            long sessions,
            BigDecimal collected
    ) {}

    public record ProviderPerformanceRow(
            String providerName,
            long visits,
            long sessions,
            BigDecimal collected
    ) {}

    public record DailyRevenuePoint(
            LocalDate date,
            long visits,
            long sessions,
            BigDecimal collected
    ) {}

    public record DermAnalyticsResponse(
            LocalDate fromDate,
            LocalDate toDate,
            long totalVisits,
            long totalSessions,
            long completedSessions,
            BigDecimal consultationRevenue,
            BigDecimal procedureRevenue,
            BigDecimal transplantRevenue,
            BigDecimal totalCollected,
            BigDecimal totalDues,
            long activePackages,
            long completedPackages,
            double packageCompletionRatePct,
            long hairTransplantCases,
            long totalTransplantGrafts,
            List<CategoryRevenueRow> revenueByCategory,
            List<ProcedurePerformanceRow> topProcedures,
            List<ProviderPerformanceRow> providerPerformance,
            List<DailyRevenuePoint> dailyTrend
    ) {}

    public record HairTransplantRequest(
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long visitId,
            LocalDate procedureDate,
            String technique,
            String norwoodStage,
            @NotBlank String leadSurgeon,
            String assistantTeam,
            String donorArea,
            BigDecimal punchSizeMm,
            String anesthesiaType,
            Integer graftsSingle,
            Integer graftsDouble,
            Integer graftsTriple,
            Integer graftsQuad,
            BigDecimal transectionRatePct,
            String zoneBreakdownJson,
            String extractionStartTime,
            String extractionEndTime,
            String implantationStartTime,
            String implantationEndTime,
            Boolean prpAdjunct,
            BigDecimal graftPricePerUnit,
            BigDecimal packageFee,
            BigDecimal paidAmount,
            String paymentMethod,
            String status,
            String operativeNotes,
            String postOpInstructions
    ) {}

    public record HairTransplantResponse(
            Long id,
            String caseNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long visitId,
            Long encounterId,
            LocalDate procedureDate,
            String technique,
            String norwoodStage,
            String leadSurgeon,
            String assistantTeam,
            String donorArea,
            BigDecimal punchSizeMm,
            String anesthesiaType,
            int graftsSingle,
            int graftsDouble,
            int graftsTriple,
            int graftsQuad,
            int totalGrafts,
            int totalHairs,
            BigDecimal transectionRatePct,
            String zoneBreakdownJson,
            String extractionStartTime,
            String extractionEndTime,
            String implantationStartTime,
            String implantationEndTime,
            boolean prpAdjunct,
            BigDecimal graftPricePerUnit,
            BigDecimal packageFee,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber,
            String status,
            String operativeNotes,
            String postOpInstructions,
            Instant createdAt
    ) {}

    public record DermPayoutPreviewResponse(
            Long providerId,
            String providerName,
            LocalDate periodFrom,
            LocalDate periodTo,
            int sessionsCount,
            BigDecimal grossProcedureRevenue,
            BigDecimal consumableDeduction,
            BigDecimal netCommissionableBase,
            BigDecimal commissionPct,
            BigDecimal payoutAmount,
            BigDecimal tdsPct,
            BigDecimal tdsAmount,
            BigDecimal netPayableAmount
    ) {}

    public record DermPayoutRequest(
            Long providerId,
            @NotBlank String providerName,
            String providerRole,
            @NotNull LocalDate periodFrom,
            @NotNull LocalDate periodTo,
            Integer sessionsCount,
            BigDecimal grossProcedureRevenue,
            BigDecimal consumableDeduction,
            @NotNull BigDecimal commissionPct,
            BigDecimal tdsPct,
            String notes
    ) {}

    public record PayDermPayoutRequest(
            String paymentMethod
    ) {}

    public record DermPayoutResponse(
            Long id,
            String payoutNumber,
            Long providerId,
            String providerName,
            String providerRole,
            LocalDate periodFrom,
            LocalDate periodTo,
            int sessionsCount,
            BigDecimal grossProcedureRevenue,
            BigDecimal consumableDeduction,
            BigDecimal netCommissionableBase,
            BigDecimal commissionPct,
            BigDecimal payoutAmount,
            BigDecimal tdsPct,
            BigDecimal tdsAmount,
            BigDecimal netPayableAmount,
            String status,
            String paymentMethod,
            Instant paidAt,
            Long journalEntryId,
            String notes,
            Instant createdAt
    ) {}
}
