package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateWholesalerRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.WholesalerDto;
import np.com.lims.pharmacy.entity.PharmacyWholesaler;
import np.com.lims.pharmacy.repository.PharmacyWholesalerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class PharmacyWholesalerService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyWholesalerRepository repository;
    private final AuditService auditService;

    public PharmacyWholesalerService(PharmacyWholesalerRepository repository, AuditService auditService) {
        this.repository = repository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<WholesalerDto> list() {
        return repository.findByIsActiveTrueOrderByNameAsc().stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public WholesalerDto create(CreateWholesalerRequest req) {
        // The entity stamps organization_id from the tenant context on persist; insist on a tenant
        // here so a context-less call fails loudly instead of filing the supplier under a default org.
        TenantContext.require();
        PharmacyWholesaler w = new PharmacyWholesaler();
        apply(w, req);
        WholesalerDto dto = toDto(repository.save(w));
        auditService.record(MODULE, "WHOLESALER_CREATE", "PharmacyWholesaler", dto.id(),
                "Created wholesaler " + dto.name(), null, dto);
        return dto;
    }

    @Transactional
    public WholesalerDto update(Long id, CreateWholesalerRequest req) {
        PharmacyWholesaler w = loadOwned(id);
        WholesalerDto before = toDto(w);
        apply(w, req);
        WholesalerDto after = toDto(repository.save(w));
        auditService.record(MODULE, "WHOLESALER_UPDATE", "PharmacyWholesaler", id,
                "Updated wholesaler " + after.name(), before, after);
        return after;
    }

    @Transactional
    public void delete(Long id) {
        PharmacyWholesaler w = loadOwned(id);
        WholesalerDto before = toDto(w);
        w.setIsActive(false);
        repository.save(w);
        auditService.record(MODULE, "WHOLESALER_DELETE", "PharmacyWholesaler", id,
                "Deactivated wholesaler " + w.getName(), before, toDto(w));
    }

    /**
     * {@code findById} is a primary-key load that bypasses the Hibernate tenant filter, so the
     * result is checked against the caller's organization before anything is read or changed.
     */
    private PharmacyWholesaler loadOwned(Long id) {
        return TenantGuard.owned(repository.findById(id), PharmacyWholesaler::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Wholesaler", id));
    }

    private static void apply(PharmacyWholesaler w, CreateWholesalerRequest req) {
        w.setName(req.name());
        w.setContactPerson(req.contactPerson());
        w.setPhone(req.phone());
        w.setEmail(req.email());
        w.setAddress(req.address());
        w.setPanVatNumber(req.panVatNumber());
        w.setDdaRegistrationNo(req.ddaRegistrationNo());
        if (req.creditPeriodDays() != null) w.setCreditPeriodDays(req.creditPeriodDays());
    }

    private WholesalerDto toDto(PharmacyWholesaler w) {
        return new WholesalerDto(
                w.getId(),
                w.getName(),
                w.getContactPerson(),
                w.getPhone(),
                w.getEmail(),
                w.getAddress(),
                w.getPanVatNumber(),
                w.getDdaRegistrationNo(),
                w.getCreditPeriodDays(),
                w.getIsActive()
        );
    }
}
