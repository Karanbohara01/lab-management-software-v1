package np.com.lims.pharmacy.dto;

import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import np.com.lims.pharmacy.entity.PharmacyDosageForm;
import np.com.lims.pharmacy.entity.PharmacyItemCategory;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

public final class PharmacyDtos {

    private PharmacyDtos() {}

    public record ItemDto(
            Long id,
            String name,
            String genericName,
            PharmacyItemCategory category,
            PharmacyDosageForm dosageForm,
            String strength,
            String manufacturer,
            String packUnit,
            String dispensingUnit,
            Integer packSize,
            String hsCode,
            Boolean isVatApplicable,
            BigDecimal vatPercentage,
            String schedule,
            String rackLocation,
            Integer minStockLevel,
            Boolean isActive,
            Boolean isNarcotic,
            Boolean requiresPrescription,
            String barcode,
            Integer totalStockUnits,
            Integer totalStockPacks,
            BigDecimal latestMrpPerPack,
            BigDecimal latestUnitMrp
    ) {}

    public record CreateItemRequest(
            @NotBlank String name,
            String genericName,
            PharmacyItemCategory category,
            PharmacyDosageForm dosageForm,
            String strength,
            String manufacturer,
            String packUnit,
            String dispensingUnit,
            Integer packSize,
            String hsCode,
            Boolean isVatApplicable,
            BigDecimal vatPercentage,
            String schedule,
            String rackLocation,
            Integer minStockLevel,
            Boolean isNarcotic,
            Boolean requiresPrescription,
            String barcode
    ) {}

