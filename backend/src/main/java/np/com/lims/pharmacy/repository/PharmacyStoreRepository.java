package np.com.lims.pharmacy.repository;

import np.com.lims.pharmacy.entity.PharmacyStore;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PharmacyStoreRepository extends JpaRepository<PharmacyStore, Long> {
    Optional<PharmacyStore> findByStoreCode(String storeCode);
    List<PharmacyStore> findByIsActiveTrueOrderByStoreNameAsc();
}
