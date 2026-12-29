package np.com.lims.pathologyops.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.pathologyops.entity.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.Map;

public final class PathologyOpsDtos {

    private PathologyOpsDtos() {}

    // --- 1. Analyzers & LIS Bridge ---
    public record AnalyzerRequest(
            @NotBlank String code,
            @NotBlank String name,
            String manufacturer,
            String protocol,
            String connectionInfo,
            String parameterMapJson,
            Boolean autoApply,
            Boolean bidirectionalEnabled,
            String qcBarcodePrefix,
            Boolean active
    ) {
        public AnalyzerRequest(String code, String name, String manufacturer, String protocol,
                               String connectionInfo, String parameterMapJson) {
            this(code, name, manufacturer, protocol, connectionInfo, parameterMapJson, false, true, "QC", true);
        }
    }

    public record AnalyzerResponse(
            Long id, String code, String name, String manufacturer, String protocol,
            String connectionInfo, String apiKey, String parameterMapJson,
            boolean autoApply, boolean bidirectionalEnabled, String qcBarcodePrefix,
            boolean active, Instant lastSeenAt
    ) {
        public static AnalyzerResponse from(LabAnalyzer a) {
            return new AnalyzerResponse(
                    a.getId(), a.getCode(), a.getName(), a.getManufacturer(), a.getProtocol(),
                    a.getConnectionInfo(), a.getApiKey(), a.getParameterMapJson(),
                    a.isAutoApply(), a.isBidirectionalEnabled(), a.getQcBarcodePrefix(),
                    a.isActive(), a.getLastSeenAt()
            );
        }
    }

    public record AnalyzerIngestRequest(
            @NotNull Long analyzerId,
            String sampleBarcode,
            String format,
            String rawPayload,
            Map<String, String> results
    ) {}

    public record MachineIngestRequest(
            String sampleBarcode,
            String format,
            String rawPayload,
            Map<String, String> results
    ) {}

    public record MachineHeartbeatResponse(
            String analyzerCode,
            String analyzerName,
            String protocol,
            boolean autoApply,
            boolean bidirectionalEnabled,
            Instant serverTime
    ) {}

    public record AnalyzerMessageResponse(
            Long id, Long analyzerId, String analyzerName, String sampleBarcode,
            String messageFormat, String rawPayload, String parsedResultsJson,
            String status, String statusNote,
            Long matchedSampleId, String matchedPatientName,
            int matchedCount, String unmatchedCodes, boolean qc,
            Instant receivedAt, Instant appliedAt, String appliedBy
    ) {
        public static AnalyzerMessageResponse from(LabAnalyzerMessage m) {
            return new AnalyzerMessageResponse(
                    m.getId(), m.getAnalyzer().getId(), m.getAnalyzer().getName(), m.getSampleBarcode(),
                    m.getMessageFormat(), m.getRawPayload(), m.getParsedResultsJson(),
                    m.getStatus(), m.getStatusNote(),
                    m.getMatchedSampleId(), m.getMatchedPatientName(),
                    m.getMatchedCount(), m.getUnmatchedCodes(), m.isQc(),
                    m.getReceivedAt(), m.getAppliedAt(), m.getAppliedBy()
            );
        }
    }

    public record WorklistTestItem(
            String testCode,
            String testName,
            java.util.List<String> parameterCodes,
            java.util.List<String> machineCodes
    ) {}

    public record WorklistResponse(
            boolean found,
            String sampleBarcode,
            String accessionNumber,
            String sampleStatus,
            String specimenType,
            String orderNumber,
            String patientMrn,
            String patientName,
            String patientGender,
            Integer patientAgeYears,
            java.util.List<WorklistTestItem> tests,
            String astmOrderSnippet,
            String hl7OrmSnippet
    ) {}

    // --- 2. B2B Partners, Sample Exchange & Client Portal ---
    public record B2bPartnerRequest(
            @NotBlank String partnerType,
            @NotBlank String code,
            @NotBlank String name,
            String contactPerson,
            String phone,
            String email,
            String city,
            String panNumber,
            BigDecimal discountPercent,
            BigDecimal creditLimit,
            /** Days to pay; null keeps the 30-day default. */
            Integer creditDays,
            String portalPin,
            Boolean enforceCreditLimit,
            Boolean allowBlankLetterhead,
            /**
             * What this client already owed when the lab moved onto this system. Only read when
             * the account is created, and only before it has any history.
             */
            BigDecimal openingBalance,
            /** The date that opening balance was true, so it lands in the right period. */
            java.time.LocalDate openingBalanceAsOf
    ) {}

    public record B2bPartnerSettingsRequest(
            BigDecimal discountPercent,
            BigDecimal creditLimit,
            Integer creditDays,
            Boolean enforceCreditLimit,
            Boolean allowBlankLetterhead,
            String portalPin,
            Boolean clearPortalPin,
            Boolean portalEnabled,
            String contactPerson,
            String phone,
            String email,
            String city,
            String panNumber
    ) {}

