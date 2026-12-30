package np.com.lims.hmis.repository;

import np.com.lims.hmis.entity.HmisDhis2Config;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface HmisDhis2ConfigRepository extends JpaRepository<HmisDhis2Config, Long> {
    Optional<HmisDhis2Config> findFirstByOrderByIdAsc();
}
