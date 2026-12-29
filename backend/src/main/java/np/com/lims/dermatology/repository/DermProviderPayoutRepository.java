package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermProviderPayout;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface DermProviderPayoutRepository extends JpaRepository<DermProviderPayout, Long> {
    List<DermProviderPayout> findAllByOrderByPeriodToDescIdDesc();

    @Query("""
            SELECT p FROM DermProviderPayout p
            WHERE p.status <> 'CANCELLED'
              AND p.periodFrom <= :periodTo
              AND p.periodTo >= :periodFrom
              AND (
                    (:providerId IS NOT NULL AND p.providerId = :providerId)
                    OR LOWER(TRIM(p.providerName)) = LOWER(TRIM(:providerName))
                  )
            """)
    List<DermProviderPayout> findOverlappingPayouts(
            @Param("providerId") Long providerId,
            @Param("providerName") String providerName,
            @Param("periodFrom") LocalDate periodFrom,
            @Param("periodTo") LocalDate periodTo);
}
