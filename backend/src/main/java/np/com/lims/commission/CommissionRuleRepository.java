package np.com.lims.commission;

import np.com.lims.commission.entity.CommissionRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CommissionRuleRepository extends JpaRepository<CommissionRule, Long> {

    List<CommissionRule> findAllByOrderByActiveDescDoctorIdAscDepartmentIdAscLabTestIdAsc();

    List<CommissionRule> findByActiveTrue();
}
