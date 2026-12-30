package np.com.lims.patient;

import np.com.lims.common.text.PersonNameNormalizer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Idempotent startup hygiene runner that normalizes any legacy lowercase, ALL-CAPS,
 * or glued-salutation patient names (e.g. {@code mrs.uma kandel} → {@code Mrs.} / {@code Uma Kandel},
 * {@code mrs.sarita kumari k.c} → {@code Mrs.} / {@code Sarita Kumari K.C.}).
 */
@Component
public class PatientNameNormalizationRunner implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(PatientNameNormalizationRunner.class);

    private final JdbcTemplate jdbcTemplate;

    public PatientNameNormalizationRunner(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            List<Object[]> updates = new ArrayList<>();
            jdbcTemplate.query(
                    "SELECT id, salutation, full_name FROM patient",
                    rs -> {
                        long id = rs.getLong("id");
                        String oldSal = rs.getString("salutation");
                        String oldName = rs.getString("full_name");
                        var norm = PersonNameNormalizer.normalizePatientName(oldSal, oldName);
                        if (!Objects.equals(oldSal, norm.salutation()) || !Objects.equals(oldName, norm.fullName())) {
                            updates.add(new Object[]{norm.salutation(), norm.fullName(), id});
                        }
                    }
            );
            if (!updates.isEmpty()) {
                jdbcTemplate.batchUpdate(
                        "UPDATE patient SET salutation = ?, full_name = ? WHERE id = ?",
                        updates
                );
                log.info("Normalized {} existing patient names to clinical Title Case", updates.size());
            }
        } catch (Exception ex) {
            log.warn("Patient name normalization pass skipped: {}", ex.getMessage());
        }
    }
}
