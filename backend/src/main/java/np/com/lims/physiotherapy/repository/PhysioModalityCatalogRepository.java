package np.com.lims.physiotherapy.repository;

import np.com.lims.physiotherapy.entity.PhysioModalityCatalog;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PhysioModalityCatalogRepository extends JpaRepository<PhysioModalityCatalog, Long> {
    List<PhysioModalityCatalog> findByActiveTrueOrderBySortOrderAscNameAsc();
    List<PhysioModalityCatalog> findAllByOrderBySortOrderAscNameAsc();
    Optional<PhysioModalityCatalog> findByCodeIgnoreCase(String code);
}
