package np.com.lims.hr.repository;

import np.com.lims.hr.entity.HrEmployee;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface HrEmployeeRepository extends JpaRepository<HrEmployee, Long> {
    List<HrEmployee> findAllByOrderByFullNameAsc();
    List<HrEmployee> findByStatusOrderByFullNameAsc(HrEmployee.Status status);
    Optional<HrEmployee> findByEmployeeCode(String employeeCode);
    Optional<HrEmployee> findFirstByUserId(Long userId);
    boolean existsByEmployeeCode(String employeeCode);
    boolean existsByOrganizationIdAndEmployeeCode(Long organizationId, String employeeCode);
    long countByStatus(HrEmployee.Status status);
}
