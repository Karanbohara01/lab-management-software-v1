package np.com.lims.patient.dto;

import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.physiotherapy.entity.PhysioTreatmentPlan;
import np.com.lims.physiotherapy.entity.PhysioVisit;
import np.com.lims.report.entity.Report;
import np.com.lims.report.entity.ReportStatus;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

public final class PatientPortalDtos {

    private PatientPortalDtos() {
    }

    public record PortalSummary(
            String patientName,
            String patientMrn,
            String clinicName,
            String clinicPhone,
            List<PortalReportLine> reports,
            List<PortalInvoiceLine> invoices,
            List<PortalPhysioPlanLine> physioPlans,
            List<PortalPhysioExerciseLine> physioExercises,
            List<PortalDentalVisitLine> dentalVisits,
            List<PortalDentalTreatmentLine> dentalTreatments,
            List<PortalDermVisitLine> dermVisits,
            List<PortalDermProcedureLine> dermProcedures
    ) {
    }

    public record PortalReportLine(Long id, String reportNumber, String reportType, ReportStatus status, Instant releasedAt) {
        public static PortalReportLine from(Report r) {
            return new PortalReportLine(r.getId(), r.getReportNumber(), r.getReportType().name(), r.getStatus(), r.getReleasedAt());
        }
    }

    public record PortalInvoiceLine(Long id, String invoiceNumber, InvoiceStatus status, BigDecimal totalAmount,
                                    BigDecimal balance, Instant issuedAt) {
        public static PortalInvoiceLine from(Invoice i) {
            return new PortalInvoiceLine(i.getId(), i.getInvoiceNumber(), i.getStatus(), i.getTotalAmount(),
                    i.balance(), i.getIssuedAt());
        }
    }

    public record PortalPhysioPlanLine(
            Long id,
            String planNumber,
            String diagnosis,
            String bodyRegion,
            String recommendedModalities,
            int plannedSessions,
            int completedSessions,
            String frequency,
            String billingMode,
            String packagePaymentStatus,
            Integer baselineVasPain,
            Integer latestVasPain,
            String therapistName,
            LocalDate startDate,
            String status
    ) {
        public static PortalPhysioPlanLine from(PhysioTreatmentPlan p) {
            return new PortalPhysioPlanLine(
                    p.getId(), p.getPlanNumber(), p.getDiagnosis(), p.getBodyRegion(),
                    p.getRecommendedModalities(), p.getPlannedSessions(), p.getCompletedSessions(),
                    p.getFrequency(), p.getBillingMode(), p.getPackagePaymentStatus(),
                    p.getBaselineVasPain(), p.getLatestVasPain(), p.getTherapistName(),
                    p.getStartDate(), p.getStatus());
        }
    }

    public record PortalPhysioExerciseLine(
            Long id,
            String visitNumber,
            LocalDate visitDate,
            String bodyRegion,
            String diagnosis,
            String doctorName,
            Integer vasPainScore,
            String outcomeScale,
            BigDecimal outcomeScore,
            String homeExercisePlan
    ) {
        public static PortalPhysioExerciseLine from(PhysioVisit v) {
            return new PortalPhysioExerciseLine(
                    v.getId(), v.getVisitNumber(), v.getVisitDate(), v.getBodyRegion(),
                    v.getDiagnosis(), v.getDoctorName(), v.getVasPainScore(),
                    v.getOutcomeScale(), v.getOutcomeScore(), v.getHomeExercisePlan());
        }
    }

    public record PortalDentalVisitLine(
            Long id,
            String visitNumber,
            LocalDate visitDate,
            String doctorName,
            String diagnosis,
            String treatmentPlan,
            String homeCareAdvice,
            LocalDate followUpDate,
            String status
    ) {
        public static PortalDentalVisitLine from(DentalVisit v) {
            return new PortalDentalVisitLine(
                    v.getId(), v.getVisitNumber(), v.getVisitDate(), v.getDoctorName(),
                    v.getDiagnosis(), v.getTreatmentPlan(), v.getHomeCareAdvice(),
                    v.getFollowUpDate(), v.getStatus());
        }
    }

    public record PortalDentalTreatmentLine(
            Long id,
            String sessionNumber,
            LocalDate scheduledDate,
            String procedureName,
            String category,
            String toothNumbers,
            String toothSurfaces,
            String performedBy,
            String postOpInstructions,
            int sessionIndex,
            int totalSessions,
            String status
    ) {
        public static PortalDentalTreatmentLine from(DentalTreatmentSession s) {
            return new PortalDentalTreatmentLine(
                    s.getId(), s.getSessionNumber(), s.getScheduledDate(), s.getProcedureName(),
                    s.getCategory(), s.getToothNumbers(), s.getToothSurfaces(), s.getPerformedBy(),
                    s.getPostOpInstructions(),
                    s.getSessionIndex() != null ? s.getSessionIndex() : 1,
                    s.getTotalSessions() != null ? s.getTotalSessions() : 1,
                    s.getStatus());
        }
    }

    public record PortalDermVisitLine(
            Long id,
            String visitNumber,
            LocalDate visitDate,
            String doctorName,
            String fitzpatrickType,
            String skinType,
            String diagnosis,
            String treatmentPlan,
            String homeCareRegimen,
            String sunscreenAdvice,
            LocalDate followUpDate,
            String status
    ) {
        public static PortalDermVisitLine from(DermVisit v) {
            return new PortalDermVisitLine(
                    v.getId(), v.getVisitNumber(), v.getVisitDate(), v.getDoctorName(),
                    v.getFitzpatrickType(), v.getSkinType(), v.getDiagnosis(),
                    v.getTreatmentPlan(), v.getHomeCareRegimen(), v.getSunscreenAdvice(),
                    v.getFollowUpDate(), v.getStatus());
        }
    }

    public record PortalDermProcedureLine(
            Long id,
            String sessionNumber,
            LocalDate scheduledDate,
            String procedureName,
            String category,
            String bodyArea,
            String performedBy,
            String postCareNotes,
            int sessionIndex,
            int totalSessions,
            String status
    ) {
        public static PortalDermProcedureLine from(DermProcedureSession s) {
            return new PortalDermProcedureLine(
                    s.getId(), s.getSessionNumber(), s.getScheduledDate(), s.getProcedureName(),
                    s.getCategory(), s.getBodyArea(), s.getPerformedBy(), s.getPostCareNotes(),
                    s.getSessionIndex() != null ? s.getSessionIndex() : 1,
                    s.getTotalSessions() != null ? s.getTotalSessions() : 1,
                    s.getStatus());
        }
    }

    /**
     * Staff-facing: the shareable link plus when it stops working (V119). {@code url} is the only
     * field older clients read, so adding {@code expiresAt} is a compatible widening.
     */
    public record PortalLinkResponse(String url, Instant expiresAt) {
    }
}
