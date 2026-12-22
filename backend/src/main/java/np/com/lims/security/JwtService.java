package np.com.lims.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.ExpiredJwtException;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

@Service
public class JwtService {

    private static final String CLAIM_TYPE = "typ";
    private static final String CLAIM_READ_ONLY = "ro";
    private static final String CLAIM_IMPERSONATED_BY = "imp";

    /** Read-only support sessions expire automatically after 20 minutes and carry no refresh token. */
    static final Duration SUPPORT_SESSION_TTL = Duration.ofMinutes(20);

    /**
     * Fixed rather than configurable: the token exists only to bridge the gap between a click and
     * the browser's GET for a file, which is sub-second in practice. Two minutes covers a slow
     * connection without becoming a second session token. A deployment that needs it longer has a
     * different problem (serve the file through the authenticated fetch path instead).
     */
    static final Duration DOWNLOAD_TOKEN_TTL = Duration.ofMinutes(2);

    /**
     * The verified contents of a token, for callers that need more than the subject — the
     * refresh flow needs {@code jti} (to denylist it) and {@code expiresAt} (so the denylist row
     * can be purged once the token could no longer be replayed anyway).
     *
     * @param subject   the user's numeric id as a string — see {@code AuthService.issueTokens}
     * @param jti       the token's unique id; present on REFRESH tokens, {@code null} on tokens
     *                  issued before V120 added it (those are still accepted until they expire,
     *                  seven days at most, and simply cannot be individually revoked)
     * @param issuedAt  the {@code iat} claim — what {@code RefreshTokenDenylist.isRevokedForUser}
     *                  compares against a password-change cutoff, since a revoke-all cannot name
     *                  individual {@code jti}s it has never seen. {@code null} only for a token
     *                  signed with our key by something other than {@link JwtService}; callers
     *                  treat that as "older than any cutoff".
     * @param expiresAt when the signature stops validating
     */
    public record ParsedToken(String subject, String jti, Instant issuedAt, Instant expiresAt) {
    }

    public record AccessTokenInfo(String subject, boolean readOnly, String impersonatedBy) {
    }

    private final JwtProperties properties;
    private final SecretKey key;

    public JwtService(JwtProperties properties) {
        this.properties = properties;
        byte[] secretBytes = properties.secret().getBytes(StandardCharsets.UTF_8);
        if (secretBytes.length < 32) {
            throw new IllegalStateException("lims.security.jwt.secret must be at least 32 bytes");
        }
        this.key = Keys.hmacShaKeyFor(secretBytes);
    }

    public String issueAccessToken(String subject) {
        return issue(subject, TokenType.ACCESS, properties.accessTokenTtl().toSeconds(), null);
    }

    /**
     * Carries a random {@code jti} so one specific refresh token can be revoked (logout, or the
     * rotation on every refresh) without invalidating the user's other sessions — the denylist in
     * {@code refresh_token_denylist} is keyed by it.
     */
    public String issueRefreshToken(String subject) {
        return issue(subject, TokenType.REFRESH, properties.refreshTokenTtl().toSeconds(),
                UUID.randomUUID().toString());
    }

    /** See {@link TokenType#DOWNLOAD}. Expires {@link #DOWNLOAD_TOKEN_TTL} after issue. */
    public String issueDownloadToken(String subject) {
        return issue(subject, TokenType.DOWNLOAD, DOWNLOAD_TOKEN_TTL.toSeconds(), null);
    }

    /**
     * Issues a short-lived, read-only ACCESS token for an audited platform-support session.
     * {@link JwtAuthenticationFilter} rejects any non-read HTTP method carrying this token.
     */
    public String issueSupportAccessToken(String subject, String impersonatedBy) {
        Instant now = Instant.now();
        return Jwts.builder()
                .issuer(properties.issuer())
                .subject(subject)
                .claim(CLAIM_TYPE, TokenType.ACCESS.name())
                .claim(CLAIM_READ_ONLY, true)
                .claim(CLAIM_IMPERSONATED_BY, impersonatedBy)
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(SUPPORT_SESSION_TTL.toSeconds())))
                .signWith(key)
                .compact();
    }

    public long supportSessionTtlSeconds() {
        return SUPPORT_SESSION_TTL.toSeconds();
    }

    public long accessTokenTtlSeconds() {
        return properties.accessTokenTtl().toSeconds();
    }

    /** How long a refresh token lives — the horizon a revoke-all-for-user marker has to outlast. */
    public Duration refreshTokenTtl() {
        return properties.refreshTokenTtl();
    }

    public Duration downloadTokenTtl() {
        return DOWNLOAD_TOKEN_TTL;
    }

    /** Parses and validates a token, asserting the expected type. Throws {@link ApiException} on any failure. */
    public String parseSubject(String token, TokenType expectedType) {
        return parse(token, expectedType).subject();
    }

    /** Parses an ACCESS token and exposes support-session read-only/impersonator claims if present. */
    public AccessTokenInfo parseAccess(String token) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(properties.issuer())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            if (!TokenType.ACCESS.name().equals(claims.get(CLAIM_TYPE, String.class))) {
                throw new ApiException(ErrorCode.TOKEN_INVALID, "Unexpected token type");
            }
            boolean readOnly = Boolean.TRUE.equals(claims.get(CLAIM_READ_ONLY, Boolean.class));
            String impersonatedBy = claims.get(CLAIM_IMPERSONATED_BY, String.class);
            return new AccessTokenInfo(claims.getSubject(), readOnly, impersonatedBy);
        } catch (ExpiredJwtException e) {
            throw new ApiException(ErrorCode.TOKEN_EXPIRED, "Token has expired");
        } catch (JwtException | IllegalArgumentException e) {
            throw new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid");
        }
    }

    /**
     * Parses and validates a token, asserting the expected type, and returns the claims the auth
     * flows need. Throws {@link ApiException} ({@code TOKEN_EXPIRED} / {@code TOKEN_INVALID}) on
     * any failure — a bad signature, wrong issuer, wrong {@code typ}, malformed input.
     */
    public ParsedToken parse(String token, TokenType expectedType) {
        try {
            Claims claims = Jwts.parser()
                    .verifyWith(key)
                    .requireIssuer(properties.issuer())
                    .build()
                    .parseSignedClaims(token)
                    .getPayload();
            if (!expectedType.name().equals(claims.get(CLAIM_TYPE, String.class))) {
                throw new ApiException(ErrorCode.TOKEN_INVALID, "Unexpected token type");
            }
            Date exp = claims.getExpiration();
            Date iat = claims.getIssuedAt();
            return new ParsedToken(claims.getSubject(), claims.getId(),
                    iat == null ? null : iat.toInstant(),
                    exp == null ? null : exp.toInstant());
        } catch (ExpiredJwtException e) {
            throw new ApiException(ErrorCode.TOKEN_EXPIRED, "Token has expired");
        } catch (JwtException | IllegalArgumentException e) {
            throw new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid");
        }
    }

    private String issue(String subject, TokenType type, long ttlSeconds, String jti) {
        Instant now = Instant.now();
        var builder = Jwts.builder()
                .issuer(properties.issuer())
                .subject(subject)
                .claim(CLAIM_TYPE, type.name())
                .issuedAt(Date.from(now))
                .expiration(Date.from(now.plusSeconds(ttlSeconds)));
        if (jti != null) {
            builder.id(jti);
        }
        return builder.signWith(key).compact();
    }
}
