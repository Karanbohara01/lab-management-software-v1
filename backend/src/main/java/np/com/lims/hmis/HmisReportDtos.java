package np.com.lims.hmis;

import java.time.LocalDate;
import java.util.List;

/**
 * Official Nepal Government HMIS 9.4 (Monthly Hospital Services Report) DTOs.
 * Automatically aggregated from live OPD, IPD, Radiology, Lab, Procedures, Dental, Dermatology,
 * and Physiotherapy records for any date range / BS fiscal month.
 */
public final class HmisReportDtos {

    private HmisReportDtos() {
    }

    public record AgeGenderRow(
            String ageGroup,
            int newFemale,
            int newMale,
            int totalFemale,
            int totalMale,
            int emergencyFemale,
            int emergencyMale
    ) {
    }

    public record DiagnosticServiceRow(
            String code,
            String name,
            String unit,
            int count
    ) {
    }

    public record ImpoverishedCitizenRow(
            String condition,
            int female,
            int male
    ) {
    }

    public record OrcFchvRow(
            String category,
            int planned,
            int conducted,
            int clientsServed
    ) {
    }

    public record ReferralRow(
            String gender,
            int referralIn,
            int referredOutOpd,
            int referredOutIpd,
            int referredOutEmergency
    ) {
    }

    public record IpdOutcomeSummary(
            int currentlyAdmitted,
            int dischargedRecovered,
            int transferredReferred,
            int lama,
            int absconded,
            int deathUnder48h,
            int deathOver48h,
            double bedOccupancyRatePct,
            double averageLengthOfStayDays,
            double mortalityRatePct
    ) {
    }

    public record LabDepartmentRow(
            String departmentName,
            int totalTests,
            int femalePatients,
            int malePatients,
            int totalPatients
    ) {
    }

    public record MorbidityRow(
            String diagnosis,
            int female,
            int male,
            int total
    ) {
    }

    public record SpecialtyBreakdownRow(
            String specialty,
            int consultations,
            int proceduresOrSessions,
            int totalEncounters
    ) {
    }

    public record MonthlyReportResponse(
            String facilityName,
            String facilityAddress,
            String facilityType,
            String panNumber,
            String fiscalYear,
            LocalDate fromDate,
            LocalDate toDate,
            int sanctionedBeds,
            int operationalIpdBeds,
            int emergencyBeds,
            int totalPatientsAdmitted,
            int totalInpatientDays,
            List<AgeGenderRow> ageGenderRows,
            List<DiagnosticServiceRow> diagnosticServices,
            List<ImpoverishedCitizenRow> impoverishedCitizenRows,
            List<OrcFchvRow> orcFchvRows,
            List<ReferralRow> referralRows,
            IpdOutcomeSummary ipdOutcomes,
            List<LabDepartmentRow> labDepartments,
            List<MorbidityRow> topMorbidity,
            List<SpecialtyBreakdownRow> specialtyBreakdown
    ) {
    }
}
