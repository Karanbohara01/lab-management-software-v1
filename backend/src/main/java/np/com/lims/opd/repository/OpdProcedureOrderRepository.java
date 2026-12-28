package np.com.lims.opd.repository;

import np.com.lims.opd.entity.OpdProcedureOrder;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.time.LocalDate;
import java.util.List;

@Repository
public interface OpdProcedureOrderRepository extends JpaRepository<OpdProcedureOrder, Long> {
    List<OpdProcedureOrder> findAllByOrderByOrderDateDescIdDesc();
    List<OpdProcedureOrder> findByOrderDateOrderByIdDesc(LocalDate orderDate);
}
