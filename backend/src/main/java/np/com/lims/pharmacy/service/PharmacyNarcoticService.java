package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.time.AppClock;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import np.com.lims.pharmacy.dto.PharmacyDtos.*;
import np.com.lims.pharmacy.entity.PharmacyBatch;
import np.com.lims.pharmacy.entity.PharmacyItem;
import np.com.lims.pharmacy.entity.PharmacyNarcoticLog;
import np.com.lims.pharmacy.repository.PharmacyBatchRepository;
import np.com.lims.pharmacy.repository.PharmacyItemRepository;
import np.com.lims.pharmacy.repository.PharmacyNarcoticLogRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class PharmacyNarcoticService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyNarcoticLogRepository narcoticLogRepository;
    private final PharmacyItemRepository itemRepository;
    private final PharmacyBatchRepository batchRepository;
    private final PatientRepository patientRepository;
    private final AuditService auditService;
    private final AppClock appClock;

    public PharmacyNarcoticService(
            PharmacyNarcoticLogRepository narcoticLogRepository,
            PharmacyItemRepository itemRepository,
            PharmacyBatchRepository batchRepository,
            PatientRepository patientRepository,
            AuditService auditService,
            AppClock appClock) {
        this.narcoticLogRepository = narcoticLogRepository;
        this.itemRepository = itemRepository;
        this.batchRepository = batchRepository;
        this.patientRepository = patientRepository;
        this.auditService = auditService;
        this.appClock = appClock;
    }

    @Transactional(readOnly = true)
    public Page<NarcoticLogDto> listLogs(String query, Pageable pageable) {
        Long tenantId = TenantContext.require();
        Page<PharmacyNarcoticLog> page = (query != null && !query.isBlank())
                ? narcoticLogRepository.searchLogs(tenantId, query.trim(), pageable)
                : narcoticLogRepository.findByOrganizationIdOrderByLogDateDesc(tenantId, pageable);

        return page.map(this::mapToDto);
    }

    @Transactional(readOnly = true)
    public List<NarcoticLogDto> getDdaReport(LocalDateTime start, LocalDateTime end) {
        return narcoticLogRepository.findByOrganizationIdAndLogDateBetweenOrderByLogDateAsc(TenantContext.require(), start, end)
                .stream()
                .map(this::mapToDto)
                .toList();
    }

    @Transactional
    public NarcoticLogDto recordLog(RecordNarcoticLogRequest req) {
        Long tenantId = TenantContext.require();

        PharmacyItem item = TenantGuard.owned(itemRepository.findById(req.itemId()), PharmacyItem::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Medicine item", req.itemId()));

        PharmacyBatch batch = TenantGuard.owned(batchRepository.findById(req.batchId()), PharmacyBatch::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Medicine batch", req.batchId()));
        if (batch.getItem() == null || !item.getId().equals(batch.getItem().getId())) {
            // The register's running balance is per drug; a batch of another drug would record a
            // balance that has nothing to do with the narcotic being logged.
            throw ApiException.badRequest("Batch " + batch.getBatchNumber() + " does not belong to " + item.getName());
        }

        // The statutory register identifies the patient by MRN, never by free text — resolve it from
        // the patient record (tenant-guarded) when the counter linked one.
        String patientMrn = null;
        if (req.patientId() != null) {
            patientMrn = TenantGuard.owned(patientRepository.findById(req.patientId()), Patient::getOrganizationId)
                    .map(Patient::getMrn)
                    .orElseThrow(() -> ApiException.notFound("Patient", req.patientId()));
        }

        int balanceRemaining = batch.getRemainingUnits();

        PharmacyNarcoticLog log = new PharmacyNarcoticLog();
        log.setOrganizationId(tenantId);
        log.setItemId(item.getId());
        log.setBatchId(batch.getId());
        log.setSaleId(req.saleId());
        log.setSaleItemId(req.saleItemId());
        log.setLogDate(appClock.now());
        log.setPatientId(req.patientId());
        log.setPatientName(req.patientName());
        log.setPatientAgeGender(req.patientAgeGender());
        log.setPatientAddress(req.patientAddress());
        log.setBuyerName(req.buyerName());
        log.setBuyerRelation(req.buyerRelation() != null ? req.buyerRelation() : "SELF");
        log.setBuyerContact(req.buyerContact());
        log.setBuyerIdType(req.buyerIdType() != null ? req.buyerIdType() : "CITIZENSHIP");
        log.setBuyerIdNumber(req.buyerIdNumber());
        log.setDoctorId(req.doctorId());
        log.setDoctorName(req.doctorName());
        log.setDoctorNmcNumber(req.doctorNmcNumber());
        log.setPrescriptionNumber(req.prescriptionNumber());
        log.setPrescriptionDate(req.prescriptionDate());
        log.setDispensedQuantity(req.dispensedQuantity());
        log.setUnitType(req.unitType() != null ? req.unitType() : "UNIT");
        log.setBalanceStockUnits(balanceRemaining);
        log.setPharmacistName(req.pharmacistName());
        log.setPharmacistNpcNumber(req.pharmacistNpcNumber());
        log.setRemarks(req.remarks());

        PharmacyNarcoticLog saved = narcoticLogRepository.save(log);

        // Narcotic (DDA) register entries are a statutory record: the audit trail must show who
        // logged what drug, how much, for which patient — by MRN only, with no clinical remarks,
        // address or buyer ID numbers, which stay in the register itself.
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("itemId", item.getId());
        after.put("batchId", batch.getId());
        after.put("dispensedQuantity", saved.getDispensedQuantity());
        after.put("unitType", saved.getUnitType());
        after.put("balanceStockUnits", saved.getBalanceStockUnits());
        after.put("prescriptionNumber", saved.getPrescriptionNumber());
        after.put("patientMrn", patientMrn);
        auditService.record(MODULE, "NARCOTIC_LOG", "PharmacyNarcoticLog", saved.getId(),
                "Narcotic register: " + item.getName() + " x" + saved.getDispensedQuantity() + " " + saved.getUnitType()
                        + " (batch " + batch.getBatchNumber() + ") dispensed to patient MRN "
                        + (patientMrn != null ? patientMrn : "n/a (unregistered)")
                        + " on Rx " + (saved.getPrescriptionNumber() != null ? saved.getPrescriptionNumber() : "n/a")
                        + " by " + saved.getPharmacistName() + "; balance " + balanceRemaining + " units",
                null, after);
        return mapToDto(saved);
    }

    private NarcoticLogDto mapToDto(PharmacyNarcoticLog log) {
        PharmacyItem item = TenantGuard.owned(itemRepository.findById(log.getItemId()), PharmacyItem::getOrganizationId)
                .orElse(null);
        PharmacyBatch batch = TenantGuard.owned(batchRepository.findById(log.getBatchId()), PharmacyBatch::getOrganizationId)
                .orElse(null);

        return new NarcoticLogDto(
                log.getId(),
                log.getItemId(),
                item != null ? item.getName() : "Unknown Drug",
                item != null ? item.getGenericName() : null,
                log.getBatchId(),
                batch != null ? batch.getBatchNumber() : "N/A",
                batch != null ? batch.getExpiryDate() : null,
                log.getSaleId(),
                log.getLogDate().atZone(appClock.zone()).toInstant(),
                log.getPatientId(),
                log.getPatientName(),
                log.getPatientAgeGender(),
                log.getPatientAddress(),
                log.getBuyerName(),
                log.getBuyerRelation(),
                log.getBuyerContact(),
                log.getBuyerIdType(),
                log.getBuyerIdNumber(),
                log.getDoctorId(),
                log.getDoctorName(),
                log.getDoctorNmcNumber(),
                log.getPrescriptionNumber(),
                log.getPrescriptionDate(),
                log.getDispensedQuantity(),
                log.getUnitType(),
                log.getBalanceStockUnits(),
                log.getPharmacistName(),
                log.getPharmacistNpcNumber(),
                log.getRemarks()
        );
    }
}
