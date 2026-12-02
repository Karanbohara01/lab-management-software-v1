package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdOrderLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface OpdOrderLinkRepository extends JpaRepository<OpdOrderLink, Long> {
    List<OpdOrderLink> findByVisitIdOrderByOrderedAtDesc(Long visitId);
}
