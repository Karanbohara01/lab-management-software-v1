package np.com.lims.platform.repository;

import np.com.lims.platform.entity.PlatformContactSettings;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface PlatformContactSettingsRepository extends JpaRepository<PlatformContactSettings, Long> {
    Optional<PlatformContactSettings> findFirstByOrderByIdAsc();
}
