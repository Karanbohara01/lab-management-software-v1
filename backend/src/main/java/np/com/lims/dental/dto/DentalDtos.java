package np.com.lims.dental.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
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
            BigDecimal pendingDuesToday,
            long openLabCases,
            long overdueLabCases
    ) {
        public DentalStatsResponse(long totalVisitsToday, long activeTreatments, long completedTreatmentsToday,
                                   long activePackages, BigDecimal collectedRevenueToday, BigDecimal pendingDuesToday) {
            this(totalVisitsToday, activeTreatments, completedTreatmentsToday, activePackages,
                    collectedRevenueToday, pendingDuesToday, 0L, 0L);
        }
    }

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
            String paymentMethod,
            String chairName,
            String scheduledTime
    ) {
        public CreateVisitRequest(Long patientId, String patientName, String patientMrn, String patientPhone,
                                  String patientAgeGender, Long doctorId, String doctorName, String visitType,
                                  String chiefComplaint, String medicalAlerts, BigDecimal consultationFee,
                                  Boolean collectPaymentNow, String paymentMethod) {
            this(patientId, patientName, patientMrn, patientPhone, patientAgeGender, doctorId, doctorName,
                    visitType, chiefComplaint, medicalAlerts, consultationFee, collectPaymentNow, paymentMethod,
                    null, null);
        }
    }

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
            String status,
            String perioChartJson,
            String treatmentQuoteJson,
            String chairName,
            String scheduledTime
    ) {
        public UpdateEmrRequest(String chiefComplaint, String medicalAlerts, String oralHygieneStatus,
                                String periodontalNotes, String occlusionType, String diagnosis,
                                String treatmentPlan, String odontogramJson, String homeCareAdvice,
                                LocalDate followUpDate, String status) {
            this(chiefComplaint, medicalAlerts, oralHygieneStatus, periodontalNotes, occlusionType, diagnosis,
                    treatmentPlan, odontogramJson, homeCareAdvice, followUpDate, status, null, null, null, null);
        }
    }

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
            String chairName,
            String scheduledTime,
            String chiefComplaint,
            String medicalAlerts,
            String oralHygieneStatus,
            String periodontalNotes,
            String occlusionType,
            String diagnosis,
            String treatmentPlan,
            String treatmentQuoteJson,
            String odontogramJson,
            String perioChartJson,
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
            List<PrescriptionLinkResponse> prescriptions,
            List<LabCaseResponse> labCases,
            List<DentalPhotoResponse> photos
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
            String consentTemplateType,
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
            String signedBy,
            String consentTemplateType
    ) {
        public SignConsentRequest(String signatureDataUrl, String signedBy) {
            this(signatureDataUrl, signedBy, null);
        }
    }

    // --- 1-Click Dental Radiology (OPG / CBCT / RVG) ---

    public record DentalRadiologyItemInput(
            Long procedureId,
            @NotBlank String procedureCode,
            @NotBlank String procedureName,
            @NotBlank String modalityCode,
            BigDecimal price
    ) {}

    public record CreateDentalRadiologyOrderRequest(
            String clinicalIndication,
            String urgency,
            String notes,
            @NotEmpty List<DentalRadiologyItemInput> items
    ) {}

    // --- Dental Lab / Prosthetics Case Tracker ---

    public record LabCaseRequest(
            Long visitId,
            Long treatmentSessionId,
            Long patientId,
            String patientName,
            String patientMrn,
            String doctorName,
            @NotBlank String labName,
            String labContact,
            @NotBlank String prosthesisType,
            @NotBlank String material,
            String shade,
            String toothNumbers,
            String arch,
            LocalDate sentDate,
            LocalDate dueDate,
            BigDecimal labCost,
            String notes
    ) {}

    public record UpdateLabCaseRequest(
            String labName,
            String labContact,
            String prosthesisType,
            String material,
            String shade,
            String toothNumbers,
            String arch,
            String stage,
            LocalDate sentDate,
            LocalDate dueDate,
            LocalDate receivedDate,
            LocalDate seatedDate,
            BigDecimal labCost,
            String notes
    ) {}

    public record LabCaseResponse(
            Long id,
            String caseNumber,
            Long visitId,
            Long treatmentSessionId,
            Long patientId,
            String patientName,
            String patientMrn,
            String doctorName,
            String labName,
            String labContact,
            String prosthesisType,
            String material,
            String shade,
            String toothNumbers,
            String arch,
            String stage,
            LocalDate sentDate,
            LocalDate dueDate,
            LocalDate receivedDate,
            LocalDate seatedDate,
            BigDecimal labCost,
            String notes,
            boolean overdue,
            Instant createdAt
    ) {}

    // --- Dental X-Ray & Intraoral Clinical Photos ---

    public record DentalPhotoResponse(
            Long id,
            Long visitId,
            Long patientId,
            String patientName,
            String patientMrn,
            String toothNumber,
            String modality,
            String caption,
            LocalDate takenDate,
            String fileName,
            String fileType,
            long fileSizeBytes,
            Instant createdAt
    ) {}

    // --- Dental Analytics & Operational Charts ---

    public record DailyTrendPoint(
            LocalDate date,
            long visits,
            long treatments,
            BigDecimal collectedRevenue,
            BigDecimal billedRevenue
    ) {}

    public record CategoryBreakdownPoint(
            String category,
            long count,
            BigDecimal revenue
    ) {}

    public record StageCountPoint(
            String stage,
            long count
    ) {}

    public record ChairLoadPoint(
            String chairName,
            long scheduledCount,
            long activeCount,
            long completedCount
    ) {}

    public record DentalAnalyticsResponse(
            int days,
            BigDecimal totalCollected,
            BigDecimal totalPending,
            long totalVisits,
            long totalTreatments,
            List<DailyTrendPoint> dailyTrend,
            List<CategoryBreakdownPoint> categoryBreakdown,
            List<StageCountPoint> labCaseStages,
            List<ChairLoadPoint> chairLoads
    ) {}

    // --- Specialist Payouts & Commission Split (Net after Lab Cost) ---

    public record SpecialistRuleRequest(
            @NotBlank String doctorName,
            Long doctorId,
            String specialization,
            @NotNull @DecimalMin("0.00") @DecimalMax("100.00") BigDecimal sharePercent,
            Boolean deductLabCost,
            String notes
    ) {}

    public record SpecialistRuleResponse(
            Long id,
            Long doctorId,
            String doctorName,
            String specialization,
            BigDecimal sharePercent,
            boolean deductLabCost,
            String notes
    ) {}

    public record DoctorPayoutRow(
            String doctorName,
            String specialization,
            int sessionsCount,
            int labCasesCount,
            BigDecimal grossRevenue,
            BigDecimal labCostDeducted,
            BigDecimal netRevenue,
            BigDecimal sharePercent,
            boolean deductLabCost,
            BigDecimal specialistPayable,
            BigDecimal clinicRetained,
            BigDecimal alreadySettled,
            BigDecimal balancePayable
    ) {}

    public record PayoutSettlementRequest(
            @NotBlank String doctorName,
            @NotNull LocalDate periodFrom,
            @NotNull LocalDate periodTo,
            int sessionsCount,
            @NotNull BigDecimal grossRevenue,
            @NotNull BigDecimal labCostDeducted,
            @NotNull BigDecimal netRevenue,
            @NotNull BigDecimal sharePercent,
            @NotNull BigDecimal payableAmount,
            String paymentMethod,
            String referenceNumber,
            String notes
    ) {}

    public record PayoutSettlementResponse(
            Long id,
            String settlementNumber,
            String doctorName,
            LocalDate periodFrom,
            LocalDate periodTo,
            int sessionsCount,
            BigDecimal grossRevenue,
            BigDecimal labCostDeducted,
            BigDecimal netRevenue,
            BigDecimal sharePercent,
            BigDecimal payableAmount,
            String paymentMethod,
            String referenceNumber,
            String status,
            Instant settledAt,
            String settledBy,
            String notes
    ) {}

    public record DentalPayoutSummaryResponse(
            LocalDate periodFrom,
            LocalDate periodTo,
            BigDecimal totalGrossRevenue,
            BigDecimal totalLabCost,
            BigDecimal totalNetRevenue,
            BigDecimal totalSpecialistPayable,
            BigDecimal totalClinicRetained,
            List<DoctorPayoutRow> doctors,
            List<PayoutSettlementResponse> recentSettlements
    ) {}

    // --- Patient WhatsApp / SMS Recall & Lab-Ready Notification Log ---

    public record CreateRecallLogRequest(
            Long patientId,
            @NotBlank String patientName,
            String patientPhone,
            Long visitId,
            Long labCaseId,
            String recallType,
            String channel,
            String language,
            @NotBlank String messageBody
    ) {}

    public record RecallLogResponse(
            Long id,
            Long patientId,
            String patientName,
            String patientPhone,
            Long visitId,
            Long labCaseId,
            String recallType,
            String channel,
            String language,
            String messageBody,
            String sentBy,
            Instant sentAt
    ) {}
}
