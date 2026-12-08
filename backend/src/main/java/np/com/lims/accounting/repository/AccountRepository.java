package np.com.lims.accounting.repository;

import np.com.lims.accounting.entity.Account;
import np.com.lims.accounting.entity.AccountType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AccountRepository extends JpaRepository<Account, Long> {
    List<Account> findAllByOrderByCodeAsc();
    List<Account> findByAccountTypeOrderByCodeAsc(AccountType accountType);
    Optional<Account> findByCode(String code);
    boolean existsByCode(String code);
}
