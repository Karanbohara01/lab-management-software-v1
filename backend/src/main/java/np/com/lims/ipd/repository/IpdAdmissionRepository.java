package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdAdmission;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdAdmissionRepository extends JpaRepository<IpdAdmission, Long> {
    Optional<IpdAdmission> findByAdmissionNumber(String admissionNumber);
    List<IpdAdmission> findByStatus(String status);
    List<IpdAdmission> findByWard_IdAndStatus(Long wardId, String status);
    List<IpdAdmission> findByPatientIdOrderByAdmissionDateDesc(Long patientId);

    @Query("SELECT a FROM IpdAdmission a WHERE " +
           "(:status IS NULL OR a.status = :status) AND " +
           "(:wardId IS NULL OR a.ward.id = :wardId) AND " +
           "(:search IS NULL OR LOWER(a.patientName) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.admissionNumber) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.patientMrn) LIKE LOWER(CONCAT('%', :search, '%')) OR " +
           " LOWER(a.attendingDoctorName) LIKE LOWER(CONCAT('%', :search, '%'))) " +
           "ORDER BY a.admissionDate DESC")
    Page<IpdAdmission> searchAdmissions(@Param("status") String status,
                                        @Param("wardId") Long wardId,
                                        @Param("search") String search,
                                        Pageable pageable);

    long countByStatus(String status);
}

