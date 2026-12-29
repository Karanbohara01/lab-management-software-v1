package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioSession;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDate;
import java.util.List;

public interface PhysioSessionRepository extends JpaRepository<PhysioSession, Long> {
    List<PhysioSession> findBySessionDateOrderByIdDesc(LocalDate sessionDate);
    List<PhysioSession> findBySessionDateBetweenOrderBySessionDateDescIdDesc(LocalDate from, LocalDate to);
    List<PhysioSession> findByPlanIdOrderBySessionIndexAscIdAsc(Long planId);
    List<PhysioSession> findTop100ByOrderBySessionDateDescIdDesc();
    List<PhysioSession> findByPatientIdOrderBySessionDateDescIdDesc(Long patientId);

    @Query("""
            SELECT s.planId, MAX(s.sessionDate)
            FROM PhysioSession s
            WHERE s.planId IN :planIds AND s.status <> 'CANCELLED'
            GROUP BY s.planId
            """)
    List<Object[]> findLastSessionDateByPlanIds(@Param("planIds") List<Long> planIds);

    @Query("""
            SELECT s FROM PhysioSession s
            WHERE s.status <> 'CANCELLED'
              AND s.paymentStatus IN ('UNPAID', 'PARTIAL')
              AND s.netAmount > s.paidAmount
              AND (:search IS NULL OR LOWER(s.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(s.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(s.sessionNumber) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY s.sessionDate DESC, s.id DESC
            """)
    List<PhysioSession> findUnpaidForCounter(@Param("search") String search, Pageable pageable);
}
