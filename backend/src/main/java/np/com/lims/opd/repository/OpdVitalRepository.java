package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdVital;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OpdVitalRepository extends JpaRepository<OpdVital, Long> {
    List<OpdVital> findByVisitIdOrderByRecordedAtDesc(Long visitId);
    Optional<OpdVital> findFirstByVisitIdOrderByRecordedAtDesc(Long visitId);
    List<OpdVital> findByVisitIdInOrderByRecordedAtDesc(List<Long> visitIds);
}
