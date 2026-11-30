package np.com.lims.radiology.repository;

import np.com.lims.radiology.entity.RadiologyProcedure;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface RadiologyProcedureRepository extends JpaRepository<RadiologyProcedure, Long> {
    List<RadiologyProcedure> findByIsActiveTrueOrderByNameAsc();
    List<RadiologyProcedure> findByModalityCodeAndIsActiveTrueOrderByNameAsc(String modalityCode);
    Optional<RadiologyProcedure> findByCode(String code);
}
