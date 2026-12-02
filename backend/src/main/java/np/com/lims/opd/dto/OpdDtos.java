package np.com.lims.opd.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.PositiveOrZero;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class OpdDtos {

    private OpdDtos() {}

    public record OpdStatsResponse(
            long totalVisitsToday,
            long waitingCount,
            long vitalsDoneCount,
            long inConsultationCount,
            long completedCount,
            long admittedCount,
            long emergencyCount,
            BigDecimal collectedFeeToday,
            BigDecimal pendingFeeToday
    ) {}

    public record OpdVitalResponse(
            Long id,
            Long visitId,
            Integer bpSystolic,
            Integer bpDiastolic,
            Integer pulseBpm,
            BigDecimal temperatureC,
            Integer spo2Percent,
            Integer respiratoryRate,
            BigDecimal weightKg,
            BigDecimal heightCm,
            BigDecimal bmi,
            Integer bloodSugarMgdl,
            Integer painScore,
            String allergies,
            String triageNotes,
            String recordedBy,
            Instant recordedAt
    ) {}

    public record OpdConsultationResponse(
            Long id,
            Long visitId,
            String chiefComplaint,
            String historyOfPresentIllness,
            String pastMedicalHistory,
            String physicalExamination,
            String provisionalDiagnosis,
            String finalDiagnosis,
            String icd10Code,
            String clinicalPlan,
            String dietAndLifestyleAdvice,
            LocalDate followUpDate,
            String followUpNotes,
            String referredToDepartment,
            Long doctorId,
            String doctorName,
            String doctorNmc,
            Instant signedAt
    ) {}

    public record OpdOrderLinkResponse(
            Long id,
            Long visitId,
            String orderType,
            Long targetId,
            String targetReference,
            String summary,
            String orderedBy,
            Instant orderedAt
    ) {}

    public record OpdVisitResponse(
            Long id,
            String visitNumber,
            Integer tokenNumber,
            String tokenDisplay,
            LocalDate visitDate,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long doctorId,
            String doctorName,
            String doctorNmc,
            String departmentName,
            String roomNumber,
            Long appointmentId,
            String visitType,
            String triagePriority,
            String status,
            String chiefComplaint,
            BigDecimal consultationFee,
            BigDecimal discountAmount,
            BigDecimal netFee,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Instant paidAt,
            Instant checkedInAt,
            Instant calledAt,
            Instant completedAt,
            LocalDate followUpDate,
            Long linkedIpdAdmissionId,
            String notes,
            OpdVitalResponse latestVital
    ) {}

    public record OpdVisitDetailResponse(
            OpdVisitResponse visit,
            List<OpdVitalResponse> vitals,
            OpdConsultationResponse consultation,
            List<OpdOrderLinkResponse> linkedOrders
    ) {}

    public record CreateVisitRequest(
            Long patientId,
            @NotBlank String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long doctorId,
            String doctorName,
            String doctorNmc,
            String departmentName,
            String roomNumber,
            Long appointmentId,
            String visitType,
            String triagePriority,
            String chiefComplaint,
            @PositiveOrZero BigDecimal consultationFee,
            @PositiveOrZero BigDecimal discountAmount,
            Boolean collectPaymentNow,
            String paymentMethod,
            String notes
    ) {}

    public record UpdateVisitStatusRequest(
            @NotBlank String status,
            String roomNumber,
            String notes
    ) {}

    public record CollectFeeRequest(
            @NotNull @PositiveOrZero BigDecimal amount,
            String paymentMethod
    ) {}

    public record RecordVitalsRequest(
            Integer bpSystolic,
            Integer bpDiastolic,
            Integer pulseBpm,
            BigDecimal temperatureC,
            Integer spo2Percent,
            Integer respiratoryRate,
            BigDecimal weightKg,
            BigDecimal heightCm,
            Integer bloodSugarMgdl,
            Integer painScore,
            String allergies,
            String triagePriority,
            String triageNotes,
            String recordedBy
    ) {}

    public record SaveConsultationRequest(
            String chiefComplaint,
            String historyOfPresentIllness,
            String pastMedicalHistory,
            String physicalExamination,
            String provisionalDiagnosis,
            String finalDiagnosis,
            String icd10Code,
            String clinicalPlan,
            String dietAndLifestyleAdvice,
            LocalDate followUpDate,
            String followUpNotes,
            String referredToDepartment,
            Boolean completeVisit
    ) {}

    public record CreateOpdLabOrderRequest(
            @NotEmpty List<@NotNull Long> testIds,
            String priority,
            String clinicalNotes,
            Boolean confirmOrder
    ) {}

    public record RadiologyItemInput(
            Long procedureId,
            @NotBlank String procedureCode,
            @NotBlank String procedureName,
            @NotBlank String modalityCode,
            @NotNull BigDecimal price
    ) {}

    public record CreateOpdRadiologyOrderRequest(
            @NotEmpty @Valid List<RadiologyItemInput> items,
            String urgency,
            String clinicalIndication,
            String notes
    ) {}

    public record PrescriptionItemInput(
            @NotNull Long itemId,
            @NotBlank String dosage,
            String frequency,
            Integer durationDays,
            @NotNull @Min(1) Integer quantityPrescribed,
            String unitType,
            String instructions
    ) {}

    public record CreateOpdPrescriptionRequest(
            @NotEmpty @Valid List<PrescriptionItemInput> items,
            String diagnosis,
            LocalDate validUntil,
            String notes
    ) {}

    public record AdmitFromOpdRequest(
            @NotNull Long wardId,
            @NotNull Long bedId,
            @NotBlank String admittingDiagnosis,
            String triageLevel,
            BigDecimal initialDepositAmount,
            String emergencyContactName,
            String emergencyContactPhone,
            String relationship,
            String dietOrder,
            String notes
    ) {}
}
