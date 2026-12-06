package np.com.lims.dermatology.storage;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.tenant.TenantGuard;
import np.com.lims.dermatology.entity.DermClinicalPhoto;
import np.com.lims.dermatology.repository.DermClinicalPhotoRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * The only place that touches the {@code derm_clinical_photo} table on behalf of the photo
 * upload / serve / delete flows — and the reason it is a separate bean rather than three private
 * methods on {@code DermatologyService}.
 *
 * <p>Why: {@link DermPhotoStorageService} talks to S3/R2 or the clinic NAS, and a single PUT of a
 * 15 MB photo over a slow uplink can take tens of seconds. {@code DermatologyService} is
 * class-level {@code @Transactional}, so when the upload lived there the HTTP round-trip ran
 * <em>inside</em> a database transaction: a pooled MySQL connection sat idle (and, on
 * {@code InnoDB}, held the sequence/row locks of anything the method had touched) for the whole
 * transfer, and on a 2 GB host with a small pool a handful of concurrent uploads could starve
 * every other request of a connection. The fix is to do the blob transfer with no transaction
 * open and keep the database work to the millisecond-sized row writes below.
 *
 * <p>Spring's {@code @Transactional} is proxy-based, so a {@code this.persist(...)} call from the
 * service would silently bypass the annotation — hence a separate bean. {@code REQUIRES_NEW}
 * rather than {@code REQUIRED} so the row write commits on its own even if some future caller
 * invokes these from inside another transaction; the storage object is already on disk/in S3 by
 * then and must not be left dangling by a later rollback the caller knows nothing about.
 *
 * <p>Every primary-key load here is {@link TenantGuard}-wrapped: {@code findById} bypasses the
 * Hibernate {@code tenantFilter}, and a clinical photo of one clinic's patient must never be
 * served to, or deleted by, another clinic that guesses its numeric id.
 */
@Component
public class DermPhotoRecordStore {

    /**
     * What the serving path needs from the row, read once inside a short read-only transaction so
     * the lazy {@code file_data} LONGBLOB is initialised while the session is still active, and
     * the (possibly slow) external download that follows happens with no connection held.
     * {@code dbBytes} is only populated for the {@code DATABASE} provider — fetching a multi-MB
     * blob that is going to be ignored is wasted I/O.
     */
    public record PhotoRecord(
            Long id,
            String fileName,
            String fileType,
            String storageProvider,
            String storageKey,
            byte[] dbBytes) {
    }

    private final DermClinicalPhotoRepository photoRepository;

    public DermPhotoRecordStore(DermClinicalPhotoRepository photoRepository) {
        this.photoRepository = photoRepository;
    }

    /** Writes the row for a photo whose bytes have already been stored; the caller cleans up the stored object if this throws. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public DermClinicalPhoto persist(DermClinicalPhoto photo) {
        return photoRepository.save(photo);
    }

    @Transactional(readOnly = true)
    public PhotoRecord loadForServing(Long id) {
        DermClinicalPhoto photo = TenantGuard.owned(photoRepository.findById(id), DermClinicalPhoto::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Clinical photo", id));
        boolean inDatabase = photo.getStorageProvider() == null
                || photo.getStorageProvider().isBlank()
                || DermPhotoStorageService.PROVIDER_DATABASE.equalsIgnoreCase(photo.getStorageProvider().trim());
        return new PhotoRecord(
                photo.getId(),
                photo.getFileName(),
                photo.getFileType(),
                photo.getStorageProvider(),
                photo.getStorageKey(),
                inDatabase ? photo.getFileData() : null);
    }

    /**
     * Removes the row and hands back the detached entity so the caller can delete the stored
     * object <em>after</em> this commits. Row first, object second: a row that points at a
     * missing object is a broken image in the patient's chart, whereas an object with no row is
     * merely an orphan in the bucket that a sweep can reclaim.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public DermClinicalPhoto deleteRecord(Long id) {
        DermClinicalPhoto photo = TenantGuard.owned(photoRepository.findById(id), DermClinicalPhoto::getOrganizationId)
                .orElseThrow(() -> ApiException.notFound("Clinical photo", id));
        photoRepository.delete(photo);
        return photo;
    }
}
