package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdDeposit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IpdDepositRepository extends JpaRepository<IpdDeposit, Long> {
    List<IpdDeposit> findByAdmissionIdOrderByReceivedAtDesc(Long admissionId);
}
