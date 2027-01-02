package np.com.lims.ivf.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

public final class IvfDtos {
    private IvfDtos() {}

    public record IvfStatsResponse(
            long totalCouples,
            long activeCycles,
            long completedCycles,
            long clinicalPregnancies,
            double clinicalPregnancyRatePct,
            long storedCryoStraws,
            long expiringCryoIn30Days
    ) {}

    public record CoupleCreateRequest(
            Long femalePatientId,
            @NotBlank String femaleName,
            String femaleMrn,
            Integer femaleAge,
            String femalePhone,
            BigDecimal femaleAmh,
            Integer femaleAfc,
            Long malePatientId,
            String maleName,
            String maleMrn,
            Integer maleAge,
            String malePhone,
            String infertilityType,
            BigDecimal durationYears,
            String primaryFactor,
            String assignedSpecialist,
            String referringDoctor,
            String notes
    ) {}

    public record CoupleConsentRequest(
            String femaleConsentSig,
            String maleConsentSig,
            String witnessName
    ) {}

    public record CoupleResponse(
            Long id,
            String coupleCode,
            Long femalePatientId,
            String femaleName,
            String femaleMrn,
            Integer femaleAge,
            String femalePhone,
            BigDecimal femaleAmh,
            Integer femaleAfc,
            Long malePatientId,
            String maleName,
            String maleMrn,
            Integer maleAge,
            String malePhone,
            String infertilityType,
            BigDecimal durationYears,
            String primaryFactor,
            String assignedSpecialist,
            String referringDoctor,
            String femaleConsentSig,
            String maleConsentSig,
            String witnessName,
            Instant consentSignedAt,
            String notes,
            String status,
            Instant createdAt
    ) {}

    public record CycleCreateRequest(
            @NotNull Long coupleId,
            String cycleType,
            String protocolType,
            LocalDate lmpDate,
            LocalDate startDate,
            BigDecimal packageAmount,
            BigDecimal paidAmount,
            String notes
    ) {}

    public record CycleUpdateRequest(
            String status,
            String outcome,
            LocalDate triggerDate,
            String triggerDrug,
            LocalDate opuDate,
            LocalDate etDate,
            LocalDate betaHcgDate,
            BigDecimal betaHcgValue,
            Integer oocytesRetrieved,
            Integer miiCount,
            Integer miCount,
            Integer gvCount,
            Integer fertilized2pn,
            Integer embryosTransferred,
            Integer embryosFrozen,
            BigDecimal paidAmount,
            String notes
    ) {}

    public record CycleResponse(
            Long id,
            Long coupleId,
            String coupleCode,
            String coupleLabel,
            String cycleNumber,
            String cycleType,
            String protocolType,
            LocalDate lmpDate,
            LocalDate startDate,
            LocalDate triggerDate,
            String triggerDrug,
            LocalDate opuDate,
            LocalDate etDate,
            LocalDate betaHcgDate,
            BigDecimal betaHcgValue,
            Integer oocytesRetrieved,
            Integer miiCount,
            Integer miCount,
            Integer gvCount,
            Integer fertilized2pn,
            Integer embryosTransferred,
            Integer embryosFrozen,
            String status,
            String outcome,
            BigDecimal packageAmount,
            BigDecimal paidAmount,
            String notes
    ) {}

    public record StimulationDayRequest(
            @NotNull Long cycleId,
            @NotNull Integer stimDay,
            LocalDate monitorDate,
            String rightOvaryFollicles,
            String leftOvaryFollicles,
            BigDecimal leadFollicleMm,
            BigDecimal endometriumMm,
            String endometriumPattern,
            BigDecimal estradiolE2,
            BigDecimal lhLevel,
            BigDecimal progesteroneP4,
            String medicationDose,
            String notes
    ) {}

    public record StimulationDayResponse(
            Long id,
            Long cycleId,
            Integer stimDay,
            LocalDate monitorDate,
            String rightOvaryFollicles,
            String leftOvaryFollicles,
            BigDecimal leadFollicleMm,
            BigDecimal endometriumMm,
            String endometriumPattern,
            BigDecimal estradiolE2,
            BigDecimal lhLevel,
            BigDecimal progesteroneP4,
            String medicationDose,
            String notes
    ) {}

    public record EmbryoRequest(
            @NotNull Long cycleId,
            @NotNull Long coupleId,
            String embryoCode,
            String fertilizationMethod,
            String day0Maturity,
            String day1Pn,
            String day3Cells,
            String day5Grade,
            String day6Grade,
            String disposition,
            String embryologistName,
            String notes
    ) {}

    public record EmbryoResponse(
            Long id,
            Long cycleId,
            Long coupleId,
            String embryoCode,
            String fertilizationMethod,
            String day0Maturity,
            String day1Pn,
            String day3Cells,
            String day5Grade,
            String day6Grade,
            String disposition,
            Long cryoStrawId,
            String embryologistName,
            String notes
    ) {}

    public record AndrologyRequest(
            @NotNull Long coupleId,
            Long cycleId,
            LocalDate sampleDate,
            Integer abstinenceDays,
            String collectionMethod,
            BigDecimal volumeMl,
            BigDecimal concentrationMillionMl,
            BigDecimal totalMotilityPct,
            BigDecimal progressiveMotilityPct,
            BigDecimal normalMorphologyPct,
            String prepMethod,
            BigDecimal postWashConcentration,
            BigDecimal postWashMotilityPct,
            BigDecimal postWashVolumeMl,
            String andrologistName,
            String impression
    ) {}

    public record AndrologyResponse(
            Long id,
            Long coupleId,
            String coupleLabel,
            Long cycleId,
            LocalDate sampleDate,
            Integer abstinenceDays,
            String collectionMethod,
            BigDecimal volumeMl,
            BigDecimal concentrationMillionMl,
            BigDecimal totalMotilityPct,
            BigDecimal progressiveMotilityPct,
            BigDecimal normalMorphologyPct,
            String prepMethod,
            BigDecimal postWashConcentration,
            BigDecimal postWashMotilityPct,
            BigDecimal postWashVolumeMl,
            String andrologistName,
            String impression
    ) {}

    public record CryoStrawRequest(
            @NotNull Long coupleId,
            Long cycleId,
            String strawCode,
            String specimenType,
            String tankCode,
            String canisterNo,
            String caneCode,
            String gobletColor,
            String gradeSummary,
            LocalDate freezeDate,
            LocalDate expiryDate,
            BigDecimal annualFeeNpr,
            String notes
    ) {}

    public record CryoStrawResponse(
            Long id,
            Long coupleId,
            String coupleCode,
            String coupleLabel,
            Long cycleId,
            String strawCode,
            String specimenType,
            String tankCode,
            String canisterNo,
            String caneCode,
            String gobletColor,
            String gradeSummary,
            LocalDate freezeDate,
            LocalDate expiryDate,
            String status,
            BigDecimal annualFeeNpr,
            String notes
    ) {}
}
