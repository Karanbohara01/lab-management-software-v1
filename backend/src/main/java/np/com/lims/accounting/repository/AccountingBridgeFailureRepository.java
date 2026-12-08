package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.AccountingBridgeFailure;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AccountingBridgeFailureRepository extends JpaRepository<AccountingBridgeFailure, Long> {
    List<AccountingBridgeFailure> findByResolvedFalseOrderByCreatedAtDesc();
    long countByResolvedFalse();
}
