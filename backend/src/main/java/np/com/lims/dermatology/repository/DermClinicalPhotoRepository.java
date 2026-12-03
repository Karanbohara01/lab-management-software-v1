package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermClinicalPhoto;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DermClinicalPhotoRepository extends JpaRepository<DermClinicalPhoto, Long> {

    List<DermClinicalPhoto> findByVisitIdOrderByTakenDateDescIdDesc(Long visitId);

    @Query("SELECT p FROM DermClinicalPhoto p WHERE " +
           "(:patientId IS NULL OR p.patientId = :patientId) AND " +
           "(:visitId IS NULL OR p.visitId = :visitId) AND " +
           "(:phase IS NULL OR :phase = '' OR p.phase = :phase) " +
           "ORDER BY p.takenDate DESC, p.id DESC")
    List<DermClinicalPhoto> findFiltered(
            @Param("patientId") Long patientId,
            @Param("visitId") Long visitId,
            @Param("phase") String phase);
}