    public record B2bPartnerResponse(
            Long id, String partnerType, String code, String name, String contactPerson,
            String phone, String email, String city, String panNumber,
            BigDecimal discountPercent, BigDecimal creditLimit, int creditDays, BigDecimal currentBalance,
            boolean active, String portalToken, boolean portalEnabled,
            boolean pinProtected, boolean enforceCreditLimit, boolean allowBlankLetterhead
    ) {
        public static B2bPartnerResponse from(LabB2bPartner p) {
            return new B2bPartnerResponse(
                    p.getId(), p.getPartnerType(), p.getCode(), p.getName(), p.getContactPerson(),
                    p.getPhone(), p.getEmail(), p.getCity(), p.getPanNumber(),
                    p.getDiscountPercent(), p.getCreditLimit(), p.getCreditDays(), p.getCurrentBalance(),
                    p.isActive(), p.getPortalToken(), p.isPortalEnabled(),
                    p.getPortalPin() != null && !p.getPortalPin().isBlank(),
                    p.isEnforceCreditLimit(), p.isAllowBlankLetterhead()
            );
        }
    }

    public record PartnerRateRequest(
            @NotNull Long labTestId,
            @NotNull BigDecimal customPrice,
            DiscountType discountType,
            BigDecimal discountValue
    ) {
        public PartnerRateRequest(Long labTestId, BigDecimal customPrice) {
            this(labTestId, customPrice, null, null);
        }
    }

    public record PartnerRateResponse(
            Long id, Long labTestId, String testCode, String testName, String departmentName,
            BigDecimal retailPrice, BigDecimal defaultPartnerPrice, BigDecimal customPrice,
            DiscountType discountType, BigDecimal discountValue, BigDecimal discountAmount,
            BigDecimal netPrice, String discountSource,
            DiscountType catalogB2bDiscountType, BigDecimal catalogB2bDiscountValue
    ) {}

    public record B2bLedgerEntryResponse(
            Long id, String entryType, LocalDate entryDate, BigDecimal amount,
            BigDecimal runningBalance, String paymentMethod, String referenceNo,
            Long transferId, String description, String postedBy, Instant createdAt
    ) {
        public static B2bLedgerEntryResponse from(LabB2bLedgerEntry e) {
            return new B2bLedgerEntryResponse(
                    e.getId(), e.getEntryType(), e.getEntryDate(), e.getAmount(),
                    e.getRunningBalance(), e.getPaymentMethod(), e.getReferenceNo(),
                    e.getTransferId(), e.getDescription(), e.getPostedBy(), e.getCreatedAt()
            );
        }
    }

    public record B2bPaymentRequest(
            @NotNull BigDecimal amount,
            String entryType,
            LocalDate entryDate,
            String paymentMethod,
            String referenceNo,
            String description
    ) {}

    public record B2bStatementResponse(
            B2bPartnerResponse partner,
            PartnerPortalHostLab hostLab,
            LocalDate fromDate,
            LocalDate toDate,
            BigDecimal openingBalance,
            BigDecimal totalCharges,
            BigDecimal totalPayments,
            BigDecimal closingBalance,
            java.util.List<B2bLedgerEntryResponse> entries
    ) {}

    public record OutsourceOrderRequest(
            String direction,
            @NotBlank String sampleBarcode,
            @NotBlank String patientName,
            String patientAgeSex,
            String patientPhone,
            Long referringDoctorId,
            String referringDoctorName,
            @NotBlank String testName,
            String specimenType,
            String priority,
            @NotNull Long referenceLabId,
            BigDecimal sendOutCost,
            BigDecimal patientPrice,
            String courierName,
            String courierTracking,
            String notes
    ) {}

    public record OutsourceStatusRequest(
            @NotBlank String status,
            String courierName,
            String courierTracking,
            String externalReportRef,
            String reportUrl,
            String reportFileName,
            String reportFileDataUri,
            String reportSummary,
            Long linkedReportId,
            String notes
    ) {}

