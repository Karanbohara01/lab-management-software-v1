package np.com.lims.hmis;

import np.com.lims.dental.entity.DentalTreatmentSession;
import np.com.lims.dental.entity.DentalVisit;
import np.com.lims.dental.repository.DentalTreatmentSessionRepository;
import np.com.lims.dental.repository.DentalVisitRepository;
import np.com.lims.dermatology.entity.DermProcedureSession;
import np.com.lims.dermatology.entity.DermVisit;
import np.com.lims.dermatology.repository.DermProcedureSessionRepository;
import np.com.lims.dermatology.repository.DermVisitRepository;
import np.com.lims.hmis.HmisReportDtos.AgeGenderRow;
import np.com.lims.hmis.HmisReportDtos.DiagnosticServiceRow;
import np.com.lims.hmis.HmisReportDtos.ImpoverishedCitizenRow;
import np.com.lims.hmis.HmisReportDtos.IpdOutcomeSummary;
import np.com.lims.hmis.HmisReportDtos.LabDepartmentRow;
import np.com.lims.hmis.HmisReportDtos.MonthlyReportResponse;
import np.com.lims.hmis.HmisReportDtos.MorbidityRow;
import np.com.lims.hmis.HmisReportDtos.OrcFchvRow;
import np.com.lims.hmis.HmisReportDtos.ReferralRow;
import np.com.lims.hmis.HmisReportDtos.SpecialtyBreakdownRow;
import np.com.lims.ipd.entity.IpdAdmission;
import np.com.lims.ipd.entity.IpdBed;
import np.com.lims.ipd.repository.IpdAdmissionRepository;
import np.com.lims.ipd.repository.IpdBedRepository;
import np.com.lims.opd.entity.OpdProcedureOrder;
import np.com.lims.opd.entity.OpdVisit;
import np.com.lims.opd.repository.OpdProcedureOrderRepository;
import np.com.lims.opd.repository.OpdVisitRepository;
import np.com.lims.order.LabOrderRepository;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.LabOrderItem;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.physiotherapy.entity.PhysioSession;
import np.com.lims.physiotherapy.entity.PhysioVisit;
import np.com.lims.physiotherapy.repository.PhysioSessionRepository;
import np.com.lims.physiotherapy.repository.PhysioVisitRepository;
import np.com.lims.radiology.entity.RadiologyOrder;
import np.com.lims.radiology.entity.RadiologyOrderItem;
import np.com.lims.radiology.repository.RadiologyOrderRepository;
import np.com.lims.settings.LaboratoryProfileService;
import np.com.lims.settings.entity.LaboratoryProfile;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.Period;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * Auto-aggregates Nepal Government HMIS 9.4 (Monthly Hospital Services Report) directly from live
 * clinical modules (OPD, IPD, Radiology, Pathology Lab, Minor Procedures, Physiotherapy, Dental,
 * Dermatology). All queries are tenant-filtered by Hibernate's tenantFilter.
 */
@Service
public class HmisReportService {

    private static final ZoneId NEPAL_ZONE = ZoneId.of("Asia/Kathmandu");

    private static final String[] AGE_BANDS = {
            "0 - 9 Years",
            "10 - 14 Years",
            "15 - 19 Years",
            "20 - 59 Years",
            "60 - 69 Years",
            ">= 70 Years"
    };

