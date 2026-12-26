package np.com.lims.opd.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.opd.dto.OpdDtos.*;
import np.com.lims.opd.entity.OpdClinicalTemplate;
import np.com.lims.opd.entity.OpdConsultation;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.entity.OpdVital;
import np.com.lims.opd.repository.OpdClinicalTemplateRepository;
import np.com.lims.opd.repository.OpdConsultationRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.opd.repository.OpdVitalRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Duration;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.util.*;

/**
 * Enterprise OPD capabilities: reusable Doctor Clinical Templates / SOAP Macros, OPD Wait-Time &
 * Revenue Analytics, Follow-Up Recall Queue, and Longitudinal Patient EMR History.
 */
@Service
@Transactional
public class OpdEnterpriseService {

    private static final String MODULE = "OPD";
    private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);
    private static final DateTimeFormatter SHORT_DAY = DateTimeFormatter.ofPattern("MMM dd");

    private final OpdVisitRepository visitRepository;
    private final OpdVitalRepository vitalRepository;
    private final OpdConsultationRepository consultationRepository;
    private final OpdClinicalTemplateRepository templateRepository;
    private final AuditService auditService;
    private final AppClock appClock;

    public OpdEnterpriseService(
            OpdVisitRepository visitRepository,
            OpdVitalRepository vitalRepository,
            OpdConsultationRepository consultationRepository,
            OpdClinicalTemplateRepository templateRepository,
            AuditService auditService,
            AppClock appClock) {
        this.visitRepository = visitRepository;
        this.vitalRepository = vitalRepository;
        this.consultationRepository = consultationRepository;
        this.templateRepository = templateRepository;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    // ==================== CLINICAL TEMPLATES / SOAP MACROS ====================

    @Transactional(readOnly = true)
    public List<ClinicalTemplateResponse> listTemplates() {
        return templateRepository.findAllByOrderBySpecialtyAscNameAsc().stream()
                .map(OpdEnterpriseService::toTemplateResponse)
                .toList();
    }

    public ClinicalTemplateResponse createTemplate(ClinicalTemplateRequest req) {
        OpdClinicalTemplate t = new OpdClinicalTemplate();
        t.setName(req.name().trim());
        t.setSpecialty(req.specialty() != null && !req.specialty().isBlank()
                ? req.specialty().trim() : "General Medicine");
        t.setChiefComplaint(req.chiefComplaint());
        t.setHistoryOfPresentIllness(req.historyOfPresentIllness());
        t.setPhysicalExamination(req.physicalExamination());
        t.setProvisionalDiagnosis(req.provisionalDiagnosis());
        t.setFinalDiagnosis(req.finalDiagnosis());
        t.setIcd10Code(req.icd10Code());
        t.setClinicalPlan(req.clinicalPlan());
        t.setDietAndLifestyleAdvice(req.dietAndLifestyleAdvice());
        t.setDefaultFollowUpDays(req.defaultFollowUpDays());
        OpdClinicalTemplate saved = templateRepository.save(t);
        auditService.record(MODULE, "TEMPLATE_CREATE", "OpdClinicalTemplate", saved.getId(),
                "Saved clinical template: " + saved.getName(), null, null);
        return toTemplateResponse(saved);
    }

    public void deleteTemplate(Long id) {
        OpdClinicalTemplate t = TenantGuard.owned(templateRepository.findById(id), OpdClinicalTemplate::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Clinical template", id));
        templateRepository.delete(t);
    }

    public List<ClinicalTemplateResponse> seedDefaultTemplates() {
        if (!templateRepository.findAllByOrderBySpecialtyAscNameAsc().isEmpty()) {
            return listTemplates();
        }
        List<ClinicalTemplateRequest> defaults = List.of(
                new ClinicalTemplateRequest(
                        "URTI / Acute Viral Fever", "General Medicine",
                        "Fever, sore throat, rhinorrhea and mild dry cough x 3 days",
                        "Low-to-moderate grade fever with nasal congestion; no shortness of breath or chest pain.",
                        "Afebrile/febrile, pharyngeal erythema, chest clear bilaterally, no rales/wheeze.",
                        "Acute Upper Respiratory Tract Infection (URTI)",
                        "Acute Upper Respiratory Tract Infection", "J06.9",
                        "Symptomatic management: Paracetamol 500mg SOS fever, Cetirizine 10mg HS x 5d, warm saline gargles. Order CBC if fever persists > 5 days.",
                        "Adequate oral hydration, warm fluids, voice rest, avoid cold beverages.", 5),
                new ClinicalTemplateRequest(
                        "Essential Hypertension Follow-Up", "Cardiology / Medicine",
                        "Routine follow-up for blood pressure monitoring and medication refill",
                        "Known case of primary hypertension on regular antihypertensive therapy; denies chest pain, dyspnea, or visual changes.",
                        "CVS: S1 S2 normal, no murmur; Chest clear; no pedal edema.",
                        "Essential (Primary) Hypertension", "Essential (Primary) Hypertension", "I10",
                        "Continue antihypertensive regimen. Review Lipid Profile, RFT & HbA1c every 6 months. Maintain home BP log.",
                        "Low-salt DASH diet (<5g salt/day), brisk walking 30 min/day, avoid smoking & excess alcohol.", 30),
                new ClinicalTemplateRequest(
                        "Type-2 Diabetes Review", "Endocrinology / Medicine",
                        "Routine glycemic control review and medication titration",
                        "Known Type-2 DM; reports compliance with oral hypoglycemics. No neuropathic numbness or blurred vision.",
                        "General exam stable; peripheral pulses palpable; feet intact without ulceration.",
                        "Type 2 Diabetes Mellitus without complications", "Type 2 Diabetes Mellitus", "E11.9",
                        "Order Fasting/PP Blood Sugar and HbA1c. Titrate Metformin/antidiabetic dose per lab results.",
                        "Low-glycemic diet, avoid refined sugar & sweetened drinks, daily foot check, 30 min aerobic exercise.", 30),
                new ClinicalTemplateRequest(
                        "Acid Peptic Disease / Gastritis", "Gastroenterology",
                        "Epigastric burning pain, bloating, and sour eructation x 1 week",
                        "Post-prandial epigastric discomfort aggravated by spicy/oily food; no melena or hematemesis.",
                        "Abdomen soft, mild epigastric tenderness, no guarding/rigidity, bowel sounds present.",
                        "Acute Gastritis / Dyspepsia", "Gastritis, unspecified", "K29.7",
                        "PPI (Pantoprazole 40mg OD before breakfast x 14 days) + Antacid syrup SOS. Consider H. pylori stool antigen if recurrent.",
                        "Small frequent meals, avoid spicy/fried food, caffeine, NSAIDs; do not lie down within 2 hours of dinner.", 14),
                new ClinicalTemplateRequest(
                        "Acute Gastroenteritis", "General Medicine",
                        "Loose watery stools (4-5 episodes/day) with mild abdominal cramps",
                        "Acute onset diarrhea since yesterday with mild nausea; tolerating oral fluids, no blood in stool.",
                        "Mild dehydration signs checked; abdomen soft, hyperactive bowel sounds.",
                        "Acute Gastroenteritis", "Infectious gastroenteritis and colitis", "A09",
                        "ORS after every loose stool, Zinc 20mg OD x 10 days, Probiotic capsule BD x 5 days. Order Stool R/E if persistent.",
                        "Boiled/filtered water, BRAT diet (khichdi, banana, curd), strict hand hygiene.", 3)
        );
        for (ClinicalTemplateRequest r : defaults) {
            createTemplate(r);
        }
        return listTemplates();
    }

    // ==================== OPD ANALYTICS & WAIT-TIME TURNAROUND ====================

    @Transactional(readOnly = true)
    public OpdAnalyticsResponse getAnalytics(int days) {
        int window = Math.max(7, Math.min(90, days));
        LocalDate today = appClock.today();
        LocalDate from = today.minusDays(window - 1L);
        List<OpdVisit> visits = visitRepository.findByVisitDateBetweenOrderByVisitDateAscIdAsc(from, today)
                .stream()
                .filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus()))
                .toList();

        long total = visits.size();
        long completed = 0;
        long emergency = 0;
        BigDecimal totalNet = BigDecimal.ZERO;
        BigDecimal totalCollected = BigDecimal.ZERO;

        long waitSum = 0, waitCount = 0;
        long consultSum = 0, consultCount = 0;

        Map<LocalDate, long[]> dayCounts = new LinkedHashMap<>();
        Map<LocalDate, BigDecimal> dayRev = new LinkedHashMap<>();
        for (int i = 0; i < window; i++) {
            LocalDate d = from.plusDays(i);
            dayCounts.put(d, new long[]{0});
            dayRev.put(d, BigDecimal.ZERO);
        }

        Map<String, OpdDoctorWorkloadPoint> docMap = new LinkedHashMap<>();
        Map<String, long[]> deptCount = new LinkedHashMap<>();
        Map<String, BigDecimal> deptRev = new LinkedHashMap<>();

        for (OpdVisit v : visits) {
            if ("COMPLETED".equalsIgnoreCase(v.getStatus()) || "ADMITTED_TO_IPD".equalsIgnoreCase(v.getStatus())) {
                completed++;
            }
            if ("EMERGENCY".equalsIgnoreCase(v.getTriagePriority())) {
                emergency++;
            }
            BigDecimal net = v.getNetFee() != null ? v.getNetFee() : BigDecimal.ZERO;
            BigDecimal paid = v.getPaidAmount() != null ? v.getPaidAmount() : BigDecimal.ZERO;
            totalNet = totalNet.add(net);
            totalCollected = totalCollected.add(paid);

            if (v.getCheckedInAt() != null && v.getCalledAt() != null && !v.getCalledAt().isBefore(v.getCheckedInAt())) {
                long m = Duration.between(v.getCheckedInAt(), v.getCalledAt()).toMinutes();
                if (m <= 360) {
                    waitSum += m;
                    waitCount++;
                }
            }
            if (v.getCalledAt() != null && v.getCompletedAt() != null && !v.getCompletedAt().isBefore(v.getCalledAt())) {
                long m = Duration.between(v.getCalledAt(), v.getCompletedAt()).toMinutes();
                if (m <= 240) {
                    consultSum += m;
                    consultCount++;
                }
            }

            if (v.getVisitDate() != null && dayCounts.containsKey(v.getVisitDate())) {
                dayCounts.get(v.getVisitDate())[0]++;
                dayRev.merge(v.getVisitDate(), net, BigDecimal::add);
            }

            String docKey = v.getDoctorName() != null ? v.getDoctorName() : "Doctor";
            String dept = (v.getDepartmentName() != null && !v.getDepartmentName().isBlank())
                    ? v.getDepartmentName() : "General Medicine";
            docMap.merge(docKey, new OpdDoctorWorkloadPoint(docKey, dept, 1, net),
                    (a, b) -> new OpdDoctorWorkloadPoint(a.doctorName(), a.departmentName(),
                            a.visits() + b.visits(), a.revenue().add(b.revenue())));

            deptCount.computeIfAbsent(dept, k -> new long[]{0})[0]++;
            deptRev.merge(dept, net, BigDecimal::add);
        }

        List<OpdDailyPoint> dailyTrend = new ArrayList<>();
        for (var e : dayCounts.entrySet()) {
            dailyTrend.add(new OpdDailyPoint(
                    e.getKey().toString(),
                    e.getKey().format(SHORT_DAY),
                    e.getValue()[0],
                    dayRev.getOrDefault(e.getKey(), BigDecimal.ZERO)
            ));
        }

        List<OpdDoctorWorkloadPoint> docs = docMap.values().stream()
                .sorted((a, b) -> Long.compare(b.visits(), a.visits()))
                .limit(10)
                .toList();

        List<OpdDepartmentPoint> depts = deptCount.entrySet().stream()
                .map(e -> {
                    long cnt = e.getValue()[0];
                    BigDecimal pct = total > 0
                            ? BigDecimal.valueOf(cnt).multiply(HUNDRED).divide(BigDecimal.valueOf(total), 1, RoundingMode.HALF_UP)
                            : BigDecimal.ZERO;
                    return new OpdDepartmentPoint(e.getKey(), cnt, deptRev.getOrDefault(e.getKey(), BigDecimal.ZERO), pct);
                })
                .sorted((a, b) -> Long.compare(b.visits(), a.visits()))
                .toList();

        return new OpdAnalyticsResponse(
                window, total, completed, emergency, totalNet, totalCollected,
                waitCount > 0 ? Math.round((double) waitSum / waitCount) : 0,
                consultCount > 0 ? Math.round((double) consultSum / consultCount) : 0,
                dailyTrend, docs, depts
        );
    }

    // ==================== FOLLOW-UP RECALL QUEUE ====================

    @Transactional(readOnly = true)
    public List<OpdFollowUpRow> listDueFollowUps(LocalDate fromDate, LocalDate toDate) {
        LocalDate today = appClock.today();
        LocalDate from = fromDate != null ? fromDate : today.minusDays(7);
        LocalDate to = toDate != null ? toDate : today.plusDays(14);
        List<OpdVisit> visits = visitRepository.findByFollowUpDateBetweenOrderByFollowUpDateAsc(from, to);

        List<OpdFollowUpRow> rows = new ArrayList<>();
        for (OpdVisit v : visits) {
            if ("CANCELLED".equalsIgnoreCase(v.getStatus())) continue;
            OpdConsultation c = consultationRepository.findByVisitId(v.getId()).orElse(null);
            String diag = c != null && c.getFinalDiagnosis() != null && !c.getFinalDiagnosis().isBlank()
                    ? c.getFinalDiagnosis()
                    : (c != null && c.getProvisionalDiagnosis() != null ? c.getProvisionalDiagnosis() : v.getChiefComplaint());
            long daysUntil = ChronoUnit.DAYS.between(today, v.getFollowUpDate());
            rows.add(new OpdFollowUpRow(
                    v.getId(), v.getVisitNumber(), v.getPatientId(),
                    v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(),
                    v.getDoctorName(), v.getDepartmentName(),
                    v.getVisitDate(), v.getFollowUpDate(), daysUntil,
                    diag, c != null ? c.getFollowUpNotes() : null
            ));
        }
        return rows;
    }

    // ==================== LONGITUDINAL PATIENT HISTORY ====================

    @Transactional(readOnly = true)
    public List<PatientHistoryVisitResponse> getPatientHistory(Long patientId) {
        List<OpdVisit> visits = visitRepository.findByPatientIdOrderByVisitDateDescIdDesc(patientId);
        if (visits.isEmpty()) return List.of();
        List<Long> ids = visits.stream().map(OpdVisit::getId).toList();
        Map<Long, OpdVital> vitalMap = new HashMap<>();
        for (OpdVital vt : vitalRepository.findByVisitIdInOrderByRecordedAtDesc(ids)) {
            vitalMap.putIfAbsent(vt.getVisitId(), vt);
        }
        List<PatientHistoryVisitResponse> result = new ArrayList<>();
        for (OpdVisit v : visits) {
            OpdConsultation c = consultationRepository.findByVisitId(v.getId()).orElse(null);
            OpdVital vt = vitalMap.get(v.getId());
            OpdVitalResponse vr = vt == null ? null : new OpdVitalResponse(
                    vt.getId(), vt.getVisitId(), vt.getBpSystolic(), vt.getBpDiastolic(), vt.getPulseBpm(),
                    vt.getTemperatureC(), vt.getSpo2Percent(), vt.getRespiratoryRate(), vt.getWeightKg(),
                    vt.getHeightCm(), vt.getBmi(), vt.getBloodSugarMgdl(), vt.getPainScore(),
                    vt.getAllergies(), vt.getTriageNotes(), vt.getRecordedBy(), vt.getRecordedAt()
            );
            result.add(new PatientHistoryVisitResponse(
                    v.getId(), v.getVisitNumber(), v.getVisitDate(),
                    v.getDoctorName(), v.getDepartmentName(), v.getStatus(),
                    c != null && c.getChiefComplaint() != null ? c.getChiefComplaint() : v.getChiefComplaint(),
                    c != null && c.getFinalDiagnosis() != null ? c.getFinalDiagnosis()
                            : (c != null ? c.getProvisionalDiagnosis() : null),
                    c != null ? c.getIcd10Code() : null,
                    c != null ? c.getClinicalPlan() : null,
                    c != null && c.getFollowUpDate() != null ? c.getFollowUpDate() : v.getFollowUpDate(),
                    vr
            ));
        }
        return result;
    }

    private static ClinicalTemplateResponse toTemplateResponse(OpdClinicalTemplate t) {
        return new ClinicalTemplateResponse(
                t.getId(), t.getName(), t.getSpecialty(),
                t.getChiefComplaint(), t.getHistoryOfPresentIllness(), t.getPhysicalExamination(),
                t.getProvisionalDiagnosis(), t.getFinalDiagnosis(), t.getIcd10Code(),
                t.getClinicalPlan(), t.getDietAndLifestyleAdvice(), t.getDefaultFollowUpDays()
        );
    }
}
