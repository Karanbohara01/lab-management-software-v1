package np.com.lims.order;

import np.com.lims.branch.BranchRepository;
import np.com.lims.branch.entity.Branch;
import np.com.lims.catalog.LabTestService;
import np.com.lims.catalog.entity.LabTest;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.doctor.DoctorRepository;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.ipd.service.IpdService;
import np.com.lims.order.dto.OrderDtos.Detail;
import np.com.lims.order.dto.OrderDtos.ItemRequest;
import np.com.lims.order.dto.OrderDtos.ListItem;
import np.com.lims.order.dto.OrderDtos.Pricing;
import np.com.lims.order.dto.OrderDtos.PricingLine;
import np.com.lims.order.dto.OrderDtos.PreviewRequest;
import np.com.lims.order.dto.OrderDtos.SaveRequest;
import np.com.lims.order.entity.LabOrder;
import np.com.lims.order.entity.OrderStatus;
import np.com.lims.pathologyops.entity.LabB2bPartner;
import np.com.lims.pathologyops.entity.LabHistopathReport;
import np.com.lims.pathologyops.repository.LabHistopathReportRepository;
import np.com.lims.pathologyops.service.ClientRateService;
import np.com.lims.patient.PatientDocumentRepository;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.patient.entity.PatientDocument;
import np.com.lims.sample.SampleService;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class LabOrderService {

    private static final String MODULE = "LAB_ORDER";
    private static final String ORDER_SEQUENCE = "ORDER_NUMBER";

    private final LabOrderRepository orderRepository;
    private final PatientRepository patientRepository;
    private final DoctorRepository doctorRepository;
    private final BranchRepository branchRepository;
    private final LabTestService labTestService;
    private final OrderPricingCalculator pricingCalculator;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final SampleService sampleService;
    private final SmsAutomationTriggerService smsAutomationTriggerService;
    private final PatientDocumentRepository patientDocumentRepository;
    private final IpdService ipdService;
    private final ClientRateService clientRateService;
    private final LabHistopathReportRepository histopathReportRepository;

    public LabOrderService(LabOrderRepository orderRepository,
                           PatientRepository patientRepository,
                           DoctorRepository doctorRepository,
                           BranchRepository branchRepository,
                           LabTestService labTestService,
                           OrderPricingCalculator pricingCalculator,
                           SequenceService sequenceService,
                           AuditService auditService,
                           SampleService sampleService,
                           SmsAutomationTriggerService smsAutomationTriggerService,
                           PatientDocumentRepository patientDocumentRepository,
                           IpdService ipdService,
                           ClientRateService clientRateService,
                           LabHistopathReportRepository histopathReportRepository) {
        this.orderRepository = orderRepository;
        this.patientRepository = patientRepository;
        this.doctorRepository = doctorRepository;
        this.branchRepository = branchRepository;
        this.labTestService = labTestService;
        this.pricingCalculator = pricingCalculator;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.sampleService = sampleService;
        this.smsAutomationTriggerService = smsAutomationTriggerService;
        this.patientDocumentRepository = patientDocumentRepository;
        this.ipdService = ipdService;
        this.clientRateService = clientRateService;
        this.histopathReportRepository = histopathReportRepository;
    }

    @Transactional(readOnly = true)
    public Page<ListItem> search(Long patientId, OrderStatus status, Long branchId, String query, Pageable pageable) {
        String normalized = StringUtils.hasText(query) ? query.trim() : null;
        // A branch-restricted user's own scope always wins over whatever the client asked for;
        // for HQ users, an active branch from the switcher scopes the list unless overridden.
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        // A DOCTOR-role login only ever sees orders they personally referred — this is not
        // client-overridable, unlike branchId above which a client may legitimately narrow further.
        Long doctorId = CurrentUser.doctorId();
        return orderRepository.search(patientId, status, effectiveBranchId, doctorId, normalized, pageable)
                .map(ListItem::from);
    }

    @Transactional(readOnly = true)
    public List<ListItem> forPatient(Long patientId) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(null);
        return orderRepository.findByPatientIdOrderByOrderedAtDesc(patientId).stream()
                .filter(o -> effectiveBranchId == null || o.getBranch() == null
                        || effectiveBranchId.equals(o.getBranch().getId()))
                .map(ListItem::from).toList();
    }

    @Transactional(readOnly = true)
    public np.com.lims.order.dto.OrderDtos.StatusSummary statusSummary(Long branchId) {
        Long effectiveBranchId = np.com.lims.common.web.BranchScope.effective(branchId);
        Long doctorId = CurrentUser.doctorId();
        long draft = 0, confirmed = 0, cancelled = 0;
        for (LabOrderRepository.StatusCount row : orderRepository.countByStatus(effectiveBranchId, doctorId)) {
            if (row.getStatus() == OrderStatus.DRAFT) draft = row.getCount();
            else if (row.getStatus() == OrderStatus.CONFIRMED) confirmed = row.getCount();
            else if (row.getStatus() == OrderStatus.CANCELLED) cancelled = row.getCount();
        }
        long urgent = orderRepository.countUrgentActive(effectiveBranchId, doctorId);
        return new np.com.lims.order.dto.OrderDtos.StatusSummary(draft + confirmed + cancelled, draft, confirmed, cancelled, urgent);
    }

    @Transactional(readOnly = true)
    public Detail get(Long id) {
        return Detail.from(guardDoctorScope(load(id)));
    }

    /** Stateless pricing preview - no persistence, used by the order builder UI. */
    @Transactional(readOnly = true)
    public Pricing preview(PreviewRequest request) {
        LabOrder scratch = LabOrder.open("PREVIEW", null, null, null);
        addItems(scratch, request.items(), clientRateService.findBillableClient(request.billToClientId()).orElse(null));
        return Pricing.from(
                pricingCalculator.calculate(scratch.getItems(),
                        request.discountType(), request.discountValue(), request.taxRate()),
                scratch.getItems().stream().map(PricingLine::from).toList(),
                scratch.totalB2bDiscount());
    }

    @Transactional
    public Detail create(SaveRequest request) {
        return createForEncounter(request, null);
    }

    @Transactional
    public Detail createForEncounter(SaveRequest request, Long encounterId) {
        Patient patient = patientRepository.findWithDoctorById(request.patientId())
                .orElseThrow(() -> ApiException.notFound("Patient", request.patientId()));
        if (!patient.isActive()) {
            throw ApiException.conflict("Patient " + patient.getMrn() + " is inactive");
        }
        Doctor doctor = resolveDoctor(request.referringDoctorId(), patient);
        Branch branch = resolveBranch(request.branchId());
        PatientDocument prescription = resolvePrescription(request.prescriptionDocumentId(), patient.getId());

        LabB2bPartner client = resolveBillToClient(request.billToClientId());

        String number = sequenceService.nextFormatted(ORDER_SEQUENCE, "ORD", 6);
        LabOrder order = LabOrder.open(number, patient, doctor, branch, trimToNull(request.clinicalNotes()));
        order.setPrescriptionDocument(prescription);
        order.setEncounterId(encounterId);
        order.applyPriority(request.priority());
        order.assignBillToClient(client == null ? null : client.getId(), client == null ? null : client.getName());
        addItems(order, request.items(), client);
        repriceAndPersist(order, request);

        LabOrder saved = orderRepository.save(order);
        if (request.confirm()) {
            saved.confirm();
            sampleService.generateForOrder(saved);
            enqueueSpecializedCasesForOrder(saved);
            postLabOrderToIpdIfRequested(saved, request.chargeToIpd(), request.ipdAdmissionId());
        }
        auditService.record(MODULE, request.confirm() ? "CREATE_CONFIRMED" : "CREATE", "LabOrder", saved.getId(),
                "Created order " + number + " for " + patient.getFullName(), null, Detail.from(saved));
        if (request.confirm()) {
            smsAutomationTriggerService.labOrderConfirmed(saved);
        }
        return Detail.from(saved);
    }

    @Transactional
    public Detail update(Long id, SaveRequest request) {
        LabOrder order = load(id);
        order.assertEditable();
        Detail before = Detail.from(order);

        Doctor doctor = resolveDoctor(request.referringDoctorId(), order.getPatient());
        PatientDocument prescription = resolvePrescription(request.prescriptionDocumentId(), order.getPatient().getId());
        LabB2bPartner client = resolveBillToClient(request.billToClientId());
        order.updateHeader(doctor, trimToNull(request.clinicalNotes()), prescription);
        order.applyPriority(request.priority());
        order.assignBillToClient(client == null ? null : client.getId(), client == null ? null : client.getName());
        order.clearItems();
        addItems(order, request.items(), client);
        repriceAndPersist(order, request);

        if (request.confirm()) {
            order.confirm();
            sampleService.generateForOrder(order);
            enqueueSpecializedCasesForOrder(order);
            postLabOrderToIpdIfRequested(order, request.chargeToIpd(), request.ipdAdmissionId());
        }
        auditService.record(MODULE, "UPDATE", "LabOrder", id,
                "Updated order " + order.getOrderNumber(), before, Detail.from(order));
        if (request.confirm()) {
            smsAutomationTriggerService.labOrderConfirmed(order);
        }
        return Detail.from(order);
    }

    @Transactional
    public Detail confirm(Long id) {
        LabOrder order = load(id);
        order.confirm();
        sampleService.generateForOrder(order);
        enqueueSpecializedCasesForOrder(order);
        auditService.record(MODULE, "CONFIRM", "LabOrder", id,
                "Confirmed order " + order.getOrderNumber(), null, Detail.from(order));
        smsAutomationTriggerService.labOrderConfirmed(order);
        return Detail.from(order);
    }

    @Transactional
    public Detail cancel(Long id, String reason) {
        LabOrder order = load(id);
        order.cancel(trimToNull(reason));
        auditService.record(MODULE, "CANCEL", "LabOrder", id,
                "Cancelled order " + order.getOrderNumber()
                        + (reason == null ? "" : " – " + reason.trim()), null, Detail.from(order));
        return Detail.from(order);
    }

    // ----- helpers ----------------------------------------------------

    /**
     * Automatically creates DRAFT cases in Histopathology & Cytology, IHC, or Molecular Pathology
     * whenever a confirmed lab order includes tests belonging to those specialized departments.
     */
    private void enqueueSpecializedCasesForOrder(LabOrder order) {
        Long orgId = np.com.lims.common.tenant.TenantContext.require();
        Patient patient = order.getPatient();
        String ageSex = formatPatientAgeSex(patient);
        String refDoc = order.getReferringDoctor() != null ? order.getReferringDoctor().getFullName() : null;
        Long branchId = order.getBranch() != null ? order.getBranch().getId() : np.com.lims.common.web.ActiveBranch.current();

        for (var item : order.getItems()) {
            LabTest test = item.getTest();
            if (test == null) continue;
            String category = detectSpecializedCategory(test);
            if (category == null) continue;

            String accession = order.getOrderNumber() + " (" + item.getTestCode() + ")";
            if (histopathReportRepository.existsByOrganizationIdAndAccessionNumberAndReportCategory(orgId, accession, category)) {
                continue;
            }

            String seqKey = switch (category) {
                case "IHC" -> "LAB_IHC";
                case "MOLECULAR" -> "LAB_MOLECULAR";
                default -> "LAB_HISTO";
            };
            String prefix = switch (category) {
                case "IHC" -> "IHC";
                case "MOLECULAR" -> "MOL";
                default -> "HP";
            };
            long seq = sequenceService.nextOrCreate(seqKey);

            LabHistopathReport r = new LabHistopathReport();
            r.setBranchId(branchId);
            r.setCaseNumber("%s-%05d".formatted(prefix, seq));
            r.setReportCategory(category);
            r.setAccessionNumber(accession);
            r.setPatientName(patient.getFullName());
            r.setPatientAgeSex(ageSex);
            r.setReferringPhysician(refDoc);
            String specimen = test.getSpecimenType() != null ? test.getSpecimenType().name() : item.getTestName();
            r.setSpecimenType(specimen.length() > 200 ? specimen.substring(0, 200) : specimen);
            r.setPanelName(item.getTestName().length() > 200 ? item.getTestName().substring(0, 200) : item.getTestName());
            if (StringUtils.hasText(test.getMethod())) {
                String m = test.getMethod().trim();
                r.setMethodology(m.length() > 240 ? m.substring(0, 240) : m);
            }
            r.setReceiptDate(java.time.LocalDate.now());
            r.setClinicalHistory(order.getClinicalNotes());
            r.setImpression("Pending pathologist evaluation");
            r.setStatus("DRAFT");
            histopathReportRepository.save(r);
        }
    }

    private static String detectSpecializedCategory(LabTest test) {
        StringBuilder sb = new StringBuilder();
        if (test.getDepartment() != null) {
            if (test.getDepartment().getName() != null) sb.append(' ').append(test.getDepartment().getName());
            if (test.getDepartment().getCode() != null) sb.append(' ').append(test.getDepartment().getCode());
        }
        if (test.getCategory() != null) sb.append(' ').append(test.getCategory());
        if (test.getName() != null) sb.append(' ').append(test.getName());
        if (test.getCode() != null) sb.append(' ').append(test.getCode());
        String hay = sb.toString().toLowerCase(java.util.Locale.ROOT);

        if (hay.contains("immunohistochem") || hay.matches(".*\\bihc\\b.*")) {
            return "IHC";
        }
        if (hay.contains("molecular") || hay.contains("rt-pcr") || hay.contains("rtpcr")
                || hay.matches(".*\\bpcr\\b.*") || hay.matches(".*\\bngs\\b.*")
                || hay.matches(".*\\bfish\\b.*") || hay.contains("cytogenet")) {
            return "MOLECULAR";
        }
        if (hay.contains("histopath") || hay.contains("cytopath") || hay.contains("cytolog")
                || hay.contains("biopsy") || hay.contains("fnac") || hay.contains("pap smear")
                || hay.matches(".*\\bhisto\\b.*")) {
            return "HISTOPATHOLOGY";
        }
        return null;
    }

    private static String formatPatientAgeSex(Patient patient) {
        if (patient == null) return null;
        StringBuilder sb = new StringBuilder();
        if (patient.getDateOfBirth() != null) {
            int years = java.time.Period.between(patient.getDateOfBirth(), java.time.LocalDate.now()).getYears();
            sb.append(years).append("Y");
        }
        if (patient.getGender() != null) {
            if (!sb.isEmpty()) sb.append(" / ");
            sb.append(patient.getGender().name());
        }
        return sb.isEmpty() ? null : sb.toString();
    }

    private void postLabOrderToIpdIfRequested(LabOrder order, Boolean chargeToIpd, Long ipdAdmissionId) {
        if (!Boolean.TRUE.equals(chargeToIpd) || order.getIpdAdmissionId() != null) {
            return;
        }
        String testNames = order.getItems().stream()
                .map(i -> i.getTestName())
                .collect(java.util.stream.Collectors.joining(", "));
        String desc = "Lab Order " + order.getOrderNumber() + (testNames.isEmpty() ? "" : ": " + testNames);
        if (desc.length() > 240) desc = desc.substring(0, 240);
        ipdService.postCrossDepartmentCharge(ipdAdmissionId, order.getPatient().getId(), "LAB_TEST", desc, order.getTotalAmount())
                .ifPresent(admId -> {
                    order.setIpdAdmissionId(admId);
                    if (order.getEncounterId() == null) {
                        ipdService.encounterIdForAdmission(admId).ifPresent(order::setEncounterId);
                    }
                });
    }

    /**
     * @param client the institutional client being billed, or null for a self-paying walk-in —
     *               which is what decides whether each line is charged the client's negotiated
     *               rate or the catalogue price.
     */
    private void addItems(LabOrder order, List<ItemRequest> items, LabB2bPartner client) {
        Map<Long, ItemRequest> byTest = new LinkedHashMap<>();
        for (ItemRequest item : items) {
            if (byTest.putIfAbsent(item.testId(), item) != null) {
                throw new ApiException(ErrorCode.VALIDATION_FAILED,
                        "Test " + item.testId() + " is listed more than once – increase the quantity instead");
            }
        }
        List<Long> testIds = List.copyOf(byTest.keySet());
        Map<Long, LabTest> tests = new LinkedHashMap<>();
        labTestService.requireActiveTests(testIds).forEach(t -> tests.put(t.getId(), t));
        Map<Long, ClientRateService.ResolvedRate> resolvedRates = clientRateService.resolveRates(client, tests.values());

        for (Long testId : testIds) {
            ItemRequest req = byTest.get(testId);
            ClientRateService.ResolvedRate rate = resolvedRates.get(testId);
            int qty = Math.max(1, req.quantity());
            java.math.BigDecimal b2bLineDiscount = rate.discountAmount().multiply(java.math.BigDecimal.valueOf(qty));
            java.math.BigDecimal manualDiscount = req.lineDiscount() == null
                    ? java.math.BigDecimal.ZERO
                    : req.lineDiscount().max(java.math.BigDecimal.ZERO);
            // Bill the order/invoice at the contract price (only manual front-desk discounts reduce
            // the bill); keep the B2B wholesale discount separate so the client's ledger is debited
            // the net amount after B2B discount.
            order.addItem(tests.get(testId), qty, manualDiscount, rate.contractPrice(), b2bLineDiscount);
        }
    }

    /**
     * Null means self-pay — never "work it out from the referrer". A client's rate card can only
     * be applied when it was explicitly asked for, so a discount can never be granted by a
     * server-side inference the person taking the order didn't see. The order builder fills this
     * in (and shows it) when the chosen referrer belongs to a client; see
     * {@code Doctor.b2bPartnerId}.
     */
    private LabB2bPartner resolveBillToClient(Long clientId) {
        return clientId == null ? null : clientRateService.requireBillableClient(clientId);
    }

    private void repriceAndPersist(LabOrder order, SaveRequest request) {
        OrderPricingCalculator.Result result = pricingCalculator.calculate(
                order.getItems(), request.discountType(), request.discountValue(), request.taxRate());
        order.applyPricing(result.discountType(), result.discountValue(), result.taxRate(),
                result.subtotal(), result.discountAmount(), result.taxableAmount(),
                result.taxAmount(), result.totalAmount());
    }

    private PatientDocument resolvePrescription(Long docId, Long patientId) {
        if (docId == null) {
            return null;
        }
        Long orgId = TenantContext.require();
        return patientDocumentRepository.findByIdAndPatient(orgId, patientId, docId)
                .orElseThrow(() -> ApiException.notFound("PatientDocument", docId));
    }

    private Doctor resolveDoctor(Long doctorId, Patient patient) {
        if (doctorId == null) {
            return patient.getReferringDoctor();
        }
        return TenantGuard.owned(doctorRepository.findById(doctorId), Doctor::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Doctor", doctorId));
    }

    /**
     * Explicit request branch wins; otherwise the acting user's home branch; otherwise (HQ user,
     * no branch chosen) the first active branch, so single-branch labs never have to think about this.
     */
    private Branch resolveBranch(Long requestedBranchId) {
        if (requestedBranchId != null) {
            // A branch-restricted user must not be able to plant a record in someone else's
            // branch by naming it. The read path has refused this since ff5d779; creation never
            // did, and a misfiled record is worse than one that was merely visible.
            np.com.lims.common.web.BranchScope.assertVisible(requestedBranchId, "Branch", requestedBranchId);
            return TenantGuard.owned(branchRepository.findById(requestedBranchId), Branch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Branch", requestedBranchId));
        }
        Long working = np.com.lims.common.web.ActiveBranch.current();
        if (working != null) {
            return TenantGuard.owned(branchRepository.findById(working), Branch::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Branch", working));
        }
        // Last resort, and only right for a single-branch lab: a multi-branch head-office user who
        // has selected nothing would otherwise have every record silently stamped with whichever
        // branch happens to have the lowest id.
        return branchRepository.findFirstByActiveTrueOrderByIdAsc()
                .orElseThrow(() -> new ApiException(ErrorCode.INTERNAL_ERROR, "No active branch is configured"));
    }

    /**
     * Refuses a record outside a branch-restricted user's own branch, read or write.
     *
     * <p>Placed on the loader rather than on each read, so a restricted user cannot reach another
     * branch's record by id at all — the branch filters on the listings never covered that, and
     * every mutation below goes through here too.
     */
    private LabOrder load(Long id) {
        LabOrder loaded = orderRepository.findDetailedById(id).orElseThrow(() -> ApiException.notFound("Order", id));
        np.com.lims.common.web.BranchScope.assertVisible(loaded.getBranch() == null ? null : loaded.getBranch().getId(), "Order", id);
        return loaded;
    }

    /**
     * A DOCTOR-role login must never fetch an order by id outside their own referrals, even though
     * {@link #search} already excludes it from their list — reported as 404, not 403, so a doctor
     * probing ids can't distinguish "not yours" from "doesn't exist".
     */
    private LabOrder guardDoctorScope(LabOrder order) {
        Long doctorId = CurrentUser.doctorId();
        if (doctorId != null
                && (order.getReferringDoctor() == null || !doctorId.equals(order.getReferringDoctor().getId()))) {
            throw ApiException.notFound("Order", order.getId());
        }
        return order;
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