    public record OutsourceOrderResponse(
            Long id, String outsourceNumber, String direction, String sampleBarcode,
            String patientName, String patientAgeSex, String patientPhone,
            Long referringDoctorId, String referringDoctorName,
            String testName, java.util.List<Long> requestedTestIds, String specimenType, String priority,
            Long referenceLabId, String referenceLabName, String partnerType,
            BigDecimal sendOutCost, BigDecimal patientPrice, BigDecimal margin,
            String courierName, String courierTracking, String status,
            Instant createdAt, Instant dispatchedAt, Instant receivedAt, Instant reportedAt,
            String externalReportRef, String reportUrl, String reportFileName,
            String reportFileDataUri, String reportSummary, Long linkedReportId,
            Long linkedPatientId, Long linkedOrderId, String linkedOrderNumber, Long linkedSampleId,
            String submittedByName, boolean ledgerPosted,
            String notes
    ) {
        public static OutsourceOrderResponse from(LabOutsourceOrder o) {
            return new OutsourceOrderResponse(
                    o.getId(), o.getOutsourceNumber(), o.getDirection(), o.getSampleBarcode(),
                    o.getPatientName(), o.getPatientAgeSex(), o.getPatientPhone(),
                    o.getReferringDoctorId(), o.getReferringDoctorName(),
                    o.getTestName(), parseTestIds(o.getRequestedTestIdsJson()), o.getSpecimenType(), o.getPriority(),
                    o.getReferenceLab().getId(), o.getReferenceLab().getName(), o.getReferenceLab().getPartnerType(),
                    o.getSendOutCost(), o.getPatientPrice(),
                    o.getPatientPrice().subtract(o.getSendOutCost()),
                    o.getCourierName(), o.getCourierTracking(), o.getStatus(),
                    o.getCreatedAt(), o.getDispatchedAt(), o.getReceivedAt(), o.getReportedAt(),
                    o.getExternalReportRef(), o.getReportUrl(), o.getReportFileName(),
                    o.getReportFileDataUri(), o.getReportSummary(), o.getLinkedReportId(),
                    o.getLinkedPatientId(), o.getLinkedOrderId(), o.getLinkedOrderNumber(), o.getLinkedSampleId(),
                    o.getSubmittedByName(), o.isLedgerPosted(),
                    o.getNotes()
            );
        }

        private static java.util.List<Long> parseTestIds(String json) {
            if (json == null || json.isBlank()) return java.util.List.of();
            String stripped = json.replaceAll("[\\[\\]\\s]", "");
            if (stripped.isEmpty()) return java.util.List.of();
            java.util.List<Long> ids = new java.util.ArrayList<>();
            for (String part : stripped.split(",")) {
                try {
                    if (!part.isBlank()) ids.add(Long.parseLong(part.trim()));
                } catch (NumberFormatException ignored) {}
            }
            return ids;
        }
    }

    // --- Partner / Client Hospital Portal DTOs (/partner-portal/{token}) ---

    public record PartnerPortalAccessInfo(
            String partnerName,
            String partnerCode,
            String partnerType,
            String hostLabName,
            String hostLabLogoDataUri,
            boolean pinRequired
    ) {}

    public record PartnerPortalHostLab(
            String name, String addressLine, String city, String phone, String email, String logoDataUri
    ) {}

    public record PartnerCatalogItem(
            Long id, String code, String name, String departmentName, String specimenType,
            BigDecimal retailPrice, BigDecimal contractPrice, BigDecimal discountAmount,
            BigDecimal partnerPrice, boolean customRate, String discountSource, Integer turnaroundHours
    ) {}

    public record PartnerReportLink(
            Long id,
            String reportNumber,
            String reportType,
            String status,
            int reportVersion,
            java.util.List<String> testNames,
            String pendingTestsNote,
            boolean hasCritical,
            String verificationToken,
            Instant releasedAt
    ) {}

    public record PartnerOrderRecord(
            String key,
            String source,
            Long orderId,
            String orderNumber,
            Long outsourceId,
            String outsourceNumber,
            String sampleBarcode,
            String patientName,
            String patientMrn,
            String patientAgeSex,
            String patientPhone,
            java.util.List<String> testNames,
            String specimenType,
            String priority,
            int totalTests,
            int approvedTests,
            int reportedTests,
            BigDecimal contractTotal,
            BigDecimal netB2bFee,
            String status,
            String courierName,
            String courierTracking,
            String submittedByName,
            String notes,
            Instant orderedAt,
            java.util.List<PartnerReportLink> reports
    ) {}

    public record PartnerPortalSummary(
            PartnerPortalHostLab hostLab,
            B2bPartnerResponse partner,
            java.util.List<PartnerCatalogItem> catalog,
            java.util.List<OutsourceOrderResponse> inboundTransfers,
            java.util.List<OutsourceOrderResponse> outboundTransfers,
            java.util.List<B2bLedgerEntryResponse> ledgerEntries,
            java.util.List<PartnerOrderRecord> clientOrders
    ) {}

    public record PartnerSendSampleRequest(
            String sampleBarcode,
            @NotBlank String patientName,
            String patientAgeSex,
            String patientPhone,
            Long testId,
            java.util.List<Long> testIds,
            String testName,
            String specimenType,
            String priority,
            String courierName,
            String courierTracking,
            boolean markDispatched,
            String submittedByName,
            String notes
    ) {}

