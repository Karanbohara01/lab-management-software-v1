package np.com.lims.patient;

import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.common.web.UploadContentTypes;
import np.com.lims.patient.dto.PatientDocumentDtos.Summary;
import np.com.lims.patient.dto.PatientDocumentDtos.UploadRequest;
import np.com.lims.patient.entity.Patient;
import np.com.lims.patient.entity.PatientDocument;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Set;

@Service
public class PatientDocumentService {

    private static final String MODULE = "PATIENT_DOCUMENT";
    private static final long MAX_FILE_SIZE = 25 * 1024 * 1024; // 25 MB

    /**
     * The only content types a patient document may be stored as — the shared allow-list in
     * {@link UploadContentTypes}, re-exported here so callers of this module need not know where
     * the policy lives. Everything served back from {@code PatientDocumentController.download} is
     * one of these, so the browser never has to guess (and, with {@code nosniff}, is not allowed
     * to) — an HTML or SVG payload uploaded as a "report" can therefore never execute in the
     * clinic's origin.
     */
    public static final Set<String> ALLOWED_CONTENT_TYPES = UploadContentTypes.ALLOWED_CONTENT_TYPES;

    /** The subset a browser may render in-page ({@code Content-Disposition: inline}) — passive formats only. */
    public static final Set<String> INLINE_CONTENT_TYPES = UploadContentTypes.INLINE_CONTENT_TYPES;

    private final PatientDocumentRepository documentRepository;
    private final PatientRepository patientRepository;
    private final AuditService auditService;

    public PatientDocumentService(PatientDocumentRepository documentRepository,
                                  PatientRepository patientRepository,
                                  AuditService auditService) {
        this.documentRepository = documentRepository;
        this.patientRepository = patientRepository;
        this.auditService = auditService;
    }

    @Transactional(readOnly = true)
    public List<Summary> list(Long patientId) {
        requirePatient(patientId);
        return documentRepository.findAllByPatient(TenantContext.require(), patientId)
                .stream()
                .map(Summary::from)
                .toList();
    }

    @Transactional
    public Summary upload(Long patientId, UploadRequest request, MultipartFile file) {
        Patient patient = requirePatient(patientId);

        if (file == null || file.isEmpty()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "File is required");
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "File size exceeds 25 MB limit");
        }

        String originalName = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "document");
        String contentType = resolveUploadContentType(file.getContentType(), originalName);

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException e) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Failed to read uploaded file contents");
        }

        String uploader = CurrentUser.username();
        PatientDocument doc = PatientDocument.create(
                patient,
                request.title().trim(),
                request.documentType(),
                request.documentDate(),
                request.doctorOrFacility() != null ? request.doctorOrFacility().trim() : null,
                request.notes() != null ? request.notes().trim() : null,
                originalName,
                contentType,
                file.getSize(),
                bytes,
                uploader
        );

        PatientDocument saved = documentRepository.save(doc);
        auditService.record(MODULE, "UPLOAD", "PatientDocument", saved.getId(),
                "Uploaded " + saved.getDocumentType() + " document '" + saved.getTitle() + "' for patient " + patient.getMrn(),
                null, Summary.from(saved));

        return Summary.from(saved);
    }

    @Transactional(readOnly = true)
    public PatientDocument get(Long patientId, Long documentId) {
        requirePatient(patientId);
        return documentRepository.findByIdAndPatient(TenantContext.require(), patientId, documentId)
                .orElseThrow(() -> ApiException.notFound("PatientDocument", documentId));
    }

    @Transactional
    public void delete(Long patientId, Long documentId) {
        requirePatient(patientId);
        PatientDocument doc = documentRepository.findByIdAndPatient(TenantContext.require(), patientId, documentId)
                .orElseThrow(() -> ApiException.notFound("PatientDocument", documentId));

        doc.softDelete(CurrentUser.username());
        documentRepository.save(doc);

        auditService.record(MODULE, "DELETE", "PatientDocument", documentId,
                "Archived document '" + doc.getTitle() + "' for patient " + doc.getPatient().getMrn(),
                Summary.from(doc), null);
    }

    /**
     * Decides the type a document is stored (and later served) as, from what the browser declared
     * and the file's extension — see {@link UploadContentTypes#resolve(String, String, String)}.
     * The raw header is never stored: it would otherwise be echoed back verbatim as the
     * {@code Content-Type} of the download.
     */
    public static String resolveUploadContentType(String declared, String fileName) {
        return UploadContentTypes.resolve(declared, fileName, "file");
    }

    /**
     * The type a stored document is served as. Rows written before the allow-list existed hold
     * whatever header the browser sent at the time; anything not on the list is downgraded to
     * {@code application/octet-stream} so it can only ever be saved, never rendered.
     */
    public static MediaType downloadContentType(String stored) {
        return UploadContentTypes.downloadMediaType(stored);
    }

    /** Whether a stored type may be rendered in-page when the client asks for {@code inline}. */
    public static boolean inlineAllowed(String stored) {
        return UploadContentTypes.inlineAllowed(stored);
    }

    /**
     * By-id load, so guarded: {@code findById} bypasses the tenant filter and the document
     * finders below take the patient id on trust once this has passed.
     */
    private Patient requirePatient(Long patientId) {
        return TenantGuard.owned(patientRepository.findById(patientId), Patient::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Patient", patientId));
    }
}
