package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyModality;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RadiologyModalityRepository extends JpaRepository<RadiologyModality, Long> {
    List<RadiologyModality> findByIsActiveTrueOrderByNameAsc();
    Optional<RadiologyModality> findByCode(String code);
}
