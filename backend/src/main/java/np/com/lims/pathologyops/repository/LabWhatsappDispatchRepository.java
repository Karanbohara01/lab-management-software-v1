package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabWhatsappDispatch;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabWhatsappDispatchRepository extends JpaRepository<LabWhatsappDispatch, Long> {
    List<LabWhatsappDispatch> findTop50ByOrderBySentAtDesc();
}
