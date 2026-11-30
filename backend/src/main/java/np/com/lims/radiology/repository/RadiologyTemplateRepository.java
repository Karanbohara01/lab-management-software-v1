package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyTemplate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface RadiologyTemplateRepository extends JpaRepository<RadiologyTemplate, Long> {
    List<RadiologyTemplate> findByIsActiveTrueOrderByTemplateNameAsc();
    List<RadiologyTemplate> findByModalityCodeAndIsActiveTrueOrderByTemplateNameAsc(String modalityCode);
    List<RadiologyTemplate> findByModalityCodeAndBodyPartAndIsActiveTrue(String modalityCode, String bodyPart);
}