    private static final List<String[]> DIAGNOSTIC_DEFS = List.of(
            new String[]{"XRAY", "X-ray", "Number"},
            new String[]{"USG", "Ultrasonogram (USG)", "Number"},
            new String[]{"ECHO", "Echocardiogram (Echo)", "Number"},
            new String[]{"EEG", "Electro Encephalo Gram (EEG)", "Number"},
            new String[]{"ECG", "Electrocardiogram (ECG)", "Number"},
            new String[]{"TMT", "Treadmill (TMT)", "Number"},
            new String[]{"CT", "Computed Tomographic (CT) Scan", "Number"},
            new String[]{"MRI", "Magnetic Resonance Imaging (MRI)", "Number"},
            new String[]{"ENDOSCOPY", "Endoscopy", "Persons"},
            new String[]{"COLONOSCOPY", "Colonoscopy", "Persons"},
            new String[]{"BRONCHOSCOPY", "Bronchoscopy", "Persons"},
            new String[]{"NUCLEAR", "Nuclear Medicine", "Persons"},
            new String[]{"MAMMOGRAM", "Mammogram", "Persons"},
            new String[]{"CYSTOSCOPY", "Cystoscopy", "Persons"},
            new String[]{"DEXA", "DEXA Scan", "Persons"},
            new String[]{"DTPA", "DTPA Scan", "Persons"},
            new String[]{"ECT", "Electroconvulsive Therapy (ECT)", "Persons"},
            new String[]{"TMS", "Transcranial Magnetic Simulation (TMS)", "Persons"},
            new String[]{"LAB", "Total Laboratory Services Provided", "Persons"},
            new String[]{"OTHERS", "Others (if any)", "Persons"}
    );

    private static final List<String> IMPOVERISHED_CONDITIONS = List.of(
            "Heart",
            "Kidney",
            "Cancer",
            "Head Injury",
            "Spinal Injury",
            "Alzheimer",
            "Parkinson",
            "Sickle Cell Anaemia"
    );

    private static final List<String> ORC_CATEGORIES = List.of(
            "Outreach Clinic",
            "Immunization Clinic",
            "Immunization Session",
            "Hygiene Promotion Session",
            "FCHV"
    );

    private final LaboratoryProfileService laboratoryProfileService;
    private final PatientRepository patientRepository;
    private final OpdVisitRepository opdVisitRepository;
    private final OpdProcedureOrderRepository opdProcedureOrderRepository;
    private final IpdBedRepository ipdBedRepository;
    private final IpdAdmissionRepository ipdAdmissionRepository;
    private final RadiologyOrderRepository radiologyOrderRepository;
    private final LabOrderRepository labOrderRepository;
    private final PhysioVisitRepository physioVisitRepository;
    private final PhysioSessionRepository physioSessionRepository;
    private final DentalVisitRepository dentalVisitRepository;
    private final DentalTreatmentSessionRepository dentalTreatmentRepository;
    private final DermVisitRepository dermVisitRepository;
    private final DermProcedureSessionRepository dermProcedureRepository;

    public HmisReportService(LaboratoryProfileService laboratoryProfileService,
                             PatientRepository patientRepository,
                             OpdVisitRepository opdVisitRepository,
                             OpdProcedureOrderRepository opdProcedureOrderRepository,
                             IpdBedRepository ipdBedRepository,
                             IpdAdmissionRepository ipdAdmissionRepository,
                             RadiologyOrderRepository radiologyOrderRepository,
                             LabOrderRepository labOrderRepository,
                             PhysioVisitRepository physioVisitRepository,
                             PhysioSessionRepository physioSessionRepository,
                             DentalVisitRepository dentalVisitRepository,
                             DentalTreatmentSessionRepository dentalTreatmentRepository,
                             DermVisitRepository dermVisitRepository,
                             DermProcedureSessionRepository dermProcedureRepository) {
        this.laboratoryProfileService = laboratoryProfileService;
        this.patientRepository = patientRepository;
        this.opdVisitRepository = opdVisitRepository;
        this.opdProcedureOrderRepository = opdProcedureOrderRepository;
        this.ipdBedRepository = ipdBedRepository;
        this.ipdAdmissionRepository = ipdAdmissionRepository;
        this.radiologyOrderRepository = radiologyOrderRepository;
        this.labOrderRepository = labOrderRepository;
        this.physioVisitRepository = physioVisitRepository;
        this.physioSessionRepository = physioSessionRepository;
        this.dentalVisitRepository = dentalVisitRepository;
        this.dentalTreatmentRepository = dentalTreatmentRepository;
        this.dermVisitRepository = dermVisitRepository;
        this.dermProcedureRepository = dermProcedureRepository;
    }

