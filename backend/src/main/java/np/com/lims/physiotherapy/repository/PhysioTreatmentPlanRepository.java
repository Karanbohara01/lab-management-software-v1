package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioTreatmentPlan;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PhysioTreatmentPlanRepository extends JpaRepository<PhysioTreatmentPlan, Long> {
    List<PhysioTreatmentPlan> findByStatusOrderByStartDateDescIdDesc(String status);
    List<PhysioTreatmentPlan> findTop100ByOrderByStartDateDescIdDesc();
    List<PhysioTreatmentPlan> findByPatientIdOrderByStartDateDescIdDesc(Long patientId);
}
