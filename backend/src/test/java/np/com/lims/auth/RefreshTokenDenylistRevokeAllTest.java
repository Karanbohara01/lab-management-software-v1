package np.com.lims.auth;

import np.com.lims.security.JwtProperties;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.jdbc.core.JdbcTemplate;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * The storage contract of "revoke every refresh token this user holds".
 *
 * <p>A denylist keyed by {@code jti} cannot name tokens it has never seen, so the revoke-all is a
 * cutoff row under a synthetic key. These tests pin the three properties the rest of the fix rests
 * on: the key can never collide with a real token, the row outlives every token it shadows, and the
 * cutoff is compared against the presented token's {@code iat}.
 *
 * <p>{@link JdbcTemplate} is mocked, so this runs with no database.
 */
@ExtendWith(MockitoExtension.class)
class RefreshTokenDenylistRevokeAllTest {

    private static final Long USER_ID = 42L;
    private static final Duration REFRESH_TTL = Duration.ofDays(7);

    @Mock private JdbcTemplate jdbc;

    private RefreshTokenDenylist denylist() {
        return new RefreshTokenDenylist(jdbc, new JwtProperties("x".repeat(48), Duration.ofMinutes(30),
                REFRESH_TTL, "lims-backend"));
    }

    @Test
    void revokeAllForUserUpsertsOneCutoffRowThatOutlivesEveryTokenItShadows() {
        Instant before = Instant.now();

        denylist().revokeAllForUser(USER_ID);

        ArgumentCaptor<Object> args = ArgumentCaptor.forClass(Object.class);
        ArgumentCaptor<String> sql = ArgumentCaptor.forClass(String.class);
        verify(jdbc).update(sql.capture(), args.capture(), args.capture(), args.capture());

        assertThat(sql.getValue())
                .as("a second reset must move the cutoff forward, not be ignored as already-revoked")
                .contains("ON DUPLICATE KEY UPDATE")
                .contains("PASSWORD_CHANGE");
        assertThat(args.getAllValues().get(0)).isEqualTo(RefreshTokenDenylist.allTokensKey(USER_ID));
        assertThat(args.getAllValues().get(1)).isEqualTo(USER_ID);
        // expires_at must be at least the refresh TTL out, or the nightly purge would drop the
        // cutoff while tokens it revokes are still signature-valid.
        assertThat((LocalDateTime) args.getAllValues().get(2))
                .isAfterOrEqualTo(LocalDateTime.ofInstant(before.plus(REFRESH_TTL), ZoneOffset.UTC));
    }

    @Test
    void isRevokedForUserComparesTheCutoffAgainstTheTokensIssuedAt() {
        Instant issuedAt = Instant.parse("2026-12-01T10:15:30Z");
        when(jdbc.queryForObject(anyString(), eq(Integer.class), any(), any())).thenReturn(1);

        assertThat(denylist().isRevokedForUser(USER_ID, issuedAt)).isTrue();

        ArgumentCaptor<Object> args = ArgumentCaptor.forClass(Object.class);
        verify(jdbc).queryForObject(anyString(), eq(Integer.class), args.capture(), args.capture());
        assertThat(args.getAllValues().get(0)).isEqualTo(RefreshTokenDenylist.allTokensKey(USER_ID));
        assertThat(args.getAllValues().get(1))
                .isEqualTo(LocalDateTime.ofInstant(issuedAt, ZoneOffset.UTC));
    }

    @Test
    void noCutoffRowMeansTheTokenIsFine() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), any(), any())).thenReturn(0);

        assertThat(denylist().isRevokedForUser(USER_ID, Instant.now())).isFalse();
    }

    /**
     * A token with no {@code iat} (nothing {@code JwtService} mints) counts as older than any
     * cutoff — fail closed, since its holder can just log in again.
     */
    @Test
    void aTokenWithoutAnIssuedAtIsTreatedAsOlderThanAnyCutoff() {
        when(jdbc.queryForObject(anyString(), eq(Integer.class), any(), any())).thenReturn(1);

        assertThat(denylist().isRevokedForUser(USER_ID, null)).isTrue();

        ArgumentCaptor<Object> args = ArgumentCaptor.forClass(Object.class);
        verify(jdbc).queryForObject(anyString(), eq(Integer.class), args.capture(), args.capture());
        assertThat(args.getAllValues().get(1)).isEqualTo(LocalDateTime.ofInstant(Instant.EPOCH, ZoneOffset.UTC));
    }

    /**
     * The synthetic key shares a {@code CHAR(36)} primary key with real token ids, so it has to fit
     * and it must be unreachable by any {@code jti} {@code JwtService} could mint (a UUID).
     */
    @Test
    void theSyntheticKeyFitsTheColumnAndCannotCollideWithARealTokenId() {
        for (long id : new long[]{1L, 42L, Long.MAX_VALUE}) {
            String key = RefreshTokenDenylist.allTokensKey(id);
            assertThat(key.length()).isLessThanOrEqualTo(36);
            assertThat(key).contains(String.valueOf(id));
            assertThat(isUuid(key)).isFalse();
        }
        assertThat(isUuid(UUID.randomUUID().toString())).as("sanity: the probe recognises a real jti").isTrue();
    }

    @Test
    void oneUsersRevokeAllDoesNotTouchAnother() {
        assertThat(RefreshTokenDenylist.allTokensKey(42L))
                .isNotEqualTo(RefreshTokenDenylist.allTokensKey(43L));
    }

    private static boolean isUuid(String candidate) {
        try {
            return UUID.fromString(candidate).toString().equals(candidate);
        } catch (IllegalArgumentException e) {
            return false;
        }
    }
}
