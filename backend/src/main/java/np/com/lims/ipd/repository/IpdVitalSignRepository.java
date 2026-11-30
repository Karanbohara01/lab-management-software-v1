package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdVitalSign;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IpdVitalSignRepository extends JpaRepository<IpdVitalSign, Long> {
    List<IpdVitalSign> findByAdmissionIdOrderByRecordedAtDesc(Long admissionId);
    List<IpdVitalSign> findByAdmissionIdAndIsAbnormalTrue(Long admissionId);
}
