package np.com.lims.ipd.repository;

import np.com.lims.ipd.entity.IpdClinicalNote;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface IpdClinicalNoteRepository extends JpaRepository<IpdClinicalNote, Long> {
    List<IpdClinicalNote> findByAdmissionIdOrderByRecordedAtDesc(Long admissionId);
}
