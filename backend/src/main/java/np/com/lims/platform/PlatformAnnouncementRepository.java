package np.com.lims.platform;

import np.com.lims.platform.entity.PlatformAnnouncement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PlatformAnnouncementRepository extends JpaRepository<PlatformAnnouncement, Long> {
    List<PlatformAnnouncement> findAllByOrderByCreatedAtDesc();
    List<PlatformAnnouncement> findByActiveTrueOrderByCreatedAtDesc();
}
