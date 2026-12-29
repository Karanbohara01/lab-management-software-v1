package np.com.lims.patient.dto;

import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.InvoiceStatus;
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
            List<PortalPhysioExerciseLine> physioExercises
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

    /**
     * Staff-facing: the shareable link plus when it stops working (V119). {@code url} is the only
     * field older clients read, so adding {@code expiresAt} is a compatible widening.
     */
    public record PortalLinkResponse(String url, Instant expiresAt) {
    }
}
