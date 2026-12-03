package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermPrescriptionLink;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DermPrescriptionLinkRepository extends JpaRepository<DermPrescriptionLink, Long> {

    List<DermPrescriptionLink> findByVisitIdOrderByCreatedAtDescIdDesc(Long visitId);
}
