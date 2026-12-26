package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalVisit;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface DentalVisitRepository extends JpaRepository<DentalVisit, Long> {

    List<DentalVisit> findByVisitDate(LocalDate visitDate);

    List<DentalVisit> findByVisitDateBetween(LocalDate from, LocalDate to);

    List<DentalVisit> findByPatientIdOrderByVisitDateDescIdDesc(Long patientId);

    java.util.Optional<DentalVisit> findFirstByEncounterId(Long encounterId);

    @Query("""
            SELECT v FROM DentalVisit v
            WHERE (:visitDate IS NULL OR v.visitDate = :visitDate)
              AND (:status IS NULL OR :status = '' OR v.status = :status)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(v.visitNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(v.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(v.diagnosis, '')) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY v.visitDate DESC, v.id DESC
            """)
    Page<DentalVisit> searchVisits(
            @Param("visitDate") LocalDate visitDate,
            @Param("status") String status,
            @Param("search") String search,
            Pageable pageable);
}
