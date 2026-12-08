package np.com.lims.pathologyops.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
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
            BigDecimal creditLimit
    ) {}

    public record B2bPartnerResponse(
            Long id, String partnerType, String code, String name, String contactPerson,
            String phone, String email, String city, String panNumber,
            BigDecimal discountPercent, BigDecimal creditLimit, BigDecimal currentBalance,
            boolean active, String portalToken, boolean portalEnabled
    ) {
        public static B2bPartnerResponse from(LabB2bPartner p) {
            return new B2bPartnerResponse(
                    p.getId(), p.getPartnerType(), p.getCode(), p.getName(), p.getContactPerson(),
                    p.getPhone(), p.getEmail(), p.getCity(), p.getPanNumber(),
                    p.getDiscountPercent(), p.getCreditLimit(), p.getCurrentBalance(),
                    p.isActive(), p.getPortalToken(), p.isPortalEnabled()
            );
        }
    }

    public record OutsourceOrderRequest(
            String direction,
            @NotBlank String sampleBarcode,
            @NotBlank String patientName,
            String patientAgeSex,
            String patientPhone,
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
            String testName, String specimenType, String priority,
            Long referenceLabId, String referenceLabName, String partnerType,
            BigDecimal sendOutCost, BigDecimal patientPrice, BigDecimal margin,
            String courierName, String courierTracking, String status,
            Instant createdAt, Instant dispatchedAt, Instant receivedAt, Instant reportedAt,
            String externalReportRef, String reportUrl, String reportFileName,
            String reportFileDataUri, String reportSummary, Long linkedReportId,
            String notes
    ) {
        public static OutsourceOrderResponse from(LabOutsourceOrder o) {
            return new OutsourceOrderResponse(
                    o.getId(), o.getOutsourceNumber(), o.getDirection(), o.getSampleBarcode(),
                    o.getPatientName(), o.getPatientAgeSex(), o.getPatientPhone(),
                    o.getTestName(), o.getSpecimenType(), o.getPriority(),
                    o.getReferenceLab().getId(), o.getReferenceLab().getName(), o.getReferenceLab().getPartnerType(),
                    o.getSendOutCost(), o.getPatientPrice(),
                    o.getPatientPrice().subtract(o.getSendOutCost()),
                    o.getCourierName(), o.getCourierTracking(), o.getStatus(),
                    o.getCreatedAt(), o.getDispatchedAt(), o.getReceivedAt(), o.getReportedAt(),
                    o.getExternalReportRef(), o.getReportUrl(), o.getReportFileName(),
                    o.getReportFileDataUri(), o.getReportSummary(), o.getLinkedReportId(),
                    o.getNotes()
            );
        }
    }

    // --- Partner / Client Hospital Portal DTOs (/partner-portal/{token}) ---

    public record PartnerPortalHostLab(
            String name, String addressLine, String city, String phone, String email, String logoDataUri
    ) {}

    public record PartnerCatalogItem(
            Long id, String code, String name, String departmentName, String specimenType,
            BigDecimal retailPrice, BigDecimal partnerPrice, Integer turnaroundHours
    ) {}

    public record PartnerPortalSummary(
            PartnerPortalHostLab hostLab,
            B2bPartnerResponse partner,
            java.util.List<PartnerCatalogItem> catalog,
            java.util.List<OutsourceOrderResponse> inboundTransfers,
            java.util.List<OutsourceOrderResponse> outboundTransfers
    ) {}

    public record PartnerSendSampleRequest(
            String sampleBarcode,
            @NotBlank String patientName,
            String patientAgeSex,
            String patientPhone,
            Long testId,
            @NotBlank String testName,
            String specimenType,
            String priority,
            String courierName,
            String courierTracking,
            boolean markDispatched,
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

    // --- 5. Histopathology / Cytology ---
    public record HistopathRequest(
            String accessionNumber,
            @NotBlank String patientName,
            String patientAgeSex,
            String referringPhysician,
            @NotBlank String specimenType,
            String procedurePerformed,
            LocalDate receiptDate,
            LocalDate dispatchDate,
            String clinicalHistory,
            String grossExamination,
            String microscopy,
            String specialStains,
            @NotBlank String impression,
            String clinicalComment,
            String pathologistName,
            String pathologistQualification,
            String pathologistCouncilNo,
            String imagesJson,
            boolean finalizeNow
    ) {}

    public record HistopathResponse(
            Long id, String caseNumber, String accessionNumber, String patientName,
            String patientAgeSex, String referringPhysician, String specimenType,
            String procedurePerformed, LocalDate receiptDate, LocalDate dispatchDate,
            String clinicalHistory, String grossExamination, String microscopy,
            String specialStains, String impression, String clinicalComment,
            String pathologistName, String pathologistQualification, String pathologistCouncilNo,
            String status, String imagesJson, Instant finalizedAt
    ) {
        public static HistopathResponse from(LabHistopathReport r) {
            return new HistopathResponse(
                    r.getId(), r.getCaseNumber(), r.getAccessionNumber(), r.getPatientName(),
                    r.getPatientAgeSex(), r.getReferringPhysician(), r.getSpecimenType(),
                    r.getProcedurePerformed(), r.getReceiptDate(), r.getDispatchDate(),
                    r.getClinicalHistory(), r.getGrossExamination(), r.getMicroscopy(),
                    r.getSpecialStains(), r.getImpression(), r.getClinicalComment(),
                    r.getPathologistName(), r.getPathologistQualification(), r.getPathologistCouncilNo(),
                    r.getStatus(), r.getImagesJson(), r.getFinalizedAt()
            );
        }
    }
}