    public record BatchDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            Long wholesalerId,
            String wholesalerName,
            String batchNumber,
            LocalDate mfgDate,
            LocalDate expiryDate,
            Integer packSize,
            Integer initialUnits,
            Integer remainingUnits,
            Integer remainingPacks,
            Integer remainingLooseUnits,
            BigDecimal purchaseRatePerPack,
            BigDecimal effectiveCostPerUnit,
            BigDecimal mrpPerPack,
            BigDecimal unitMrp,
            BigDecimal wholesaleRatePerPack,
            String rackLocation,
            Boolean isExpired,
            Boolean isExpiringSoon
    ) {}

    public record WholesalerDto(
            Long id,
            String name,
            String contactPerson,
            String phone,
            String email,
            String address,
            String panVatNumber,
            String ddaRegistrationNo,
            Integer creditPeriodDays,
            Boolean isActive
    ) {}

    public record CreateWholesalerRequest(
            @NotBlank String name,
            String contactPerson,
            String phone,
            String email,
            String address,
            String panVatNumber,
            String ddaRegistrationNo,
            Integer creditPeriodDays
    ) {}

    public record ResellerDto(
            Long id,
            String name,
            String contactPerson,
            String phone,
            String email,
            String address,
            String panVatNumber,
            BigDecimal discountPercentage,
            BigDecimal creditLimit,
            BigDecimal currentBalance,
            Boolean isActive
    ) {}

    public record CreateResellerRequest(
            @NotBlank String name,
            String contactPerson,
            String phone,
            String email,
            String address,
            String panVatNumber,
            BigDecimal discountPercentage,
            BigDecimal creditLimit
    ) {}

    public record PurchaseItemRequest(
            @NotNull Long itemId,
            @NotBlank String batchNumber,
            LocalDate mfgDate,
            @NotNull LocalDate expiryDate,
            Integer packSize,
            @NotNull Integer billedPackQty,
            Integer freePackQty,
            @NotNull BigDecimal purchaseRatePerPack,
            BigDecimal discountPercentage,
            Boolean isVatApplicable,
            BigDecimal vatPercentage,
            @NotNull BigDecimal mrpPerPack,
            BigDecimal wholesaleRatePerPack
    ) {}

    public record CreatePurchaseRequest(
            @NotNull Long wholesalerId,
            @NotBlank String wholesalerInvoiceNo,
            @NotNull LocalDate invoiceDate,
            LocalDate receivedDate,
            BigDecimal carrierCharges,
            BigDecimal otherCharges,
            String notes,
            @NotNull List<PurchaseItemRequest> items
    ) {}

    public record PayPurchaseRequest(
            @NotNull BigDecimal amount,
            BigDecimal tdsAmount,
            String paymentMethod,
            String paymentReference,
            String notes
    ) {}

    public record PurchaseSummaryDto(
            Long id,
            String purchaseNumber,
            Long wholesalerId,
            String wholesalerName,
            String wholesalerInvoiceNo,
            LocalDate invoiceDate,
            LocalDate receivedDate,
            BigDecimal subtotal,
            BigDecimal discountAmount,
            BigDecimal carrierCharges,
            BigDecimal vatAmount,
            BigDecimal netTotal,
            String paymentStatus,
            int itemCount,
            BigDecimal paidAmount,
            BigDecimal balanceDue,
            String paymentMethod,
            String paymentReference
    ) {
        public PurchaseSummaryDto(
                Long id, String purchaseNumber, Long wholesalerId, String wholesalerName,
                String wholesalerInvoiceNo, LocalDate invoiceDate, LocalDate receivedDate,
                BigDecimal subtotal, BigDecimal discountAmount, BigDecimal carrierCharges,
                BigDecimal vatAmount, BigDecimal netTotal, String paymentStatus, int itemCount) {
            this(id, purchaseNumber, wholesalerId, wholesalerName, wholesalerInvoiceNo,
                    invoiceDate, receivedDate, subtotal, discountAmount, carrierCharges,
                    vatAmount, netTotal, paymentStatus, itemCount,
                    BigDecimal.ZERO, netTotal != null ? netTotal : BigDecimal.ZERO, null, null);
        }
    }

    public record DispenseItemRequest(
            @NotNull Long itemId,
            Long batchId, // null = auto-select FEFO
            String unitType, // "PACK" or "UNIT"
            @NotNull Integer quantity,
            String dosageInstruction
    ) {}

    public record CreateDispenseRequest(
            String saleType, // "RETAIL" or "RESELLER_WHOLESALE"
            Long patientId,
            @NotBlank String customerName,
            String customerPhone,
            Long doctorId,
            String doctorName,
            Long resellerId,
            String paymentMethod,
            BigDecimal paidAmount,
            Integer refillReminderDays,
            /** Bill-level discount in rupees; optional. Wins over {@code discountPercent} when both are given. */
            BigDecimal discountAmount,
            /** Bill-level discount as a percentage of the subtotal; optional, used only when {@code discountAmount} is null. */
            BigDecimal discountPercent,
            String notes,
            @NotNull List<DispenseItemRequest> items,
            Boolean chargeToIpd,
            Long ipdAdmissionId
    ) {
        public CreateDispenseRequest(String saleType, Long patientId, String customerName, String customerPhone,
                                     Long doctorId, String doctorName, Long resellerId, String paymentMethod,
                                     BigDecimal paidAmount, Integer refillReminderDays, String notes,
                                     List<DispenseItemRequest> items) {
            this(saleType, patientId, customerName, customerPhone, doctorId, doctorName, resellerId, paymentMethod,
                    paidAmount, refillReminderDays, null, null, notes, items, null, null);
        }
    }

    public record CollectSalePaymentRequest(
            @NotNull BigDecimal amount,
            String paymentMethod
    ) {}

    public record SaleReceiptItemDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            String batchNumber,
            LocalDate expiryDate,
            String unitType,
            Integer quantity,
            Integer unitsDeducted,
            Integer returnedQuantity,
            BigDecimal unitPrice,
            Boolean isVatApplicable,
            BigDecimal vatAmount,
            BigDecimal totalPrice,
            String dosageInstruction
    ) {}

    public record SaleReceiptDto(
            Long id,
            String invoiceNumber,
            String saleType,
            Long patientId,
            String customerName,
            String customerPhone,
            Long doctorId,
            String doctorName,
            Long resellerId,
            String resellerName,
            BigDecimal subtotal,
            BigDecimal discountAmount,
            BigDecimal taxableAmount,
            BigDecimal nonTaxableAmount,
            BigDecimal vatAmount,
            BigDecimal netTotal,
            BigDecimal paidAmount,
            BigDecimal changeAmount,
            BigDecimal returnedAmount,
            String returnStatus,
            String paymentMethod,
            String status,
            Integer refillReminderDays,
            Long ipdAdmissionId,
            String notes,
            Instant createdAt,
            List<SaleReceiptItemDto> items
    ) {}

    public record ReturnLineItemRequest(
            @NotNull Long saleItemId,
            @NotNull @Min(1) Integer returnQuantity
    ) {}

    public record CreateSaleReturnRequest(
            @NotNull Long saleId,
            @NotBlank String returnReason,
            String refundMethod,
            String notes,
            @NotNull List<ReturnLineItemRequest> items
    ) {}

    public record SaleReturnItemDto(
            Long id,
            Long saleItemId,
            Long itemId,
            String itemName,
            String batchNumber,
            LocalDate expiryDate,
            String unitType,
            Integer returnQuantity,
            Integer unitsRestored,
            BigDecimal unitPrice,
            Boolean isVatApplicable,
            BigDecimal vatAmount,
            BigDecimal totalRefund
    ) {}

    public record SaleReturnDto(
            Long id,
            String creditNoteNumber,
            Long saleId,
            String originalInvoiceNumber,
            String customerName,
            String customerPhone,
            Long patientId,
            String returnReason,
            String refundMethod,
            BigDecimal subtotal,
            BigDecimal taxableAmount,
            BigDecimal nonTaxableAmount,
            BigDecimal vatAmount,
            BigDecimal netRefundAmount,
            String notes,
            Instant createdAt,
            List<SaleReturnItemDto> items
    ) {}

    public record SupplierReturnItemRequest(
            @NotNull Long batchId,
            @NotNull @Min(1) Integer packQuantity
    ) {}

    public record CreateSupplierReturnRequest(
            @NotNull Long wholesalerId,
            @NotBlank String reason,
            String notes,
            @NotNull List<SupplierReturnItemRequest> items
    ) {}

    public record SupplierReturnItemDto(
            Long id,
            Long itemId,
            String itemName,
            Long batchId,
            String batchNumber,
            LocalDate expiryDate,
            Integer packQuantity,
            BigDecimal ratePerPack,
            BigDecimal lineTotal
    ) {}

    public record SupplierReturnDto(
            Long id,
            String debitNoteNumber,
            Long wholesalerId,
            String wholesalerName,
            LocalDate returnDate,
            String reason,
            BigDecimal totalAmount,
            String notes,
            Instant createdAt,
            List<SupplierReturnItemDto> items
    ) {}

    public record PharmacyDashboardStats(
            long totalMedicines,
            long lowStockCount,
            long expiringIn30DaysCount,
            long expiredCount,
            long todaySalesCount,
            BigDecimal todaySalesAmount,
            BigDecimal monthSalesAmount
    ) {}

    public record RecordNarcoticLogRequest(
            @NotNull Long itemId,
            @NotNull Long batchId,
            Long saleId,
            Long saleItemId,
            Long patientId,
            @NotBlank String patientName,
            String patientAgeGender,
            String patientAddress,
            @NotBlank String buyerName,
            String buyerRelation,
            String buyerContact,
            String buyerIdType,
            String buyerIdNumber,
            Long doctorId,
            @NotBlank String doctorName,
            @NotBlank String doctorNmcNumber,
            String prescriptionNumber,
            LocalDate prescriptionDate,
            @NotNull @Min(1) Integer dispensedQuantity,
            String unitType,
            @NotBlank String pharmacistName,
            String pharmacistNpcNumber,
            String remarks
    ) {}

    public record NarcoticLogDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            Long batchId,
            String batchNumber,
            LocalDate expiryDate,
            Long saleId,
            Instant logDate,
            Long patientId,
            String patientName,
            String patientAgeGender,
            String patientAddress,
            String buyerName,
            String buyerRelation,
            String buyerContact,
            String buyerIdType,
            String buyerIdNumber,
            Long doctorId,
            String doctorName,
            String doctorNmcNumber,
            String prescriptionNumber,
            LocalDate prescriptionDate,
            Integer dispensedQuantity,
            String unitType,
            Integer balanceStockUnits,
            String pharmacistName,
            String pharmacistNpcNumber,
            String remarks
    ) {}

    public record PrescriptionItemRequest(
            @NotNull Long itemId,
            @NotBlank String dosage,
            String frequency,
            Integer durationDays,
            @NotNull @Min(1) Integer quantityPrescribed,
            String unitType,
            String instructions
    ) {}

    public record CreatePrescriptionRequest(
            Long patientId,
            @NotBlank String patientName,
            String patientMrn,
            String patientPhone,
            Long doctorId,
            @NotBlank String doctorName,
            String doctorNmc,
            String department,
            String diagnosis,
            LocalDate validUntil,
            String notes,
            @NotNull List<PrescriptionItemRequest> items
    ) {}

    public record PrescriptionItemDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            String dosage,
            String frequency,
            Integer durationDays,
            Integer quantityPrescribed,
            Integer quantityDispensed,
            String unitType,
            String instructions,
            BigDecimal currentUnitPrice,
            Integer stockAvailable
    ) {}

    public record PrescriptionDto(
            Long id,
            String prescriptionNumber,
            Long patientId,
            String patientName,
            String patientMrn,
            String patientPhone,
            Long doctorId,
            String doctorName,
            String doctorNmc,
            String department,
            String diagnosis,
            String status,
            LocalDate validUntil,
            String notes,
            Instant createdAt,
            List<PrescriptionItemDto> items
    ) {}

    public record CheckSafetyRequest(
            List<Long> itemIds,
            Long patientId
    ) {}

    public record DrugInteractionAlertDto(
            String drugAGeneric,
            String drugBGeneric,
            String drugAName,
            String drugBName,
            String severity,
            String interactionTitle,
            String clinicalEffect,
            String recommendation
    ) {}

    public record PatientAllergyAlertDto(
            Long patientId,
            String allergenGeneric,
            String itemName,
            String severity,
            String reactionDetails
    ) {}

    public record DrugSafetyCheckResponse(
            boolean hasSevereContraindication,
            boolean hasAllergyWarning,
            List<DrugInteractionAlertDto> interactions,
            List<PatientAllergyAlertDto> allergies,
            List<String> patientCounselingTips
    ) {}

    public record CreateRefillRequest(
            Long patientId,
            String patientName,
            String patientPhone,
            Long saleId,
            String invoiceNumber,
            Long itemId,
            String itemName,
            Integer dispensedQuantity,
            String unitType,
            String dosageInstruction,
            Integer courseDays,
            String notes
    ) {}

    public record RefillScheduleDto(
            Long id,
            Long patientId,
            String patientName,
            String patientPhone,
            Long saleId,
            String invoiceNumber,
            Long itemId,
            String itemName,
            Integer dispensedQuantity,
            String unitType,
            String dosageInstruction,
            LocalDate dispensedDate,
            Integer courseDays,
            LocalDate refillDueDate,
            String status,
            LocalDateTime lastReminderSentAt,
            Integer reminderCount,
            String notes,
            boolean isOverdue
    ) {}

    public record RefillStatsDto(
            long totalScheduled,
            long overdue,
            long dueThisWeek,
            long remindersSent,
            long completedRefills
    ) {}

    // === Reorder Intelligence & Purchase Order DTOs ===
    public record ReorderRecommendationDto(
            Long itemId,
            String itemName,
            String genericName,
            String category,
            String packUnit,
            String dispensingUnit,
            Integer packSize,
            Integer currentUnits,
            Integer currentPacks,
            Integer minStockLevel,
            Long last30DaysDispensedUnits,
            Double averageDailyConsumption,
            Integer reorderPointUnits,
            Integer daysOfStockRemaining,
            String urgency, // OUT_OF_STOCK, CRITICAL_URGENT, REORDER_RECOMMENDED, OPTIMAL
            Integer recommendedReorderPacks,
            Long preferredWholesalerId,
            String preferredWholesalerName,
            BigDecimal estimatedRatePerPack,
            BigDecimal estimatedTotalAmount,
            String rackLocation
    ) {}

    public record ReorderIntelligenceSummaryDto(
            long totalMonitoredItems,
            long outOfStockCount,
            long criticalUrgentCount,
            long reorderRecommendedCount,
            long optimalCount,
            BigDecimal estimatedTotalProcurementCost
    ) {}

    public record CreatePurchaseOrderItemRequest(
            Long itemId,
            String packUnit,
            Integer packSize,
            Integer recommendedPackQty,
            Integer orderedPackQty,
            BigDecimal estimatedRatePerPack,
            String remarks
    ) {}

    public record CreatePurchaseOrderRequest(
            Long wholesalerId,
            LocalDate expectedDeliveryDate,
            String notes,
            List<CreatePurchaseOrderItemRequest> items
    ) {}

    public record PurchaseOrderItemDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            String packUnit,
            Integer packSize,
            Integer recommendedPackQty,
            Integer orderedPackQty,
            Integer receivedPackQty,
            BigDecimal estimatedRatePerPack,
            BigDecimal estimatedTotalAmount,
            String remarks
    ) {}

    public record PurchaseOrderDto(
            Long id,
            String poNumber,
            Long wholesalerId,
            String wholesalerName,
            String wholesalerPhone,
            String wholesalerPan,
            LocalDate orderDate,
            LocalDate expectedDeliveryDate,
            String status,
            BigDecimal totalEstimatedAmount,
            String notes,
            String createdBy,
            java.time.Instant createdAt,
            List<PurchaseOrderItemDto> items
    ) {}

    // Inpatient (IPD) Ward Indents & Requisitions
    public record CreateWardIndentItemRequest(
            Long itemId,
            Integer requestedQty,
            String dosageInstruction,
            String route
    ) {}

    public record CreateWardIndentRequest(
            String wardName,
            String bedNumber,
            String patientName,
            String patientMrn,
            String urgency,
            String requestedBy,
            String doctorName,
            String clinicalNotes,
            List<CreateWardIndentItemRequest> items
    ) {}

    public record FulfillWardIndentItemRequest(
            Long itemId,
            Integer dispensedQty,
            String batchNumber
    ) {}

    public record FulfillWardIndentRequest(
            String dispensedBy,
            String notes,
            List<FulfillWardIndentItemRequest> items
    ) {}

    public record WardIndentItemDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            Integer requestedQty,
            Integer dispensedQty,
            String dosageInstruction,
            String route,
            String batchNumber,
            BigDecimal unitPrice,
            BigDecimal totalPrice
    ) {}

    public record WardIndentDto(
            Long id,
            String indentNumber,
            String wardName,
            String bedNumber,
            String patientName,
            String patientMrn,
            String urgency,
            String status,
            String requestedBy,
            String doctorName,
            String clinicalNotes,
            BigDecimal totalCostAmount,
            BigDecimal totalBillAmount,
            java.time.Instant dispensedAt,
            String dispensedBy,
            java.time.Instant createdAt,
            List<WardIndentItemDto> items
    ) {}

    public record WardIndentSummaryDto(
            long pendingCount,
            long statUrgentCount,
            long dispensedTodayCount,
            BigDecimal totalWardBillingToday
    ) {}

    // Satellite Stores & Stock Transfers (STO)
    public record PharmacyStoreDto(
            Long id,
            String storeCode,
            String storeName,
            String storeType,
            String locationDescription,
            String inChargePerson,
            String contactNumber,
            Boolean isActive
    ) {}

    public record CreateStockTransferItemRequest(
            Long itemId,
            Integer requestedQty,
            String remarks
    ) {}

    public record CreateStockTransferRequest(
            Long sourceStoreId,
            Long destinationStoreId,
            String transferType,
            String urgency,
            String requestedBy,
            String notes,
            List<CreateStockTransferItemRequest> items
    ) {}

    public record DispatchStockTransferItemRequest(
            Long itemId,
            Integer dispatchedQty,
            String batchNumber,
            String remarks
    ) {}

    public record DispatchStockTransferRequest(
            String dispatchedBy,
            String notes,
            List<DispatchStockTransferItemRequest> items
    ) {}

    public record ReceiveStockTransferRequest(
            String receivedBy,
            String notes
    ) {}

    public record StockTransferItemDto(
            Long id,
            Long itemId,
            String itemName,
            String genericName,
            Integer requestedQty,
            Integer dispatchedQty,
            Integer receivedQty,
            String batchNumber,
            String expiryDate,
            BigDecimal unitCost,
            BigDecimal totalCost,
            String remarks
    ) {}

    public record StockTransferDto(
            Long id,
            String transferNumber,
            Long sourceStoreId,
            String sourceStoreName,
            String sourceStoreCode,
            Long destinationStoreId,
            String destinationStoreName,
            String destinationStoreCode,
            String transferType,
            String status,
            String urgency,
            Integer totalItemsCount,
            BigDecimal totalTransferCost,
            String requestedBy,
            String dispatchedBy,
            java.time.Instant dispatchedAt,
            String receivedBy,
            java.time.Instant receivedAt,
            String notes,
            java.time.Instant createdAt,
            List<StockTransferItemDto> items
    ) {}

    public record StockTransferSummaryDto(
            long requestedCount,
            long inTransitCount,
            long receivedCount,
            long activeStoresCount
    ) {}
}
