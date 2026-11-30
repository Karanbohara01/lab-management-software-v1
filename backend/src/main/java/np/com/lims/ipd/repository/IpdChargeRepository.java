package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdCharge;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.math.BigDecimal;
import java.util.List;

@Repository
public interface IpdChargeRepository extends JpaRepository<IpdCharge, Long> {
    List<IpdCharge> findByAdmissionIdOrderByChargeDateDesc(Long admissionId);

    @Query("SELECT COALESCE(SUM(c.totalAmount), 0) FROM IpdCharge c WHERE c.admissionId = :admissionId")
    BigDecimal sumChargesByAdmissionId(@Param("admissionId") Long admissionId);
}
