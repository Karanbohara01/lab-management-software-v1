package np.com.lims.doctor;

import jakarta.persistence.LockModeType;
import np.com.lims.doctor.entity.Doctor;
import np.com.lims.doctor.entity.ReferrerType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface DoctorRepository extends JpaRepository<Doctor, Long> {

    boolean existsByNmcNumberIgnoreCase(String nmcNumber);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT d FROM Doctor d WHERE d.id = :id")
    Optional<Doctor> findWithLockById(@Param("id") Long id);

    @Query("""
            SELECT d FROM Doctor d
            WHERE (:search IS NULL OR LOWER(d.fullName) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(d.specialization, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(d.contactPerson, '')) LIKE LOWER(CONCAT('%', :search, '%'))
                   OR LOWER(COALESCE(d.affiliatedOrganization, '')) LIKE LOWER(CONCAT('%', :search, '%')))
              AND (:activeOnly = FALSE OR d.active = TRUE)
              AND (:referrerType IS NULL OR d.referrerType = :referrerType)
            """)
    Page<Doctor> search(@Param("search") String search,
                        @Param("activeOnly") boolean activeOnly,
                        @Param("referrerType") ReferrerType referrerType,
                        Pageable pageable);
}
