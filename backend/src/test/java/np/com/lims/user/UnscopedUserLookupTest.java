package np.com.lims.user;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code UserRepository} declares five lookups that are not scoped to an organization. They are
 * not unsafe in themselves — nothing about their <em>query shape</em> defeats the tenant filter.
 * They return cross-tenant rows because of <strong>where they are called from</strong>: the
 * Hibernate {@code tenantFilter} is enabled in exactly one place,
 * {@code TenantFilterInterceptor.preHandle}, and only for an authenticated request outside
 * {@code /platform/**}. Authentication itself, a {@code @Scheduled} job and a startup seeder all
 * run before or outside that, so every query they issue sees every tenant.
 *
 * <p>Which means the property to protect is a property of the <em>call sites</em>, and it cannot
 * be expressed as a type, an annotation or a naming convention — only as the list below. Each of
 * these callers genuinely has no organization to scope to:
 *
 * <ul>
 *   <li>{@code AppUserDetailsService} resolves the principal during authentication. There is no
 *       tenant yet; establishing who the user is, is what determines it.</li>
 *   <li>{@code AuthService.login} must try the submitted password against every account sharing
 *       that username, because username is unique only per organization
 *       ({@code UNIQUE (organization_id, username)}) — so each clinic can have its own "admin".</li>
 *   <li>{@code AuthService}'s forgot-password flow is unauthenticated by definition.</li>
 *   <li>{@code DevDataSeeder} runs at startup, outside any request, and deliberately wants a
 *       global check.</li>
 * </ul>
 *
 * <p>A new caller is the thing to catch. Calling one of these from inside a normal tenant-scoped
 * feature is silent: it compiles, it reads naturally, and it returns other clinics' users — the
 * cross-tenant class of bug this codebase has already shipped and fixed more than once. Adding a
 * caller is not forbidden, but it has to be a decision someone writes down here, not a method name
 * picked by autocomplete.
 *
 * <p>Reads <em>source</em> rather than reflecting over loaded classes, for the same reason
 * {@code PreAuthorizeModuleBoundaryTest} does: the failure message can name the file to go and
 * look at. Pure unit test — no Spring context, no database.
 */
class UnscopedUserLookupTest {

    /** Unscoped lookup → the source files permitted to call it, relative to {@code src/main/java}. */
    private static final Map<String, Set<String>> ALLOWED_CALLERS = Map.of(
            "findByUsernameIgnoreCase", Set.of(
                    "np/com/lims/security/AppUserDetailsService.java"),
            "findAllByUsernameIgnoreCase", Set.of(
                    "np/com/lims/auth/AuthService.java"),
            "findByEmailIgnoreCase", Set.of(
                    "np/com/lims/auth/AuthService.java"),
            "existsByUsernameIgnoreCase", Set.of(
                    "np/com/lims/config/DevDataSeeder.java"),
            // No caller today. An empty allowlist still carries meaning: the org-scoped
            // `...AndOrganizationId` variant is what every uniqueness check should use, so the
            // first caller of this one has to come and justify itself here.
            "existsByEmailIgnoreCase", Set.of());

    /** Its own declarations are not call sites. */
    private static final String DECLARING_FILE = "np/com/lims/user/repository/UserRepository.java";

    @Test
    void onlyTheCallersWithNoTenantToScopeToUseTheUnscopedLookups() {
        Path root = mainSourceRoot();
        Map<String, Set<String>> actual = new java.util.TreeMap<>();
        ALLOWED_CALLERS.keySet().forEach(method -> actual.put(method, new TreeSet<>()));

        try (Stream<Path> files = Files.walk(root)) {
            files.filter(p -> p.getFileName().toString().endsWith(".java")).sorted().forEach(file -> {
                String relative = root.relativize(file).toString().replace('\\', '/');
                if (relative.equals(DECLARING_FILE)) {
                    return;
                }
                String source = read(file);
                ALLOWED_CALLERS.keySet().forEach(method -> {
                    // The trailing paren matters: without it `existsByUsernameIgnoreCase` also
                    // matches the org-scoped `existsByUsernameIgnoreCaseAndOrganizationId`, and
                    // the test would pass by counting the safe call as the unsafe one.
                    if (source.contains("." + method + "(")) {
                        actual.get(method).add(relative);
                    }
                });
            });
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot walk " + root, e);
        }

        assertThat(actual)
                .as("Call sites of UserRepository's unscoped lookups. These return rows from every "
                        + "organization, because the tenant filter is only enabled inside an "
                        + "authenticated non-/platform request — not because of the query shape. A "
                        + "new entry here is a cross-tenant read unless the caller genuinely has no "
                        + "organization to scope to (authentication, the unauthenticated "
                        + "forgot-password flow, or startup). If it does have one, use the "
                        + "...AndOrganizationId variant or UserRepository.search instead; if it "
                        + "truly does not, add it to ALLOWED_CALLERS with the reason.")
                .containsExactlyInAnyOrderEntriesOf(ALLOWED_CALLERS);
    }

    private static Path mainSourceRoot() {
        Path here = Path.of("").toAbsolutePath();
        for (Path candidate = here; candidate != null; candidate = candidate.getParent()) {
            for (Path relative : List.of(Path.of("src", "main", "java"), Path.of("backend", "src", "main", "java"))) {
                Path root = candidate.resolve(relative);
                if (Files.isDirectory(root)) {
                    return root;
                }
            }
        }
        throw new IllegalStateException("Cannot find src/main/java from " + here);
    }

    private static String read(Path file) {
        try {
            return Files.readString(file, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + file, e);
        }
    }
}
