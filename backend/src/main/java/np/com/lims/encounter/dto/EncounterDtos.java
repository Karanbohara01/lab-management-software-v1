package np.com.lims.encounter.dto;

import np.com.lims.encounter.entity.EncounterStatus;
import np.com.lims.encounter.entity.EncounterType;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

/**
 * Read models for the cross-department encounter timeline and consolidated hospital bill rollup.
 */
public final class EncounterDtos {

    private EncounterDtos() {
    }

    public record EncounterListItem(
            Long id,
            String encounterNumber,
            EncounterType type,
            EncounterStatus status,
            Instant startedAt,
            Instant endedAt,
            String originReference,
            String originStatus,
            String departmentName,
            String doctorName,
            String wardBed,
            String clinicalSummary,
            int labOrderCount,
            int radiologyOrderCount,
            int prescriptionCount,
            int pharmacySaleCount,
            int invoiceCount,
            BigDecimal totalBilled,
            BigDecimal totalPaid,
            BigDecimal balanceDue
    ) {
    }

    public record DepartmentChargeBreakdown(
            String department,
            int itemCount,
            BigDecimal billed,
            BigDecimal paid,
            BigDecimal balance
    ) {
    }

    public record LinkedLabOrder(
            Long id,
            String orderNumber,
            String status,
            Instant orderedAt,
            BigDecimal totalAmount,
            boolean billedToIpd,
            List<String> testNames
    ) {
    }

    public record LinkedRadiologyOrder(
            Long id,
            String orderNumber,
            String status,
            String paymentStatus,
            Instant createdAt,
            BigDecimal totalAmount,
            BigDecimal paidAmount,
            List<String> procedures
    ) {
    }

    public record LinkedPrescription(
            Long id,
            String prescriptionNumber,
            String status,
            String doctorName,
            String diagnosis,
            Instant createdAt,
            int itemCount
    ) {
    }

    public record LinkedPharmacySale(
            Long id,
            String invoiceNumber,
            String status,
            String paymentMethod,
            Instant createdAt,
            BigDecimal netTotal,
            BigDecimal paidAmount
    ) {
    }

    public record LinkedInvoice(
            Long id,
            String invoiceNumber,
            String sourceModule,
            String sourceReference,
            String status,
            Instant issuedAt,
            BigDecimal totalAmount,
            BigDecimal amountPaid,
            BigDecimal balance
    ) {
    }

    public record LinkedIpdCharge(
            Long id,
            String chargeType,
            String description,
            BigDecimal quantity,
            BigDecimal unitPrice,
            BigDecimal totalAmount,
            Instant chargeDate
    ) {
    }

    public record LinkedIpdDeposit(
            Long id,
            String receiptNumber,
            BigDecimal amount,
            String paymentMethod,
            String receivedBy,
            Instant receivedAt
    ) {
    }

    public record EncounterSummaryResponse(
            Long id,
            String encounterNumber,
            EncounterType type,
            EncounterStatus status,
            Instant startedAt,
            Instant endedAt,
            Long patientId,
            String originReference,
            String originStatus,
            String departmentName,
            String doctorName,
            String wardBed,
            String chiefComplaint,
            String diagnosis,
            List<LinkedLabOrder> labOrders,
            List<LinkedRadiologyOrder> radiologyOrders,
            List<LinkedPrescription> prescriptions,
            List<LinkedPharmacySale> pharmacySales,
            List<LinkedInvoice> invoices,
            List<LinkedIpdCharge> ipdCharges,
            List<LinkedIpdDeposit> ipdDeposits,
            List<DepartmentChargeBreakdown> departmentBreakdown,
            BigDecimal totalBilled,
            BigDecimal totalPaid,
            BigDecimal balanceDue
    ) {
    }
}
