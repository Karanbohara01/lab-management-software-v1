package np.com.lims.platform;

import np.com.lims.platform.entity.Organization;
import np.com.lims.platform.entity.OrganizationStatus;
import np.com.lims.platform.entity.OrganizationType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OrganizationRepository extends JpaRepository<Organization, Long> {

    boolean existsBySlugIgnoreCase(String slug);

    java.util.Optional<Organization> findBySlugIgnoreCase(String slug);

    @Query("SELECT o.id FROM Organization o WHERE o.status IN (np.com.lims.platform.entity.OrganizationStatus.TRIAL, np.com.lims.platform.entity.OrganizationStatus.ACTIVE)")
    java.util.List<Long> findActiveIds();

    /**
     * Clinic list for the platform console, filtered server-side.
     *
     * <p>Every filter has to be applied here rather than on the returned page: the console shows a
     * paginated slice, so narrowing the loaded rows in the browser would filter page 1 and silently
     * report the unfiltered total next to it.
     *
     * <p>{@code pastDue} keys off the clinic's <em>current</em> subscription — the latest one by
     * {@code startedAt} — not any past-due subscription in its history, which would keep flagging a
     * clinic that has since paid and moved onto a new period.
     */
    @Query("""
            SELECT o FROM Organization o
            WHERE (:q IS NULL
               OR LOWER(o.name) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(o.slug) LIKE LOWER(CONCAT('%', :q, '%'))
               OR LOWER(o.contactEmail) LIKE LOWER(CONCAT('%', :q, '%')))
              AND (:status IS NULL OR o.status = :status)
              AND (:type IS NULL OR o.organizationType = :type)
              AND (:pastDue = FALSE OR EXISTS (
                    SELECT 1 FROM Subscription s
                    WHERE s.organization.id = o.id
                      AND s.status = np.com.lims.platform.entity.SubscriptionStatus.PAST_DUE
                      AND s.startedAt = (
                            SELECT MAX(s2.startedAt) FROM Subscription s2
                            WHERE s2.organization.id = o.id)))
            """)
    Page<Organization> search(@Param("q") String query,
                              @Param("status") OrganizationStatus status,
                              @Param("type") OrganizationType type,
                              @Param("pastDue") boolean pastDue,
                              Pageable pageable);
}
