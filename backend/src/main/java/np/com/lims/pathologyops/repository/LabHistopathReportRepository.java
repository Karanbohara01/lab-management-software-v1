package np.com.lims.pathologyops.repository;

import np.com.lims.pathologyops.entity.LabHistopathReport;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface LabHistopathReportRepository extends JpaRepository<LabHistopathReport, Long> {
    List<LabHistopathReport> findAllByOrderByCreatedAtDesc();
    List<LabHistopathReport> findByReportCategoryOrderByCreatedAtDesc(String reportCategory);

    /**
     * Branch-scoped listings. A null {@code branchId} means every branch; a case with no branch of
     * its own (anything predating V151) stays visible either way, matching
     * {@code BranchScope.allows} — hiding it would make live work vanish from the screen.
     */
    @Query("""
            SELECT r FROM LabHistopathReport r
            WHERE (:branchId IS NULL OR r.branchId = :branchId OR r.branchId IS NULL)
            ORDER BY r.createdAt DESC
            """)
    List<LabHistopathReport> findForBranch(@Param("branchId") Long branchId);

    @Query("""
            SELECT r FROM LabHistopathReport r
            WHERE r.reportCategory = :category
              AND (:branchId IS NULL OR r.branchId = :branchId OR r.branchId IS NULL)
            ORDER BY r.createdAt DESC
            """)
    List<LabHistopathReport> findForBranchAndCategory(@Param("category") String category,
                                                      @Param("branchId") Long branchId);
    Optional<LabHistopathReport> findByVerificationToken(String verificationToken);

    boolean existsByOrganizationIdAndAccessionNumberAndReportCategory(Long organizationId,
                                                                      String accessionNumber,
                                                                      String reportCategory);
}
