package np.com.lims.radiology.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public class RadiologyDtos {

    public record ModalityResponse(
            Long id,
            String code,
            String name,
            String roomNumber,
            String machineModel,
            String aeTitle,
            Integer dicomPort,
            Boolean isActive
    ) {}

    public record ModalityRequest(
            @NotBlank String code,
            @NotBlank String name,
            String roomNumber,
            String machineModel,
            String aeTitle,
            Integer dicomPort
    ) {}

    public record ProcedureResponse(
            Long id,
            String code,
            String name,
            String modalityCode,
            String bodyPart,
            String preparationNotes,
            Boolean isContrastRequired,
            String estimatedRadiationDose,
            Integer standardDurationMinutes,
            BigDecimal price,
            Boolean isActive
    ) {}

    public record ProcedureRequest(
            @NotBlank String code,
            @NotBlank String name,
            @NotBlank String modalityCode,
            @NotBlank String bodyPart,
            String preparationNotes,
            Boolean isContrastRequired,
            String estimatedRadiationDose,
            Integer standardDurationMinutes,
            @NotNull BigDecimal price
    ) {}

    public record OrderItemResponse(
            Long id,
            Long orderId,
            Long procedureId,
            String procedureCode,
            String procedureName,
            String modalityCode,
            BigDecimal price,
            String status
    ) {}

    public record OrderItemRequest(
            Long procedureId,
            @NotBlank String procedureCode,
            @NotBlank String procedureName,
            @NotBlank String modalityCode,
            @NotNull BigDecimal price
    ) {}

    public record OrderResponse(
            Long id,
            String orderNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long referringDoctorId,
            String referringDoctorName,
            String clinicalIndication,
            String urgency,
            Boolean isPregnant,
            BigDecimal serumCreatinine,
            String contrastAllergyHistory,
            String status,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            Instant paidAt,
            Long ipdAdmissionId,
            String notes,
            Instant createdAt,
            List<OrderItemResponse> items
    ) {}

    public record OrderCreateRequest(
            Long patientId,
            @NotBlank String patientName,
            String patientMrn,
            String patientPhone,
            String patientAgeGender,
            Long referringDoctorId,
            String referringDoctorName,
            String clinicalIndication,
            String urgency,
            Boolean isPregnant,
            BigDecimal serumCreatinine,
            String contrastAllergyHistory,
            String notes,
            @NotEmpty List<OrderItemRequest> items,
            Boolean chargeToIpd,
            Long ipdAdmissionId
    ) {}

    public record OrderPaymentRequest(
            @NotNull BigDecimal amount,
            String paymentMethod
    ) {}

    public record StudyImageDto(
            Long id,
            String seriesInstanceUid,
            String sopInstanceUid,
            String imageType,
            String imageUrl,
            String thumbnailUrl,
            Integer instanceNumber,
            String seriesDescription,
            Long fileSizeBytes
    ) {}

    public record StudyResponse(
            Long id,
            Long orderId,
            Long orderItemId,
            String accessionNumber,
            String studyInstanceUid,
            String modalityCode,
            String bodyPart,
            String techniqueProtocol,
            String kvp,
            String mas,
            Integer slicesCount,
            String contrastAgentName,
            BigDecimal contrastVolumeMl,
            String radiationDoseDlp,
            String technologistName,
            Instant studyDate,
            String status,
            String patientName,
            String patientMrn,
            String patientAgeGender,
            List<StudyImageDto> images
    ) {}

    public record StudyAcquireRequest(
            @NotNull Long orderId,
            Long orderItemId,
            String accessionNumber,
            @NotBlank String modalityCode,
            @NotBlank String bodyPart,
            String techniqueProtocol,
            String kvp,
            String mas,
            Integer slicesCount,
            String contrastAgentName,
            BigDecimal contrastVolumeMl,
            String radiationDoseDlp,
            String technologistName,
            List<StudyImageDto> images
    ) {}

    public record ReportResponse(
            Long id,
            Long studyId,
            Long orderId,
            String reportNumber,
            Long radiologistId,
            String radiologistName,
            String radiologistNmcNo,
            String clinicalHistory,
            String technique,
            String comparison,
            String findings,
            String impression,
            String recommendations,
            String biRadsScore,
            Boolean isCritical,
            String criticalNotifiedTo,
            Instant criticalNotifiedAt,
            String status,
            Instant verifiedAt,
            Instant createdAt
    ) {}

    public record ReportSaveRequest(
            @NotNull Long studyId,
            @NotNull Long orderId,
            @NotBlank String radiologistName,
            String radiologistNmcNo,
            String clinicalHistory,
            String technique,
            String comparison,
            @NotBlank String findings,
            @NotBlank String impression,
            String recommendations,
            String biRadsScore,
            Boolean isCritical,
            String criticalNotifiedTo,
            String status // DRAFT or FINAL
    ) {}

    public record TemplateResponse(
            Long id,
            String templateName,
            String modalityCode,
            String bodyPart,
            String clinicalHistoryTemplate,
            String techniqueTemplate,
            String findingsTemplate,
            String impressionTemplate,
            String recommendationsTemplate,
            Boolean isActive
    ) {}

    public record TemplateRequest(
            @NotBlank String templateName,
            @NotBlank String modalityCode,
            @NotBlank String bodyPart,
            String clinicalHistoryTemplate,
            String techniqueTemplate,
            @NotBlank String findingsTemplate,
            @NotBlank String impressionTemplate,
            String recommendationsTemplate
    ) {}

    public record RadiologyStatsResponse(
            long totalOrdersToday,
            long pendingAcquisitions,
            long pendingReports,
            long verifiedToday,
            long criticalAlertsCount
    ) {}
}
