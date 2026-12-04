package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalPrescriptionLink;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DentalPrescriptionLinkRepository extends JpaRepository<DentalPrescriptionLink, Long> {

    List<DentalPrescriptionLink> findByVisitIdOrderByCreatedAtDescIdDesc(Long visitId);
}
