package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabAnalyzerMessage;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface LabAnalyzerMessageRepository extends JpaRepository<LabAnalyzerMessage, Long> {
    @EntityGraph(attributePaths = {"analyzer"})
    List<LabAnalyzerMessage> findTop50ByOrderByReceivedAtDesc();
}
