package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdBed;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdBedRepository extends JpaRepository<IpdBed, Long> {
    List<IpdBed> findByWardIdAndIsActiveTrueOrderByBedNumberAsc(Long wardId);
    List<IpdBed> findByStatusAndIsActiveTrue(String status);
    List<IpdBed> findByIsActiveTrueOrderByBedNumberAsc();
    Optional<IpdBed> findByBedNumber(String bedNumber);
    long countByStatus(String status);
}
