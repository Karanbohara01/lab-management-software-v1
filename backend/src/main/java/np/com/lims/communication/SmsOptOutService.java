package np.com.lims.communication;

import np.com.lims.common.api.PageResponse;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.communication.dto.CommunicationDtos.OptOutRequest;
import np.com.lims.communication.dto.CommunicationDtos.OptOutResponse;
import np.com.lims.communication.entity.SmsOptOut;
import np.com.lims.patient.PatientRepository;
import np.com.lims.patient.entity.Patient;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * The do-not-contact list management surface — see {@link SmsOptOut}'s own javadoc for why it's
 * keyed by phone number rather than patient. Enforcement itself lives in
 * {@code SmsMessageService#send}; this class is just CRUD over the list staff uses to maintain it.
 */
@Service
public class SmsOptOutService {

    private static final String MODULE = "COMMUNICATION";

    private final SmsOptOutRepository repository;
    private final PatientRepository patientRepository;
    private final AuditService auditService;

    public SmsOptOutService(SmsOptOutRepository repository, PatientRepository patientRepository, AuditService auditService) {
        this.repository = repository;
        this.patientRepository = patientRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public PageResponse<OptOutResponse> list(Pageable pageable) {
        return PageResponse.from(repository.findAllByOrderByCreatedAtDesc(pageable).map(this::toResponse));
    }

    @Transactional
    public OptOutResponse optOut(OptOutRequest request) {
        if (!NepaliPhoneValidator.isValidMobile(request.phone())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "\"" + request.phone() + "\" does not look like a Nepali mobile number.");
        }
        String phone = NepaliPhoneValidator.normalize(request.phone());
        if (repository.existsByPhone(phone)) {
            throw new ApiException(ErrorCode.RESOURCE_CONFLICT, "This number is already on the do-not-contact list.");
        }
        SmsOptOut optOut = repository.save(SmsOptOut.of(phone, request.patientId(), request.reason(), request.note()));
        auditService.record(MODULE, "OPT_OUT", "SmsOptOut", optOut.getId(),
                "Added " + phone + " to the SMS do-not-contact list"
                        + (request.reason() != null && !request.reason().isBlank() ? " (" + request.reason() + ")" : ""),
                null, snapshot(optOut));
        return toResponse(optOut);
    }

    @Transactional
    public void remove(Long id) {
        // Guarded: a bare findById bypasses the tenant filter, and this is a delete — without the
        // guard one clinic could lift another clinic's do-not-contact entry by guessing its id.
        SmsOptOut optOut = TenantGuard.owned(repository.findById(id), SmsOptOut::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("SmsOptOut", id));
        String phone = optOut.getPhone();
        Map<String, Object> before = snapshot(optOut);
        repository.delete(optOut);
        auditService.record(MODULE, "REMOVE_OPT_OUT", "SmsOptOut", id,
                "Removed " + phone + " from the SMS do-not-contact list — it can be messaged again", before, null);
    }

    /** What the audit trail keeps of an entry — the list is the record of who may not be texted, so its changes must be reconstructible. */
    private static Map<String, Object> snapshot(SmsOptOut o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("phone", o.getPhone());
        m.put("patientId", o.getPatientId());
        m.put("reason", o.getReason());
        return m;
    }

    private OptOutResponse toResponse(SmsOptOut o) {
        // Guarded for the same reason as remove(): the patient id on an opt-out row is a plain
        // column, and the name lookup must not resolve a patient the current tenant does not own.
        String patientName = o.getPatientId() == null ? null
                : TenantGuard.owned(patientRepository.findById(o.getPatientId()), Patient::getOrganizationId)
                        .map(Patient::getFullName).orElse(null);
        return new OptOutResponse(o.getId(), o.getPhone(), o.getPatientId(), patientName, o.getReason(), o.getNote(),
                o.getCreatedAt(), o.getCreatedBy());
    }
}
