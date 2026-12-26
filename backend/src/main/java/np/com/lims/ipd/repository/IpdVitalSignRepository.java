package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdVitalSign;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdVitalSignRepository extends JpaRepository<IpdVitalSign, Long> {
    List<IpdVitalSign> findByAdmissionIdOrderByRecordedAtDesc(Long admissionId);
    Optional<IpdVitalSign> findFirstByAdmissionIdOrderByRecordedAtDesc(Long admissionId);
    List<IpdVitalSign> findByAdmissionIdAndIsAbnormalTrue(Long admissionId);
}
