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

    /**
     * Resolves an account without relying on the ambient tenant filter.
     *
     * <p>{@link #findByCode} is filtered only because a request-scoped HandlerInterceptor switches
     * the Hibernate filter on and open-session-in-view keeps that one EntityManager for the whole
     * request. Anything running outside a request — a scheduled sweep, or a REQUIRES_NEW listener
     * on its own session — gets every tenant's copy of the same code back instead, and a bridge
     * that swallows its exceptions turns that into a silently missing journal entry.
     */
    Optional<Account> findByOrganizationIdAndCode(Long organizationId, String code);
    boolean existsByCode(String code);
}
