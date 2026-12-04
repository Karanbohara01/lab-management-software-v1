package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalProcedureCatalog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface DentalProcedureCatalogRepository extends JpaRepository<DentalProcedureCatalog, Long> {

    boolean existsByCodeIgnoreCase(String code);

    @Query("""
            SELECT c FROM DentalProcedureCatalog c
            WHERE (:category IS NULL OR :category = '' OR c.category = :category)
              AND (:activeOnly = FALSE OR c.active = TRUE)
            ORDER BY c.category ASC, c.name ASC
            """)
    List<DentalProcedureCatalog> findFiltered(@Param("category") String category, @Param("activeOnly") boolean activeOnly);
}
