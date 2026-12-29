package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioTreatmentPlan;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PhysioTreatmentPlanRepository extends JpaRepository<PhysioTreatmentPlan, Long> {
    List<PhysioTreatmentPlan> findByStatusOrderByStartDateDescIdDesc(String status);
    List<PhysioTreatmentPlan> findTop100ByOrderByStartDateDescIdDesc();
    List<PhysioTreatmentPlan> findByPatientIdOrderByStartDateDescIdDesc(Long patientId);

    @Query("""
            SELECT p FROM PhysioTreatmentPlan p
            WHERE p.status <> 'DISCONTINUED'
              AND p.billingMode = 'PREPAID_PACKAGE'
              AND p.packagePaymentStatus IN ('UNPAID', 'PARTIAL')
              AND p.packageNetAmount > p.packagePaidAmount
              AND (:search IS NULL OR LOWER(p.patientName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.patientMrn, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(p.patientPhone, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(p.planNumber) LIKE LOWER(CONCAT('%', :search, '%')))
            ORDER BY p.startDate DESC, p.id DESC
            """)
    List<PhysioTreatmentPlan> findUnpaidPackagesForCounter(@Param("search") String search, Pageable pageable);
}
