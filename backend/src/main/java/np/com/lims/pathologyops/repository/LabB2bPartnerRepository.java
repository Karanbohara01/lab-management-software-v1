package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabB2bPartner;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabB2bPartnerRepository extends JpaRepository<LabB2bPartner, Long> {
    List<LabB2bPartner> findAllByOrderByNameAsc();
    List<LabB2bPartner> findByPartnerTypeOrderByNameAsc(String partnerType);
    boolean existsByCode(String code);
}
