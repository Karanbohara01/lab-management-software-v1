package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalLabCase;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface DentalLabCaseRepository extends JpaRepository<DentalLabCase, Long> {

    List<DentalLabCase> findByVisitIdOrderByIdDesc(Long visitId);

    List<DentalLabCase> findByPatientIdOrderByIdDesc(Long patientId);

    @Query("SELECT COUNT(c) FROM DentalLabCase c WHERE c.stage NOT IN ('SEATED', 'CANCELLED')")
    long countOpenCases();

    @Query("SELECT COUNT(c) FROM DentalLabCase c WHERE c.stage NOT IN ('SEATED', 'CANCELLED') AND c.dueDate IS NOT NULL AND c.dueDate < :today")
    long countOverdueCases(@Param("today") LocalDate today);

    @Query("""
            SELECT c FROM DentalLabCase c
            WHERE (:stage IS NULL OR :stage = '' OR c.stage = :stage)
              AND (:patientId IS NULL OR c.patientId = :patientId)
              AND (:search IS NULL OR :search = ''
                   OR LOWER(c.caseNumber) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(c.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(c.labName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(c.toothNumbers, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(c.prosthesisType) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY CASE WHEN c.stage IN ('SEATED', 'CANCELLED') THEN 1 ELSE 0 END,
                     COALESCE(c.dueDate, '2999-12-31') ASC,
                     c.id DESC
            """)
    Page<DentalLabCase> searchCases(
            @Param("stage") String stage,
            @Param("patientId") Long patientId,
            @Param("search") String search,
            Pageable pageable);
}
