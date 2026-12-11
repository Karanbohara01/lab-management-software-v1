package np.com.lims.result;

import np.com.lims.result.entity.CriticalValueCallback;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface CriticalValueCallbackRepository extends JpaRepository<CriticalValueCallback, Long> {
    List<CriticalValueCallback> findByResultIdOrderByNotifiedAtDesc(Long resultId);

    /**
     * Every callback logged for an order, oldest first — what the printed report cites as evidence
     * that the critical value was actually communicated.
     */
    @org.springframework.data.jpa.repository.Query("""
            SELECT c FROM CriticalValueCallback c
            WHERE c.result.sample.order.id = :orderId
            ORDER BY c.notifiedAt ASC, c.id ASC
            """)
    List<CriticalValueCallback> findByOrderId(@org.springframework.data.repository.query.Param("orderId") Long orderId);
}
