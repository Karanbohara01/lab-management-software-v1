package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdProcedureCatalog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OpdProcedureCatalogRepository extends JpaRepository<OpdProcedureCatalog, Long> {
    List<OpdProcedureCatalog> findAllByOrderByCategoryAscNameAsc();
    List<OpdProcedureCatalog> findByActiveTrueOrderByCategoryAscNameAsc();
    Optional<OpdProcedureCatalog> findByCodeIgnoreCase(String code);
}
