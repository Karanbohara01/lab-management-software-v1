package np.com.lims.hmis.repository;

import np.com.lims.hmis.entity.HmisDhis2Submission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface HmisDhis2SubmissionRepository extends JpaRepository<HmisDhis2Submission, Long> {
    List<HmisDhis2Submission> findTop30ByOrderBySubmittedAtDescIdDesc();
}
