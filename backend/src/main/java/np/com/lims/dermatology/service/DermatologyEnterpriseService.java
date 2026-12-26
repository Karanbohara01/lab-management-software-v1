package np.com.lims.dermatology.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.dermatology.dto.DermatologyDtos.*;
import np.com.lims.dermatology.entity.DermHairTransplant;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermProviderPayout;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermHairTransplantRepository;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermProviderPayoutRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
@Transactional
public class DermatologyEnterpriseService {

    private static final String MODULE = "DERMATOLOGY";

    private final DermVisitRepository visitRepository;
    private final DermProcedureSessionRepository sessionRepository;
    private final DermHairTransplantRepository hairTransplantRepository;
    private final DermProviderPayoutRepository payoutRepository;
    private final PatientRepository patientRepository;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;
    private final AccountingBridgeService accountingBridgeService;

    public DermatologyEnterpriseService(
            DermVisitRepository visitRepository,
            DermProcedureSessionRepository sessionRepository,
            DermHairTransplantRepository hairTransplantRepository,
            DermProviderPayoutRepository payoutRepository,
            PatientRepository patientRepository,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock,
            AccountingBridgeService accountingBridgeService) {
        this.visitRepository = visitRepository;
        this.sessionRepository = sessionRepository;
        this.hairTransplantRepository = hairTransplantRepository;
        this.payoutRepository = payoutRepository;
        this.patientRepository = patientRepository;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
        this.accountingBridgeService = accountingBridgeService;
    }

    // ================= DERMATOLOGY, LASER & HAIR TRANSPLANT ANALYTICS =================

