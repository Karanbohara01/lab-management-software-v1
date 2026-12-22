package np.com.lims.auth;

import np.com.lims.auth.dto.ChangePasswordRequest;
import np.com.lims.auth.dto.CurrentUserResponse;
import np.com.lims.auth.dto.DownloadTokenResponse;
import np.com.lims.auth.dto.ForgotPasswordRequest;
import np.com.lims.auth.dto.LoginRequest;
import np.com.lims.auth.dto.LogoutRequest;
import np.com.lims.auth.dto.ResetPasswordRequest;
import np.com.lims.auth.dto.TokenResponse;
import np.com.lims.auth.entity.PasswordResetToken;
import np.com.lims.common.audit.AuditService;
import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.messaging.gateway.EmailGateway;
import np.com.lims.platform.ModuleEntitlementService;
import np.com.lims.security.JwtService;
import np.com.lims.security.TokenType;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);
    private static final String MODULE = "AUTH";
    private static final Duration RESET_TOKEN_TTL = Duration.ofHours(1);
    private static final SecureRandom RANDOM = new SecureRandom();

    /**
     * Upper bound on how many same-named accounts one login attempt will bcrypt against. See
     * {@link #selectCandidates} — with a 12-round bcrypt at ~250 ms a hit, an attacker who could
     * register "admin" at many clinics would otherwise turn every wrong password for "admin" into
     * seconds of CPU on the login thread.
     */
    static final int MAX_LOGIN_CANDIDATES = 5;

    private final JwtService jwtService;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final LoginAttemptLimiter loginAttemptLimiter;
    private final PasswordResetTokenRepository resetTokenRepository;
    private final PasswordResetAttemptLimiter resetAttemptLimiter;
    private final RefreshTokenDenylist refreshTokenDenylist;
    private final EmailGateway emailGateway;
    private final AuditService auditService;
    private final ModuleEntitlementService moduleEntitlementService;
    private final String publicUrl;

    public AuthService(JwtService jwtService,
                       UserRepository userRepository,
                       PasswordEncoder passwordEncoder,
                       LoginAttemptLimiter loginAttemptLimiter,
                       PasswordResetTokenRepository resetTokenRepository,
                       PasswordResetAttemptLimiter resetAttemptLimiter,
                       RefreshTokenDenylist refreshTokenDenylist,
                       EmailGateway emailGateway,
                       AuditService auditService,
                       ModuleEntitlementService moduleEntitlementService,
                       @Value("${lims.app.public-url}") String publicUrl) {
        this.jwtService = jwtService;
        this.userRepository = userRepository;
        this.passwordEncoder = passwordEncoder;
        this.loginAttemptLimiter = loginAttemptLimiter;
        this.resetTokenRepository = resetTokenRepository;
        this.resetAttemptLimiter = resetAttemptLimiter;
        this.refreshTokenDenylist = refreshTokenDenylist;
        this.emailGateway = emailGateway;
        this.auditService = auditService;
        this.moduleEntitlementService = moduleEntitlementService;
        this.publicUrl = publicUrl;
    }

    /**
     * Notes on two things that are easy to get wrong in a multi-tenant login:
     * <ol>
     *   <li><b>Suspension</b> — deliberately NOT checked here. A suspended clinic's admin must
     *       still be able to log in to pay their way back in. Enforced per-request instead, in
     *       {@code TenantFilterInterceptor}, which allows only {@code /auth/**} and
     *       {@code /billing/subscription/**} through while suspended; everything else gets a 402.
     *       See that class's javadoc for the full reasoning.</li>
     *   <li><b>Username collisions across clinics</b> — usernames are only unique WITHIN an
     *       organization ({@code UNIQUE (organization_id, username)}, by design: every clinic can
     *       have its own "admin"), so a plain "look up by username" is not safe here — two
     *       different clinics picking overlapping usernames (even differing only by case) is a
     *       real, expected scenario, not a data bug (confirmed live: a self-signed-up clinic's
     *       admin and an unrelated earlier test account both landed on "karan"/"Karan", and the
     *       naive {@code findByUsernameIgnoreCase} — a single-result query — started throwing
     *       {@code IncorrectResultSizeDataAccessException} on every login attempt for BOTH
     *       accounts, silently surfaced as a generic "Authentication failed" with no indication of
     *       the real cause). Fixed by fetching every candidate across all organizations and
     *       testing the submitted password against each one — the password itself is what
     *       disambiguates which specific account the person means, so no separate
     *       "which clinic" field is needed on the login form. {@link #issueTokens} then mints the
     *       JWT's subject as the user's numeric, globally-unique ID rather than their username, so
     *       this same ambiguity can never resurface on every subsequent authenticated request via
     *       {@code JwtAuthenticationFilter} — only this one login step ever needs to disambiguate.
     *       {@link #selectCandidates} bounds how many of those candidates actually get a bcrypt
     *       check.
     *   </li>
     * </ol>
     */
    @Transactional
    public TokenResponse login(LoginRequest request) {
        loginAttemptLimiter.assertNotLocked(request.username());

        List<User> candidates = userRepository.findAllByUsernameIgnoreCase(request.username());
        if (candidates.isEmpty()) {
            userRepository.findByEmailIgnoreCase(request.username()).ifPresent(candidates::add);
        }
        User user = selectCandidates(candidates, request.username()).stream()
                .filter(u -> passwordEncoder.matches(request.password(), u.getPasswordHash()))
                .findFirst()
                .orElse(null);

        if (user == null) {
            loginAttemptLimiter.recordFailure(request.username());
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS, "Invalid username or password");
        }

        loginAttemptLimiter.recordSuccess(request.username());
        user.recordLogin(Instant.now());

        return issueTokens(user);
    }

    /**
     * Narrows the same-named accounts to the ones worth a bcrypt check, cheapest filter first.
     * Semantics are unchanged from "try every enabled candidate" in the common case, and bounded
     * in the pathological one:
     * <ul>
     *   <li>Disabled accounts are dropped before any hashing — they could never log in, and
     *       hashing against them only told an attacker (via timing) that the name exists.</li>
     *   <li>Exactly one enabled match — by far the normal case — is checked alone. No ordering,
     *       no cap, one bcrypt.</li>
     *   <li>Several enabled matches are ordered so that accounts whose stored username equals the
     *       submitted one byte-for-byte come first (the person typed what they registered; the
     *       case-insensitive query is only there because clinics' "Admin" and "admin" collide),
     *       then capped at {@link #MAX_LOGIN_CANDIDATES}. Order within each group is whatever the
     *       database returned, so the cap is deterministic across the attempts of one session.</li>
     * </ul>
     * The cap is a denial-of-service bound, not a correctness rule: a sixth clinic that picked the
     * same username as five others AND typed it in a different case than registered falls outside
     * it, and that admin's fix is to log in with their email address instead, which is unique.
     */
    static List<User> selectCandidates(List<User> candidates, String submittedUsername) {
        List<User> enabled = candidates.stream().filter(User::isEnabled).toList();
        if (enabled.size() <= 1) {
            return enabled;
        }
        String submitted = submittedUsername == null ? "" : submittedUsername.trim();
        return enabled.stream()
                .sorted(Comparator.comparing((User u) -> !submitted.equals(u.getUsername())))
                .limit(MAX_LOGIN_CANDIDATES)
                .toList();
    }

    /**
     * Exchanges a refresh token for a new pair and <b>rotates</b>: the presented token's
     * {@code jti} goes on the {@link RefreshTokenDenylist} before the new pair is issued, so each
     * refresh token is good for one refresh (plus the short rotation grace the denylist explains).
     * A denylisted {@code jti} is rejected as {@code TOKEN_INVALID} — indistinguishable from a
     * forged or tampered token on purpose, so a replay reveals nothing about why it failed.
     *
     * <p>Also rejects a token that predates a password change on the account — the same
     * {@code TOKEN_INVALID}, for the same reason.
     *
     * <p>Not {@code readOnly}: the denylist write is part of this transaction, so a failure to
     * record the rotation also withholds the new pair rather than leaving two live tokens.
     */
    @Transactional
    public TokenResponse refresh(String refreshToken) {
        JwtService.ParsedToken parsed = jwtService.parse(refreshToken, TokenType.REFRESH);
        if (refreshTokenDenylist.isRevoked(parsed.jti())) {
            throw new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid");
        }
        Long userId = parseUserId(parsed.subject());
        // A password change revokes every token issued before it; see
        // RefreshTokenDenylist.revokeAllForUser for why this is a cutoff and not a jti.
        if (refreshTokenDenylist.isRevokedForUser(userId, parsed.issuedAt())) {
            throw new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid");
        }
        User user = userRepository.findWithRolesById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid"));
        if (!user.isEnabled()) {
            throw new ApiException(ErrorCode.ACCESS_DENIED, "Account is disabled");
        }
        refreshTokenDenylist.revoke(parsed.jti(), userId, RefreshTokenDenylist.Reason.ROTATION, expiryOf(parsed));
        return issueTokens(user);
    }

    /**
     * Revokes the refresh token the client hands back. Never fails from the caller's point of
     * view: no body, an already-expired token or a token we did not sign all mean there is nothing
     * left to revoke, and the client is clearing its own storage regardless — a 4xx here would
     * only make the sign-out button look broken. Runs unauthenticated (see
     * {@code AuthController.logout}), so the user for the audit row comes from the token, not the
     * security context.
     */
    @Transactional
    public void logout(LogoutRequest request) {
        String refreshToken = request == null ? null : request.refreshToken();
        if (refreshToken == null || refreshToken.isBlank()) {
            return;
        }
        JwtService.ParsedToken parsed;
        try {
            parsed = jwtService.parse(refreshToken.trim(), TokenType.REFRESH);
        } catch (ApiException ex) {
            log.debug("Logout presented an unusable refresh token ({}); nothing to revoke", ex.errorCode());
            return;
        }
        Long userId;
        try {
            userId = parseUserId(parsed.subject());
        } catch (ApiException ex) {
            // A pre-id-subject token from before the filter switched to numeric ids: it cannot be
            // tied to a user row, and it will not be accepted by refresh() either.
            return;
        }
        refreshTokenDenylist.revoke(parsed.jti(), userId, RefreshTokenDenylist.Reason.LOGOUT, expiryOf(parsed));

        userRepository.findWithRolesById(userId).ifPresent(user ->
                withTenant(user.getOrganizationId(), () -> auditService.record(MODULE, "LOGOUT", "User",
                        user.getId(), "Signed out " + user.getUsername(), null, null)));
    }

    /**
     * Mints the short-lived token {@code JwtAuthenticationFilter} accepts as {@code ?token=} on a
     * GET. The expiry is read back from the minted token rather than recomputed so the client
     * sees exactly what the server will enforce.
     */
    public DownloadTokenResponse downloadToken(Long userId) {
        String token = jwtService.issueDownloadToken(String.valueOf(userId));
        Instant expiresAt = jwtService.parse(token, TokenType.DOWNLOAD).expiresAt();
        return new DownloadTokenResponse(token, expiresAt);
    }

    @Transactional(readOnly = true)
    public CurrentUserResponse currentUser(Long userId) {
        return userRepository.findWithRolesById(userId)
                .map(this::payloadFor)
                .orElseThrow(() -> new ApiException(ErrorCode.AUTHENTICATION_REQUIRED, "Session is no longer valid"));
    }

    /**
     * Always succeeds from the caller's point of view, regardless of whether {@code email}
     * actually belongs to an account — the response must never let a caller distinguish "sent" vs
     * "no such account" (classic email-enumeration leak). Silently does nothing (no row created,
     * no email sent) when the address doesn't match an enabled user, or when
     * {@link PasswordResetAttemptLimiter} has already capped this address for the window.
     */
    @Transactional
    public void forgotPassword(ForgotPasswordRequest request) {
        if (!resetAttemptLimiter.tryAcquire(request.email())) {
            return;
        }
        User user = userRepository.findByEmailIgnoreCase(request.email()).orElse(null);
        if (user == null || !user.isEnabled()) {
            return;
        }

        String rawToken = generateRawToken();
        PasswordResetToken token = PasswordResetToken.issueFor(user, hash(rawToken), Instant.now().plus(RESET_TOKEN_TTL));
        resetTokenRepository.save(token);

        String link = trimTrailingSlash(publicUrl) + "/reset-password?token=" + rawToken;
        EmailGateway.Result result = emailGateway.send(user.getEmail(), "Reset your LabOS password",
                "We received a request to reset your LabOS password.\n\n"
                        + "Reset it here (expires in 1 hour): " + link + "\n\n"
                        + "If you didn't request this, you can safely ignore this email — your password won't change.");
        if (!result.isSent()) {
            // Not surfaced to the caller (would leak account existence) — but worth knowing about
            // operationally, e.g. SMTP misconfigured in production.
            log.warn("Password reset email to {} not sent: {} — {}", user.getEmail(), result.errorCode(), result.errorMessage());
        }

        withTenant(user.getOrganizationId(), () -> auditService.record(MODULE, "PASSWORD_RESET_REQUESTED", "User",
                user.getId(), "Password reset requested for " + user.getUsername(), null, null));
    }

    /**
     * Changes the signed-in user's own password. Until this existed a user could not rotate their
     * own credential at all: the only route was {@code forgot-password}, which depends on outbound
     * email reaching them, or asking an administrator to reset it — so "I think someone saw my
     * password" meant either waiting on SMTP or telling a colleague. It also left every account
     * created by an operator sitting on the initial password that operator chose, with no way for
     * its owner to replace it.
     *
     * <p>The current password is verified even though the caller already holds a valid access
     * token. The token proves the request comes from a live session; it does not prove the sender
     * knows the password. Without the check, anyone who got hold of a token — an unlocked laptop,
     * a leaked download URL — could lock the real owner out by setting a password of their own.
     *
     * <p>Revokes every refresh token the account holds, exactly as {@link #resetPassword} does and
     * for the same reason: a password change is the remedy for a suspected compromise, so it has to
     * end the other party's sessions rather than merely stop them starting a new one. That includes
     * the caller's own refresh token, so the client must re-login or hold the access token it has
     * until it expires — the honest cost of making the change mean something. Already-issued access
     * tokens still run out their remaining TTL; see {@link #resetPassword} for why that is a
     * deliberate trade and not an oversight.
     */
    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest request) {
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new ApiException(ErrorCode.AUTHENTICATION_REQUIRED, "Session is no longer valid"));

        // findById does not go through the Hibernate tenant filter, so this would normally need
        // TenantGuard. It does not here: userId is read from the verified token's subject, never
        // from the request body, so a caller can only ever name their own account.
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new ApiException(ErrorCode.INVALID_CREDENTIALS, "Your current password is incorrect.");
        }
        if (passwordEncoder.matches(request.newPassword(), user.getPasswordHash())) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "The new password must be different from your current one.");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        refreshTokenDenylist.revokeAllForUser(user.getId());

        auditService.record(MODULE, "PASSWORD_CHANGED", "User", user.getId(),
                "Password changed by " + user.getUsername(), null, null);
    }

    /**
     * Redeems an emailed reset link. Besides setting the new hash this <b>revokes every refresh
     * token the account already holds</b> ({@link RefreshTokenDenylist#revokeAllForUser}) — a
     * password reset is the remedy for "my account was compromised", so it has to end the
     * attacker's sessions, not just stop them starting a new one.
     *
     * <p>Access tokens already issued still run out their remaining 30 minutes: they are a pure
     * signature check by design (no per-request database read), and the refresh chain is the part
     * that would otherwise have lasted a week. Disabling the account is still the instant remedy;
     * {@code User.isEnabled} is checked on every request.
     */
    @Transactional
    public void resetPassword(ResetPasswordRequest request) {
        PasswordResetToken token = resetTokenRepository.findByTokenHash(hash(request.token()))
                .filter(t -> t.isUsable(Instant.now()))
                .orElseThrow(() -> new ApiException(ErrorCode.TOKEN_INVALID, "This reset link is invalid or has expired."));

        User user = token.getUser();
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        // The whole point of a reset is to evict whoever had the old password. Without this, every
        // refresh token issued before the reset stayed valid for its remaining seven days and could
        // be rotated indefinitely.
        refreshTokenDenylist.revokeAllForUser(user.getId());

        Instant now = Instant.now();
        token.markUsed(now);
        // A user who requested more than one reset link (e.g. clicked "forgot password" twice)
        // shouldn't leave the earlier, still-unused links live after the first one is redeemed.
        resetTokenRepository.findByUserIdAndUsedAtIsNull(user.getId()).forEach(t -> t.markUsed(now));

        withTenant(user.getOrganizationId(), () -> auditService.record(MODULE, "PASSWORD_RESET_COMPLETED", "User",
                user.getId(), "Password reset completed for " + user.getUsername(), null, null));
    }

    /**
     * {@code AuditService} (like every tenant-owned write) stamps {@code organization_id} from
     * {@link TenantContext}, which is never set for these unauthenticated endpoints — so it's
     * set explicitly here, scoped to just the audit call, then cleared. Same technique as
     * {@code IrdSubmissionService.autoRetrySweep}'s per-row tenant switch.
     */
    private void withTenant(Long organizationId, Runnable action) {
        TenantContext.set(organizationId);
        try {
            action.run();
        } finally {
            TenantContext.clear();
        }
    }

    private static String generateRawToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String hash(String rawToken) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(rawToken.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is required to be available on every JVM", ex);
        }
    }

    private static String trimTrailingSlash(String url) {
        return url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    /**
     * Reached from both {@link #login} and {@link #refresh}, so the entitlement filter applied by
     * {@link #payloadFor} covers a fresh sign-in and every token rotation alike — a refresh must
     * not be the path that hands the SPA back an unfiltered permission array.
     */
    private TokenResponse issueTokens(User user) {
        String subject = String.valueOf(user.getId());
        String access = jwtService.issueAccessToken(subject);
        String refresh = jwtService.issueRefreshToken(subject);
        return TokenResponse.bearer(access, refresh, jwtService.accessTokenTtlSeconds(),
                payloadFor(user));
    }

    /**
     * The only place this service builds a {@link CurrentUserResponse}: the user's clinic's
     * entitlement is resolved and handed to the factory, which intersects it with their role
     * permissions. Mirrors {@code AppUserDetailsService.principalFor} — same resolve call, same
     * per-organization cache, so this costs no query on the common path.
     */
    private CurrentUserResponse payloadFor(User user) {
        return CurrentUserResponse.from(user, moduleEntitlementService.resolve(user.getOrganizationId()));
    }

    /**
     * Every token we mint carries {@code exp}, so the fallback is only reached for a token signed
     * with our key by something other than {@code JwtService} — kept so a denylist row can still
     * be written (and eventually purged) rather than failing the revocation.
     */
    private static Instant expiryOf(JwtService.ParsedToken parsed) {
        return parsed.expiresAt() != null ? parsed.expiresAt() : Instant.now().plus(Duration.ofDays(7));
    }

    private static Long parseUserId(String subject) {
        try {
            return Long.valueOf(subject);
        } catch (NumberFormatException ex) {
            throw new ApiException(ErrorCode.TOKEN_INVALID, "Token is invalid");
        }
    }
}
