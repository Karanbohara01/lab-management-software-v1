package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabB2bPartnerRate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LabB2bPartnerRateRepository extends JpaRepository<LabB2bPartnerRate, Long> {
    List<LabB2bPartnerRate> findByPartnerIdOrderByIdAsc(Long partnerId);
    Optional<LabB2bPartnerRate> findByPartnerIdAndLabTestId(Long partnerId, Long labTestId);
    void deleteByPartnerIdAndLabTestId(Long partnerId, Long labTestId);
}
