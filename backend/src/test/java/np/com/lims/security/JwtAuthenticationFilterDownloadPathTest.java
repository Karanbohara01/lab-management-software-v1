package np.com.lims.security;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The {@code ?token=} transport exists because a browser cannot set an {@code Authorization} header
 * when it opens a new tab or resolves an {@code <img src>}. That convenience costs something: the
 * URL, credential included, is written into reverse-proxy access logs, browser history and
 * {@code Referer} headers — places the user does not control.
 *
 * <p>{@link TokenType#DOWNLOAD} and its two-minute TTL bound how long a leaked URL stays useful.
 * This fixes what it can reach. The filter grants the token holder the user's full authorities, and
 * nearly every read in the product is a GET, so "GET only" left a recovered token able to replay
 * against the caller's whole read surface. Only the paths that genuinely cannot send a header
 * honour the parameter.
 *
 * <p>Pure unit test — no Spring context, no database.
 */
class JwtAuthenticationFilterDownloadPathTest {

    @ParameterizedTest(name = "?token= is honoured on {0}")
    @ValueSource(strings = {
            "/api/patients/1/documents/2/download",
            "/api/patients/4096/documents/99/download"})
    void theDocumentDownloadIsTheOnePathThatCannotSendAHeader(String uri) {
        assertThat(JwtAuthenticationFilter.isDownloadPath(get(uri))).isTrue();
    }

    /**
     * Each of these is a real GET in this product that a DOWNLOAD token used to authenticate. They
     * are the replay surface the narrowing removes, so they are listed as themselves rather than as
     * one "some other path" case.
     */
    @ParameterizedTest(name = "?token= is ignored on {0}")
    @ValueSource(strings = {
            "/api/patients",
            "/api/patients/1",
            "/api/patients/1/documents",
            "/api/users",
            "/api/reports",
            "/api/platform/organizations",
            "/api/settings/laboratory/branding"})
    void everyOtherReadStaysOnTheHeaderTransport(String uri) {
        assertThat(JwtAuthenticationFilter.isDownloadPath(get(uri))).isFalse();
    }

    /**
     * The check is anchored, so a path that merely starts with or contains the download path does
     * not match. {@code TenantFilterInterceptor.isPlatformPath} carries the scar from a substring
     * test that let {@code /patients/by-platform-id} satisfy a check meant for {@code /platform}.
     */
    @ParameterizedTest(name = "a path near the pattern does not match: {0}")
    @ValueSource(strings = {
            "/api/patients/1/documents/2/download/extra",
            "/api/prefix/patients/1/documents/2/download",
            "/api/patients/1/documents/2/downloadable",
            "/api/patients/abc/documents/2/download",
            "/api/patients//documents/2/download"})
    void theMatchIsAnchoredAtBothEnds(String uri) {
        assertThat(JwtAuthenticationFilter.isDownloadPath(get(uri))).isFalse();
    }

    /**
     * The path is matched with the context path stripped, so the patterns read exactly as the
     * controllers' {@code @RequestMapping}s do. Were it not stripped, the download would stop
     * authenticating in every profile — all of them set {@code server.servlet.context-path=/api}.
     */
    @Test
    void theContextPathIsStrippedBeforeMatching() {
        MockHttpServletRequest withContext = new MockHttpServletRequest("GET", "/api/patients/1/documents/2/download");
        withContext.setContextPath("/api");
        assertThat(JwtAuthenticationFilter.isDownloadPath(withContext)).isTrue();

        MockHttpServletRequest withoutContext = new MockHttpServletRequest("GET", "/patients/1/documents/2/download");
        withoutContext.setContextPath("");
        assertThat(JwtAuthenticationFilter.isDownloadPath(withoutContext)).isTrue();
    }

    private static MockHttpServletRequest get(String uri) {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", uri);
        request.setContextPath("/api");
        return request;
    }
}
