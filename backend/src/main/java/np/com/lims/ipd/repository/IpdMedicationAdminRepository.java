package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdMedicationAdmin;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IpdMedicationAdminRepository extends JpaRepository<IpdMedicationAdmin, Long> {
    List<IpdMedicationAdmin> findByAdmissionIdOrderByScheduledTimeDesc(Long admissionId);
    List<IpdMedicationAdmin> findByAdmissionIdAndStatus(Long admissionId, String status);
    long countByAdmissionIdAndStatus(Long admissionId, String status);
}
