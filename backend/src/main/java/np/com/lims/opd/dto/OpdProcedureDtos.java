package np.com.lims.opd.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public final class OpdProcedureDtos {
    private OpdProcedureDtos() {}

    public record ProcedureCatalogRequest(
            @NotBlank String code,
            @NotBlank String name,
            String category,
            String departmentName,
            @NotNull BigDecimal unitPrice,
            Integer durationMinutes,
            Boolean active
    ) {}

    public record ProcedureCatalogResponse(
            Long id,
            String code,
            String name,
            String category,
            String departmentName,
            BigDecimal unitPrice,
            int durationMinutes,
            boolean active
    ) {}

    public record CreateProcedureOrderRequest(
            Long opdVisitId,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long procedureId,
            String procedureName,
            String category,
            String departmentName,
            Long doctorId,
            String doctorName,
            String performedBy,
            Integer quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            Boolean collectPaymentNow,
            String paymentMethod,
            String clinicalNotes
    ) {}

    public record CollectProcedurePaymentRequest(
            @NotNull @Positive BigDecimal amount,
            String paymentMethod
    ) {}

    public record ProcedureOrderResponse(
            Long id,
            String orderNumber,
            LocalDate orderDate,
            Long opdVisitId,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long procedureId,
            String procedureCode,
            String procedureName,
            String category,
            String departmentName,
            Long doctorId,
            String doctorName,
            String performedBy,
            int quantity,
            BigDecimal unitPrice,
            BigDecimal discountAmount,
            BigDecimal netAmount,
            BigDecimal paidAmount,
            String paymentStatus,
            String paymentMethod,
            String status,
            Long invoiceId,
            String invoiceNumber,
            String clinicalNotes,
            Instant createdAt
    ) {}
}