    @Transactional(readOnly = true)
    public DermAnalyticsResponse getAnalytics(LocalDate fromDate, LocalDate toDate) {
        LocalDate end = toDate != null ? toDate : appClock.today();
        LocalDate start = fromDate != null ? fromDate : end.minusDays(29);
        if (start.isAfter(end)) {
            LocalDate tmp = start;
            start = end;
            end = tmp;
        }

        List<DermVisit> visits = visitRepository.findByVisitDateBetween(start, end).stream()
                .filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                .toList();
        List<DermProcedureSession> sessions = sessionRepository.findByScheduledDateBetween(start, end).stream()
                .filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus()))
                .toList();
        List<DermHairTransplant> transplants = hairTransplantRepository
                .findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(start, end).stream()
                .filter(h -> !"CANCELLED".equalsIgnoreCase(h.getStatus()))
                .toList();

        BigDecimal consultRev = visits.stream()
                .map(v -> safe(v.getPaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal procRev = sessions.stream()
                .map(s -> safe(s.getPaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal transplantRev = transplants.stream()
                .map(h -> safe(h.getPaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalCollected = consultRev.add(procRev).add(transplantRev);

        BigDecimal visitDues = visits.stream()
                .map(v -> safe(v.getConsultationFee()).subtract(safe(v.getPaidAmount())).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sessionDues = sessions.stream()
                .map(s -> safe(s.getFeeAmount()).subtract(safe(s.getDiscountAmount())).subtract(safe(s.getPaidAmount())).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal transplantDues = transplants.stream()
                .map(h -> safe(h.getPackageFee()).subtract(safe(h.getPaidAmount())).max(BigDecimal.ZERO))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal totalDues = visitDues.add(sessionDues).add(transplantDues);

        long completedSessions = sessions.stream()
                .filter(s -> "COMPLETED".equalsIgnoreCase(s.getStatus()))
                .count();

        // Package completion analytics across all multi-session packages touched in range
        Map<String, List<DermProcedureSession>> packages = new LinkedHashMap<>();
        for (DermProcedureSession s : sessions) {
            if (s.getPackageCode() != null && !s.getPackageCode().isBlank()) {
                packages.computeIfAbsent(s.getPackageCode(), k -> new ArrayList<>()).add(s);
            }
        }
        long activePackages = packages.size();
        long completedPackages = 0;
        long totalPkgSlots = 0;
        long completedPkgSlots = 0;
        for (List<DermProcedureSession> pkgSessions : packages.values()) {
            int expected = pkgSessions.stream()
                    .mapToInt(s -> s.getTotalSessions() != null ? s.getTotalSessions() : 1)
                    .max().orElse(1);
            long done = pkgSessions.stream().filter(s -> "COMPLETED".equalsIgnoreCase(s.getStatus())).count();
            totalPkgSlots += expected;
            completedPkgSlots += Math.min(done, expected);
            if (done >= expected) {
                completedPackages++;
            }
        }
        double pkgCompletionPct = totalPkgSlots > 0
                ? Math.round((completedPkgSlots * 1000.0) / totalPkgSlots) / 10.0
                : 0.0;

        long totalGrafts = transplants.stream().mapToLong(DermHairTransplant::getTotalGrafts).sum();

        // Revenue by Category
        Map<String, long[]> catCount = new LinkedHashMap<>();
        Map<String, BigDecimal> catCollected = new LinkedHashMap<>();
        Map<String, BigDecimal> catDues = new LinkedHashMap<>();
        if (!visits.isEmpty()) {
            catCount.put("CONSULTATION", new long[]{visits.size()});
            catCollected.put("CONSULTATION", consultRev);
            catDues.put("CONSULTATION", visitDues);
        }
        for (DermProcedureSession s : sessions) {
            String cat = (s.getCategory() != null && !s.getCategory().isBlank()) ? s.getCategory().toUpperCase() : "OTHER";
            catCount.computeIfAbsent(cat, k -> new long[1])[0]++;
            catCollected.merge(cat, safe(s.getPaidAmount()), BigDecimal::add);
            BigDecimal due = safe(s.getFeeAmount()).subtract(safe(s.getDiscountAmount())).subtract(safe(s.getPaidAmount())).max(BigDecimal.ZERO);
            catDues.merge(cat, due, BigDecimal::add);
        }
        if (!transplants.isEmpty()) {
            catCount.put("HAIR_TRANSPLANT", new long[]{transplants.size()});
            catCollected.put("HAIR_TRANSPLANT", transplantRev);
            catDues.put("HAIR_TRANSPLANT", transplantDues);
        }
        List<CategoryRevenueRow> revenueByCategory = catCount.keySet().stream()
                .map(cat -> new CategoryRevenueRow(
                        cat,
                        catCount.get(cat)[0],
                        catCollected.getOrDefault(cat, BigDecimal.ZERO),
                        catDues.getOrDefault(cat, BigDecimal.ZERO)))
                .sorted(Comparator.comparing(CategoryRevenueRow::collected).reversed())
                .toList();

        // Top Procedures
        record ProcKey(String name, String category) {}
        Map<ProcKey, long[]> procCounts = new LinkedHashMap<>();
        Map<ProcKey, BigDecimal> procTotals = new LinkedHashMap<>();
        for (DermProcedureSession s : sessions) {
            ProcKey key = new ProcKey(
                    s.getProcedureName() != null ? s.getProcedureName() : "Procedure",
                    s.getCategory() != null ? s.getCategory().toUpperCase() : "LASER");
            procCounts.computeIfAbsent(key, k -> new long[1])[0]++;
            procTotals.merge(key, safe(s.getPaidAmount()), BigDecimal::add);
        }
        List<ProcedurePerformanceRow> topProcedures = procCounts.keySet().stream()
                .map(k -> new ProcedurePerformanceRow(k.name(), k.category(), procCounts.get(k)[0], procTotals.getOrDefault(k, BigDecimal.ZERO)))
                .sorted(Comparator.comparing(ProcedurePerformanceRow::collected).reversed()
                        .thenComparing(Comparator.comparingLong(ProcedurePerformanceRow::sessions).reversed()))
                .limit(10)
                .toList();

        // Provider Performance (Dermatologists, Transplant Surgeons, Laser Therapists)
        Map<String, long[]> providerCounts = new LinkedHashMap<>(); // [0]=visits, [1]=sessions/cases
        Map<String, BigDecimal> providerRev = new LinkedHashMap<>();
        for (DermVisit v : visits) {
            String name = v.getDoctorName() != null && !v.getDoctorName().isBlank() ? v.getDoctorName().trim() : "Unassigned";
            providerCounts.computeIfAbsent(name, k -> new long[2])[0]++;
            providerRev.merge(name, safe(v.getPaidAmount()), BigDecimal::add);
        }
        for (DermProcedureSession s : sessions) {
            String name = s.getPerformedBy() != null && !s.getPerformedBy().isBlank() ? s.getPerformedBy().trim() : "Clinic Staff";
            providerCounts.computeIfAbsent(name, k -> new long[2])[1]++;
            providerRev.merge(name, safe(s.getPaidAmount()), BigDecimal::add);
        }
        for (DermHairTransplant h : transplants) {
            String name = h.getLeadSurgeon() != null && !h.getLeadSurgeon().isBlank() ? h.getLeadSurgeon().trim() : "Transplant Surgeon";
            providerCounts.computeIfAbsent(name, k -> new long[2])[1]++;
            providerRev.merge(name, safe(h.getPaidAmount()), BigDecimal::add);
        }
        List<ProviderPerformanceRow> providerPerformance = providerCounts.keySet().stream()
                .map(name -> new ProviderPerformanceRow(
                        name,
                        providerCounts.get(name)[0],
                        providerCounts.get(name)[1],
                        providerRev.getOrDefault(name, BigDecimal.ZERO)))
                .sorted(Comparator.comparing(ProviderPerformanceRow::collected).reversed())
                .toList();

        // Daily Trend (bounded up to last 31 days of selected window so chart stays crisp)
        LocalDate trendStart = start.isBefore(end.minusDays(30)) ? end.minusDays(30) : start;
        Map<LocalDate, long[]> dayCounts = new LinkedHashMap<>();
        Map<LocalDate, BigDecimal> dayRev = new LinkedHashMap<>();
        for (LocalDate d = trendStart; !d.isAfter(end); d = d.plusDays(1)) {
            dayCounts.put(d, new long[2]);
            dayRev.put(d, BigDecimal.ZERO);
        }
        for (DermVisit v : visits) {
            if (v.getVisitDate() != null && dayCounts.containsKey(v.getVisitDate())) {
                dayCounts.get(v.getVisitDate())[0]++;
                dayRev.merge(v.getVisitDate(), safe(v.getPaidAmount()), BigDecimal::add);
            }
        }
        for (DermProcedureSession s : sessions) {
            if (s.getScheduledDate() != null && dayCounts.containsKey(s.getScheduledDate())) {
                dayCounts.get(s.getScheduledDate())[1]++;
                dayRev.merge(s.getScheduledDate(), safe(s.getPaidAmount()), BigDecimal::add);
            }
        }
        for (DermHairTransplant h : transplants) {
            if (h.getProcedureDate() != null && dayCounts.containsKey(h.getProcedureDate())) {
                dayCounts.get(h.getProcedureDate())[1]++;
                dayRev.merge(h.getProcedureDate(), safe(h.getPaidAmount()), BigDecimal::add);
            }
        }
        List<DailyRevenuePoint> dailyTrend = dayCounts.keySet().stream()
                .map(d -> new DailyRevenuePoint(d, dayCounts.get(d)[0], dayCounts.get(d)[1], dayRev.getOrDefault(d, BigDecimal.ZERO)))
                .toList();

        return new DermAnalyticsResponse(
                start, end,
                visits.size(), sessions.size(), completedSessions,
                consultRev, procRev, transplantRev, totalCollected, totalDues,
                activePackages, completedPackages, pkgCompletionPct,
                transplants.size(), totalGrafts,
                revenueByCategory, topProcedures, providerPerformance, dailyTrend
        );
    }

    // ================= HAIR TRANSPLANT (FUE / DHI) OPERATIVE REGISTRY =================

    @Transactional(readOnly = true)
    public List<HairTransplantResponse> listHairTransplants() {
        return hairTransplantRepository.findAllByOrderByProcedureDateDescIdDesc().stream()
                .map(this::toHairTransplantResponse)
                .toList();
    }

    public HairTransplantResponse createHairTransplant(HairTransplantRequest req) {
        LocalDate procDate = req.procedureDate() != null ? req.procedureDate() : appClock.today();
        DermHairTransplant ht = new DermHairTransplant();
        ht.setCaseNumber(nextCaseNumber("DERM_HT", "HT", procDate));
        applyHairTransplantFields(ht, req, procDate);
        DermHairTransplant saved = hairTransplantRepository.save(ht);

        if (accountingBridgeService != null && saved.getPaidAmount() != null && saved.getPaidAmount().signum() > 0) {
            accountingBridgeService.onDermSessionPaymentCollected(
                    saved.getId(), saved.getCaseNumber(), saved.getPatientName(),
                    "Hair Transplant (" + saved.getTechnique() + " · " + saved.getTotalGrafts() + " grafts)",
                    saved.getPaidAmount(), "BANK_TRANSFER");
        }
        auditService.record(MODULE, "HAIR_TRANSPLANT_CREATE", "DermHairTransplant", saved.getId(),
                "Created hair transplant operative case " + saved.getCaseNumber() + " (" + saved.getTotalGrafts()
                        + " grafts, " + saved.getTechnique() + ") for " + saved.getPatientName(),
                null, toHairTransplantResponse(saved));
        return toHairTransplantResponse(saved);
    }

    public HairTransplantResponse updateHairTransplant(Long id, HairTransplantRequest req) {
        DermHairTransplant ht = TenantGuard.owned(hairTransplantRepository.findById(id), DermHairTransplant::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("HairTransplant", id));
        BigDecimal prevPaid = safe(ht.getPaidAmount());
        LocalDate procDate = req.procedureDate() != null ? req.procedureDate() : ht.getProcedureDate();
        applyHairTransplantFields(ht, req, procDate);
        DermHairTransplant saved = hairTransplantRepository.save(ht);

        BigDecimal deltaPaid = safe(saved.getPaidAmount()).subtract(prevPaid);
        if (accountingBridgeService != null && deltaPaid.signum() > 0) {
            accountingBridgeService.onDermSessionPaymentCollected(
                    saved.getId(), saved.getCaseNumber(), saved.getPatientName(),
                    "Hair Transplant (" + saved.getTechnique() + " · " + saved.getTotalGrafts() + " grafts)",
                    deltaPaid, "BANK_TRANSFER");
        }
        auditService.record(MODULE, "HAIR_TRANSPLANT_UPDATE", "DermHairTransplant", saved.getId(),
                "Updated hair transplant case " + saved.getCaseNumber() + " (" + saved.getTotalGrafts() + " grafts, status " + saved.getStatus() + ")",
                null, toHairTransplantResponse(saved));
        return toHairTransplantResponse(saved);
    }

    private void applyHairTransplantFields(DermHairTransplant ht, HairTransplantRequest req, LocalDate procDate) {
        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            ht.setPatientId(p.getId());
            ht.setPatientName(p.getFullName());
            ht.setPatientMrn(p.getMrn());
            ht.setPatientPhone(p.getPhone());
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED, "Patient name is required");
            }
            ht.setPatientName(req.patientName().trim());
            ht.setPatientMrn(req.patientMrn());
            ht.setPatientPhone(req.patientPhone());
        }
        ht.setVisitId(req.visitId());
        ht.setProcedureDate(procDate);
        ht.setTechnique(req.technique() != null && !req.technique().isBlank() ? req.technique().trim().toUpperCase() : "FUE");
        ht.setNorwoodStage(req.norwoodStage());
        ht.setLeadSurgeon(req.leadSurgeon().trim());
        ht.setAssistantTeam(req.assistantTeam());
        ht.setDonorArea(req.donorArea() != null && !req.donorArea().isBlank() ? req.donorArea().trim().toUpperCase() : "OCCIPITAL_PARIETAL");
        ht.setPunchSizeMm(req.punchSizeMm());
        ht.setAnesthesiaType(req.anesthesiaType() != null && !req.anesthesiaType().isBlank() ? req.anesthesiaType().trim() : "LOCAL_TUMESCENT");

        int g1 = Math.max(0, req.graftsSingle() != null ? req.graftsSingle() : 0);
        int g2 = Math.max(0, req.graftsDouble() != null ? req.graftsDouble() : 0);
        int g3 = Math.max(0, req.graftsTriple() != null ? req.graftsTriple() : 0);
        int g4 = Math.max(0, req.graftsQuad() != null ? req.graftsQuad() : 0);
        ht.setGraftsSingle(g1);
        ht.setGraftsDouble(g2);
        ht.setGraftsTriple(g3);
        ht.setGraftsQuad(g4);
        ht.setTotalGrafts(g1 + g2 + g3 + g4);
        ht.setTotalHairs(g1 + (g2 * 2) + (g3 * 3) + (g4 * 4));

        ht.setTransectionRatePct(req.transectionRatePct());
        ht.setZoneBreakdownJson(req.zoneBreakdownJson());
        ht.setExtractionStartTime(req.extractionStartTime());
        ht.setExtractionEndTime(req.extractionEndTime());
        ht.setImplantationStartTime(req.implantationStartTime());
        ht.setImplantationEndTime(req.implantationEndTime());
        ht.setPrpAdjunct(req.prpAdjunct() == null || req.prpAdjunct());

        BigDecimal perGraft = req.graftPricePerUnit() != null ? req.graftPricePerUnit().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        ht.setGraftPricePerUnit(perGraft);
        BigDecimal pkgFee = req.packageFee() != null && req.packageFee().signum() > 0
                ? req.packageFee().max(BigDecimal.ZERO)
                : perGraft.multiply(BigDecimal.valueOf(ht.getTotalGrafts()));
        ht.setPackageFee(pkgFee);
        ht.setPaidAmount(req.paidAmount() != null ? req.paidAmount().max(BigDecimal.ZERO) : BigDecimal.ZERO);
        ht.setStatus(req.status() != null && !req.status().isBlank() ? req.status().trim().toUpperCase() : "PLANNED");
        ht.setOperativeNotes(req.operativeNotes());
        ht.setPostOpInstructions(req.postOpInstructions());
    }

    // ================= VISITING DERMATOLOGIST / LASER THERAPIST PAYOUT LEDGER =================

    @Transactional(readOnly = true)
    public List<DermPayoutResponse> listPayouts() {
        return payoutRepository.findAllByOrderByPeriodToDescIdDesc().stream()
                .map(this::toPayoutResponse)
                .toList();
    }

    @Transactional(readOnly = true)
    public DermPayoutPreviewResponse previewPayout(
            String providerName, LocalDate fromDate, LocalDate toDate,
            BigDecimal commissionPct, BigDecimal consumableDeduction) {
        if (providerName == null || providerName.isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Provider name is required");
        }
        LocalDate end = toDate != null ? toDate : appClock.today();
        LocalDate start = fromDate != null ? fromDate : end.withDayOfMonth(1);
        String needle = providerName.trim().toLowerCase();

        List<DermVisit> matchedVisits = visitRepository.findByVisitDateBetween(start, end).stream()
                .filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                .filter(v -> v.getDoctorName() != null && v.getDoctorName().trim().toLowerCase().contains(needle))
                .toList();
        List<DermProcedureSession> matchedSessions = sessionRepository.findByScheduledDateBetween(start, end).stream()
                .filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus()))
                .filter(s -> s.getPerformedBy() != null && s.getPerformedBy().trim().toLowerCase().contains(needle))
                .toList();
        List<DermHairTransplant> matchedTransplants = hairTransplantRepository
                .findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(start, end).stream()
                .filter(h -> !"CANCELLED".equalsIgnoreCase(h.getStatus()))
                .filter(h -> h.getLeadSurgeon() != null && h.getLeadSurgeon().trim().toLowerCase().contains(needle))
                .toList();

        int count = matchedVisits.size() + matchedSessions.size() + matchedTransplants.size();
        BigDecimal gross = matchedVisits.stream().map(v -> safe(v.getPaidAmount())).reduce(BigDecimal.ZERO, BigDecimal::add)
                .add(matchedSessions.stream().map(s -> safe(s.getPaidAmount())).reduce(BigDecimal.ZERO, BigDecimal::add))
                .add(matchedTransplants.stream().map(h -> safe(h.getPaidAmount())).reduce(BigDecimal.ZERO, BigDecimal::add));

        BigDecimal consumable = consumableDeduction != null ? consumableDeduction.max(BigDecimal.ZERO) : BigDecimal.ZERO;
        BigDecimal pct = commissionPct != null ? commissionPct.max(BigDecimal.ZERO).min(new BigDecimal("100")) : new BigDecimal("30.00");
        BigDecimal netBase = gross.subtract(consumable).max(BigDecimal.ZERO);
        BigDecimal payout = netBase.multiply(pct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);

        return new DermPayoutPreviewResponse(
                providerName.trim(), start, end, count, gross, consumable, netBase, pct, payout);
    }

    public DermPayoutResponse createPayout(DermPayoutRequest req) {
        DermPayoutPreviewResponse preview = previewPayout(
                req.providerName(), req.periodFrom(), req.periodTo(), req.commissionPct(), req.consumableDeduction());
        BigDecimal gross = req.grossProcedureRevenue() != null && req.grossProcedureRevenue().signum() >= 0
                ? req.grossProcedureRevenue() : preview.grossProcedureRevenue();
        int sessionsCount = req.sessionsCount() != null && req.sessionsCount() >= 0
                ? req.sessionsCount() : preview.sessionsCount();
        BigDecimal consumable = req.consumableDeduction() != null ? req.consumableDeduction().max(BigDecimal.ZERO) : BigDecimal.ZERO;
        BigDecimal pct = req.commissionPct().max(BigDecimal.ZERO).min(new BigDecimal("100"));
        BigDecimal netBase = gross.subtract(consumable).max(BigDecimal.ZERO);
        BigDecimal payoutAmt = netBase.multiply(pct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);

        DermProviderPayout entity = new DermProviderPayout();
        entity.setPayoutNumber(nextCaseNumber("DERM_PAYOUT", "DPO", appClock.today()));
        entity.setProviderName(req.providerName().trim());
        entity.setProviderRole(req.providerRole() != null && !req.providerRole().isBlank()
                ? req.providerRole().trim().toUpperCase() : "DERMATOLOGIST");
        entity.setPeriodFrom(req.periodFrom());
        entity.setPeriodTo(req.periodTo());
        entity.setSessionsCount(sessionsCount);
        entity.setGrossProcedureRevenue(gross);
        entity.setConsumableDeduction(consumable);
        entity.setNetCommissionableBase(netBase);
        entity.setCommissionPct(pct);
        entity.setPayoutAmount(payoutAmt);
        entity.setStatus("APPROVED");
        entity.setNotes(req.notes());

        DermProviderPayout saved = payoutRepository.save(entity);
        auditService.record(MODULE, "PAYOUT_CREATE", "DermProviderPayout", saved.getId(),
                "Created provider payout " + saved.getPayoutNumber() + " for " + saved.getProviderName()
                        + " (NPR " + saved.getPayoutAmount() + ")",
                null, toPayoutResponse(saved));
        return toPayoutResponse(saved);
    }

    public DermPayoutResponse payPayout(Long id, PayDermPayoutRequest req) {
        DermProviderPayout p = TenantGuard.owned(payoutRepository.findById(id), DermProviderPayout::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("DermProviderPayout", id));
        if ("PAID".equalsIgnoreCase(p.getStatus())) {
            throw ApiException.conflict("Payout " + p.getPayoutNumber() + " is already settled");
        }
        String method = req != null && req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER";
        p.setStatus("PAID");
        p.setPaymentMethod(method);
        p.setPaidAt(appClock.instant());

        if (accountingBridgeService != null && p.getPayoutAmount() != null && p.getPayoutAmount().signum() > 0) {
            Long jeId = accountingBridgeService.onDermProviderPayoutPaid(
                    p.getId(), p.getPayoutNumber(), p.getProviderName(), p.getPayoutAmount(), method, appClock.today());
            p.setJournalEntryId(jeId);
        }

        DermProviderPayout saved = payoutRepository.save(p);
        auditService.record(MODULE, "PAYOUT_PAID", "DermProviderPayout", saved.getId(),
                "Settled provider payout " + saved.getPayoutNumber() + " for " + saved.getProviderName()
                        + " (" + saved.getPayoutAmount() + " via " + method + ")",
                null, toPayoutResponse(saved));
        return toPayoutResponse(saved);
    }

    // ================= HELPERS =================

    private String nextCaseNumber(String seqKey, String prefix, LocalDate date) {
        String year = String.valueOf(date.getYear());
        long seq = sequenceService.next(seqKey + "_" + year);
        return String.format("%s-%s-%04d", prefix, year, seq);
    }

    private static BigDecimal safe(BigDecimal value) {
        return value != null ? value : BigDecimal.ZERO;
    }

    private HairTransplantResponse toHairTransplantResponse(DermHairTransplant h) {
        return new HairTransplantResponse(
                h.getId(), h.getCaseNumber(), h.getPatientId(), h.getPatientName(), h.getPatientMrn(),
                h.getPatientPhone(), h.getVisitId(), h.getProcedureDate(), h.getTechnique(),
                h.getNorwoodStage(), h.getLeadSurgeon(), h.getAssistantTeam(), h.getDonorArea(),
                h.getPunchSizeMm(), h.getAnesthesiaType(), h.getGraftsSingle(), h.getGraftsDouble(),
                h.getGraftsTriple(), h.getGraftsQuad(), h.getTotalGrafts(), h.getTotalHairs(),
                h.getTransectionRatePct(), h.getZoneBreakdownJson(), h.getExtractionStartTime(),
                h.getExtractionEndTime(), h.getImplantationStartTime(), h.getImplantationEndTime(),
                h.isPrpAdjunct(), h.getGraftPricePerUnit(), h.getPackageFee(), h.getPaidAmount(),
                h.getStatus(), h.getOperativeNotes(), h.getPostOpInstructions(), h.getCreatedAt());
    }

    private DermPayoutResponse toPayoutResponse(DermProviderPayout p) {
        return new DermPayoutResponse(
                p.getId(), p.getPayoutNumber(), p.getProviderName(), p.getProviderRole(),
                p.getPeriodFrom(), p.getPeriodTo(), p.getSessionsCount(), p.getGrossProcedureRevenue(),
                p.getConsumableDeduction(), p.getNetCommissionableBase(), p.getCommissionPct(),
                p.getPayoutAmount(), p.getStatus(), p.getPaymentMethod(), p.getPaidAt(),
                p.getJournalEntryId(), p.getNotes(), p.getCreatedAt());
    }
}
