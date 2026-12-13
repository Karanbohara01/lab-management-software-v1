package np.com.lims.qc;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface QcRunRepository extends JpaRepository<QcRun, Long> {

    List<QcRun> findByMaterialIdAndParameterIdOrderByRunAtDesc(Long materialId, Long parameterId, Pageable pageable);

    /** Other QC levels' runs recorded in the same run/session for this parameter — see {@link QcRun#getRunGroupId()}. */
    List<QcRun> findByParameterIdAndRunGroupIdAndMaterialIdNot(Long parameterId, String runGroupId, Long materialId);

    List<QcRun> findByTestIdOrderByRunAtDesc(Long testId, Pageable pageable);

    /**
     * The most recent run per (material, parameter) for a test, on one branch's bench — used for
     * the lockout decision.
     *
     * <p>Scoped by branch because QC is a statement about an instrument and the people running it,
     * not about the organization. Unscoped, a failed control at one site stopped the other site
     * reporting a test its own bench had passed, and a pass at one site could clear a lockout the
     * other had earned. Both directions are wrong, and the second is the dangerous one.
     *
     * <p>A null {@code branchId} means every bench, which is the right reading for a single-branch
     * lab and for runs recorded before V151 gave the table a branch.
     */
    @Query("""
            SELECT r FROM QcRun r
            WHERE r.test.id = :testId
              AND (:branchId IS NULL OR r.branchId = :branchId OR r.branchId IS NULL)
              AND r.runAt = (SELECT MAX(r2.runAt) FROM QcRun r2
                             WHERE r2.material.id = r.material.id AND r2.parameter.id = r.parameter.id
                               AND (:branchId IS NULL OR r2.branchId = :branchId OR r2.branchId IS NULL))
            """)
    List<QcRun> findLatestPerSeriesForTest(@Param("testId") Long testId, @Param("branchId") Long branchId);
}
