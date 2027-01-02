package np.com.lims.ivf.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.ivf.dto.IvfDtos.*;
import np.com.lims.ivf.entity.*;
import np.com.lims.ivf.repository.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

@Service
@Transactional
public class IvfService {

    private static final String MODULE = "IVF";

    private final IvfCoupleRepository coupleRepo;
    private final IvfCycleRepository cycleRepo;
    private final IvfStimulationDayRepository stimRepo;
    private final IvfEmbryoRepository embryoRepo;
    private final IvfAndrologyRepository andrologyRepo;
    private final IvfCryoStrawRepository cryoRepo;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    @Autowired(required = false)
    private AccountingBridgeService accountingBridgeService;

    public IvfService(
            IvfCoupleRepository coupleRepo,
            IvfCycleRepository cycleRepo,
            IvfStimulationDayRepository stimRepo,
            IvfEmbryoRepository embryoRepo,
            IvfAndrologyRepository andrologyRepo,
            IvfCryoStrawRepository cryoRepo,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.coupleRepo = coupleRepo;
        this.cycleRepo = cycleRepo;
        this.stimRepo = stimRepo;
        this.embryoRepo = embryoRepo;
        this.andrologyRepo = andrologyRepo;
        this.cryoRepo = cryoRepo;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    // --- Telemetry & Outcomes ---
    @Transactional(readOnly = true)
    public IvfStatsResponse getStats() {
        List<IvfCouple> couples = coupleRepo.findAllByOrderByIdDesc();
        List<IvfCycle> cycles = cycleRepo.findAllByOrderByIdDesc();
        List<IvfCryoStraw> straws = cryoRepo.findAllByOrderByIdDesc();

        long activeCycles = cycles.stream()
                .filter(c -> !"COMPLETED".equalsIgnoreCase(c.getStatus()) && !"CANCELLED".equalsIgnoreCase(c.getStatus()))
                .count();
        long completedCycles = cycles.stream()
                .filter(c -> "COMPLETED".equalsIgnoreCase(c.getStatus())
                        || "CLINICAL_PREGNANCY".equalsIgnoreCase(c.getOutcome())
                        || "LIVE_BIRTH".equalsIgnoreCase(c.getOutcome())
                        || "NEGATIVE".equalsIgnoreCase(c.getOutcome())
                        || "BIOCHEMICAL".equalsIgnoreCase(c.getOutcome()))
                .count();
        long clinicalPregnancies = cycles.stream()
                .filter(c -> "CLINICAL_PREGNANCY".equalsIgnoreCase(c.getOutcome()) || "LIVE_BIRTH".equalsIgnoreCase(c.getOutcome()))
                .count();
        double rate = completedCycles > 0 ? Math.round((clinicalPregnancies * 1000.0) / completedCycles) / 10.0 : 0.0;

        LocalDate today = appClock.today();
        LocalDate in30Days = today.plusDays(30);
        long storedStraws = straws.stream().filter(s -> "STORED".equalsIgnoreCase(s.getStatus())).count();
        long expiringSoon = straws.stream()
                .filter(s -> "STORED".equalsIgnoreCase(s.getStatus()) && s.getExpiryDate() != null && !s.getExpiryDate().isAfter(in30Days))
                .count();

        return new IvfStatsResponse(
                couples.size(),
                activeCycles,
                completedCycles,
                clinicalPregnancies,
                rate,
                storedStraws,
                expiringSoon
        );
    }

    // --- Couples ---
    @Transactional(readOnly = true)
    public List<CoupleResponse> listCouples(String search) {
        String q = search != null ? search.trim().toLowerCase() : "";
        return coupleRepo.findAllByOrderByIdDesc().stream()
                .filter(c -> q.isEmpty()
                        || containsIgnoreCase(c.getCoupleCode(), q)
                        || containsIgnoreCase(c.getFemaleName(), q)
                        || containsIgnoreCase(c.getMaleName(), q)
                        || containsIgnoreCase(c.getFemalePhone(), q))
                .map(this::toCoupleResponse)
                .collect(Collectors.toList());
    }

    public CoupleResponse createCouple(CoupleCreateRequest req) {
        String year = String.valueOf(appClock.today().getYear());
        IvfCouple c = new IvfCouple();
        c.setCoupleCode(sequenceService.nextOrCreateFormatted("IVF_COUPLE:" + year, "IVF-" + year + "-%04d"));
        c.setFemalePatientId(req.femalePatientId());
        c.setFemaleName(req.femaleName().trim());
        c.setFemaleMrn(req.femaleMrn());
        c.setFemaleAge(req.femaleAge());
        c.setFemalePhone(req.femalePhone());
        c.setFemaleAmh(req.femaleAmh());
        c.setFemaleAfc(req.femaleAfc());
        c.setMalePatientId(req.malePatientId());
        c.setMaleName(req.maleName());
        c.setMaleMrn(req.maleMrn());
        c.setMaleAge(req.maleAge());
        c.setMalePhone(req.malePhone());
        c.setInfertilityType(req.infertilityType() != null && !req.infertilityType().isBlank() ? req.infertilityType() : "PRIMARY");
        c.setDurationYears(req.durationYears());
        c.setPrimaryFactor(req.primaryFactor() != null && !req.primaryFactor().isBlank() ? req.primaryFactor() : "UNEXPLAINED");
        c.setAssignedSpecialist(req.assignedSpecialist());
        c.setReferringDoctor(req.referringDoctor());
        c.setNotes(req.notes());
        c.setStatus("ACTIVE");
        CoupleResponse saved = toCoupleResponse(coupleRepo.save(c));
        auditService.record(MODULE, "COUPLE_CREATE", "IvfCouple", saved.id(),
                "Registered IVF couple " + saved.coupleCode() + " (" + saved.femaleName() + ")", null, saved);
        return saved;
    }

    public CoupleResponse saveCoupleConsent(Long coupleId, CoupleConsentRequest req) {
        IvfCouple c = loadCouple(coupleId);
        if (req.femaleConsentSig() != null) c.setFemaleConsentSig(req.femaleConsentSig());
        if (req.maleConsentSig() != null) c.setMaleConsentSig(req.maleConsentSig());
        if (req.witnessName() != null) c.setWitnessName(req.witnessName().trim());
        c.setConsentSignedAt(java.time.Instant.now());
        CoupleResponse saved = toCoupleResponse(coupleRepo.save(c));
        auditService.record(MODULE, "CONSENT_SIGN", "IvfCouple", saved.id(),
                "Captured dual-partner IVF consent for " + saved.coupleCode(), null, Map.of("witnessName", String.valueOf(saved.witnessName())));
        return saved;
    }

    // --- Cycles ---
    @Transactional(readOnly = true)
    public List<CycleResponse> listCycles(Long coupleId) {
        Map<Long, IvfCouple> coupleMap = coupleRepo.findAllByOrderByIdDesc().stream()
                .collect(Collectors.toMap(IvfCouple::getId, Function.identity(), (a, b) -> a));
        List<IvfCycle> list = coupleId != null
                ? cycleRepo.findByCoupleIdOrderByIdDesc(coupleId)
                : cycleRepo.findAllByOrderByIdDesc();
        return list.stream().map(cy -> toCycleResponse(cy, coupleMap.get(cy.getCoupleId()))).collect(Collectors.toList());
    }

    public CycleResponse createCycle(CycleCreateRequest req) {
        IvfCouple couple = loadCouple(req.coupleId());
        String year = String.valueOf(appClock.today().getYear());
        IvfCycle cy = new IvfCycle();
        cy.setCoupleId(couple.getId());
        cy.setCycleNumber(sequenceService.nextOrCreateFormatted("IVF_CYCLE:" + year, "CYC-" + year + "-%04d"));
        cy.setCycleType(req.cycleType() != null && !req.cycleType().isBlank() ? req.cycleType() : "IVF_ICSI");
        cy.setProtocolType(req.protocolType() != null && !req.protocolType().isBlank() ? req.protocolType() : "ANTAGONIST");
        cy.setLmpDate(req.lmpDate());
        cy.setStartDate(req.startDate() != null ? req.startDate() : appClock.today());
        cy.setPackageAmount(req.packageAmount() != null ? req.packageAmount() : BigDecimal.ZERO);
        cy.setPaidAmount(req.paidAmount() != null ? req.paidAmount() : BigDecimal.ZERO);
        cy.setNotes(req.notes());
        cy.setStatus("STIMULATION");
        cy.setOutcome("ONGOING");
        CycleResponse saved = toCycleResponse(cycleRepo.save(cy), couple);
        if (accountingBridgeService != null && cy.getPaidAmount() != null && cy.getPaidAmount().signum() > 0) {
            accountingBridgeService.onIvfPaymentReceived(
                    "IVF_CYCLE_ADVANCE", saved.id(), saved.cycleNumber(), formatCoupleLabel(couple),
                    "IVF Cycle Advance (" + saved.cycleType() + ")", cy.getPaidAmount(), "CASH");
        }
        auditService.record(MODULE, "CYCLE_CREATE", "IvfCycle", saved.id(),
                "Started " + saved.cycleType() + " cycle " + saved.cycleNumber() + " for " + couple.getCoupleCode(), null, saved);
        return saved;
    }

    public CycleResponse recordCyclePayment(Long cycleId, BigDecimal amount, String paymentMethod) {
        if (amount == null || amount.signum() <= 0) {
            throw ApiException.badRequest("Payment amount must be positive.");
        }
        IvfCycle cy = loadCycle(cycleId);
        BigDecimal currentPaid = cy.getPaidAmount() != null ? cy.getPaidAmount() : BigDecimal.ZERO;
        cy.setPaidAmount(currentPaid.add(amount));
        IvfCycle saved = cycleRepo.save(cy);
        IvfCouple couple = coupleRepo.findById(saved.getCoupleId()).orElse(null);
        if (accountingBridgeService != null) {
            accountingBridgeService.onIvfPaymentReceived(
                    "IVF_CYCLE_PAYMENT", saved.getId(), saved.getCycleNumber(), formatCoupleLabel(couple),
                    "IVF Cycle Installment (" + saved.getCycleType() + ")", amount, paymentMethod);
        }
        auditService.record(MODULE, "CYCLE_PAYMENT", "IvfCycle", saved.getId(),
                "Collected " + amount + " via " + (paymentMethod != null ? paymentMethod : "CASH") + " on " + saved.getCycleNumber(),
                null, Map.of("amount", amount.toString(), "totalPaid", saved.getPaidAmount().toString()));
        return toCycleResponse(saved, couple);
    }

    public CycleResponse updateCycle(Long id, CycleUpdateRequest req) {
        IvfCycle cy = loadCycle(id);
        if (req.status() != null && !req.status().isBlank()) cy.setStatus(req.status());
        if (req.outcome() != null && !req.outcome().isBlank()) cy.setOutcome(req.outcome());
        if (req.triggerDate() != null) cy.setTriggerDate(req.triggerDate());
        if (req.triggerDrug() != null) cy.setTriggerDrug(req.triggerDrug());
        if (req.opuDate() != null) cy.setOpuDate(req.opuDate());
        if (req.etDate() != null) cy.setEtDate(req.etDate());
        if (req.betaHcgDate() != null) cy.setBetaHcgDate(req.betaHcgDate());
        if (req.betaHcgValue() != null) cy.setBetaHcgValue(req.betaHcgValue());
        if (req.oocytesRetrieved() != null) cy.setOocytesRetrieved(req.oocytesRetrieved());
        if (req.miiCount() != null) cy.setMiiCount(req.miiCount());
        if (req.miCount() != null) cy.setMiCount(req.miCount());
        if (req.gvCount() != null) cy.setGvCount(req.gvCount());
        if (req.fertilized2pn() != null) cy.setFertilized2pn(req.fertilized2pn());
        if (req.embryosTransferred() != null) cy.setEmbryosTransferred(req.embryosTransferred());
        if (req.embryosFrozen() != null) cy.setEmbryosFrozen(req.embryosFrozen());
        BigDecimal prevPaid = cy.getPaidAmount() != null ? cy.getPaidAmount() : BigDecimal.ZERO;
        if (req.paidAmount() != null) cy.setPaidAmount(req.paidAmount());
        if (req.notes() != null) cy.setNotes(req.notes());

        IvfCouple couple = coupleRepo.findById(cy.getCoupleId()).orElse(null);
        if (couple != null && ("CLINICAL_PREGNANCY".equalsIgnoreCase(cy.getOutcome()) || "LIVE_BIRTH".equalsIgnoreCase(cy.getOutcome()))) {
            couple.setStatus("PREGNANT");
            coupleRepo.save(couple);
        }
        IvfCycle saved = cycleRepo.save(cy);
        if (accountingBridgeService != null && saved.getPaidAmount() != null) {
            BigDecimal delta = saved.getPaidAmount().subtract(prevPaid);
            if (delta.signum() > 0) {
                accountingBridgeService.onIvfPaymentReceived(
                        "IVF_CYCLE_PAYMENT", saved.getId(), saved.getCycleNumber(), formatCoupleLabel(couple),
                        "IVF Cycle Payment (" + saved.getCycleType() + ")", delta, "CASH");
            }
        }
        return toCycleResponse(saved, couple);
    }

    // --- Stimulation & Folliculometry ---
    @Transactional(readOnly = true)
    public List<StimulationDayResponse> listStimulationDays(Long cycleId) {
        loadCycle(cycleId);
        return stimRepo.findByCycleIdOrderByStimDayAscIdAsc(cycleId).stream()
                .map(this::toStimResponse)
                .collect(Collectors.toList());
    }

    public StimulationDayResponse addStimulationDay(StimulationDayRequest req) {
        loadCycle(req.cycleId());
        IvfStimulationDay d = new IvfStimulationDay();
        d.setCycleId(req.cycleId());
        d.setStimDay(req.stimDay());
        d.setMonitorDate(req.monitorDate() != null ? req.monitorDate() : appClock.today());
        d.setRightOvaryFollicles(req.rightOvaryFollicles());
        d.setLeftOvaryFollicles(req.leftOvaryFollicles());
        d.setLeadFollicleMm(req.leadFollicleMm());
        d.setEndometriumMm(req.endometriumMm());
        d.setEndometriumPattern(req.endometriumPattern() != null && !req.endometriumPattern().isBlank() ? req.endometriumPattern() : "TRILAMINAR");
        d.setEstradiolE2(req.estradiolE2());
        d.setLhLevel(req.lhLevel());
        d.setProgesteroneP4(req.progesteroneP4());
        d.setMedicationDose(req.medicationDose());
        d.setNotes(req.notes());
        return toStimResponse(stimRepo.save(d));
    }

    public void deleteStimulationDay(Long id) {
        IvfStimulationDay d = TenantGuard.owned(stimRepo.findById(id), IvfStimulationDay::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Stimulation day", id));
        stimRepo.delete(d);
    }

    // --- Embryology ---
    @Transactional(readOnly = true)
    public List<EmbryoResponse> listEmbryos(Long cycleId) {
        loadCycle(cycleId);
        return embryoRepo.findByCycleIdOrderByIdAsc(cycleId).stream()
                .map(this::toEmbryoResponse)
                .collect(Collectors.toList());
    }

    public EmbryoResponse saveEmbryo(EmbryoRequest req) {
        IvfCycle cy = loadCycle(req.cycleId());
        IvfEmbryo e = new IvfEmbryo();
        e.setCycleId(cy.getId());
        e.setCoupleId(cy.getCoupleId());
        int nextIdx = embryoRepo.findByCycleIdOrderByIdAsc(cy.getId()).size() + 1;
        e.setEmbryoCode(req.embryoCode() != null && !req.embryoCode().isBlank() ? req.embryoCode().trim() : "E" + nextIdx);
        e.setFertilizationMethod(req.fertilizationMethod() != null && !req.fertilizationMethod().isBlank() ? req.fertilizationMethod() : "ICSI");
        e.setDay0Maturity(req.day0Maturity() != null ? req.day0Maturity() : "MII");
        e.setDay1Pn(req.day1Pn() != null ? req.day1Pn() : "2PN");
        e.setDay3Cells(req.day3Cells());
        e.setDay5Grade(req.day5Grade());
        e.setDay6Grade(req.day6Grade());
        e.setDisposition(req.disposition() != null && !req.disposition().isBlank() ? req.disposition() : "CULTURING");
        e.setEmbryologistName(req.embryologistName());
        e.setNotes(req.notes());
        return toEmbryoResponse(embryoRepo.save(e));
    }

    public EmbryoResponse updateEmbryoDisposition(Long id, String disposition, String day5Grade) {
        IvfEmbryo e = TenantGuard.owned(embryoRepo.findById(id), IvfEmbryo::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Embryo", id));
        if (disposition != null && !disposition.isBlank()) e.setDisposition(disposition);
        if (day5Grade != null) e.setDay5Grade(day5Grade);
        return toEmbryoResponse(embryoRepo.save(e));
    }

    // --- Andrology ---
    @Transactional(readOnly = true)
    public List<AndrologyResponse> listAndrology(Long coupleId) {
        Map<Long, IvfCouple> coupleMap = coupleRepo.findAllByOrderByIdDesc().stream()
                .collect(Collectors.toMap(IvfCouple::getId, Function.identity(), (a, b) -> a));
        List<IvfAndrology> list = coupleId != null
                ? andrologyRepo.findByCoupleIdOrderBySampleDateDescIdDesc(coupleId)
                : andrologyRepo.findAllByOrderBySampleDateDescIdDesc();
        return list.stream().map(a -> toAndrologyResponse(a, coupleMap.get(a.getCoupleId()))).collect(Collectors.toList());
    }

    public AndrologyResponse createAndrology(AndrologyRequest req) {
        IvfCouple couple = loadCouple(req.coupleId());
        IvfAndrology a = new IvfAndrology();
        a.setCoupleId(couple.getId());
        a.setCycleId(req.cycleId());
        a.setSampleDate(req.sampleDate() != null ? req.sampleDate() : appClock.today());
        a.setAbstinenceDays(req.abstinenceDays());
        a.setCollectionMethod(req.collectionMethod() != null ? req.collectionMethod() : "MASTURBATION");
        a.setVolumeMl(req.volumeMl());
        a.setConcentrationMillionMl(req.concentrationMillionMl());
        a.setTotalMotilityPct(req.totalMotilityPct());
        a.setProgressiveMotilityPct(req.progressiveMotilityPct());
        a.setNormalMorphologyPct(req.normalMorphologyPct());
        a.setPrepMethod(req.prepMethod() != null ? req.prepMethod() : "DENSITY_GRADIENT");
        a.setPostWashConcentration(req.postWashConcentration());
        a.setPostWashMotilityPct(req.postWashMotilityPct());
        a.setPostWashVolumeMl(req.postWashVolumeMl());
        a.setAndrologistName(req.andrologistName());
        a.setImpression(req.impression());
        return toAndrologyResponse(andrologyRepo.save(a), couple);
    }

    // --- Cryopreservation Tank ---
    @Transactional(readOnly = true)
    public List<CryoStrawResponse> listCryoStraws(Long coupleId) {
        Map<Long, IvfCouple> coupleMap = coupleRepo.findAllByOrderByIdDesc().stream()
                .collect(Collectors.toMap(IvfCouple::getId, Function.identity(), (a, b) -> a));
        List<IvfCryoStraw> list = coupleId != null
                ? cryoRepo.findByCoupleIdOrderByIdDesc(coupleId)
                : cryoRepo.findAllByOrderByIdDesc();
        return list.stream().map(s -> toCryoResponse(s, coupleMap.get(s.getCoupleId()))).collect(Collectors.toList());
    }

    public CryoStrawResponse createCryoStraw(CryoStrawRequest req) {
        IvfCouple couple = loadCouple(req.coupleId());
        LocalDate freezeDate = req.freezeDate() != null ? req.freezeDate() : appClock.today();
        IvfCryoStraw s = new IvfCryoStraw();
        s.setCoupleId(couple.getId());
        s.setCycleId(req.cycleId());
        String year = String.valueOf(freezeDate.getYear());
        s.setStrawCode(req.strawCode() != null && !req.strawCode().isBlank()
                ? req.strawCode().trim()
                : sequenceService.nextOrCreateFormatted("IVF_CRYO:" + year, "STR-" + year + "-%04d"));
        s.setSpecimenType(req.specimenType() != null && !req.specimenType().isBlank() ? req.specimenType() : "EMBRYO");
        s.setTankCode(req.tankCode() != null && !req.tankCode().isBlank() ? req.tankCode().toUpperCase() : "TANK-A");
        s.setCanisterNo(req.canisterNo() != null && !req.canisterNo().isBlank() ? req.canisterNo().toUpperCase() : "C1");
        s.setCaneCode(req.caneCode() != null && !req.caneCode().isBlank() ? req.caneCode().toUpperCase() : "A1");
        s.setGobletColor(req.gobletColor() != null && !req.gobletColor().isBlank() ? req.gobletColor().toUpperCase() : "BLUE");
        s.setGradeSummary(req.gradeSummary());
        s.setFreezeDate(freezeDate);
        s.setExpiryDate(req.expiryDate() != null ? req.expiryDate() : freezeDate.plusYears(1));
        s.setAnnualFeeNpr(req.annualFeeNpr() != null ? req.annualFeeNpr() : new BigDecimal("15000.00"));
        s.setNotes(req.notes());
        s.setStatus("STORED");
        CryoStrawResponse saved = toCryoResponse(cryoRepo.save(s), couple);
        auditService.record(MODULE, "CRYO_STORE", "IvfCryoStraw", saved.id(),
                "Stored cryo straw " + saved.strawCode() + " in " + saved.tankCode() + "/" + saved.canisterNo(), null, saved);
        return saved;
    }

    public CryoStrawResponse updateCryoStatus(Long id, String status, LocalDate nextExpiryDate) {
        IvfCryoStraw s = TenantGuard.owned(cryoRepo.findById(id), IvfCryoStraw::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Cryo straw", id));
        LocalDate prevExpiry = s.getExpiryDate();
        if (status != null && !status.isBlank()) s.setStatus(status);
        if (nextExpiryDate != null) s.setExpiryDate(nextExpiryDate);
        IvfCouple couple = coupleRepo.findById(s.getCoupleId()).orElse(null);
        IvfCryoStraw saved = cryoRepo.save(s);
        if (accountingBridgeService != null && nextExpiryDate != null
                && (prevExpiry == null || nextExpiryDate.isAfter(prevExpiry))
                && saved.getAnnualFeeNpr() != null && saved.getAnnualFeeNpr().signum() > 0) {
            accountingBridgeService.onIvfPaymentReceived(
                    "IVF_CRYO_RENEWAL", saved.getId(), saved.getStrawCode(), formatCoupleLabel(couple),
                    "Annual Cryo Storage Renewal (" + saved.getTankCode() + "/" + saved.getCanisterNo() + ")",
                    saved.getAnnualFeeNpr(), "CASH");
        }
        return toCryoResponse(saved, couple);
    }

    // --- Helpers ---
    private IvfCouple loadCouple(Long id) {
        return TenantGuard.owned(coupleRepo.findById(id), IvfCouple::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IVF couple", id));
    }

    private IvfCycle loadCycle(Long id) {
        return TenantGuard.owned(cycleRepo.findById(id), IvfCycle::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("IVF cycle", id));
    }

    private static boolean containsIgnoreCase(String value, String needle) {
        return value != null && value.toLowerCase().contains(needle);
    }

    private static String formatCoupleLabel(IvfCouple c) {
        if (c == null) return "Couple";
        return (c.getMaleName() != null && !c.getMaleName().isBlank())
                ? c.getFemaleName() + " & " + c.getMaleName()
                : c.getFemaleName();
    }

    private CoupleResponse toCoupleResponse(IvfCouple c) {
        return new CoupleResponse(
                c.getId(), c.getCoupleCode(), c.getFemalePatientId(), c.getFemaleName(), c.getFemaleMrn(),
                c.getFemaleAge(), c.getFemalePhone(), c.getFemaleAmh(), c.getFemaleAfc(),
                c.getMalePatientId(), c.getMaleName(), c.getMaleMrn(), c.getMaleAge(), c.getMalePhone(),
                c.getInfertilityType(), c.getDurationYears(), c.getPrimaryFactor(),
                c.getAssignedSpecialist(), c.getReferringDoctor(),
                c.getFemaleConsentSig(), c.getMaleConsentSig(), c.getWitnessName(), c.getConsentSignedAt(),
                c.getNotes(), c.getStatus(), c.getCreatedAt()
        );
    }

    private CycleResponse toCycleResponse(IvfCycle cy, IvfCouple couple) {
        return new CycleResponse(
                cy.getId(), cy.getCoupleId(),
                couple != null ? couple.getCoupleCode() : null,
                formatCoupleLabel(couple),
                cy.getCycleNumber(), cy.getCycleType(), cy.getProtocolType(),
                cy.getLmpDate(), cy.getStartDate(), cy.getTriggerDate(), cy.getTriggerDrug(),
                cy.getOpuDate(), cy.getEtDate(), cy.getBetaHcgDate(), cy.getBetaHcgValue(),
                cy.getOocytesRetrieved(), cy.getMiiCount(), cy.getMiCount(), cy.getGvCount(),
                cy.getFertilized2pn(), cy.getEmbryosTransferred(), cy.getEmbryosFrozen(),
                cy.getStatus(), cy.getOutcome(), cy.getPackageAmount(), cy.getPaidAmount(), cy.getNotes()
        );
    }

    private StimulationDayResponse toStimResponse(IvfStimulationDay d) {
        return new StimulationDayResponse(
                d.getId(), d.getCycleId(), d.getStimDay(), d.getMonitorDate(),
                d.getRightOvaryFollicles(), d.getLeftOvaryFollicles(), d.getLeadFollicleMm(),
                d.getEndometriumMm(), d.getEndometriumPattern(), d.getEstradiolE2(),
                d.getLhLevel(), d.getProgesteroneP4(), d.getMedicationDose(), d.getNotes()
        );
    }

    private EmbryoResponse toEmbryoResponse(IvfEmbryo e) {
        return new EmbryoResponse(
                e.getId(), e.getCycleId(), e.getCoupleId(), e.getEmbryoCode(),
                e.getFertilizationMethod(), e.getDay0Maturity(), e.getDay1Pn(),
                e.getDay3Cells(), e.getDay5Grade(), e.getDay6Grade(),
                e.getDisposition(), e.getCryoStrawId(), e.getEmbryologistName(), e.getNotes()
        );
    }

    private AndrologyResponse toAndrologyResponse(IvfAndrology a, IvfCouple couple) {
        return new AndrologyResponse(
                a.getId(), a.getCoupleId(), formatCoupleLabel(couple), a.getCycleId(),
                a.getSampleDate(), a.getAbstinenceDays(), a.getCollectionMethod(),
                a.getVolumeMl(), a.getConcentrationMillionMl(), a.getTotalMotilityPct(),
                a.getProgressiveMotilityPct(), a.getNormalMorphologyPct(), a.getPrepMethod(),
                a.getPostWashConcentration(), a.getPostWashMotilityPct(), a.getPostWashVolumeMl(),
                a.getAndrologistName(), a.getImpression()
        );
    }

    private CryoStrawResponse toCryoResponse(IvfCryoStraw s, IvfCouple couple) {
        return new CryoStrawResponse(
                s.getId(), s.getCoupleId(),
                couple != null ? couple.getCoupleCode() : null,
                formatCoupleLabel(couple),
                s.getCycleId(), s.getStrawCode(), s.getSpecimenType(),
                s.getTankCode(), s.getCanisterNo(), s.getCaneCode(), s.getGobletColor(),
                s.getGradeSummary(), s.getFreezeDate(), s.getExpiryDate(),
                s.getStatus(), s.getAnnualFeeNpr(), s.getNotes()
        );
    }
}
