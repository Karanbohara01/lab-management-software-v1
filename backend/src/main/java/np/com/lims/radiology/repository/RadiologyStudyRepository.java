package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyStudy;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RadiologyStudyRepository extends JpaRepository<RadiologyStudy, Long> {
    Optional<RadiologyStudy> findByAccessionNumber(String accessionNumber);
    Optional<RadiologyStudy> findByStudyInstanceUid(String studyInstanceUid);
    List<RadiologyStudy> findByOrderId(Long orderId);

    @Query("SELECT s FROM RadiologyStudy s WHERE " +
           "(:modalityCode IS NULL OR s.modalityCode = :modalityCode) AND " +
           "(:status IS NULL OR s.status = :status) AND " +
           "(:search IS NULL OR LOWER(s.accessionNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(s.technologistName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(s.bodyPart) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY s.studyDate DESC")
    Page<RadiologyStudy> searchStudies(@Param("modalityCode") String modalityCode,
                                       @Param("status") String status,
                                       @Param("search") String search,
                                       Pageable pageable);

    long countByStatus(String status);
}
