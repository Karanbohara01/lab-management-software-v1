package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalSpecialistRule;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DentalSpecialistRuleRepository extends JpaRepository<DentalSpecialistRule, Long> {
    Optional<DentalSpecialistRule> findByDoctorNameIgnoreCase(String doctorName);
    List<DentalSpecialistRule> findAllByOrderByDoctorNameAsc();
}
