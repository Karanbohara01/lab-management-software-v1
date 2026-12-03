package np.com.lims.dermatology.repository;

import np.com.lims.dermatology.entity.DermProcedureCatalog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DermProcedureCatalogRepository extends JpaRepository<DermProcedureCatalog, Long> {

    @Query("SELECT c FROM DermProcedureCatalog c WHERE " +
           "(:category IS NULL OR :category = '' OR c.category = :category) AND " +
           "(:activeOnly = false OR c.active = true) " +
           "ORDER BY c.category ASC, c.name ASC")
    List<DermProcedureCatalog> findFiltered(
            @Param("category") String category,
            @Param("activeOnly") boolean activeOnly);

    boolean existsByCodeIgnoreCase(String code);
}
