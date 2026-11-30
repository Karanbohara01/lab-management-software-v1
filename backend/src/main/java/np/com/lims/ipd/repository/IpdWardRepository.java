package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdWard;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdWardRepository extends JpaRepository<IpdWard, Long> {
    List<IpdWard> findByIsActiveTrueOrderByNameAsc();
    Optional<IpdWard> findByCode(String code);
}
