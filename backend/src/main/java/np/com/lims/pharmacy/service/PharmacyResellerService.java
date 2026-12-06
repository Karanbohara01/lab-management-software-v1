package np.com.lims.pharmacy.service;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.pharmacy.dto.PharmacyDtos.CreateResellerRequest;
import np.com.lims.pharmacy.dto.PharmacyDtos.ResellerDto;
import np.com.lims.pharmacy.entity.PharmacyReseller;
import np.com.lims.pharmacy.repository.PharmacyResellerRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class PharmacyResellerService {

    private static final String MODULE = "PHARMACY";

    private final PharmacyResellerRepository repository;
    private final AuditService auditService;

    public PharmacyResellerService(PharmacyResellerRepository repository, AuditService auditService) {
        this.repository = repository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<ResellerDto> list() {
        return repository.findByIsActiveTrueOrderByNameAsc().stream()
                .map(this::toDto)
                .toList();
    }

    @Transactional
    public ResellerDto create(CreateResellerRequest req) {
        // The entity stamps organization_id from the tenant context on persist; insist on a tenant
        // here so a context-less call fails loudly instead of filing the reseller under a default org.
        TenantContext.require();
        PharmacyReseller r = new PharmacyReseller();
        apply(r, req);
        ResellerDto dto = toDto(repository.save(r));
        auditService.record(MODULE, "RESELLER_CREATE", "PharmacyReseller", dto.id(),
                "Created reseller " + dto.name(), null, dto);
        return dto;
    }

    @Transactional
    public ResellerDto update(Long id, CreateResellerRequest req) {
        PharmacyReseller r = loadOwned(id);
        ResellerDto before = toDto(r);
        apply(r, req);
        ResellerDto after = toDto(repository.save(r));
        auditService.record(MODULE, "RESELLER_UPDATE", "PharmacyReseller", id,
                "Updated reseller " + after.name(), before, after);
        return after;
    }

    @Transactional
    public void delete(Long id) {
        PharmacyReseller r = loadOwned(id);
        ResellerDto before = toDto(r);
        r.setIsActive(false);
        repository.save(r);
        auditService.record(MODULE, "RESELLER_DELETE", "PharmacyReseller", id,
                "Deactivated reseller " + r.getName(), before, toDto(r));
    }

    /**
     * {@code findById} is a primary-key load that bypasses the Hibernate tenant filter, so the
     * result is checked against the caller's organization before anything is read or changed.
     * Resellers carry credit limits and running balances, so this is also a billing boundary.
     */
    private PharmacyReseller loadOwned(Long id) {
        return TenantGuard.owned(repository.findById(id), PharmacyReseller::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Reseller", id));
    }

    private static void apply(PharmacyReseller r, CreateResellerRequest req) {
        r.setName(req.name());
        r.setContactPerson(req.contactPerson());
        r.setPhone(req.phone());
        r.setEmail(req.email());
        r.setAddress(req.address());
        r.setPanVatNumber(req.panVatNumber());
        if (req.discountPercentage() != null) r.setDiscountPercentage(req.discountPercentage());
        if (req.creditLimit() != null) r.setCreditLimit(req.creditLimit());
    }

    private ResellerDto toDto(PharmacyReseller r) {
        return new ResellerDto(
                r.getId(),
                r.getName(),
                r.getContactPerson(),
                r.getPhone(),
                r.getEmail(),
                r.getAddress(),
                r.getPanVatNumber(),
                r.getDiscountPercentage(),
                r.getCreditLimit(),
                r.getCurrentBalance(),
                r.getIsActive()
        );
    }
}
