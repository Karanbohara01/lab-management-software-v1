package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdDischargeSummary;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface IpdDischargeSummaryRepository extends JpaRepository<IpdDischargeSummary, Long> {
    Optional<IpdDischargeSummary> findByAdmissionId(Long admissionId);
    Optional<IpdDischargeSummary> findByDischargeNumber(String dischargeNumber);
}
