package np.com.lims.ipd.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public class IpdDtos {

    public record WardResponse(
            Long id,
            String code,
            String name,
            String category,
            String floorNumber,
            String inChargeNurse,
            String contactExt,
            Integer totalBeds,
            Boolean isActive,
            long vacantBedsCount,
            long occupiedBedsCount
    ) {}

    public record WardRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotBlank String category,
            String floorNumber,
            String inChargeNurse,
            String contactExt,
            Integer totalBeds
    ) {}

    public record BedResponse(
            Long id,
            Long wardId,
            String wardName,
            String bedNumber,
            String roomNumber,
            String bedType,
            BigDecimal dailyRate,
            String status,
            Long currentAdmissionId,
            String patientName,
            String patientMrn,
            String patientAgeGender,
            String admittingDoctorName,
            Instant admissionDate,
            Integer latestNews2Score,
            String latestNews2Risk,
            Instant lastVitalAt,
            long pendingMedsCount
    ) {}

    public record BedRequest(
            @NotNull Long wardId,
            @NotBlank String bedNumber,
            String roomNumber,
            String bedType,
            @NotNull BigDecimal dailyRate,
            String status
    ) {}

    public record BedTransferRequest(
            @NotNull Long admissionId,
            @NotNull Long toWardId,
            @NotNull Long toBedId,
            @NotBlank String transferReason,
            @NotBlank String transferredBy
    ) {}

    public record BedTransferResponse(
            Long id,
            Long admissionId,
            Long fromWardId,
            String fromWardName,
            Long fromBedId,
            String fromBedNumber,
            Long toWardId,
            String toWardName,
            Long toBedId,
            String toBedNumber,
            String transferReason,
            String transferredBy,
            Instant transferredAt
    ) {}

    public record AdmissionResponse(
            Long id,
            String admissionNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            String emergencyContactName,
            String emergencyContactPhone,
            String relationship,
            Long attendingDoctorId,
            String attendingDoctorName,
            Long departmentId,
            String departmentName,
            String admittingDiagnosis,
            String initialVitals,
            String triageLevel,
            Long wardId,
            String wardName,
            Long bedId,
            String bedNumber,
            String roomNumber,
            Instant admissionDate,
            Instant dischargeDate,
            BigDecimal initialDepositAmount,
            BigDecimal totalDepositsPaid,
            BigDecimal runningChargesTotal,
            BigDecimal discountAmount,
            String discountReason,
            String billingStatus,
            String finalBillNumber,
            Instant settledAt,
            String settledBy,
            String status,
            String dischargeType,
            String notes,
            String allergies,
            String dietOrder,
            String codeStatus,
            String insuranceProvider,
            String insurancePolicyNo,
            BigDecimal creditLimit,
            long losDays
    ) {}

    public record AdmissionCreateRequest(
            Long patientId,
            @NotBlank String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            String emergencyContactName,
            String emergencyContactPhone,
            String relationship,
            Long attendingDoctorId,
            @NotBlank String attendingDoctorName,
            Long departmentId,
            String departmentName,
            @NotBlank String admittingDiagnosis,
            String initialVitals,
            String triageLevel,
            @NotNull Long wardId,
            @NotNull Long bedId,
            BigDecimal initialDepositAmount,
            String allergies,
            String dietOrder,
            String codeStatus,
            String insuranceProvider,
            String insurancePolicyNo,
            BigDecimal creditLimit,
            String notes
    ) {}

    public record ClinicalProfileRequest(
            String allergies,
            String dietOrder,
            String codeStatus,
            String insuranceProvider,
            String insurancePolicyNo,
            BigDecimal creditLimit
    ) {}

    public record ClinicalNoteResponse(
            Long id,
            Long admissionId,
            String noteType,
            String doctorName,
            String subjective,
            String objective,
            String assessment,
            String plan,
            Boolean isConfidential,
            Instant recordedAt
    ) {}

    public record ClinicalNoteRequest(
            String noteType,
            @NotBlank String doctorName,
            String subjective,
            String objective,
            @NotBlank String assessment,
            @NotBlank String plan,
            Boolean isConfidential
    ) {}

    public record VitalSignResponse(
            Long id,
            Long admissionId,
            BigDecimal temperatureC,
            Integer pulseBpm,
            Integer bpSystolic,
            Integer bpDiastolic,
            Integer spo2Percent,
            Integer respiratoryRate,
            Integer bloodGlucoseMgdl,
            Integer painScore,
            Integer gcsScore,
            Integer ivIntakeMl,
            Integer oralIntakeMl,
            Integer urineOutputMl,
            Integer drainOutputMl,
            Boolean isAbnormal,
            Integer news2Score,
            String news2Risk,
            String recordedBy,
            Instant recordedAt
    ) {}

    public record VitalSignRequest(
            BigDecimal temperatureC,
            Integer pulseBpm,
            Integer bpSystolic,
            Integer bpDiastolic,
            Integer spo2Percent,
            Integer respiratoryRate,
            Integer bloodGlucoseMgdl,
            Integer painScore,
            Integer gcsScore,
            Integer ivIntakeMl,
            Integer oralIntakeMl,
            Integer urineOutputMl,
            Integer drainOutputMl,
            Boolean isAbnormal,
            @NotBlank String recordedBy
    ) {}

    public record MedicationAdminResponse(
            Long id,
            Long admissionId,
            String medicationName,
            String dose,
            String route,
            String frequency,
            Instant scheduledTime,
            Instant administeredTime,
            String status,
            String administeredBy,
            String notes
    ) {}

    public record MedicationAdminRequest(
            @NotBlank String medicationName,
            @NotBlank String dose,
            String route,
            String frequency,
            Instant scheduledTime,
            Instant administeredTime,
            String status,
            String administeredBy,
            String notes
    ) {}

    public record ChargeResponse(
            Long id,
            Long admissionId,
            String chargeType,
            String description,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal totalAmount,
            Instant chargeDate,
            Boolean isBilled,
            Boolean isVoided,
            String voidReason,
            String voidedBy,
            Instant voidedAt
    ) {}

    public record ChargeRequest(
            @NotBlank String chargeType,
            @NotBlank String description,
            BigDecimal quantity,
            @NotNull BigDecimal unitPrice,
            BigDecimal totalAmount
    ) {}

    public record VoidChargeRequest(
            @NotBlank String reason,
            String voidedBy
    ) {}

    public record DepositResponse(
            Long id,
            Long admissionId,
            String receiptNumber,
            BigDecimal amount,
            String paymentMethod,
            String referenceNo,
            String receivedBy,
            Instant receivedAt,
            String notes
    ) {}

    public record DepositRequest(
            @NotNull BigDecimal amount,
            String paymentMethod,
            String referenceNo,
            String receivedBy,
            String notes
    ) {}

    public record SettleBillRequest(
            BigDecimal discountAmount,
            String discountReason,
            BigDecimal paymentAmount,
            String paymentMethod,
            String referenceNo,
            String receivedBy,
            String notes
    ) {}

    public record HandoverResponse(
            Long id,
            Long admissionId,
            String shiftName,
            String handedOverBy,
            String receivedBy,
            String situation,
            String background,
            String assessment,
            String recommendation,
            String pendingTasks,
            Instant handedOverAt
    ) {}

    public record HandoverRequest(
            String shiftName,
            @NotBlank String handedOverBy,
            @NotBlank String receivedBy,
            @NotBlank String situation,
            String background,
            String assessment,
            @NotBlank String recommendation,
            String pendingTasks
    ) {}

    public record DischargeSummaryResponse(
            Long id,
            Long admissionId,
            String dischargeNumber,
            Instant dischargeDate,
            String dischargeType,
            String finalDiagnosis,
            String icd10Code,
            String clinicalSummary,
            String hospitalCourse,
            String proceduresPerformed,
            String conditionAtDischarge,
            String labInvestigationsSummary,
            String radiologySummary,
            String dischargeMedications,
            String followUpInstructions,
            String warningSigns,
            String verifiedByDoctor,
            Instant verifiedAt
    ) {}

    public record DischargeSummaryRequest(
            @NotBlank String dischargeType,
            @NotBlank String finalDiagnosis,
            String icd10Code,
            @NotBlank String clinicalSummary,
            @NotBlank String hospitalCourse,
            String proceduresPerformed,
            @NotBlank String conditionAtDischarge,
            String labInvestigationsSummary,
            String radiologySummary,
            String dischargeMedications,
            String followUpInstructions,
            String warningSigns,
            @NotBlank String verifiedByDoctor
    ) {}

    public record IpdStatsResponse(
            long totalBeds,
            long occupiedBeds,
            long vacantBeds,
            long cleaningBeds,
            long criticalIcuBeds,
            double occupancyRate,
            long activeAdmissionsCount
    ) {}

    public record DailyBillingRunResponse(
            int postedCount,
            BigDecimal totalAmountPosted,
            LocalDate runDate
    ) {}

    public record NursingMedTask(
            Long medId,
            Long admissionId,
            String admissionNumber,
            String patientName,
            String wardName,
            String bedNumber,
            String triageLevel,
            String allergies,
            String medicationName,
            String dose,
            String route,
            String frequency,
            Instant scheduledTime,
            boolean overdue
    ) {}

    public record NursingVitalTask(
            Long admissionId,
            String admissionNumber,
            String patientName,
            String wardName,
            String bedNumber,
            String triageLevel,
            String admittingDiagnosis,
            String allergies,
            Integer latestNews2Score,
            String latestNews2Risk,
            Instant lastVitalAt,
            Long hoursSinceVital,
            boolean vitalsOverdue,
            long pendingMedsCount,
            boolean hasRecentHandover
    ) {}

    public record NursingWorklistResponse(
            List<NursingMedTask> dueMedications,
            List<NursingVitalTask> patientTasks
    ) {}
}
