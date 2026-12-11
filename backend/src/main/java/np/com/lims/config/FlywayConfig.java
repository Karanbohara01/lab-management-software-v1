package np.com.lims.config;

import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.FlywayException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Used to call {@code flyway.repair()} before every {@code migrate()} — which silently rewrites
 * a migration's recorded checksum to match whatever its file currently contains. That's exactly
 * wrong for the one thing checksum validation exists to catch: a shipped migration edited in
 * place after it already ran elsewhere (see docs/DEPLOYMENT_RUNBOOK.md's "Known incident" on
 * V92/V94 — the historical case this {@code repair()} call was added for). Once that incident's
 * stored checksum was corrected, the blanket repair-every-boot was no longer fixing anything
 * real; it was just standing by to silently paper over the next accidental in-place edit instead
 * of failing the boot loudly, which is what should happen.
 */
@Configuration
public class FlywayConfig {

    private static final Logger log = LoggerFactory.getLogger(FlywayConfig.class);

    @Bean
    public FlywayMigrationStrategy flywayMigrationStrategy() {
        return flyway -> {
            try {
                flyway.migrate();
            } catch (FlywayException ex) {
                log.error("Flyway migration failed — if this is a checksum mismatch on an "
                        + "already-applied migration, see docs/DEPLOYMENT_RUNBOOK.md's "
                        + "\"Known incident\" section (never edit a shipped migration in place; "
                        + "ship a new version instead).", ex);
                throw ex;
            }
        };
    }
}
