package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabHistopathReport;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface LabHistopathReportRepository extends JpaRepository<LabHistopathReport, Long> {
    List<LabHistopathReport> findAllByOrderByCreatedAtDesc();
    List<LabHistopathReport> findByReportCategoryOrderByCreatedAtDesc(String reportCategory);
    Optional<LabHistopathReport> findFirstByCaseNumberOrderByIdDesc(String caseNumber);
}
