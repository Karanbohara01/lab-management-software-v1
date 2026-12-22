package np.com.lims.security;

import jakarta.annotation.PostConstruct;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Refuses to start when a deployment is still running on the placeholder secrets committed to this
 * repository.
 *
 * <p>{@code application.yml} ships working defaults for {@code lims.security.jwt.secret} and
 * {@code lims.security.crypto.key} so a developer can clone and run. Both are published in the
 * repository's history, and nothing stopped a real deployment from inheriting them:
 * <ul>
 *   <li>{@link JwtService} only checks that the signing secret is at least 32 bytes. The committed
 *       default is 48, so it passed — and with it anyone holding this repository can forge an
 *       access token for user 1 ({@code superadmin}, who holds {@code PERM_PLATFORM_MANAGE}).</li>
 *   <li>{@code CryptoService} only checks that the crypto key is non-blank. With the committed
 *       default, every organization's stored payment-gateway credentials are encrypted under a
 *       key the whole world has.</li>
 * </ul>
 *
 * <p>{@code docker-compose.prod.yml} already guards the container path with {@code ${JWT_SECRET:?}},
 * which fails the <em>compose</em> run before the JVM starts. But {@code application-prod.yml}'s own
 * header documents bare-metal / VM deployment outside Docker as supported, and on that path an
 * unset {@code JWT_SECRET} simply booted on the published value with nothing in the log to say so.
 * This guard closes that path, in the application itself, where no deployment method can skip it.
 *
 * <p>Permitted only under the {@code local} and {@code dev} profiles — the two profiles that exist
 * so a throwaway machine can run without configuration ({@code DevDataSeeder} is scoped to exactly
 * the same pair). Every other profile, <em>including no profile at all</em>, is treated as a real
 * deployment: failing closed is the only safe default here, since the cost of a wrong "this is
 * production" guess is a clear startup error, and the cost of a wrong "this is a laptop" guess is a
 * publicly forgeable platform-admin token.
 *
 * <p>Matching is on the {@value #PLACEHOLDER_MARKER} marker the two defaults share rather than on
 * their exact text, so a value copied from {@code application.yml} and lightly edited — the obvious
 * way to "set" these without understanding them — is caught too.
 */
@Component
public class DefaultSecretGuard {

    private static final Logger log = LoggerFactory.getLogger(DefaultSecretGuard.class);

    /** The substring both committed defaults carry; see the class javadoc for why this and not an exact match. */
    static final String PLACEHOLDER_MARKER = "change-me-dev-only";

    /** Profiles on which the committed defaults are acceptable. Everything else must configure its own. */
    static final Set<String> DEVELOPMENT_PROFILES = Set.of("local", "dev");

    private final List<String> activeProfiles;
    private final String jwtSecret;
    private final String cryptoKey;

    public DefaultSecretGuard(Environment environment,
                              @Value("${lims.security.jwt.secret:}") String jwtSecret,
                              @Value("${lims.security.crypto.key:}") String cryptoKey) {
        this.activeProfiles = List.of(environment.getActiveProfiles());
        this.jwtSecret = jwtSecret;
        this.cryptoKey = cryptoKey;
    }

    @PostConstruct
    void assertCommittedDefaultsAreOverridden() {
        String failure = failureFor(activeProfiles, jwtSecret, cryptoKey);
        if (failure != null) {
            throw new IllegalStateException(failure);
        }
        log.info("Secret check passed for profiles {}: no committed placeholder secrets in use",
                activeProfiles.isEmpty() ? "[none]" : activeProfiles);
    }

    /**
     * The startup failure message, or {@code null} when the configuration is acceptable. Pure and
     * package-private so the policy can be tested without booting a context.
     */
    static String failureFor(Collection<String> activeProfiles, String jwtSecret, String cryptoKey) {
        if (isDevelopment(activeProfiles)) {
            return null;
        }
        List<String> problems = new ArrayList<>();
        if (isPlaceholder(jwtSecret)) {
            problems.add("lims.security.jwt.secret is still the placeholder committed to this "
                    + "repository. Set the JWT_SECRET environment variable to a unique random value of "
                    + "at least 32 bytes (for example: openssl rand -base64 48). Until you do, anyone "
                    + "with a copy of this source can sign a token for any user, including superadmin.");
        }
        if (isPlaceholder(cryptoKey)) {
            problems.add("lims.security.crypto.key is still the placeholder committed to this "
                    + "repository. Set the CRYPTO_KEY environment variable to a unique random value "
                    + "(for example: openssl rand -base64 32). Until you do, every organization's "
                    + "stored gateway credentials are encrypted under a publicly known key. Note that "
                    + "changing this key makes values already encrypted under the old one unreadable.");
        }
        if (problems.isEmpty()) {
            return null;
        }
        StringBuilder message = new StringBuilder("Refusing to start with placeholder security secrets (active profile")
                .append(activeProfiles.size() == 1 ? " " : "s ")
                .append(activeProfiles.isEmpty() ? "[none]" : activeProfiles)
                .append("). The committed defaults are only permitted under the ")
                .append(DEVELOPMENT_PROFILES.stream().sorted().toList())
                .append(" profiles.");
        for (String problem : problems) {
            message.append("\n  - ").append(problem);
        }
        return message.toString();
    }

    private static boolean isDevelopment(Collection<String> activeProfiles) {
        return activeProfiles != null && activeProfiles.stream()
                .filter(p -> p != null)
                .map(p -> p.trim().toLowerCase(Locale.ROOT))
                .anyMatch(DEVELOPMENT_PROFILES::contains);
    }

    private static boolean isPlaceholder(String value) {
        return value != null && value.toLowerCase(Locale.ROOT).contains(PLACEHOLDER_MARKER);
    }
}
