package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdConsultation;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface OpdConsultationRepository extends JpaRepository<OpdConsultation, Long> {
    Optional<OpdConsultation> findByVisitId(Long visitId);
}
