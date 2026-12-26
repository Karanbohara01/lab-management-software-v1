package np.com.lims.dental.repository;

import np.com.lims.dental.entity.DentalClinicalPhoto;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface DentalClinicalPhotoRepository extends JpaRepository<DentalClinicalPhoto, Long> {

    List<DentalClinicalPhoto> findByVisitIdOrderByTakenDateDescIdDesc(Long visitId);

    List<DentalClinicalPhoto> findByPatientIdOrderByTakenDateDescIdDesc(Long patientId);
}
