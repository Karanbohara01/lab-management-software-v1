package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabAnalyzer;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LabAnalyzerRepository extends JpaRepository<LabAnalyzer, Long> {
    List<LabAnalyzer> findAllByOrderByNameAsc();
    Optional<LabAnalyzer> findByApiKeyAndActiveTrue(String apiKey);
    boolean existsByCode(String code);
}
