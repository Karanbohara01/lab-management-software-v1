package np.com.lims.commission;

import np.com.lims.commission.entity.CommissionEntry;
import np.com.lims.commission.entity.CommissionEntryType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public interface CommissionEntryRepository extends JpaRepository<CommissionEntry, Long> {

    List<CommissionEntry> findByInvoiceIdOrderByEarnedAtAsc(Long invoiceId);

    boolean existsByInvoiceIdAndEntryType(Long invoiceId, CommissionEntryType entryType);

    Page<CommissionEntry> findByDoctorIdOrderByEarnedAtDesc(Long doctorId, Pageable pageable);

    List<CommissionEntry> findByDoctorIdOrderByEarnedAtDesc(Long doctorId);

    @Query("""
            SELECT e FROM CommissionEntry e
            WHERE e.doctorId = :doctorId
              AND (:fromTs IS NULL OR e.earnedAt >= :fromTs)
              AND (:toTs IS NULL OR e.earnedAt < :toTs)
            ORDER BY e.earnedAt DESC, e.id DESC
            """)
    List<CommissionEntry> findByDoctorIdAndDateRange(@Param("doctorId") Long doctorId,
                                                     @Param("fromTs") Instant fromTs,
                                                     @Param("toTs") Instant toTs);

    @Query("""
            SELECT e FROM CommissionEntry e
            WHERE (:fromTs IS NULL OR e.earnedAt >= :fromTs)
              AND (:toTs IS NULL OR e.earnedAt < :toTs)
            ORDER BY e.earnedAt DESC, e.id DESC
            """)
    List<CommissionEntry> findAllInDateRange(@Param("fromTs") Instant fromTs,
                                             @Param("toTs") Instant toTs);

    @Query("SELECT COALESCE(SUM(e.commissionAmount), 0) FROM CommissionEntry e WHERE e.doctorId = :doctorId")
    BigDecimal sumEarnedByDoctor(@Param("doctorId") Long doctorId);

    @Query("SELECT e.doctorId AS doctorId, COALESCE(SUM(e.commissionAmount), 0) AS total FROM CommissionEntry e GROUP BY e.doctorId")
    List<DoctorTotal> sumEarnedByDoctorGrouped();

    interface DoctorTotal {
        Long getDoctorId();
        BigDecimal getTotal();
    }
}
