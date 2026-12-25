package np.com.lims.platform.repository;

import np.com.lims.platform.entity.PlatformTeamContact;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlatformTeamContactRepository extends JpaRepository<PlatformTeamContact, Long> {
    List<PlatformTeamContact> findAllByOrderByDisplayOrderAscIdAsc();
}
