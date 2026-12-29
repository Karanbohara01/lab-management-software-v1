package np.com.lims.physiotherapy.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class PhysioDtos {
    private PhysioDtos() {}

    public record DashboardStats(
            long todayVisits,
            long waitingVisits,
            long activePlans,
            long overduePlansCount,
            long todaySessions,
            long todayHomeVisits,
            BigDecimal todayRevenue,
            long unpaidPendingCount
    ) {}

    public record ModalityDto(
            Long id,
            String code,
            String name,
            String category,
            String description,
            boolean hasTiers,
            BigDecimal priceP1,
            BigDecimal priceP2,
            BigDecimal priceP3,
            BigDecimal priceP4,
            BigDecimal priceP5,
            BigDecimal priceP6,
            int defaultDurationMin,
            int sortOrder,
            boolean active
    ) {}

    public record ModalityUpsertRequest(
            String code,
            String name,
            String category,
            String description,
            boolean hasTiers,
            BigDecimal priceP1,
            BigDecimal priceP2,
            BigDecimal priceP3,
            BigDecimal priceP4,
            BigDecimal priceP5,
            BigDecimal priceP6,
            Integer defaultDurationMin,
            Integer sortOrder,
            Boolean active
    ) {}

    public record VisitDto(
            Long id,
            String visitNumber,
            LocalDate visitDate,
            Integer tokenNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long doctorId,
            String doctorName,
            String status,
            String visitType,
            String concessionType,
            BigDecimal concessionPercent,
            String chiefComplaint,
            String bodyRegion,
            String bodyPainMapJson,
            String contraindicationsJson,
            String clinicalTemplate,
            String diagnosis,
            Integer vasPainScore,
            String romNotes,
            String mmtGrade,
            String clinicalNotes,
            String homeExercisePlan,
            String outcomeScale,
            BigDecimal outcomeScore,
            String outcomeInterpretation,
            String outcomeAnswersJson,
            boolean consentSigned,
            String consentProcedure,
            String consentSignerName,
            Instant consentSignedAt,
            String consentSignatureData,
            LocalDate followUpDate,
            BigDecimal consultationFee,
            BigDecimal discountAmount,
            BigDecimal netFee,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber,
            Instant createdAt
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
            String concessionType,
            BigDecimal concessionPercent,
            String chiefComplaint,
            String bodyRegion,
            String contraindicationsJson,
            BigDecimal consultationFee,
            BigDecimal paidAmount,
            String paymentMethod
    ) {}

    public record UpdateVisitClinicalRequest(
            String status,
            String chiefComplaint,
            String bodyRegion,
            String bodyPainMapJson,
            String contraindicationsJson,
            String clinicalTemplate,
            String diagnosis,
            Integer vasPainScore,
            String romNotes,
            String mmtGrade,
            String clinicalNotes,
            String homeExercisePlan,
            String outcomeScale,
            BigDecimal outcomeScore,
            String outcomeInterpretation,
            String outcomeAnswersJson,
            Boolean consentSigned,
            String consentProcedure,
            String consentSignerName,
            String consentSignatureData,
            LocalDate followUpDate
    ) {}

    public record CollectPaymentRequest(
            BigDecimal amount,
            String paymentMethod
    ) {}

    public record TreatmentPlanDto(
            Long id,
            String planNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long visitId,
            Long therapistId,
            String therapistName,
            String diagnosis,
            String bodyRegion,
            String recommendedModalities,
            int plannedSessions,
            int completedSessions,
            String frequency,
            String billingMode,
            BigDecimal packageGrossAmount,
            BigDecimal packageDiscountAmount,
            BigDecimal packageNetAmount,
            BigDecimal packagePaidAmount,
            String packagePaymentStatus,
            String packagePaymentMethod,
            Long packageInvoiceId,
            String packageInvoiceNumber,
            String concessionType,
            BigDecimal concessionPercent,
            Integer baselineVasPain,
            Integer latestVasPain,
            LocalDate startDate,
            LocalDate endDate,
            LocalDate lastSessionDate,
            Integer daysSinceLastSession,
            boolean overdue,
            String status,
            String notes,
            Instant createdAt
    ) {}

    public record CreatePlanRequest(
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long visitId,
            Long therapistId,
            String therapistName,
            String diagnosis,
            String bodyRegion,
            String recommendedModalities,
            Integer plannedSessions,
            String frequency,
            String billingMode,
            BigDecimal packageGrossAmount,
            BigDecimal packagePaidAmount,
            String packagePaymentMethod,
            String concessionType,
            BigDecimal concessionPercent,
            Integer baselineVasPain,
            LocalDate startDate,
            String notes
    ) {}

    public record SessionItemDto(
            Long id,
            Long modalityId,
            String modalityCode,
            String modalityName,
            String tierCode,
            String bodyArea,
            String machineParams,
            int durationMin,
            BigDecimal unitPrice,
            int quantity,
            BigDecimal lineTotal
    ) {}

    public record SessionItemRequest(
            Long modalityId,
            String modalityCode,
            String modalityName,
            String tierCode,
            String bodyArea,
            String machineParams,
            Integer durationMin,
            BigDecimal unitPrice,
            Integer quantity
    ) {}

    public record SessionDto(
            Long id,
            String sessionNumber,
            LocalDate sessionDate,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long planId,
            Long visitId,
            Integer sessionIndex,
            Long therapistId,
            String therapistName,
            String status,
            String careSetting,
            String homeVisitAddress,
            BigDecimal homeVisitFee,
            boolean coveredByPackage,
            BigDecimal therapistCommissionPct,
            BigDecimal therapistCommissionAmount,
            Integer preVasPain,
            Integer postVasPain,
            String romProgress,
            String sessionNotes,
            String concessionType,
            BigDecimal concessionPercent,
            BigDecimal grossAmount,
            BigDecimal discountAmount,
            BigDecimal netAmount,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Long invoiceId,
            String invoiceNumber,
            List<SessionItemDto> items,
            Instant createdAt
    ) {}

    public record CreateSessionRequest(
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long planId,
            Long visitId,
            Long therapistId,
            String therapistName,
            String careSetting,
            String homeVisitAddress,
            BigDecimal homeVisitFee,
            BigDecimal therapistCommissionPct,
            Integer preVasPain,
            Integer postVasPain,
            String romProgress,
            String sessionNotes,
            String concessionType,
            BigDecimal concessionPercent,
            BigDecimal paidAmount,
            String paymentMethod,
            List<SessionItemRequest> items
    ) {}

    public record TherapistPayoutRow(
            String therapistName,
            long totalSessions,
            long clinicSessions,
            long homeVisits,
            long packageSessions,
            BigDecimal totalNetBilled,
            BigDecimal totalHomeVisitFees,
            BigDecimal commissionEarned,
            BigDecimal tdsAmount,
            BigDecimal netPayable
    ) {}

    public record TherapistPayoutSummary(
            LocalDate fromDate,
            LocalDate toDate,
            long totalSessions,
            long totalHomeVisits,
            BigDecimal totalRevenue,
            BigDecimal totalCommission,
            BigDecimal totalTds,
            BigDecimal totalNetPayable,
            List<TherapistPayoutRow> rows
    ) {}

    public record SettlePayoutRequest(
            String therapistName,
            LocalDate fromDate,
            LocalDate toDate,
            String paymentMethod,
            String referenceNumber,
            String notes
    ) {}

    public record SettledPayoutDto(
            Long id,
            String payoutNumber,
            String therapistName,
            LocalDate fromDate,
            LocalDate toDate,
            int sessionCount,
            BigDecimal grossCommission,
            BigDecimal tdsAmount,
            BigDecimal netPayable,
            String paymentMethod,
            String referenceNumber,
            Long journalEntryId,
            String notes,
            String paidBy,
            Instant paidAt
    ) {}
}
