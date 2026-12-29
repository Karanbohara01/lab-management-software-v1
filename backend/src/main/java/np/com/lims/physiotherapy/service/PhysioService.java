package np.com.lims.physiotherapy.service;

import np.com.lims.accounting.service.AccountingBridgeService;
import np.com.lims.billing.InvoiceService;
import np.com.lims.billing.dto.BillingDtos;
import np.com.lims.billing.entity.Invoice;
import np.com.lims.billing.entity.PaymentMethod;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.order.entity.DiscountType;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.physiotherapy.dto.PhysioDtos.*;
import np.com.lims.physiotherapy.entity.PhysioModalityCatalog;
import np.com.lims.physiotherapy.entity.PhysioSession;
import np.com.lims.physiotherapy.entity.PhysioSessionItem;
import np.com.lims.physiotherapy.entity.PhysioTherapistPayout;
import np.com.lims.physiotherapy.entity.PhysioTreatmentPlan;
import np.com.lims.physiotherapy.entity.PhysioVisit;
import np.com.lims.physiotherapy.repository.PhysioModalityCatalogRepository;
import np.com.lims.physiotherapy.repository.PhysioSessionRepository;
import np.com.lims.physiotherapy.repository.PhysioTherapistPayoutRepository;
import np.com.lims.physiotherapy.repository.PhysioTreatmentPlanRepository;
import np.com.lims.physiotherapy.repository.PhysioVisitRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PhysioService {

    private static final String MODULE = "PHYSIOTHERAPY";

    private final PhysioModalityCatalogRepository catalogRepository;
    private final PhysioVisitRepository visitRepository;
    private final PhysioTreatmentPlanRepository planRepository;
    private final PhysioSessionRepository sessionRepository;
    private final PhysioTherapistPayoutRepository payoutRepository;
    private final PatientRepository patientRepository;
    private final InvoiceService invoiceService;
    private final SequenceService sequenceService;
    private final AccountingBridgeService accountingBridgeService;
    private final AuditService auditService;

    public PhysioService(
            PhysioModalityCatalogRepository catalogRepository,
            PhysioVisitRepository visitRepository,
            PhysioTreatmentPlanRepository planRepository,
            PhysioSessionRepository sessionRepository,
            PhysioTherapistPayoutRepository payoutRepository,
            PatientRepository patientRepository,
            InvoiceService invoiceService,
            SequenceService sequenceService,
            AccountingBridgeService accountingBridgeService,
            AuditService auditService) {
        this.catalogRepository = catalogRepository;
        this.visitRepository = visitRepository;
        this.planRepository = planRepository;
        this.sessionRepository = sessionRepository;
        this.payoutRepository = payoutRepository;
        this.patientRepository = patientRepository;
        this.invoiceService = invoiceService;
        this.sequenceService = sequenceService;
        this.accountingBridgeService = accountingBridgeService;
        this.auditService = auditService;
    }

    // ---- Dashboard Stats ----

    @Transactional(readOnly = true)
    public DashboardStats getStats() {
        LocalDate today = LocalDate.now();
        List<PhysioVisit> todayVisits = visitRepository.findByVisitDateOrderByTokenNumberAscIdDesc(today);
        List<PhysioSession> todaySessions = sessionRepository.findBySessionDateOrderByIdDesc(today);
        List<PhysioTreatmentPlan> activePlans = planRepository.findByStatusOrderByStartDateDescIdDesc("ACTIVE");

        long waiting = todayVisits.stream()
                .filter(v -> "WAITING".equals(v.getStatus()) || "IN_ASSESSMENT".equals(v.getStatus()))
                .count();
        BigDecimal visitRev = todayVisits.stream()
                .filter(v -> !"CANCELLED".equals(v.getStatus()))
                .map(v -> nvl(v.getPaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal sessRev = todaySessions.stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()))
                .map(s -> nvl(s.getPaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long todayHomeVisits = todaySessions.stream()
                .filter(s -> !"CANCELLED".equals(s.getStatus()) && "HOME_VISIT".equalsIgnoreCase(s.getCareSetting()))
                .count();
        BigDecimal planRev = activePlans.stream()
                .filter(p -> "PREPAID_PACKAGE".equalsIgnoreCase(p.getBillingMode()) && today.equals(p.getStartDate()))
                .map(p -> nvl(p.getPackagePaidAmount()))
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long unpaidVisits = visitRepository.findUnpaidForCounter(null, org.springframework.data.domain.PageRequest.of(0, 200)).size();
        long unpaidSessions = sessionRepository.findUnpaidForCounter(null, org.springframework.data.domain.PageRequest.of(0, 200)).size();
        long unpaidPlans = planRepository.findUnpaidPackagesForCounter(null, org.springframework.data.domain.PageRequest.of(0, 200)).size();

        Map<Long, LocalDate> lastDateMap = loadLastSessionDates(activePlans);
        long overduePlans = activePlans.stream()
                .filter(p -> isPlanOverdue(p, lastDateMap.get(p.getId()), today))
                .count();

        return new DashboardStats(
                todayVisits.size(),
                waiting,
                activePlans.size(),
                overduePlans,
                todaySessions.size(),
                todayHomeVisits,
                visitRev.add(sessRev).add(planRev).setScale(2, RoundingMode.HALF_UP),
                unpaidVisits + unpaidSessions + unpaidPlans
        );
    }

    // ---- Modality Rate Card Catalog (P1-P6) ----

    @Transactional(readOnly = true)
    public List<ModalityDto> listCatalog(boolean includeInactive) {
        List<PhysioModalityCatalog> list = includeInactive
                ? catalogRepository.findAllByOrderBySortOrderAscNameAsc()
                : catalogRepository.findByActiveTrueOrderBySortOrderAscNameAsc();
        return list.stream().map(this::toModalityDto).toList();
    }

    @Transactional
    public ModalityDto saveModality(Long id, ModalityUpsertRequest req) {
        if (req.code() == null || req.code().isBlank() || req.name() == null || req.name().isBlank()) {
            throw ApiException.badRequest("Modality code and name are required.");
        }
        PhysioModalityCatalog entity;
        if (id != null) {
            entity = TenantGuard.owned(catalogRepository.findById(id), PhysioModalityCatalog::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("PhysioModalityCatalog", id));
        } else {
            entity = new PhysioModalityCatalog();
        }
        entity.setCode(req.code().trim().toUpperCase());
        entity.setName(req.name().trim());
        entity.setCategory(req.category() != null && !req.category().isBlank() ? req.category().trim().toUpperCase() : "ELECTROTHERAPY");
        entity.setDescription(req.description());
        entity.setHasTiers(req.hasTiers());
        entity.setPriceP1(nvl(req.priceP1()));
        entity.setPriceP2(req.priceP2());
        entity.setPriceP3(req.priceP3());
        entity.setPriceP4(req.priceP4());
        entity.setPriceP5(req.priceP5());
        entity.setPriceP6(req.priceP6());
        entity.setDefaultDurationMin(req.defaultDurationMin() != null && req.defaultDurationMin() > 0 ? req.defaultDurationMin() : 20);
        entity.setSortOrder(req.sortOrder() != null ? req.sortOrder() : 100);
        if (req.active() != null) entity.setActive(req.active());

        entity = catalogRepository.save(entity);
        auditService.record(MODULE, id == null ? "CATALOG_CREATE" : "CATALOG_UPDATE", "PhysioModalityCatalog", entity.getId(),
                "Saved physio modality " + entity.getCode() + " (" + entity.getName() + ")", null, null);
        return toModalityDto(entity);
    }

    /**
     * Seeds the complete 27-modality Nepal Physiotherapy Rate Card (matching Aarogya Physiotherapy Clinic's
     * official Citizen Charter P1-P6 matrix). Idempotent by code per tenant.
     */
    @Transactional
    public List<ModalityDto> seedStandardRateCard() {
        record SeedRow(String code, String name, String cat, boolean tiered,
                       String p1, String p2, String p3, String p4, String p5, String p6, int mins, int order) {}

        List<SeedRow> rows = List.of(
                new SeedRow("ICT-ILT-CCT", "ICT / ILT / CCT (Traction)", "ELECTROTHERAPY", true, "150", "300", null, null, null, null, 20, 10),
                new SeedRow("UST", "UST (Ultrasound Therapy)", "ELECTROTHERAPY", true, "105", "150", "200", "250", "300", "350", 15, 20),
                new SeedRow("MHT", "MHT (Moist Heat Therapy)", "HEAT_COLD", true, "105", "180", "200", "250", null, null, 20, 30),
                new SeedRow("TENS", "TENS (Nerve Stimulation)", "ELECTROTHERAPY", true, "135", "185", null, null, null, null, 20, 40),
                new SeedRow("IFT", "IFT (Interferential Therapy)", "ELECTROTHERAPY", true, "150", "190", null, null, null, null, 20, 50),
                new SeedRow("WAX", "Wax Bath Therapy", "HEAT_COLD", false, "115", null, null, null, null, null, 20, 60),
                new SeedRow("FFB", "FFB (Faradic Foot Bath)", "ELECTROTHERAPY", true, "155", "205", null, null, null, null, 20, 70),
                new SeedRow("MS", "MS (Muscle Stimulation)", "ELECTROTHERAPY", true, "115", "150", "215", "285", null, null, 20, 80),
                new SeedRow("MS-FACE", "MS Face (Facial Stimulation)", "ELECTROTHERAPY", false, "110", null, null, null, null, null, 15, 90),
                new SeedRow("PHYSIO", "Physiotherapy Session", "EXERCISE_REHAB", false, "330", null, null, null, null, null, 30, 100),
                new SeedRow("EXERCISE", "Therapeutic Exercise", "EXERCISE_REHAB", false, "135", null, null, null, null, null, 20, 110),
                new SeedRow("STRETCHING", "Stretching", "EXERCISE_REHAB", false, "135", null, null, null, null, null, 15, 120),
                new SeedRow("PM", "PM (Passive Movement)", "MANUAL_THERAPY", true, "160", "215", "265", "310", "385", "450", 20, 130),
                new SeedRow("HSM", "HSM (Hot / Shortwave / Manual)", "MANUAL_THERAPY", true, "205", "260", "315", "340", "420", "510", 25, 140),
                new SeedRow("MOBILIZATION", "Joint Mobilization", "MANUAL_THERAPY", false, "300", null, null, null, null, null, 25, 150),
                new SeedRow("MANUAL", "Manual Therapy", "MANUAL_THERAPY", false, "300", null, null, null, null, null, 30, 160),
                new SeedRow("NEURO-REHAB", "Neuro Rehabilitation", "SPECIAL_THERAPY", false, "335", null, null, null, null, null, 40, 170),
                new SeedRow("TILT-TABLE", "Tilt Table Therapy", "SPECIAL_THERAPY", false, "220", null, null, null, null, null, 25, 180),
                new SeedRow("LASER", "Laser Therapy", "ELECTROTHERAPY", false, "200", null, null, null, null, null, 15, 190),
                new SeedRow("SWD", "SWD (Short Wave Diathermy)", "HEAT_COLD", false, "160", null, null, null, null, null, 20, 200),
                new SeedRow("ICING", "Cryotherapy / Icing", "HEAT_COLD", false, "110", null, null, null, null, null, 15, 210),
                new SeedRow("IRR", "IRR (Infrared Radiation)", "HEAT_COLD", false, "180", null, null, null, null, null, 15, 220),
                new SeedRow("MFRT", "MFRT (Myofascial Release)", "MANUAL_THERAPY", false, "260", null, null, null, null, null, 25, 230),
                new SeedRow("ACUPUNCTURE", "Acupuncture / Dry Needling", "SPECIAL_THERAPY", false, "1925", null, null, null, null, null, 30, 240),
                new SeedRow("STRETCH-EX", "Stretching Exercise", "EXERCISE_REHAB", false, "190", null, null, null, null, null, 20, 250),
                new SeedRow("NEURAL-MOB", "Neural Mobilization", "MANUAL_THERAPY", false, "285", null, null, null, null, null, 25, 260),
                new SeedRow("FULL-PHYSIO", "Full Physiotherapy Package", "PACKAGE", false, "500", null, null, null, null, null, 45, 270)
        );

        for (SeedRow r : rows) {
            if (catalogRepository.findByCodeIgnoreCase(r.code()).isPresent()) continue;
            PhysioModalityCatalog c = new PhysioModalityCatalog();
            c.setCode(r.code());
            c.setName(r.name());
            c.setCategory(r.cat());
            c.setHasTiers(r.tiered());
            c.setPriceP1(new BigDecimal(r.p1()));
            c.setPriceP2(r.p2() != null ? new BigDecimal(r.p2()) : null);
            c.setPriceP3(r.p3() != null ? new BigDecimal(r.p3()) : null);
            c.setPriceP4(r.p4() != null ? new BigDecimal(r.p4()) : null);
            c.setPriceP5(r.p5() != null ? new BigDecimal(r.p5()) : null);
            c.setPriceP6(r.p6() != null ? new BigDecimal(r.p6()) : null);
            c.setDefaultDurationMin(r.mins());
            c.setSortOrder(r.order());
            c.setActive(true);
            catalogRepository.save(c);
        }
        return listCatalog(false);
    }

    // ---- Visits (Consultation & Clinical Assessment) ----

    @Transactional(readOnly = true)
    public List<VisitDto> listVisits(LocalDate date) {
        List<PhysioVisit> list = date != null
                ? visitRepository.findByVisitDateOrderByTokenNumberAscIdDesc(date)
                : visitRepository.findTop100ByOrderByVisitDateDescIdDesc();
        return list.stream().map(this::toVisitDto).toList();
    }

    @Transactional(readOnly = true)
    public VisitDto getVisit(Long id) {
        PhysioVisit v = TenantGuard.owned(visitRepository.findById(id), PhysioVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioVisit", id));
        return toVisitDto(v);
    }

    @Transactional
    public VisitDto createVisit(CreateVisitRequest req) {
        LocalDate today = LocalDate.now();
        PhysioVisit v = new PhysioVisit();
        v.setVisitNumber("PHYS-" + today.getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_VISIT")));
        v.setVisitDate(today);
        Integer maxToken = visitRepository.findMaxTokenForDate(today);
        v.setTokenNumber((maxToken != null ? maxToken : 0) + 1);

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            v.setPatientId(p.getId());
            v.setPatientName(p.getFullName());
            v.setPatientMrn(p.getMrn());
            v.setPatientPhone(p.getPhone());
            Integer ageY = p.getDateOfBirth() != null ? java.time.Period.between(p.getDateOfBirth(), today).getYears() : null;
            v.setPatientAgeGender((ageY != null ? ageY + "Y" : "") + (p.getGender() != null ? " / " + p.getGender() : ""));
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw ApiException.badRequest("Patient is required.");
            }
            v.setPatientName(req.patientName().trim());
            v.setPatientMrn(req.patientMrn());
            v.setPatientPhone(req.patientPhone());
            v.setPatientAgeGender(req.patientAgeGender());
        }

        v.setDoctorId(req.doctorId());
        v.setDoctorName(req.doctorName() != null && !req.doctorName().isBlank() ? req.doctorName().trim() : "Physiotherapist");
        v.setVisitType(req.visitType() != null && !req.visitType().isBlank() ? req.visitType().trim().toUpperCase() : "NEW_CONSULTATION");
        v.setChiefComplaint(req.chiefComplaint());
        v.setBodyRegion(req.bodyRegion());
        v.setContraindicationsJson(req.contraindicationsJson());

        String concType = normalizeConcessionType(req.concessionType());
        BigDecimal concPct = resolveConcessionPercent(concType, req.concessionPercent());
        BigDecimal gross = req.consultationFee() != null ? req.consultationFee() : new BigDecimal("600.00");
        BigDecimal disc = gross.multiply(concPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP).min(gross);
        BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal paid = nvl(req.paidAmount()).min(net);

        v.setConcessionType(concType);
        v.setConcessionPercent(concPct);
        v.setConsultationFee(gross.setScale(2, RoundingMode.HALF_UP));
        v.setDiscountAmount(disc);
        v.setNetFee(net);
        v.setPaidAmount(paid);
        v.setPaymentMethod(req.paymentMethod());
        if (net.signum() == 0) {
            v.setPaymentStatus("WAIVED");
        } else if (paid.compareTo(net) >= 0) {
            v.setPaymentStatus("PAID");
        } else if (paid.signum() > 0) {
            v.setPaymentStatus("PARTIAL");
        } else {
            v.setPaymentStatus("UNPAID");
        }

        v = visitRepository.save(v);
        if (paid.signum() > 0 && accountingBridgeService != null) {
            accountingBridgeService.onPhysioFeeCollected(
                    "PHYSIO_VISIT_FEE", v.getId(), v.getVisitNumber(), v.getPatientName(),
                    "Physiotherapy OPD consultation", paid, req.paymentMethod());
        }
        auditService.record(MODULE, "VISIT_CREATE", "PhysioVisit", v.getId(),
                "Checked in physio visit " + v.getVisitNumber() + " for " + v.getPatientName(), null, null);
        return toVisitDto(v);
    }

    @Transactional
    public VisitDto updateVisitClinical(Long id, UpdateVisitClinicalRequest req) {
        PhysioVisit v = TenantGuard.owned(visitRepository.findById(id), PhysioVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioVisit", id));
        if (req.status() != null && !req.status().isBlank()) v.setStatus(req.status().trim().toUpperCase());
        if (req.chiefComplaint() != null) v.setChiefComplaint(req.chiefComplaint());
        if (req.bodyRegion() != null) v.setBodyRegion(req.bodyRegion());
        if (req.bodyPainMapJson() != null) v.setBodyPainMapJson(req.bodyPainMapJson());
        if (req.contraindicationsJson() != null) v.setContraindicationsJson(req.contraindicationsJson());
        if (req.clinicalTemplate() != null) v.setClinicalTemplate(req.clinicalTemplate());
        if (req.diagnosis() != null) v.setDiagnosis(req.diagnosis());
        if (req.vasPainScore() != null) v.setVasPainScore(Math.max(0, Math.min(10, req.vasPainScore())));
        if (req.romNotes() != null) v.setRomNotes(req.romNotes());
        if (req.mmtGrade() != null) v.setMmtGrade(req.mmtGrade());
        if (req.clinicalNotes() != null) v.setClinicalNotes(req.clinicalNotes());
        if (req.homeExercisePlan() != null) v.setHomeExercisePlan(req.homeExercisePlan());
        if (req.outcomeScale() != null) v.setOutcomeScale(req.outcomeScale().isBlank() ? null : req.outcomeScale().trim().toUpperCase());
        if (req.outcomeScore() != null) v.setOutcomeScore(req.outcomeScore().setScale(2, RoundingMode.HALF_UP));
        if (req.outcomeInterpretation() != null) v.setOutcomeInterpretation(req.outcomeInterpretation());
        if (req.outcomeAnswersJson() != null) v.setOutcomeAnswersJson(req.outcomeAnswersJson());
        if (req.consentSigned() != null) {
            boolean signed = Boolean.TRUE.equals(req.consentSigned());
            v.setConsentSigned(signed);
            if (signed && v.getConsentSignedAt() == null) {
                v.setConsentSignedAt(java.time.Instant.now());
            } else if (!signed) {
                v.setConsentSignedAt(null);
            }
        }
        if (req.consentProcedure() != null) v.setConsentProcedure(req.consentProcedure());
        if (req.consentSignerName() != null) v.setConsentSignerName(req.consentSignerName());
        if (req.consentSignatureData() != null) {
            v.setConsentSignatureData(req.consentSignatureData().isBlank() ? null : req.consentSignatureData());
            if (!req.consentSignatureData().isBlank() && v.isConsentSigned() && v.getConsentSignedAt() == null) {
                v.setConsentSignedAt(java.time.Instant.now());
            }
        }
        if (req.followUpDate() != null) v.setFollowUpDate(req.followUpDate());
        v = visitRepository.save(v);
        return toVisitDto(v);
    }

    @Transactional
    public VisitDto collectVisitPayment(Long id, CollectPaymentRequest req) {
        PhysioVisit v = TenantGuard.owned(visitRepository.findById(id), PhysioVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioVisit", id));
        BigDecimal delta = nvl(req.amount());
        if (delta.signum() <= 0) throw ApiException.badRequest("Payment amount must be greater than zero.");
        BigDecimal newPaid = nvl(v.getPaidAmount()).add(delta).min(nvl(v.getNetFee()));
        BigDecimal actualAdded = newPaid.subtract(nvl(v.getPaidAmount()));
        v.setPaidAmount(newPaid);
        v.setPaymentMethod(req.paymentMethod());
        v.setPaymentStatus(newPaid.compareTo(nvl(v.getNetFee())) >= 0 ? "PAID" : "PARTIAL");
        v = visitRepository.save(v);

        if (actualAdded.signum() > 0) {
            if (v.getInvoiceId() != null) {
                syncPaymentToInvoice(v.getInvoiceId(), actualAdded, req.paymentMethod(), v.getVisitNumber());
            } else if (accountingBridgeService != null) {
                accountingBridgeService.onPhysioFeeCollected(
                        "PHYSIO_VISIT_FEE", v.getId(), v.getVisitNumber(), v.getPatientName(),
                        "Physiotherapy OPD consultation", actualAdded, req.paymentMethod());
            }
        }
        return toVisitDto(v);
    }

    @Transactional
    public BillingDtos.Detail issueVisitInvoice(Long id) {
        PhysioVisit v = TenantGuard.owned(visitRepository.findById(id), PhysioVisit::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioVisit", id));
        if (v.getInvoiceId() != null) {
            return invoiceService.get(v.getInvoiceId());
        }
        if (v.getPatientId() == null) {
            throw ApiException.badRequest("Visit must be linked to a registered patient to issue an IRD invoice.");
        }
        Patient patient = TenantGuard.owned(patientRepository.findById(v.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", v.getPatientId()));
        Invoice.LineInput line = new Invoice.LineInput(
                "PHYS-OPD",
                "Physiotherapy Consultation — " + v.getDoctorName(),
                nvl(v.getConsultationFee()),
                1,
                BigDecimal.ZERO);
        DiscountType dt = nvl(v.getDiscountAmount()).signum() > 0 ? DiscountType.AMOUNT : DiscountType.NONE;
        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient, "PHYSIOTHERAPY", v.getVisitNumber(), List.of(line),
                dt, nvl(v.getDiscountAmount()), null, null, null,
                nvl(v.getPaidAmount()), mapPaymentMethod(v.getPaymentMethod()), null);
        if (accountingBridgeService != null) {
            accountingBridgeService.reversePhysioFeeJournals("PHYSIO_VISIT_FEE", v.getId(), invoice.getInvoiceNumber());
        }
        v.setInvoiceId(invoice.getId());
        v.setInvoiceNumber(invoice.getInvoiceNumber());
        visitRepository.save(v);
        return invoiceService.get(invoice.getId());
    }

    // ---- Treatment Plans (Multi-Session Rehab Tracker) ----

    @Transactional(readOnly = true)
    public List<TreatmentPlanDto> listPlans(String status) {
        List<PhysioTreatmentPlan> list = (status != null && !status.isBlank() && !"ALL".equalsIgnoreCase(status))
                ? planRepository.findByStatusOrderByStartDateDescIdDesc(status.trim().toUpperCase())
                : planRepository.findTop100ByOrderByStartDateDescIdDesc();
        Map<Long, LocalDate> lastDateMap = loadLastSessionDates(list);
        LocalDate today = LocalDate.now();
        return list.stream().map(p -> toPlanDto(p, lastDateMap.get(p.getId()), today)).toList();
    }

    @Transactional
    public TreatmentPlanDto createPlan(CreatePlanRequest req) {
        if (req.diagnosis() == null || req.diagnosis().isBlank()) {
            throw ApiException.badRequest("Diagnosis is required for a rehab plan.");
        }
        PhysioTreatmentPlan plan = new PhysioTreatmentPlan();
        plan.setPlanNumber("PPLAN-" + LocalDate.now().getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_PLAN")));
        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            plan.setPatientId(p.getId());
            plan.setPatientName(p.getFullName());
            plan.setPatientMrn(p.getMrn());
            plan.setPatientPhone(p.getPhone());
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw ApiException.badRequest("Patient is required.");
            }
            plan.setPatientName(req.patientName().trim());
            plan.setPatientMrn(req.patientMrn());
            plan.setPatientPhone(req.patientPhone());
        }
        plan.setVisitId(req.visitId());
        plan.setTherapistId(req.therapistId());
        plan.setTherapistName(req.therapistName() != null && !req.therapistName().isBlank() ? req.therapistName().trim() : "Physiotherapist");
        plan.setDiagnosis(req.diagnosis().trim());
        plan.setBodyRegion(req.bodyRegion());
        plan.setRecommendedModalities(req.recommendedModalities());
        plan.setPlannedSessions(req.plannedSessions() != null && req.plannedSessions() > 0 ? req.plannedSessions() : 10);
        plan.setFrequency(req.frequency() != null && !req.frequency().isBlank() ? req.frequency().trim().toUpperCase() : "DAILY");
        String concType = normalizeConcessionType(req.concessionType());
        BigDecimal concPct = resolveConcessionPercent(concType, req.concessionPercent());
        plan.setConcessionType(concType);
        plan.setConcessionPercent(concPct);

        String billingMode = req.billingMode() != null && "PREPAID_PACKAGE".equalsIgnoreCase(req.billingMode().trim())
                ? "PREPAID_PACKAGE" : "PER_SESSION";
        plan.setBillingMode(billingMode);
        if ("PREPAID_PACKAGE".equals(billingMode)) {
            BigDecimal gross = nvl(req.packageGrossAmount()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal disc = gross.multiply(concPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP).min(gross);
            BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            BigDecimal paid = nvl(req.packagePaidAmount()).min(net).setScale(2, RoundingMode.HALF_UP);
            plan.setPackageGrossAmount(gross);
            plan.setPackageDiscountAmount(disc);
            plan.setPackageNetAmount(net);
            plan.setPackagePaidAmount(paid);
            plan.setPackagePaymentMethod(req.packagePaymentMethod());
            if (net.signum() == 0) {
                plan.setPackagePaymentStatus("WAIVED");
            } else if (paid.compareTo(net) >= 0) {
                plan.setPackagePaymentStatus("PAID");
            } else if (paid.signum() > 0) {
                plan.setPackagePaymentStatus("PARTIAL");
            } else {
                plan.setPackagePaymentStatus("UNPAID");
            }
        } else {
            plan.setPackagePaymentStatus("NA");
        }

        plan.setBaselineVasPain(req.baselineVasPain());
        plan.setLatestVasPain(req.baselineVasPain());
        plan.setStartDate(req.startDate() != null ? req.startDate() : LocalDate.now());
        plan.setNotes(req.notes());
        plan.setStatus("ACTIVE");
        plan = planRepository.save(plan);
        if ("PREPAID_PACKAGE".equals(billingMode) && nvl(plan.getPackagePaidAmount()).signum() > 0 && accountingBridgeService != null) {
            accountingBridgeService.onPhysioFeeCollected(
                    "PHYSIO_PLAN_FEE", plan.getId(), plan.getPlanNumber(), plan.getPatientName(),
                    "Physiotherapy prepaid package (" + plan.getPlannedSessions() + " sessions)",
                    plan.getPackagePaidAmount(), plan.getPackagePaymentMethod());
        }
        return toPlanDto(plan);
    }

    @Transactional
    public TreatmentPlanDto collectPlanPayment(Long id, CollectPaymentRequest req) {
        PhysioTreatmentPlan plan = TenantGuard.owned(planRepository.findById(id), PhysioTreatmentPlan::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", id));
        if (!"PREPAID_PACKAGE".equalsIgnoreCase(plan.getBillingMode())) {
            throw ApiException.badRequest("This rehab plan is billed per-session, not as a prepaid package.");
        }
        BigDecimal delta = nvl(req.amount());
        if (delta.signum() <= 0) throw ApiException.badRequest("Payment amount must be greater than zero.");
        BigDecimal newPaid = nvl(plan.getPackagePaidAmount()).add(delta).min(nvl(plan.getPackageNetAmount()));
        BigDecimal actualAdded = newPaid.subtract(nvl(plan.getPackagePaidAmount()));
        plan.setPackagePaidAmount(newPaid);
        plan.setPackagePaymentMethod(req.paymentMethod());
        plan.setPackagePaymentStatus(newPaid.compareTo(nvl(plan.getPackageNetAmount())) >= 0 ? "PAID" : "PARTIAL");
        plan = planRepository.save(plan);

        if (actualAdded.signum() > 0) {
            if (plan.getPackageInvoiceId() != null) {
                syncPaymentToInvoice(plan.getPackageInvoiceId(), actualAdded, req.paymentMethod(), plan.getPlanNumber());
            } else if (accountingBridgeService != null) {
                accountingBridgeService.onPhysioFeeCollected(
                        "PHYSIO_PLAN_FEE", plan.getId(), plan.getPlanNumber(), plan.getPatientName(),
                        "Physiotherapy prepaid package", actualAdded, req.paymentMethod());
            }
        }
        return toPlanDto(plan);
    }

    @Transactional
    public BillingDtos.Detail issuePlanInvoice(Long id) {
        PhysioTreatmentPlan plan = TenantGuard.owned(planRepository.findById(id), PhysioTreatmentPlan::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", id));
        if (plan.getPackageInvoiceId() != null) {
            return invoiceService.get(plan.getPackageInvoiceId());
        }
        if (!"PREPAID_PACKAGE".equalsIgnoreCase(plan.getBillingMode())) {
            throw ApiException.badRequest("Only PREPAID_PACKAGE rehab plans can be invoiced upfront.");
        }
        if (plan.getPatientId() == null) {
            throw ApiException.badRequest("Plan must be linked to a registered patient to issue an IRD invoice.");
        }
        Patient patient = TenantGuard.owned(patientRepository.findById(plan.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", plan.getPatientId()));
        String lineName = "Physio Rehab Package (" + plan.getPlannedSessions() + " sessions) — " + plan.getDiagnosis();
        if (lineName.length() > 160) lineName = lineName.substring(0, 160);
        Invoice.LineInput line = new Invoice.LineInput(
                "PHYS-PKG", lineName, nvl(plan.getPackageGrossAmount()), 1, BigDecimal.ZERO);
        DiscountType dt = nvl(plan.getPackageDiscountAmount()).signum() > 0 ? DiscountType.AMOUNT : DiscountType.NONE;
        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient, "PHYSIOTHERAPY", plan.getPlanNumber(), List.of(line),
                dt, nvl(plan.getPackageDiscountAmount()), null, null, null,
                nvl(plan.getPackagePaidAmount()), mapPaymentMethod(plan.getPackagePaymentMethod()), null);
        if (accountingBridgeService != null) {
            accountingBridgeService.reversePhysioFeeJournals("PHYSIO_PLAN_FEE", plan.getId(), invoice.getInvoiceNumber());
        }
        plan.setPackageInvoiceId(invoice.getId());
        plan.setPackageInvoiceNumber(invoice.getInvoiceNumber());
        planRepository.save(plan);
        return invoiceService.get(invoice.getId());
    }

    @Transactional
    public TreatmentPlanDto updatePlanStatus(Long id, String status) {
        PhysioTreatmentPlan plan = TenantGuard.owned(planRepository.findById(id), PhysioTreatmentPlan::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", id));
        String st = status != null ? status.trim().toUpperCase() : "ACTIVE";
        plan.setStatus(st);
        if ("COMPLETED".equals(st) || "DISCONTINUED".equals(st)) {
            plan.setEndDate(LocalDate.now());
        }
        return toPlanDto(planRepository.save(plan));
    }

    // ---- Therapy Sessions (with P1-P6 Multi-Modality Line Items) ----

    @Transactional(readOnly = true)
    public List<SessionDto> listSessions(LocalDate date, Long planId) {
        List<PhysioSession> list;
        if (planId != null) {
            list = sessionRepository.findByPlanIdOrderBySessionIndexAscIdAsc(planId);
        } else if (date != null) {
            list = sessionRepository.findBySessionDateOrderByIdDesc(date);
        } else {
            list = sessionRepository.findTop100ByOrderBySessionDateDescIdDesc();
        }
        return list.stream().map(this::toSessionDto).toList();
    }

    @Transactional
    public SessionDto createSession(CreateSessionRequest req) {
        if (req.items() == null || req.items().isEmpty()) {
            throw ApiException.badRequest("Select at least one physiotherapy modality for the session.");
        }
        PhysioSession s = new PhysioSession();
        s.setSessionNumber("PSES-" + LocalDate.now().getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_SESSION")));
        s.setSessionDate(LocalDate.now());

        PhysioTreatmentPlan linkedPlan = null;
        if (req.planId() != null) {
            linkedPlan = TenantGuard.owned(planRepository.findById(req.planId()), PhysioTreatmentPlan::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("PhysioTreatmentPlan", req.planId()));
            s.setPlanId(linkedPlan.getId());
            s.setSessionIndex(linkedPlan.getCompletedSessions() + 1);
        }

        if (req.patientId() != null) {
            Patient p = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
            s.setPatientId(p.getId());
            s.setPatientName(p.getFullName());
            s.setPatientMrn(p.getMrn());
            s.setPatientPhone(p.getPhone());
        } else if (linkedPlan != null) {
            s.setPatientId(linkedPlan.getPatientId());
            s.setPatientName(linkedPlan.getPatientName());
            s.setPatientMrn(linkedPlan.getPatientMrn());
            s.setPatientPhone(linkedPlan.getPatientPhone());
        } else {
            if (req.patientName() == null || req.patientName().isBlank()) {
                throw ApiException.badRequest("Patient is required.");
            }
            s.setPatientName(req.patientName().trim());
            s.setPatientMrn(req.patientMrn());
            s.setPatientPhone(req.patientPhone());
        }

        s.setVisitId(req.visitId());
        s.setTherapistId(req.therapistId());
        s.setTherapistName(req.therapistName() != null && !req.therapistName().isBlank()
                ? req.therapistName().trim()
                : (linkedPlan != null ? linkedPlan.getTherapistName() : "Physiotherapist"));
        s.setPreVasPain(req.preVasPain());
        s.setPostVasPain(req.postVasPain());
        s.setRomProgress(req.romProgress());
        s.setSessionNotes(req.sessionNotes());
        s.setStatus("COMPLETED");

        String careSetting = req.careSetting() != null && "HOME_VISIT".equalsIgnoreCase(req.careSetting().trim())
                ? "HOME_VISIT" : "CLINIC";
        s.setCareSetting(careSetting);
        s.setHomeVisitAddress("HOME_VISIT".equals(careSetting) ? req.homeVisitAddress() : null);
        BigDecimal homeVisitFee = "HOME_VISIT".equals(careSetting)
                ? nvl(req.homeVisitFee()).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        s.setHomeVisitFee(homeVisitFee);

        boolean coveredByPkg = linkedPlan != null
                && "PREPAID_PACKAGE".equalsIgnoreCase(linkedPlan.getBillingMode())
                && linkedPlan.getCompletedSessions() < linkedPlan.getPlannedSessions();
        s.setCoveredByPackage(coveredByPkg);

        BigDecimal modalitiesGross = BigDecimal.ZERO;
        for (SessionItemRequest itemReq : req.items()) {
            PhysioModalityCatalog cat = itemReq.modalityId() != null
                    ? TenantGuard.owned(catalogRepository.findById(itemReq.modalityId()), PhysioModalityCatalog::getOrganizationId).orElse(null)
                    : null;
            String tier = itemReq.tierCode() != null && !itemReq.tierCode().isBlank()
                    ? itemReq.tierCode().trim().toUpperCase() : "P1";
            BigDecimal unitPrice = itemReq.unitPrice() != null
                    ? itemReq.unitPrice()
                    : (cat != null ? cat.priceForTier(tier) : BigDecimal.ZERO);
            int qty = itemReq.quantity() != null && itemReq.quantity() > 0 ? itemReq.quantity() : 1;
            BigDecimal lineTotal = unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);

            PhysioSessionItem line = new PhysioSessionItem();
            line.setModalityId(cat != null ? cat.getId() : itemReq.modalityId());
            line.setModalityCode(cat != null ? cat.getCode() : (itemReq.modalityCode() != null ? itemReq.modalityCode() : "MOD"));
            line.setModalityName(cat != null ? cat.getName() : (itemReq.modalityName() != null ? itemReq.modalityName() : "Therapy"));
            line.setTierCode(tier);
            line.setBodyArea(itemReq.bodyArea());
            line.setMachineParams(itemReq.machineParams());
            line.setDurationMin(itemReq.durationMin() != null && itemReq.durationMin() > 0
                    ? itemReq.durationMin() : (cat != null ? cat.getDefaultDurationMin() : 20));
            line.setUnitPrice(unitPrice.setScale(2, RoundingMode.HALF_UP));
            line.setQuantity(qty);
            line.setLineTotal(lineTotal);
            s.addItem(line);
            modalitiesGross = modalitiesGross.add(lineTotal);
        }

        BigDecimal gross = coveredByPkg
                ? homeVisitFee
                : modalitiesGross.add(homeVisitFee).setScale(2, RoundingMode.HALF_UP);

        String concType = normalizeConcessionType(
                req.concessionType() != null ? req.concessionType() : (linkedPlan != null ? linkedPlan.getConcessionType() : "NONE"));
        BigDecimal concPct = resolveConcessionPercent(
                concType, req.concessionPercent() != null ? req.concessionPercent() : (linkedPlan != null ? linkedPlan.getConcessionPercent() : null));
        BigDecimal disc = gross.multiply(concPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP).min(gross);
        BigDecimal net = gross.subtract(disc).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
        BigDecimal paid = nvl(req.paidAmount()).min(net);

        // Compute Therapist Commission (on net session revenue, or per-session package slice if covered by package)
        BigDecimal commPct = nvl(req.therapistCommissionPct()).max(BigDecimal.ZERO).min(new BigDecimal("100")).setScale(2, RoundingMode.HALF_UP);
        BigDecimal commBase = net;
        if (coveredByPkg && linkedPlan != null && linkedPlan.getPlannedSessions() > 0) {
            BigDecimal perSessionSlice = nvl(linkedPlan.getPackageNetAmount())
                    .divide(BigDecimal.valueOf(linkedPlan.getPlannedSessions()), 2, RoundingMode.HALF_UP);
            commBase = perSessionSlice.add(homeVisitFee);
        }
        BigDecimal commAmt = commBase.multiply(commPct).divide(new BigDecimal("100"), 2, RoundingMode.HALF_UP);
        s.setTherapistCommissionPct(commPct);
        s.setTherapistCommissionAmount(commAmt);

        s.setConcessionType(concType);
        s.setConcessionPercent(concPct);
        s.setGrossAmount(gross.setScale(2, RoundingMode.HALF_UP));
        s.setDiscountAmount(disc);
        s.setNetAmount(net);
        s.setPaidAmount(paid);
        s.setPaymentMethod(req.paymentMethod());
        if (coveredByPkg && net.signum() == 0) {
            s.setPaymentStatus("PACKAGE");
        } else if (net.signum() == 0) {
            s.setPaymentStatus("WAIVED");
        } else if (paid.compareTo(net) >= 0) {
            s.setPaymentStatus("PAID");
        } else if (paid.signum() > 0) {
            s.setPaymentStatus("PARTIAL");
        } else {
            s.setPaymentStatus("UNPAID");
        }

        s = sessionRepository.save(s);

        if (linkedPlan != null) {
            linkedPlan.setCompletedSessions(linkedPlan.getCompletedSessions() + 1);
            if (req.postVasPain() != null) {
                linkedPlan.setLatestVasPain(req.postVasPain());
            } else if (req.preVasPain() != null) {
                linkedPlan.setLatestVasPain(req.preVasPain());
            }
            if (linkedPlan.getCompletedSessions() >= linkedPlan.getPlannedSessions()) {
                linkedPlan.setStatus("COMPLETED");
                linkedPlan.setEndDate(LocalDate.now());
            }
            planRepository.save(linkedPlan);
        }

        if (paid.signum() > 0 && accountingBridgeService != null) {
            accountingBridgeService.onPhysioFeeCollected(
                    "PHYSIO_SESSION_FEE", s.getId(), s.getSessionNumber(), s.getPatientName(),
                    "Physiotherapy session", paid, req.paymentMethod());
        }
        auditService.record(MODULE, "SESSION_CREATE", "PhysioSession", s.getId(),
                "Logged physio session " + s.getSessionNumber() + " (" + s.getItems().size() + " modalities) for " + s.getPatientName(), null, null);
        return toSessionDto(s);
    }

    @Transactional
    public SessionDto collectSessionPayment(Long id, CollectPaymentRequest req) {
        PhysioSession s = TenantGuard.owned(sessionRepository.findById(id), PhysioSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioSession", id));
        BigDecimal delta = nvl(req.amount());
        if (delta.signum() <= 0) throw ApiException.badRequest("Payment amount must be greater than zero.");
        BigDecimal newPaid = nvl(s.getPaidAmount()).add(delta).min(nvl(s.getNetAmount()));
        BigDecimal actualAdded = newPaid.subtract(nvl(s.getPaidAmount()));
        s.setPaidAmount(newPaid);
        s.setPaymentMethod(req.paymentMethod());
        s.setPaymentStatus(newPaid.compareTo(nvl(s.getNetAmount())) >= 0 ? "PAID" : "PARTIAL");
        s = sessionRepository.save(s);

        if (actualAdded.signum() > 0) {
            if (s.getInvoiceId() != null) {
                syncPaymentToInvoice(s.getInvoiceId(), actualAdded, req.paymentMethod(), s.getSessionNumber());
            } else if (accountingBridgeService != null) {
                accountingBridgeService.onPhysioFeeCollected(
                        "PHYSIO_SESSION_FEE", s.getId(), s.getSessionNumber(), s.getPatientName(),
                        "Physiotherapy session", actualAdded, req.paymentMethod());
            }
        }
        return toSessionDto(s);
    }

    @Transactional
    public BillingDtos.Detail issueSessionInvoice(Long id) {
        PhysioSession s = TenantGuard.owned(sessionRepository.findById(id), PhysioSession::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("PhysioSession", id));
        if (s.getInvoiceId() != null) {
            return invoiceService.get(s.getInvoiceId());
        }
        if (s.getPatientId() == null) {
            throw ApiException.badRequest("Session must be linked to a registered patient to issue an IRD invoice.");
        }
        Patient patient = TenantGuard.owned(patientRepository.findById(s.getPatientId()), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", s.getPatientId()));
        List<Invoice.LineInput> lines = new ArrayList<>();
        if (!s.isCoveredByPackage()) {
            for (PhysioSessionItem item : s.getItems()) {
                String desc = item.getModalityName() + " (" + item.getTierCode() + ")";
                lines.add(new Invoice.LineInput(item.getModalityCode(), desc, nvl(item.getUnitPrice()), item.getQuantity(), BigDecimal.ZERO));
            }
        }
        if ("HOME_VISIT".equalsIgnoreCase(s.getCareSetting()) && nvl(s.getHomeVisitFee()).signum() > 0) {
            lines.add(new Invoice.LineInput("HOME-VISIT", "Home-Visit Physiotherapy Charge", nvl(s.getHomeVisitFee()), 1, BigDecimal.ZERO));
        }
        if (lines.isEmpty()) {
            lines.add(new Invoice.LineInput("PHYSIO", "Physiotherapy Therapy Session", nvl(s.getGrossAmount()), 1, BigDecimal.ZERO));
        }
        DiscountType dt = nvl(s.getDiscountAmount()).signum() > 0 ? DiscountType.AMOUNT : DiscountType.NONE;
        Invoice invoice = invoiceService.createAndIssueDepartmentInvoice(
                patient, "PHYSIOTHERAPY", s.getSessionNumber(), lines,
                dt, nvl(s.getDiscountAmount()), null, null, null,
                nvl(s.getPaidAmount()), mapPaymentMethod(s.getPaymentMethod()), null);
        if (accountingBridgeService != null) {
            accountingBridgeService.reversePhysioFeeJournals("PHYSIO_SESSION_FEE", s.getId(), invoice.getInvoiceNumber());
        }
        s.setInvoiceId(invoice.getId());
        s.setInvoiceNumber(invoice.getInvoiceNumber());
        sessionRepository.save(s);
        return invoiceService.get(invoice.getId());
    }

    // ---- Therapist Commission & Productivity Payout Report ----

    @Transactional(readOnly = true)
    public TherapistPayoutSummary getTherapistPayouts(LocalDate from, LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.now();
        LocalDate start = from != null ? from : end.withDayOfMonth(1);
        List<PhysioSession> sessions = sessionRepository.findBySessionDateBetweenOrderBySessionDateDescIdDesc(start, end);

        class Acc {
            long total, clinic, home, pkg;
            BigDecimal net = BigDecimal.ZERO;
            BigDecimal homeFees = BigDecimal.ZERO;
            BigDecimal comm = BigDecimal.ZERO;
        }
        Map<String, Acc> byTherapist = new LinkedHashMap<>();
        for (PhysioSession s : sessions) {
            if ("CANCELLED".equalsIgnoreCase(s.getStatus())) continue;
            String name = (s.getTherapistName() != null && !s.getTherapistName().isBlank())
                    ? s.getTherapistName().trim() : "Unassigned Therapist";
            Acc a = byTherapist.computeIfAbsent(name, k -> new Acc());
            a.total++;
            if ("HOME_VISIT".equalsIgnoreCase(s.getCareSetting())) {
                a.home++;
                a.homeFees = a.homeFees.add(nvl(s.getHomeVisitFee()));
            } else {
                a.clinic++;
            }
            if (s.isCoveredByPackage()) a.pkg++;
            a.net = a.net.add(nvl(s.getNetAmount()));
            a.comm = a.comm.add(nvl(s.getTherapistCommissionAmount()));
        }

        List<TherapistPayoutRow> rows = new ArrayList<>();
        long grandSessions = 0, grandHome = 0;
        BigDecimal grandRev = BigDecimal.ZERO, grandComm = BigDecimal.ZERO, grandTds = BigDecimal.ZERO, grandNet = BigDecimal.ZERO;
        BigDecimal tdsRate = new BigDecimal("0.15");

        for (Map.Entry<String, Acc> e : byTherapist.entrySet()) {
            Acc a = e.getValue();
            BigDecimal tds = a.comm.multiply(tdsRate).setScale(2, RoundingMode.HALF_UP);
            BigDecimal payable = a.comm.subtract(tds).max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
            rows.add(new TherapistPayoutRow(
                    e.getKey(), a.total, a.clinic, a.home, a.pkg,
                    a.net.setScale(2, RoundingMode.HALF_UP),
                    a.homeFees.setScale(2, RoundingMode.HALF_UP),
                    a.comm.setScale(2, RoundingMode.HALF_UP),
                    tds, payable));
            grandSessions += a.total;
            grandHome += a.home;
            grandRev = grandRev.add(a.net);
            grandComm = grandComm.add(a.comm);
            grandTds = grandTds.add(tds);
            grandNet = grandNet.add(payable);
        }

        return new TherapistPayoutSummary(
                start, end, grandSessions, grandHome,
                grandRev.setScale(2, RoundingMode.HALF_UP),
                grandComm.setScale(2, RoundingMode.HALF_UP),
                grandTds.setScale(2, RoundingMode.HALF_UP),
                grandNet.setScale(2, RoundingMode.HALF_UP),
                rows);
    }

    @Transactional(readOnly = true)
    public List<SettledPayoutDto> listSettledPayouts() {
        return payoutRepository.findTop100ByOrderByPaidAtDescIdDesc().stream()
                .map(p -> new SettledPayoutDto(
                        p.getId(), p.getPayoutNumber(), p.getTherapistName(),
                        p.getFromDate(), p.getToDate(), p.getSessionCount(),
                        p.getGrossCommission(), p.getTdsAmount(), p.getNetPayable(),
                        p.getPaymentMethod(), p.getReferenceNumber(), p.getJournalEntryId(),
                        p.getNotes(), p.getPaidBy(), p.getPaidAt()))
                .toList();
    }

    @Transactional
    public SettledPayoutDto settleTherapistPayout(SettlePayoutRequest req) {
        if (req.therapistName() == null || req.therapistName().isBlank()) {
            throw ApiException.badRequest("Therapist name is required.");
        }
        LocalDate end = req.toDate() != null ? req.toDate() : LocalDate.now();
        LocalDate start = req.fromDate() != null ? req.fromDate() : end.withDayOfMonth(1);
        TherapistPayoutSummary summary = getTherapistPayouts(start, end);
        TherapistPayoutRow row = summary.rows().stream()
                .filter(r -> r.therapistName().equalsIgnoreCase(req.therapistName().trim()))
                .findFirst()
                .orElseThrow(() -> ApiException.badRequest("No commissionable sessions found for " + req.therapistName() + " in this period."));

        if (row.commissionEarned() == null || row.commissionEarned().signum() <= 0) {
            throw ApiException.badRequest("Commission earned is zero — nothing to settle.");
        }

        PhysioTherapistPayout payout = new PhysioTherapistPayout();
        payout.setPayoutNumber("PPAY-" + LocalDate.now().getYear() + "-" + String.format("%04d", sequenceService.nextOrCreate("PHYSIO_PAYOUT")));
        payout.setTherapistName(row.therapistName());
        payout.setFromDate(start);
        payout.setToDate(end);
        payout.setSessionCount((int) row.totalSessions());
        payout.setGrossCommission(row.commissionEarned());
        payout.setTdsAmount(row.tdsAmount());
        payout.setNetPayable(row.netPayable());
        payout.setPaymentMethod(req.paymentMethod() != null && !req.paymentMethod().isBlank()
                ? req.paymentMethod().trim().toUpperCase() : "BANK_TRANSFER");
        payout.setReferenceNumber(req.referenceNumber());
        payout.setNotes(req.notes());
        payout.setPaidBy(np.com.lims.common.web.CurrentUser.username());
        payout.setPaidAt(java.time.Instant.now());
        payout = payoutRepository.save(payout);

        if (accountingBridgeService != null) {
            Long jeId = accountingBridgeService.onPhysioTherapistPayoutSettled(
                    payout.getId(), payout.getPayoutNumber(), payout.getTherapistName(),
                    payout.getGrossCommission(), payout.getTdsAmount(), payout.getNetPayable(),
                    payout.getPaymentMethod());
            if (jeId != null) {
                payout.setJournalEntryId(jeId);
                payout = payoutRepository.save(payout);
            }
        }

        auditService.record(MODULE, "THERAPIST_PAYOUT_SETTLE", "PhysioTherapistPayout", payout.getId(),
                "Settled payout " + payout.getPayoutNumber() + " to " + payout.getTherapistName()
                        + " (Gross " + payout.getGrossCommission() + ", TDS " + payout.getTdsAmount()
                        + ", Net " + payout.getNetPayable() + ")", null, null);

        return new SettledPayoutDto(
                payout.getId(), payout.getPayoutNumber(), payout.getTherapistName(),
                payout.getFromDate(), payout.getToDate(), payout.getSessionCount(),
                payout.getGrossCommission(), payout.getTdsAmount(), payout.getNetPayable(),
                payout.getPaymentMethod(), payout.getReferenceNumber(), payout.getJournalEntryId(),
                payout.getNotes(), payout.getPaidBy(), payout.getPaidAt());
    }

    // ---- Helpers ----

    private void syncPaymentToInvoice(Long invoiceId, BigDecimal delta, String method, String ref) {
        BillingDtos.Detail inv = invoiceService.get(invoiceId);
        if (inv.balance() != null && inv.balance().signum() > 0) {
            BigDecimal payAmt = delta.min(inv.balance());
            if (payAmt.signum() > 0) {
                invoiceService.recordPayment(invoiceId, new BillingDtos.PaymentRequest(
                        payAmt, mapPaymentMethod(method), ref, "Synced from Physiotherapy"));
            }
        }
    }

    private static String normalizeConcessionType(String raw) {
        if (raw == null || raw.isBlank()) return "NONE";
        return raw.trim().toUpperCase();
    }

    private static BigDecimal resolveConcessionPercent(String concType, BigDecimal explicitPct) {
        if ("SENIOR_CITIZEN".equals(concType)) return explicitPct != null ? explicitPct : new BigDecimal("15.00");
        if ("INDIGENT_FREE".equals(concType)) return new BigDecimal("100.00");
        if (explicitPct != null && explicitPct.signum() > 0) {
            return explicitPct.min(new BigDecimal("100.00")).setScale(2, RoundingMode.HALF_UP);
        }
        return BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
    }

    private static PaymentMethod mapPaymentMethod(String raw) {
        if (raw == null || raw.isBlank()) return PaymentMethod.CASH;
        try {
            return PaymentMethod.valueOf(raw.trim().toUpperCase());
        } catch (IllegalArgumentException ex) {
            return PaymentMethod.CASH;
        }
    }

    private static BigDecimal nvl(BigDecimal v) {
        return v == null ? BigDecimal.ZERO : v;
    }

    private ModalityDto toModalityDto(PhysioModalityCatalog c) {
        return new ModalityDto(
                c.getId(), c.getCode(), c.getName(), c.getCategory(), c.getDescription(),
                c.isHasTiers(), c.getPriceP1(), c.getPriceP2(), c.getPriceP3(), c.getPriceP4(),
                c.getPriceP5(), c.getPriceP6(), c.getDefaultDurationMin(), c.getSortOrder(), c.isActive());
    }

    private VisitDto toVisitDto(PhysioVisit v) {
        return new VisitDto(
                v.getId(), v.getVisitNumber(), v.getVisitDate(), v.getTokenNumber(),
                v.getPatientId(), v.getPatientName(), v.getPatientMrn(), v.getPatientPhone(), v.getPatientAgeGender(),
                v.getDoctorId(), v.getDoctorName(), v.getStatus(), v.getVisitType(),
                v.getConcessionType(), v.getConcessionPercent(),
                v.getChiefComplaint(), v.getBodyRegion(), v.getBodyPainMapJson(), v.getContraindicationsJson(),
                v.getClinicalTemplate(), v.getDiagnosis(),
                v.getVasPainScore(), v.getRomNotes(), v.getMmtGrade(), v.getClinicalNotes(),
                v.getHomeExercisePlan(),
                v.getOutcomeScale(), v.getOutcomeScore(), v.getOutcomeInterpretation(), v.getOutcomeAnswersJson(),
                v.isConsentSigned(), v.getConsentProcedure(), v.getConsentSignerName(), v.getConsentSignedAt(), v.getConsentSignatureData(),
                v.getFollowUpDate(),
                v.getConsultationFee(), v.getDiscountAmount(), v.getNetFee(), v.getPaidAmount(),
                v.getPaymentStatus(), v.getPaymentMethod(), v.getInvoiceId(), v.getInvoiceNumber(),
                v.getCreatedAt());
    }

    private Map<Long, LocalDate> loadLastSessionDates(List<PhysioTreatmentPlan> plans) {
        if (plans == null || plans.isEmpty()) return Map.of();
        List<Long> ids = plans.stream().map(PhysioTreatmentPlan::getId).filter(java.util.Objects::nonNull).toList();
        if (ids.isEmpty()) return Map.of();
        Map<Long, LocalDate> map = new HashMap<>();
        for (Object[] row : sessionRepository.findLastSessionDateByPlanIds(ids)) {
            if (row[0] instanceof Long pid && row[1] instanceof LocalDate dt) {
                map.put(pid, dt);
            }
        }
        return map;
    }

    private static boolean isPlanOverdue(PhysioTreatmentPlan p, LocalDate lastSessionDate, LocalDate today) {
        if (!"ACTIVE".equalsIgnoreCase(p.getStatus())) return false;
        if (p.getCompletedSessions() >= p.getPlannedSessions()) return false;
        LocalDate ref = lastSessionDate != null ? lastSessionDate : p.getStartDate();
        if (ref == null) return false;
        long days = java.time.temporal.ChronoUnit.DAYS.between(ref, today);
        int threshold = "DAILY".equalsIgnoreCase(p.getFrequency()) ? 2 : 3;
        return days >= threshold;
    }

    private TreatmentPlanDto toPlanDto(PhysioTreatmentPlan p) {
        LocalDate lastDate = loadLastSessionDates(List.of(p)).get(p.getId());
        return toPlanDto(p, lastDate, LocalDate.now());
    }

    private TreatmentPlanDto toPlanDto(PhysioTreatmentPlan p, LocalDate lastSessionDate, LocalDate today) {
        LocalDate ref = lastSessionDate != null ? lastSessionDate : p.getStartDate();
        Integer daysSince = ref != null ? (int) Math.max(0, java.time.temporal.ChronoUnit.DAYS.between(ref, today)) : null;
        boolean overdue = isPlanOverdue(p, lastSessionDate, today);
        return new TreatmentPlanDto(
                p.getId(), p.getPlanNumber(), p.getPatientId(), p.getPatientName(), p.getPatientMrn(), p.getPatientPhone(),
                p.getVisitId(), p.getTherapistId(), p.getTherapistName(), p.getDiagnosis(), p.getBodyRegion(),
                p.getRecommendedModalities(), p.getPlannedSessions(), p.getCompletedSessions(), p.getFrequency(),
                p.getBillingMode(), p.getPackageGrossAmount(), p.getPackageDiscountAmount(),
                p.getPackageNetAmount(), p.getPackagePaidAmount(), p.getPackagePaymentStatus(),
                p.getPackagePaymentMethod(), p.getPackageInvoiceId(), p.getPackageInvoiceNumber(),
                p.getConcessionType(), p.getConcessionPercent(), p.getBaselineVasPain(), p.getLatestVasPain(),
                p.getStartDate(), p.getEndDate(), lastSessionDate, daysSince, overdue,
                p.getStatus(), p.getNotes(), p.getCreatedAt());
    }

    private SessionDto toSessionDto(PhysioSession s) {
        List<SessionItemDto> items = s.getItems().stream()
                .map(i -> new SessionItemDto(
                        i.getId(), i.getModalityId(), i.getModalityCode(), i.getModalityName(),
                        i.getTierCode(), i.getBodyArea(), i.getMachineParams(), i.getDurationMin(), i.getUnitPrice(),
                        i.getQuantity(), i.getLineTotal()))
                .toList();
        return new SessionDto(
                s.getId(), s.getSessionNumber(), s.getSessionDate(),
                s.getPatientId(), s.getPatientName(), s.getPatientMrn(), s.getPatientPhone(),
                s.getPlanId(), s.getVisitId(), s.getSessionIndex(), s.getTherapistId(), s.getTherapistName(),
                s.getStatus(), s.getCareSetting(), s.getHomeVisitAddress(), s.getHomeVisitFee(),
                s.isCoveredByPackage(), s.getTherapistCommissionPct(), s.getTherapistCommissionAmount(),
                s.getPreVasPain(), s.getPostVasPain(), s.getRomProgress(), s.getSessionNotes(),
                s.getConcessionType(), s.getConcessionPercent(), s.getGrossAmount(), s.getDiscountAmount(),
                s.getNetAmount(), s.getPaidAmount(), s.getPaymentStatus(), s.getPaymentMethod(),
                s.getInvoiceId(), s.getInvoiceNumber(), items, s.getCreatedAt());
    }
}
