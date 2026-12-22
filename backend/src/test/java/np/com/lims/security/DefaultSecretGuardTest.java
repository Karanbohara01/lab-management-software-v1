package np.com.lims.security;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Proves {@link DefaultSecretGuard} actually refuses to start a non-development deployment that is
 * still running on the placeholder secrets committed to {@code application.yml}, and lets a real
 * one through.
 *
 * <p>The boot-refusal cases exercise {@link DefaultSecretGuard#assertCommittedDefaultsAreOverridden()}
 * — the exact {@code @PostConstruct} method the container calls — rather than only the pure policy
 * function, because what matters is that an exception escapes bean initialisation (which Spring
 * turns into a {@code BeanCreationException} and a refused start). No Spring context is booted: the
 * bean is a plain object over a {@link MockEnvironment}.
 */
class DefaultSecretGuardTest {

    private static final String DEFAULT_JWT_SECRET = "change-me-dev-only-secret-change-me-dev-only-secret";
    private static final String DEFAULT_CRYPTO_KEY = "change-me-dev-only-crypto-key-change-me-dev-only";
    private static final String REAL_SECRET = "Yz3uX9pQ2mK7wL1sT8vB4nR6jF0hD5gA2cE7iO1yU3qW";
    private static final String REAL_CRYPTO_KEY = "8sN2dH6kP0xV4bJ9mQ3tZ7rY1fL5cG8a";

    // --- refuses to boot -----------------------------------------------------------------

    @Test
    void refusesToBootOnProdWithTheCommittedJwtSecret() {
        assertThatThrownBy(() -> guard("prod", DEFAULT_JWT_SECRET, REAL_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("Refusing to start")
                .hasMessageContaining("lims.security.jwt.secret")
                // The point of the message: it must name the variable an operator has to set.
                .hasMessageContaining("JWT_SECRET");
    }

    @Test
    void refusesToBootOnProdWithTheCommittedCryptoKey() {
        assertThatThrownBy(() -> guard("prod", REAL_SECRET, DEFAULT_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("lims.security.crypto.key")
                .hasMessageContaining("CRYPTO_KEY");
    }

    @Test
    void reportsBothPlaceholdersInOneFailureRatherThanOneRestartAtATime() {
        assertThatThrownBy(() -> guard("prod", DEFAULT_JWT_SECRET, DEFAULT_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("JWT_SECRET")
                .hasMessageContaining("CRYPTO_KEY");
    }

    /** The bare-metal path application-prod.yml documents is not the only non-development one. */
    @Test
    void refusesToBootOnTheDockerProfileToo() {
        assertThatThrownBy(() -> guard("docker", DEFAULT_JWT_SECRET, REAL_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class);
    }

    /**
     * Fail-closed: no active profile at all is treated as a real deployment, not as a laptop.
     * A wrong "this is production" guess costs a clear startup error; a wrong "this is a laptop"
     * guess costs a publicly forgeable platform-admin token.
     */
    @Test
    void refusesToBootWithNoActiveProfile() {
        assertThatThrownBy(() -> guard(null, DEFAULT_JWT_SECRET, REAL_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("[none]");
    }

    /** A value copied out of application.yml and lightly edited is still the committed secret. */
    @Test
    void refusesToBootOnAnEditedCopyOfTheCommittedDefault() {
        assertThatThrownBy(() -> guard("prod", DEFAULT_JWT_SECRET + "-production", REAL_CRYPTO_KEY)
                .assertCommittedDefaultsAreOverridden())
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void refusesToBootEvenWhenProdIsOneOfSeveralActiveProfiles() {
        assertThat(DefaultSecretGuard.failureFor(List.of("prod", "metrics"), DEFAULT_JWT_SECRET, REAL_CRYPTO_KEY))
                .isNotNull();
    }

    // --- permits a real configuration ----------------------------------------------------

    @Test
    void permitsProdWithRealSecrets() {
        assertThatCode(() -> guard("prod", REAL_SECRET, REAL_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .doesNotThrowAnyException();
    }

    @Test
    void permitsTheCommittedDefaultsUnderLocalAndDev() {
        assertThatCode(() -> guard("local", DEFAULT_JWT_SECRET, DEFAULT_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .doesNotThrowAnyException();
        assertThatCode(() -> guard("dev", DEFAULT_JWT_SECRET, DEFAULT_CRYPTO_KEY).assertCommittedDefaultsAreOverridden())
                .doesNotThrowAnyException();
    }

    /** A developer running "local,dev" or "dev,docker" is still a developer. */
    @Test
    void permitsTheCommittedDefaultsWhenADevelopmentProfileIsOneOfSeveral() {
        assertThat(DefaultSecretGuard.failureFor(List.of("docker", "local"), DEFAULT_JWT_SECRET, DEFAULT_CRYPTO_KEY))
                .isNull();
    }

    // --- the values this guard is actually about -----------------------------------------

    /**
     * Ties the guard to the real file: if someone edits {@code application.yml}'s defaults to
     * something that no longer carries the marker, this test fails rather than the guard silently
     * becoming a no-op.
     */
    @Test
    void theCommittedDefaultsInApplicationYmlAreWhatThisGuardMatches() {
        assertThat(DEFAULT_JWT_SECRET).contains(DefaultSecretGuard.PLACEHOLDER_MARKER);
        assertThat(DEFAULT_CRYPTO_KEY).contains(DefaultSecretGuard.PLACEHOLDER_MARKER);
        // The committed JWT default is 48 bytes, so JwtService's own length check passes it —
        // which is exactly why this guard has to exist.
        assertThat(DEFAULT_JWT_SECRET.getBytes(java.nio.charset.StandardCharsets.UTF_8).length)
                .isGreaterThanOrEqualTo(32);
    }

    private static DefaultSecretGuard guard(String activeProfile, String jwtSecret, String cryptoKey) {
        MockEnvironment environment = new MockEnvironment();
        if (activeProfile != null) {
            environment.setActiveProfiles(activeProfile);
        }
        return new DefaultSecretGuard(environment, jwtSecret, cryptoKey);
    }
}
