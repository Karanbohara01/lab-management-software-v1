package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.communication.SmsAutomationTriggerService;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyPrescription;
import np.com.lims.pharmacy.entity.PharmacyPrescriptionItem;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyPrescriptionRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PharmacyPrescriptionService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyPrescriptionRepository prescriptionRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final SmsAutomationTriggerService smsTriggerService;
    private final SequenceService sequenceService;
    private final AuditService auditService;
    private final AppClock appClock;

    public PharmacyPrescriptionService(
            PharmacyPrescriptionRepository prescriptionRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository,
            SmsAutomationTriggerService smsTriggerService,
            SequenceService sequenceService,
            AuditService auditService,
            AppClock appClock) {
        this.prescriptionRepository = prescriptionRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.smsTriggerService = smsTriggerService;
        this.sequenceService = sequenceService;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    @Transactional(readOnly = true)
    public Page<PrescriptionDto> list(String query, String status, Pageable pageable) {
        return prescriptionRepository.searchPrescriptions(TenantContext.require(), query, status, pageable)
                .map(this::mapToDto);
    }

    @Transactional(readOnly = true)
    public PrescriptionDto getByNumber(String prescriptionNumber) {
        PharmacyPrescription p = prescriptionRepository.findByPrescriptionNumber(prescriptionNumber)
                .orElseThrow(() -> ApiException.notFound("Prescription not found: " + prescriptionNumber));
        return mapToDto(p);
    }

    @Transactional(readOnly = true)
    public List<PrescriptionDto> getPendingByPatient(Long patientId) {
        return prescriptionRepository.findByPatientIdAndStatusInOrderByCreatedAtDesc(
                patientId, List.of("PENDING", "PARTIALLY_DISPENSED"))
                .stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional(readOnly = true)
    public List<PrescriptionDto> getAllByPatient(Long patientId) {
        return prescriptionRepository.findByPatientIdOrderByCreatedAtDesc(patientId)
                .stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional
    public PrescriptionDto createPrescription(CreatePrescriptionRequest req) {
        return createPrescriptionForEncounter(req, null);
    }

    @Transactional
    public PrescriptionDto createPrescriptionForEncounter(CreatePrescriptionRequest req, Long encounterId) {
        Long tenantId = TenantContext.require();

        // A prescription number is looked up by pharmacists and printed on the narcotic register,
        // so it must be unique and traceable per organization — a per-tenant monotonic sequence,
        // not a date plus a random suffix that could (and over enough days would) collide.
        String prescriptionNumber = sequenceService.nextFormatted("PHARM_RX", "RX-", 8);

        PharmacyPrescription prescription = new PharmacyPrescription();
        prescription.setOrganizationId(tenantId);
        prescription.setPrescriptionNumber(prescriptionNumber);
        prescription.setEncounterId(encounterId);
        prescription.setPatientId(req.patientId());
        prescription.setPatientName(req.patientName());
        prescription.setPatientMrn(req.patientMrn());
        prescription.setPatientPhone(req.patientPhone());
        prescription.setDoctorId(req.doctorId());
        prescription.setDoctorName(req.doctorName());
        prescription.setDoctorNmc(req.doctorNmc());
        prescription.setDepartment(req.department() != null ? req.department() : "OPD");
        prescription.setDiagnosis(req.diagnosis());
        prescription.setValidUntil(req.validUntil() != null ? req.validUntil() : appClock.today().plusDays(15));
        prescription.setNotes(req.notes());
        prescription.setStatus("PENDING");

        for (PrescriptionItemRequest itemReq : req.items()) {
            PharmacyItem medicine = TenantGuard.owned(itemRepository.findById(itemReq.itemId()), PharmacyItem::getOrganizationId)
                    .orElseThrow(() -> ApiException.notFound("Medicine", itemReq.itemId()));

            PharmacyPrescriptionItem item = new PharmacyPrescriptionItem();
            item.setItemId(medicine.getId());
            item.setItemName(medicine.getName());
            item.setGenericName(medicine.getGenericName());
            item.setDosage(itemReq.dosage());
            item.setFrequency(itemReq.frequency());
            item.setDurationDays(itemReq.durationDays() != null ? itemReq.durationDays() : 5);
            item.setQuantityPrescribed(itemReq.quantityPrescribed());
            item.setQuantityDispensed(0);
            item.setUnitType(itemReq.unitType() != null ? itemReq.unitType() : "UNIT");
            item.setInstructions(itemReq.instructions());

            prescription.addItem(item);
        }

        PharmacyPrescription saved = prescriptionRepository.save(prescription);
        // Summary carries identifiers only — diagnosis and dosing are clinical text and stay out
        // of the audit log, which is readable by non-clinical admin roles.
        auditService.record(MODULE, "PRESCRIPTION_CREATE", "PharmacyPrescription", saved.getId(),
                "Created prescription " + saved.getPrescriptionNumber() + " for patient MRN "
                        + (saved.getPatientMrn() != null ? saved.getPatientMrn() : "n/a")
                        + " by Dr. " + saved.getDoctorName() + " (" + saved.getItems().size() + " medicine(s), "
                        + saved.getDepartment() + ")",
                null, snapshot(saved));
        smsTriggerService.pharmacyPrescriptionCreated(saved);
        return mapToDto(saved);
    }

    @Transactional
    public void markDispensed(String prescriptionNumber) {
        PharmacyPrescription p = prescriptionRepository.findByPrescriptionNumber(prescriptionNumber)
                .orElse(null);
        if (p != null) {
            String previousStatus = p.getStatus();
            p.setStatus("COMPLETED");
            PharmacyPrescription saved = prescriptionRepository.save(p);
            Map<String, Object> before = new LinkedHashMap<>();
            before.put("status", previousStatus);
            auditService.record(MODULE, "PRESCRIPTION_DISPENSE", "PharmacyPrescription", saved.getId(),
                    "Marked prescription " + saved.getPrescriptionNumber() + " as dispensed (patient MRN "
                            + (saved.getPatientMrn() != null ? saved.getPatientMrn() : "n/a") + ")",
                    before, snapshot(saved));
        }
    }

    private static Map<String, Object> snapshot(PharmacyPrescription p) {
        Map<String, Object> snap = new LinkedHashMap<>();
        snap.put("prescriptionNumber", p.getPrescriptionNumber());
        snap.put("patientId", p.getPatientId());
        snap.put("status", p.getStatus());
        snap.put("itemCount", p.getItems().size());
        return snap;
    }

    private PrescriptionDto mapToDto(PharmacyPrescription p) {
        List<PrescriptionItemDto> itemDtos = p.getItems().stream().map(item -> {
            List<PharmacyBatch> batches = batchRepository.findAvailableBatchesFefo(item.getItemId());
            int totalStock = batches.stream().mapToInt(PharmacyBatch::getRemainingUnits).sum();
            BigDecimal unitPrice = batches.stream()
                    .map(PharmacyBatch::getUnitMrp)
                    .findFirst()
                    .orElse(BigDecimal.ZERO);

            return new PrescriptionItemDto(
                    item.getId(),
                    item.getItemId(),
                    item.getItemName(),
                    item.getGenericName(),
                    item.getDosage(),
                    item.getFrequency(),
                    item.getDurationDays(),
                    item.getQuantityPrescribed(),
                    item.getQuantityDispensed(),
                    item.getUnitType(),
                    item.getInstructions(),
                    unitPrice,
                    totalStock
            );
        }).toList();

        return new PrescriptionDto(
                p.getId(),
                p.getPrescriptionNumber(),
                p.getPatientId(),
                p.getPatientName(),
                p.getPatientMrn(),
                p.getPatientPhone(),
                p.getDoctorId(),
                p.getDoctorName(),
                p.getDoctorNmc(),
                p.getDepartment(),
                p.getDiagnosis(),
                p.getStatus(),
                p.getValidUntil(),
                p.getNotes(),
                p.getCreatedAt(),
                itemDtos
        );
    }
}
