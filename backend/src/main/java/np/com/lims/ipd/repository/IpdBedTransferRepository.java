package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdBedTransfer;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IpdBedTransferRepository extends JpaRepository<IpdBedTransfer, Long> {
    List<IpdBedTransfer> findByAdmissionIdOrderByTransferredAtDesc(Long admissionId);
}
