package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdClinicalTemplate;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface OpdClinicalTemplateRepository extends JpaRepository<OpdClinicalTemplate, Long> {
    List<OpdClinicalTemplate> findAllByOrderBySpecialtyAscNameAsc();
}