    public record PartnerUpdateTransferRequest(
            @NotBlank String status,
            String courierName,
            String courierTracking,
            String externalReportRef,
            String reportUrl,
            String reportFileName,
            String reportFileDataUri,
            String reportSummary,
            String submittedByName,
            String notes
    ) {}

    // --- 3. Home Sample Collection ---
    public record HomeCollectionRequest(
            @NotBlank String patientName,
            @NotBlank String patientPhone,
            @NotBlank String address,
            String landmark,
            @NotNull LocalDate scheduledDate,
            @NotBlank String timeSlot,
            @NotBlank String requestedTests,
            String phlebotomistName,
            BigDecimal visitFee,
            String notes
    ) {}

    public record HomeCollectionStatusRequest(
            @NotBlank String status,
            String phlebotomistName,
            String notes
    ) {}

    public record HomeCollectionResponse(
            Long id, String bookingNumber, String patientName, String patientPhone,
            String address, String landmark, LocalDate scheduledDate, String timeSlot,
            String requestedTests, String phlebotomistName, BigDecimal visitFee,
            String status, Instant collectedAt, String notes
    ) {
        public static HomeCollectionResponse from(LabHomeCollection h) {
            return new HomeCollectionResponse(
                    h.getId(), h.getBookingNumber(), h.getPatientName(), h.getPatientPhone(),
                    h.getAddress(), h.getLandmark(), h.getScheduledDate(), h.getTimeSlot(),
                    h.getRequestedTests(), h.getPhlebotomistName(), h.getVisitFee(),
                    h.getStatus(), h.getCollectedAt(), h.getNotes()
            );
        }
    }

    // --- 4. WhatsApp Delivery ---
    public record WhatsappDispatchRequest(
            @NotBlank String recipientPhone,
            @NotBlank String patientName,
            @NotBlank String reportRef,
            String portalUrl,
            @NotBlank String messageBody,
            String channel
    ) {}

    public record WhatsappDispatchResponse(
            Long id, String recipientPhone, String patientName, String reportRef,
            String portalUrl, String messageBody, String channel, String status,
            String sentBy, Instant sentAt
    ) {
        public static WhatsappDispatchResponse from(LabWhatsappDispatch w) {
            return new WhatsappDispatchResponse(
                    w.getId(), w.getRecipientPhone(), w.getPatientName(), w.getReportRef(),
                    w.getPortalUrl(), w.getMessageBody(), w.getChannel(), w.getStatus(),
                    w.getSentBy(), w.getSentAt()
            );
        }
    }

    // --- 5. Histopathology, IHC & Molecular Pathology ---
    public record HistopathRequest(
            String reportCategory,
            String accessionNumber,
            @NotBlank String patientName,
            String patientAgeSex,
            String referringPhysician,
            @NotBlank String specimenType,
            String blockId,
            String fixationInfo,
            String procedurePerformed,
            String panelName,
            String methodology,
            LocalDate receiptDate,
            LocalDate dispatchDate,
            String clinicalHistory,
            String grossExamination,
            String microscopy,
            String specialStains,
            String markersJson,
            String controlsNote,
            @NotBlank String impression,
            String clinicalComment,
            String pathologistName,
            String pathologistQualification,
            String pathologistCouncilNo,
            String imagesJson,
            boolean finalizeNow,
            String amendReason
    ) {}

    public record HistopathResponse(
            Long id, String caseNumber, String reportCategory, String accessionNumber, String patientName,
            String patientAgeSex, String referringPhysician, String specimenType,
            String blockId, String fixationInfo, String procedurePerformed,
            String panelName, String methodology, LocalDate receiptDate, LocalDate dispatchDate,
            String clinicalHistory, String grossExamination, String microscopy,
            String specialStains, String markersJson, String controlsNote,
            String impression, String clinicalComment,
            String pathologistName, String pathologistQualification, String pathologistCouncilNo,
            String status, String imagesJson, Instant finalizedAt, String verificationToken
    ) {
        public static HistopathResponse from(LabHistopathReport r) {
            return new HistopathResponse(
                    r.getId(), r.getCaseNumber(), r.getReportCategory(), r.getAccessionNumber(), r.getPatientName(),
                    r.getPatientAgeSex(), r.getReferringPhysician(), r.getSpecimenType(),
                    r.getBlockId(), r.getFixationInfo(), r.getProcedurePerformed(),
                    r.getPanelName(), r.getMethodology(), r.getReceiptDate(), r.getDispatchDate(),
                    r.getClinicalHistory(), r.getGrossExamination(), r.getMicroscopy(),
                    r.getSpecialStains(), r.getMarkersJson(), r.getControlsNote(),
                    r.getImpression(), r.getClinicalComment(),
                    r.getPathologistName(), r.getPathologistQualification(), r.getPathologistCouncilNo(),
                    r.getStatus(), r.getImagesJson(), r.getFinalizedAt(), r.getVerificationToken()
            );
        }
    }
}
