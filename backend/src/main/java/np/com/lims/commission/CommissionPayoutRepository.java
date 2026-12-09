package np.com.lims.commission;

import np.com.lims.commission.entity.CommissionPayout;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public interface CommissionPayoutRepository extends JpaRepository<CommissionPayout, Long> {

    List<CommissionPayout> findByDoctorIdOrderByPaidAtDesc(Long doctorId);

    @Query("""
            SELECT p FROM CommissionPayout p
            WHERE p.doctorId = :doctorId
              AND (:fromTs IS NULL OR p.paidAt >= :fromTs)
              AND (:toTs IS NULL OR p.paidAt < :toTs)
            ORDER BY p.paidAt DESC, p.id DESC
            """)
    List<CommissionPayout> findByDoctorIdAndDateRange(@Param("doctorId") Long doctorId,
                                                      @Param("fromTs") Instant fromTs,
                                                      @Param("toTs") Instant toTs);

    @Query("""
            SELECT p FROM CommissionPayout p
            WHERE (:fromTs IS NULL OR p.paidAt >= :fromTs)
              AND (:toTs IS NULL OR p.paidAt < :toTs)
            ORDER BY p.paidAt DESC, p.id DESC
            """)
    List<CommissionPayout> findAllInDateRange(@Param("fromTs") Instant fromTs,
                                              @Param("toTs") Instant toTs);

    @Query("SELECT COALESCE(SUM(p.amount), 0) FROM CommissionPayout p WHERE p.doctorId = :doctorId")
    BigDecimal sumPaidByDoctor(@Param("doctorId") Long doctorId);

    @Query("SELECT p.doctorId AS doctorId, COALESCE(SUM(p.amount), 0) AS total FROM CommissionPayout p GROUP BY p.doctorId")
    List<CommissionEntryRepository.DoctorTotal> sumPaidByDoctorGrouped();
}
