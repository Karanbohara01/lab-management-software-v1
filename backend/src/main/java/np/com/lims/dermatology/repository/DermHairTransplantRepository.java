package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermHairTransplant;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface DermHairTransplantRepository extends JpaRepository<DermHairTransplant, Long> {
    List<DermHairTransplant> findAllByOrderByProcedureDateDescIdDesc();
    List<DermHairTransplant> findByProcedureDateBetweenOrderByProcedureDateDescIdDesc(LocalDate from, LocalDate to);
}
