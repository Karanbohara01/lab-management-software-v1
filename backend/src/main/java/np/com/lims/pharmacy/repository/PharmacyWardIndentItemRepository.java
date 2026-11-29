package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacyWardIndentItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PharmacyWardIndentItemRepository extends JpaRepository<PharmacyWardIndentItem, Long> {
    List<PharmacyWardIndentItem> findByIndentId(Long indentId);
}
