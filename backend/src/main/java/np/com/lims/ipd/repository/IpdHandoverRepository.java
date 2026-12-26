package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdHandover;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface IpdHandoverRepository extends JpaRepository<IpdHandover, Long> {
    List<IpdHandover> findByAdmissionIdOrderByHandedOverAtDesc(Long admissionId);
    Optional<IpdHandover> findFirstByAdmissionIdOrderByHandedOverAtDesc(Long admissionId);
}
