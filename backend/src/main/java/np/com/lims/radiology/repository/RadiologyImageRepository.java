package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyImage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface RadiologyImageRepository extends JpaRepository<RadiologyImage, Long> {
    List<RadiologyImage> findByStudyIdOrderByInstanceNumberAsc(Long studyId);
}