    @Transactional(readOnly = true)
    public MonthlyReportResponse generate(LocalDate from, LocalDate to) {
        LocalDate effectiveTo = to != null ? to : LocalDate.now(NEPAL_ZONE);
        LocalDate effectiveFrom = from != null ? from : effectiveTo.withDayOfMonth(1);
        if (effectiveFrom.isAfter(effectiveTo)) {
            LocalDate tmp = effectiveFrom;
            effectiveFrom = effectiveTo;
            effectiveTo = tmp;
        }

        Instant fromInstant = effectiveFrom.atStartOfDay(NEPAL_ZONE).toInstant();
        Instant toInstant = effectiveTo.plusDays(1).atStartOfDay(NEPAL_ZONE).toInstant().minusNanos(1);

        LaboratoryProfile profile = null;
        try {
            profile = laboratoryProfileService.require();
        } catch (Exception ignored) {
        }

        // 1. Beds & Inpatient Admissions
        List<IpdBed> activeBeds = ipdBedRepository.findByIsActiveTrueOrderByBedNumberAsc();
        int operationalIpdBeds = 0;
        int emergencyBeds = 0;
        for (IpdBed b : activeBeds) {
            String wardName = (b.getWard() != null && b.getWard().getName() != null) ? b.getWard().getName().toUpperCase() : "";
            String wardType = (b.getWard() != null && b.getWard().getCategory() != null) ? b.getWard().getCategory().toUpperCase() : "";
            if (wardName.contains("EMERGENCY") || wardName.contains("ER ") || wardType.contains("EMERGENCY")) {
                emergencyBeds++;
            } else {
                operationalIpdBeds++;
            }
        }

        List<IpdAdmission> admissions = ipdAdmissionRepository.findByAdmissionDateBetween(fromInstant, toInstant)
                .stream()
                .filter(a -> !"CANCELLED".equalsIgnoreCase(a.getStatus()))
                .toList();
        int totalPatientsAdmitted = admissions.size();
        int totalInpatientDays = 0;
        for (IpdAdmission a : admissions) {
            LocalDate admDay = a.getAdmissionDate() != null
                    ? a.getAdmissionDate().atZone(NEPAL_ZONE).toLocalDate()
                    : effectiveFrom;
            LocalDate disDay = a.getDischargeDate() != null
                    ? a.getDischargeDate().atZone(NEPAL_ZONE).toLocalDate()
                    : effectiveTo;
            LocalDate endClamped = disDay.isAfter(effectiveTo) ? effectiveTo : disDay;
            long days = Math.max(1L, ChronoUnit.DAYS.between(admDay, endClamped));
            totalInpatientDays += (int) days;
        }

        // 2. Collect all clinical visits across OPD + Physio + Dental + Dermatology for Age x Gender matrix
        List<OpdVisit> opdVisits = opdVisitRepository.findByVisitDateBetweenOrderByVisitDateAscIdAsc(effectiveFrom, effectiveTo)
                .stream().filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus())).toList();
        List<PhysioVisit> physioVisits = physioVisitRepository.findByVisitDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus())).toList();
        List<DentalVisit> dentalVisits = dentalVisitRepository.findByVisitDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus())).toList();
        List<DermVisit> dermVisits = dermVisitRepository.findByVisitDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(v -> !"CANCELLED".equalsIgnoreCase(v.getStatus())).toList();

        Set<Long> patientIds = new HashSet<>();
        opdVisits.forEach(v -> { if (v.getPatientId() != null) patientIds.add(v.getPatientId()); });
        physioVisits.forEach(v -> { if (v.getPatientId() != null) patientIds.add(v.getPatientId()); });
        dentalVisits.forEach(v -> { if (v.getPatientId() != null) patientIds.add(v.getPatientId()); });
        dermVisits.forEach(v -> { if (v.getPatientId() != null) patientIds.add(v.getPatientId()); });
        admissions.forEach(a -> { if (a.getPatientId() != null) patientIds.add(a.getPatientId()); });

        Map<Long, Patient> patientMap = new HashMap<>();
        if (!patientIds.isEmpty()) {
            patientRepository.findAllById(patientIds).forEach(p -> patientMap.put(p.getId(), p));
        }

        // [bandIndex][0=newF, 1=newM, 2=totF, 3=totM, 4=erF, 5=erM]
        int[][] matrix = new int[AGE_BANDS.length][6];

        for (OpdVisit v : opdVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            int band = resolveAgeBand(p, v.getPatientAgeGender(), v.getVisitDate());
            boolean female = isFemale(p, v.getPatientAgeGender());
            boolean isNew = "NEW".equalsIgnoreCase(v.getVisitType()) || v.getVisitType() == null;
            boolean isEr = "EMERGENCY".equalsIgnoreCase(v.getVisitType()) || "EMERGENCY".equalsIgnoreCase(v.getTriagePriority());
            tallyVisit(matrix, band, female, isNew, isEr);
        }
        for (PhysioVisit v : physioVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            int band = resolveAgeBand(p, v.getPatientAgeGender(), v.getVisitDate());
            boolean female = isFemale(p, v.getPatientAgeGender());
            boolean isNew = v.getVisitType() == null || v.getVisitType().toUpperCase().contains("NEW");
            tallyVisit(matrix, band, female, isNew, false);
        }
        for (DentalVisit v : dentalVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            int band = resolveAgeBand(p, v.getPatientAgeGender(), v.getVisitDate());
            boolean female = isFemale(p, v.getPatientAgeGender());
            boolean isNew = !"FOLLOW_UP".equalsIgnoreCase(v.getVisitType());
            tallyVisit(matrix, band, female, isNew, "EMERGENCY".equalsIgnoreCase(v.getVisitType()));
        }
        for (DermVisit v : dermVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            int band = resolveAgeBand(p, v.getPatientAgeGender(), v.getVisitDate());
            boolean female = isFemale(p, v.getPatientAgeGender());
            boolean isNew = !"FOLLOW_UP".equalsIgnoreCase(v.getVisitType());
            tallyVisit(matrix, band, female, isNew, false);
        }

        List<LabOrder> labOrders = labOrderRepository.findByOrderedAtBetween(fromInstant, toInstant)
                .stream().filter(o -> o.getStatus() != OrderStatus.CANCELLED).toList();

        // Standalone Pathology Labs have no OPD/Specialty visits — tally lab patients into the Age x Gender matrix
        if (opdVisits.isEmpty() && physioVisits.isEmpty() && dentalVisits.isEmpty() && dermVisits.isEmpty()) {
            Set<Long> seenLabPatients = new HashSet<>();
            for (LabOrder ord : labOrders) {
                Patient p = ord.getPatient();
                LocalDate d = ord.getOrderedAt() != null
                        ? ord.getOrderedAt().atZone(NEPAL_ZONE).toLocalDate()
                        : effectiveTo;
                int band = resolveAgeBand(p, null, d);
                boolean female = isFemale(p, null);
                boolean isNew = p == null || seenLabPatients.add(p.getId());
                tallyVisit(matrix, band, female, isNew, false);
            }
        }

        List<AgeGenderRow> ageGenderRows = new ArrayList<>();
        for (int i = 0; i < AGE_BANDS.length; i++) {
            ageGenderRows.add(new AgeGenderRow(
                    AGE_BANDS[i],
                    matrix[i][0], matrix[i][1],
                    matrix[i][2], matrix[i][3],
                    matrix[i][4], matrix[i][5]
            ));
        }

        // 3. Diagnostic / Other Services (20 official rows)
        Map<String, Integer> diagCounts = new LinkedHashMap<>();
        for (String[] def : DIAGNOSTIC_DEFS) {
            diagCounts.put(def[0], 0);
        }

        List<RadiologyOrder> radOrders = radiologyOrderRepository.findByCreatedAtBetween(fromInstant, toInstant)
                .stream().filter(o -> !"CANCELLED".equalsIgnoreCase(o.getStatus())).toList();
        for (RadiologyOrder ord : radOrders) {
            if (ord.getItems() == null) continue;
            for (RadiologyOrderItem item : ord.getItems()) {
                if ("CANCELLED".equalsIgnoreCase(item.getStatus())) continue;
                String bucket = classifyDiagnostic(item.getModalityCode(), item.getProcedureName());
                diagCounts.merge(bucket, 1, Integer::sum);
            }
        }

        List<OpdProcedureOrder> procOrders = opdProcedureOrderRepository.findByOrderDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(p -> !"CANCELLED".equalsIgnoreCase(p.getStatus())).toList();
        for (OpdProcedureOrder p : procOrders) {
            String bucket = classifyDiagnostic(p.getProcedureCode(), p.getProcedureName());
            int qty = Math.max(1, p.getQuantity());
            diagCounts.merge(bucket, qty, Integer::sum);
        }

        diagCounts.put("LAB", labOrders.size());

        List<PhysioSession> physioSessions = physioSessionRepository.findBySessionDateBetweenOrderBySessionDateDescIdDesc(effectiveFrom, effectiveTo)
                .stream().filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus())).toList();
        List<DentalTreatmentSession> dentalSessions = dentalTreatmentRepository.findByScheduledDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus())).toList();
        List<DermProcedureSession> dermSessions = dermProcedureRepository.findByScheduledDateBetween(effectiveFrom, effectiveTo)
                .stream().filter(s -> !"CANCELLED".equalsIgnoreCase(s.getStatus())).toList();
        int specialtyOthers = physioSessions.size() + dentalSessions.size() + dermSessions.size();
        diagCounts.merge("OTHERS", specialtyOthers, Integer::sum);

        List<DiagnosticServiceRow> diagnosticServices = new ArrayList<>();
        for (String[] def : DIAGNOSTIC_DEFS) {
            diagnosticServices.add(new DiagnosticServiceRow(def[0], def[1], def[2], diagCounts.getOrDefault(def[0], 0)));
        }

        // 4. Impoverished Citizen Free Services (editable, defaults 0)
        List<ImpoverishedCitizenRow> impoverishedRows = IMPOVERISHED_CONDITIONS.stream()
                .map(c -> new ImpoverishedCitizenRow(c, 0, 0))
                .toList();

        // 5. ORC Clinics / FCHV (editable, defaults 0)
        List<OrcFchvRow> orcRows = ORC_CATEGORIES.stream()
                .map(c -> new OrcFchvRow(c, 0, 0, 0))
                .toList();

        // 6. Referrals Matrix + IPD Discharge Outcomes & Hospital KPIs (BOR, ALOS, Mortality)
        int refOutIpdF = 0;
        int refOutIpdM = 0;
        int currentlyAdmitted = 0;
        int dischargedRecovered = 0;
        int transferredReferred = 0;
        int lama = 0;
        int absconded = 0;
        int deathUnder48h = 0;
        int deathOver48h = 0;
        for (IpdAdmission a : admissions) {
            String st = a.getStatus() != null ? a.getStatus().toUpperCase() : "";
            switch (st) {
                case "ADMITTED" -> currentlyAdmitted++;
                case "DISCHARGED" -> dischargedRecovered++;
                case "TRANSFERRED" -> {
                    transferredReferred++;
                    Patient p = a.getPatientId() != null ? patientMap.get(a.getPatientId()) : null;
                    if (isFemale(p, a.getPatientAgeGender())) refOutIpdF++;
                    else refOutIpdM++;
                }
                case "DISCHARGED_ON_REQUEST_LAMA", "LAMA" -> lama++;
                case "ABSCONDED" -> absconded++;
                case "DECEASED" -> {
                    long hours = (a.getAdmissionDate() != null && a.getDischargeDate() != null)
                            ? ChronoUnit.HOURS.between(a.getAdmissionDate(), a.getDischargeDate())
                            : 72L;
                    if (hours < 48L) deathUnder48h++;
                    else deathOver48h++;
                }
                default -> dischargedRecovered++;
            }
        }
        long periodDays = Math.max(1L, ChronoUnit.DAYS.between(effectiveFrom, effectiveTo) + 1L);
        double borPct = operationalIpdBeds > 0
                ? Math.round((totalInpatientDays * 1000.0) / (operationalIpdBeds * periodDays)) / 10.0
                : 0.0;
        double alos = totalPatientsAdmitted > 0
                ? Math.round((totalInpatientDays * 10.0) / totalPatientsAdmitted) / 10.0
                : 0.0;
        int totalExits = dischargedRecovered + transferredReferred + lama + absconded + deathUnder48h + deathOver48h;
        double mortalityPct = totalExits > 0
                ? Math.round(((deathUnder48h + deathOver48h) * 1000.0) / totalExits) / 10.0
                : 0.0;
        IpdOutcomeSummary ipdOutcomes = new IpdOutcomeSummary(
                currentlyAdmitted, dischargedRecovered, transferredReferred, lama, absconded,
                deathUnder48h, deathOver48h, borPct, alos, mortalityPct
        );

        List<ReferralRow> referralRows = List.of(
                new ReferralRow("Female", 0, 0, refOutIpdF, 0),
                new ReferralRow("Male", 0, 0, refOutIpdM, 0)
        );

        // 7. Pathology & Laboratory Department-Wise HMIS Tally
        Map<String, int[]> labDeptCounts = new LinkedHashMap<>();
        Map<String, Set<Long>> labDeptFemaleIds = new HashMap<>();
        Map<String, Set<Long>> labDeptMaleIds = new HashMap<>();
        for (LabOrder ord : labOrders) {
            if (ord.getItems() == null) continue;
            Patient p = ord.getPatient();
            boolean fem = isFemale(p, null);
            Long pid = p != null ? p.getId() : ord.getId();
            for (LabOrderItem it : ord.getItems()) {
                String dept = (it.getDepartmentName() != null && !it.getDepartmentName().isBlank())
                        ? it.getDepartmentName().trim()
                        : "General Pathology";
                labDeptCounts.computeIfAbsent(dept, k -> new int[]{0})[0] += Math.max(1, it.getQuantity());
                if (fem) {
                    labDeptFemaleIds.computeIfAbsent(dept, k -> new HashSet<>()).add(pid);
                } else {
                    labDeptMaleIds.computeIfAbsent(dept, k -> new HashSet<>()).add(pid);
                }
            }
        }
        List<LabDepartmentRow> labDepartments = labDeptCounts.entrySet().stream()
                .sorted((a, b) -> Integer.compare(b.getValue()[0], a.getValue()[0]))
                .map(e -> {
                    int f = labDeptFemaleIds.getOrDefault(e.getKey(), Set.of()).size();
                    int m = labDeptMaleIds.getOrDefault(e.getKey(), Set.of()).size();
                    return new LabDepartmentRow(e.getKey(), e.getValue()[0], f, m, f + m);
                })
                .toList();

        // 8. Top Clinical Morbidity / Diagnosis Tally across OPD, Physio, Dental & Dermatology
        Map<String, int[]> morbidityMap = new HashMap<>();
        Map<String, String> morbidityDisplay = new HashMap<>();
        for (OpdVisit v : opdVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            tallyMorbidity(morbidityMap, morbidityDisplay, v.getChiefComplaint(), isFemale(p, v.getPatientAgeGender()));
        }
        for (IpdAdmission a : admissions) {
            Patient p = a.getPatientId() != null ? patientMap.get(a.getPatientId()) : null;
            tallyMorbidity(morbidityMap, morbidityDisplay, a.getAdmittingDiagnosis(), isFemale(p, a.getPatientAgeGender()));
        }
        for (PhysioVisit v : physioVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            tallyMorbidity(morbidityMap, morbidityDisplay, v.getDiagnosis(), isFemale(p, v.getPatientAgeGender()));
        }
        for (DentalVisit v : dentalVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            tallyMorbidity(morbidityMap, morbidityDisplay, v.getDiagnosis(), isFemale(p, v.getPatientAgeGender()));
        }
        for (DermVisit v : dermVisits) {
            Patient p = v.getPatientId() != null ? patientMap.get(v.getPatientId()) : null;
            tallyMorbidity(morbidityMap, morbidityDisplay, v.getDiagnosis(), isFemale(p, v.getPatientAgeGender()));
        }
        List<MorbidityRow> topMorbidity = morbidityMap.entrySet().stream()
                .sorted((a, b) -> Integer.compare(b.getValue()[0] + b.getValue()[1], a.getValue()[0] + a.getValue()[1]))
                .limit(15)
                .map(e -> new MorbidityRow(
                        morbidityDisplay.getOrDefault(e.getKey(), e.getKey()),
                        e.getValue()[0],
                        e.getValue()[1],
                        e.getValue()[0] + e.getValue()[1]
                ))
                .toList();

        // 9. Specialty Breakdown (for Polyclinics, Physio, Dental, Dermatology, Pathology & Hospitals)
        List<SpecialtyBreakdownRow> specialtyBreakdown = new ArrayList<>();
        if (!opdVisits.isEmpty() || !procOrders.isEmpty()) {
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Outpatient (OPD) & Minor Procedures", opdVisits.size(), procOrders.size(), opdVisits.size() + procOrders.size()));
        }
        if (!physioVisits.isEmpty() || !physioSessions.isEmpty()) {
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Physiotherapy & Rehabilitation", physioVisits.size(), physioSessions.size(), physioVisits.size() + physioSessions.size()));
        }
        if (!dentalVisits.isEmpty() || !dentalSessions.isEmpty()) {
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Dental & Oral Surgery", dentalVisits.size(), dentalSessions.size(), dentalVisits.size() + dentalSessions.size()));
        }
        if (!dermVisits.isEmpty() || !dermSessions.isEmpty()) {
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Dermatology & Laser Aesthetics", dermVisits.size(), dermSessions.size(), dermVisits.size() + dermSessions.size()));
        }
        if (!labOrders.isEmpty()) {
            int totalLabTests = labDepartments.stream().mapToInt(LabDepartmentRow::totalTests).sum();
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Pathology & Clinical Laboratory", labOrders.size(), totalLabTests, labOrders.size()));
        }
        if (!radOrders.isEmpty()) {
            int radStudies = radOrders.stream().mapToInt(o -> o.getItems() != null ? o.getItems().size() : 0).sum();
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Radiology & Imaging", radOrders.size(), radStudies, radOrders.size()));
        }
        if (totalPatientsAdmitted > 0) {
            specialtyBreakdown.add(new SpecialtyBreakdownRow("Inpatient (IPD) Admissions", totalPatientsAdmitted, totalInpatientDays, totalPatientsAdmitted));
        }

        String autoFacilityType = (operationalIpdBeds > 0 || totalPatientsAdmitted > 0)
                ? "General / Private Hospital"
                : (!opdVisits.isEmpty())
                    ? "Polyclinic / Day-Care Center"
                    : (!physioVisits.isEmpty() || !physioSessions.isEmpty())
                        ? "Physiotherapy & Rehabilitation Clinic"
                        : (!dentalVisits.isEmpty() || !dentalSessions.isEmpty())
                            ? "Dental & Oral Surgery Clinic"
                            : (!dermVisits.isEmpty() || !dermSessions.isEmpty())
                                ? "Dermatology & Laser Clinic"
                                : "Pathology & Diagnostic Laboratory";

        String fy = estimateNepaliFiscalYear(effectiveTo);
        return new MonthlyReportResponse(
                profile != null ? profile.getName() : "Hospital / Clinic",
                profile != null ? profile.getAddressLine() : "",
                autoFacilityType,
                profile != null && profile.getPanNumber() != null ? profile.getPanNumber() : "",
                fy,
                effectiveFrom,
                effectiveTo,
                operationalIpdBeds + emergencyBeds,
                operationalIpdBeds,
                emergencyBeds,
                totalPatientsAdmitted,
                totalInpatientDays,
                ageGenderRows,
                diagnosticServices,
                impoverishedRows,
                orcRows,
                referralRows,
                ipdOutcomes,
                labDepartments,
                topMorbidity,
                specialtyBreakdown
        );
    }

    private static void tallyMorbidity(Map<String, int[]> counts, Map<String, String> display, String rawDiag, boolean female) {
        if (rawDiag == null || rawDiag.isBlank()) return;
        String clean = rawDiag.trim();
        if (clean.length() > 80) clean = clean.substring(0, 80).trim();
        String key = clean.toLowerCase();
        display.putIfAbsent(key, clean);
        counts.computeIfAbsent(key, k -> new int[]{0, 0})[female ? 0 : 1]++;
    }

    private static void tallyVisit(int[][] matrix, int band, boolean female, boolean isNew, boolean isEr) {
        if (isEr) {
            matrix[band][female ? 4 : 5]++;
        } else {
            if (isNew) {
                matrix[band][female ? 0 : 1]++;
            }
            matrix[band][female ? 2 : 3]++;
        }
    }

    private static int resolveAgeBand(Patient p, String ageGenderText, LocalDate refDate) {
        int age = -1;
        if (p != null && p.getDateOfBirth() != null) {
            age = Period.between(p.getDateOfBirth(), refDate != null ? refDate : LocalDate.now()).getYears();
        } else if (ageGenderText != null && !ageGenderText.isBlank()) {
            java.util.regex.Matcher m = java.util.regex.Pattern.compile("(\\d{1,3})").matcher(ageGenderText);
            if (m.find()) {
                try {
                    age = Integer.parseInt(m.group(1));
                } catch (NumberFormatException ignored) {
                }
            }
        }
        if (age < 0) return 3; // Default to 20-59 adult band if DOB missing
        if (age <= 9) return 0;
        if (age <= 14) return 1;
        if (age <= 19) return 2;
        if (age <= 59) return 3;
        if (age <= 69) return 4;
        return 5;
    }

    private static boolean isFemale(Patient p, String ageGenderText) {
        if (p != null && p.getGender() != null) {
            return "FEMALE".equalsIgnoreCase(p.getGender().name());
        }
        if (ageGenderText != null) {
            String u = ageGenderText.toUpperCase();
            return u.contains("FEMALE") || u.endsWith("/ F") || u.endsWith("/F");
        }
        return false;
    }

    private static String classifyDiagnostic(String code, String name) {
        String s = ((code != null ? code : "") + " " + (name != null ? name : "")).toUpperCase();
        if (s.contains("X-RAY") || s.contains("XRAY") || s.startsWith("XR ") || s.contains(" XR")) return "XRAY";
        if (s.contains("USG") || s.contains("ULTRASOUND") || s.contains("ULTRASONO")) return "USG";
        if (s.contains("ECHO")) return "ECHO";
        if (s.contains("EEG") || s.contains("ENCEPHALO")) return "EEG";
        if (s.contains("ECG") || s.contains("EKG") || s.contains("ELECTROCARDIO")) return "ECG";
        if (s.contains("TMT") || s.contains("TREADMILL")) return "TMT";
        if (s.contains("CT ") || s.startsWith("CT-") || s.contains("CT SCAN") || s.contains("TOMOGRAPH")) return "CT";
        if (s.contains("MRI") || s.contains("MAGNETIC RESONANCE")) return "MRI";
        if (s.contains("ENDOSCOP")) return "ENDOSCOPY";
        if (s.contains("COLONOSCOP")) return "COLONOSCOPY";
        if (s.contains("BRONCHOSCOP")) return "BRONCHOSCOPY";
        if (s.contains("NUCLEAR")) return "NUCLEAR";
        if (s.contains("MAMMO")) return "MAMMOGRAM";
        if (s.contains("CYSTOSCOP")) return "CYSTOSCOPY";
        if (s.contains("DEXA")) return "DEXA";
        if (s.contains("DTPA")) return "DTPA";
        if (s.contains("ECT") || s.contains("ELECTROCONVULSIVE")) return "ECT";
        if (s.contains("TMS") || s.contains("TRANSCRANIAL")) return "TMS";
        return "OTHERS";
    }

    private static String estimateNepaliFiscalYear(LocalDate d) {
        int bsYear = d.getYear() + 57;
        // Shrawan starts around mid-July (July 16)
        boolean beforeShrawan = d.getMonthValue() < 7 || (d.getMonthValue() == 7 && d.getDayOfMonth() < 16);
        int startBs = beforeShrawan ? bsYear - 1 : bsYear;
        return startBs + "/" + String.format("%02d", (startBs + 1) % 100);
    }
}
