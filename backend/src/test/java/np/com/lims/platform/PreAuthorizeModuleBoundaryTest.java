package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import np.com.lims.rbac.entity.PermissionName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Goal 3 of the organization-module-entitlement spec — <em>"enforcement is server-side and
 * automatic for every existing {@code @PreAuthorize}; no endpoint needs to opt in, and no endpoint
 * can be forgotten"</em> — holds only while each guard's authorities all belong to the
 * <strong>same</strong> {@link ModuleName}. A disjunction that spans two modules is satisfied by
 * whichever half the intersection did not filter, so the endpoint stays open with the module off
 * and only the sidebar entry disappears: a menu that is not there rather than a door that is
 * locked, which is the exact reason the spec rejected frontend-only gating (Approach 4).
 *
 * <p>Two shapes of that mistake were live when this test was written, and neither was detectable
 * from the entitlement code alone:
 *
 * <ul>
 *   <li><strong>The CORE escape.</strong> {@code PERM_DOCTOR_WRITE} maps to {@link ModuleName#CORE},
 *       which {@link ModuleEntitlement#allows} permits unconditionally. Four commission endpoints
 *       accepted it alongside {@code PERM_COMMISSION_*}, so a clinic with COMMISSION unticked could
 *       still read and rewrite every doctor's commission rate.</li>
 *   <li><strong>The sibling-module escape.</strong> Four dental/dermatology invoice endpoints
 *       accepted {@code PERM_INVOICE_WRITE}, which is {@link ModuleName#BILLING} — and BILLING on
 *       with DENTAL off is precisely the {@code PATHOLOGY_LAB} preset.</li>
 * </ul>
 *
 * <p>This is the same shape of guard as the mapping-totality one: it enumerates the whole codebase
 * rather than a list someone has to remember to extend, so a new endpoint written with a
 * cross-module disjunction fails the build instead of shipping a hole. It reads <em>source</em>
 * rather than reflecting over loaded classes on purpose — the failure message can then name the
 * file and line to go and fix, and an annotation on a non-controller class is covered too.
 *
 * <p>Pure unit test — no Spring context, no database.
 */
class PreAuthorizeModuleBoundaryTest {

    /**
     * Guards whose disjunction is deliberately allowed to span more than one module. Each entry is
     * the exact {@code @PreAuthorize} value (with any string concatenation already joined), and
     * each needs a comment saying why the escape it creates is acceptable — because an entry here
     * means "with that module switched off, this endpoint still answers".
     *
     * <p>Empty, and that is the point: there is no endpoint today whose legitimate callers need an
     * authority from a second module. The two that looked like exceptions were not — see the class
     * javadoc; in both cases every role that reached the endpoint through the foreign authority
     * also held an authority from the endpoint's own module, so narrowing the expression cost no
     * real path.
     */
    private static final Set<String> DELIBERATELY_CROSS_MODULE = Set.of();

    private static final String ANNOTATION = "@PreAuthorize(";
    private static final Pattern STRING_LITERAL = Pattern.compile("\"((?:[^\"\\\\]|\\\\.)*)\"");
    private static final Pattern PERMISSION_AUTHORITY = Pattern.compile("PERM_[A-Z0-9_]+");

    /** Scanned once: every {@code @PreAuthorize} in {@code src/main/java}, in file order. */
    private static final List<Guard> GUARDS = scanMainSources();

    /** One {@code @PreAuthorize}, with the authorities its expression names. */
    private record Guard(String file, int line, String expression, Set<String> authorities) {
        String where() {
            return file + ":" + line;
        }
    }

    // ------------------------------------------------------------------ the rule itself

    @Test
    void everyPreAuthorizeDisjunctionStaysWithinOneModule() {
        List<String> offenders = new ArrayList<>();
        for (Guard guard : GUARDS) {
            if (DELIBERATELY_CROSS_MODULE.contains(guard.expression())) {
                continue;
            }
            Map<ModuleName, Set<String>> byModule = new EnumMap<>(ModuleName.class);
            for (String authority : guard.authorities()) {
                PermissionName permission = permissionOrNull(authority);
                if (permission != null) {
                    byModule.computeIfAbsent(ModuleName.of(permission), m -> new TreeSet<>()).add(authority);
                }
            }
            if (byModule.size() > 1) {
                offenders.add(guard.where() + " spans " + byModule + " :: " + guard.expression());
            }
        }

        assertThat(offenders)
                .as("@PreAuthorize expressions whose authorities span more than one ModuleName. Each "
                        + "is an endpoint that stays reachable with its own module switched off, because "
                        + "the disjunction is satisfied by an authority the intersection did not filter. "
                        + "Narrow the expression to its own module, or — if the extra reach is genuinely "
                        + "wanted — add the exact expression to DELIBERATELY_CROSS_MODULE with a comment "
                        + "saying why that escape is acceptable.")
                .isEmpty();
    }

    /**
     * A {@code PERM_} authority that is not a {@link PermissionName} can never be granted, so the
     * endpoint silently refuses everyone — and the module check above cannot see it either, since
     * it has no module. A typo in a guard string is otherwise invisible until a user reports a 403.
     */
    @Test
    void everyAuthorityNamedInAGuardIsARealPermission() {
        List<String> unknown = new ArrayList<>();
        for (Guard guard : GUARDS) {
            for (String authority : guard.authorities()) {
                if (permissionOrNull(authority) == null) {
                    unknown.add(guard.where() + " names " + authority);
                }
            }
        }
        assertThat(unknown).as("authorities no PermissionName can produce — nobody can ever hold these")
                .isEmpty();
    }

    // ------------------------------------------------------- the scan itself must be honest

    /**
     * A scan that silently found nothing would make every assertion above pass. The floor is
     * deliberately well below the real count (590 when this was written) so ordinary churn never
     * touches it, while a broken source root or parser does.
     */
    @Test
    void theScanFoundTheGuards() {
        assertThat(GUARDS).as("@PreAuthorize annotations found under src/main/java").hasSizeGreaterThan(400);
        assertThat(GUARDS).filteredOn(g -> g.authorities().isEmpty())
                .as("guards naming no PERM_ authority at all — isAuthenticated() and friends")
                .hasSizeLessThan(20);
    }

    /**
     * Every annotation has to yield an expression this test can actually read. An
     * {@code @PreAuthorize(SOME_CONSTANT)} would parse to the empty string and sail past the module
     * rule with no authorities to check, so it fails here instead and forces the parser to be
     * taught about it.
     */
    @Test
    void everyGuardYieldedAnExpression() {
        assertThat(GUARDS).filteredOn(g -> g.expression().isBlank())
                .as("@PreAuthorize annotations whose value is not a string literal, so this test "
                        + "cannot see which authorities they require")
                .isEmpty();
    }

    // ------------------------------------------------------------------------- the parser

    private static PermissionName permissionOrNull(String authority) {
        try {
            return PermissionName.valueOf(authority.substring("PERM_".length()));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static List<Guard> scanMainSources() {
        Path root = mainSourceRoot();
        List<Guard> guards = new ArrayList<>();
        try (Stream<Path> files = Files.walk(root)) {
            files.filter(p -> p.getFileName().toString().endsWith(".java")).sorted().forEach(file -> {
                String source = read(file);
                guards.addAll(guardsIn(root.relativize(file).toString().replace('\\', '/'), source));
            });
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot walk " + root, e);
        }
        return List.copyOf(guards);
    }

    /**
     * Surefire runs with the module directory as its working directory, so {@code src/main/java} is
     * normally right there; the walk up covers running the test from the repository root or from an
     * IDE whose working directory is somewhere above.
     */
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

    private static List<Guard> guardsIn(String file, String source) {
        List<Guard> guards = new ArrayList<>();
        int at = source.indexOf(ANNOTATION);
        while (at >= 0) {
            int next = at + ANNOTATION.length();
            // Only an annotation occupies its line from the first non-blank character. Anything
            // else is a javadoc or comment mention of @PreAuthorize, of which this codebase has
            // several, and they must not be read as guards.
            int lineStart = source.lastIndexOf('\n', at) + 1;
            if (source.substring(lineStart, at).isBlank()) {
                int close = closingParen(source, next);
                guards.add(guard(file, lineNumber(source, at), source.substring(next, close)));
                next = close + 1;
            }
            at = source.indexOf(ANNOTATION, next);
        }
        return guards;
    }

    /** Index of the {@code )} that closes the annotation, skipping parentheses inside literals. */
    private static int closingParen(String source, int from) {
        int depth = 1;
        boolean inString = false;
        boolean escaped = false;
        for (int i = from; i < source.length(); i++) {
            char c = source.charAt(i);
            if (inString) {
                if (escaped) {
                    escaped = false;
                } else if (c == '\\') {
                    escaped = true;
                } else if (c == '"') {
                    inString = false;
                }
            } else if (c == '"') {
                inString = true;
            } else if (c == '(') {
                depth++;
            } else if (c == ')' && --depth == 0) {
                return i;
            }
        }
        throw new IllegalStateException("Unclosed @PreAuthorize at offset " + from);
    }

    /**
     * The annotation's value, as javac would see it: the string literals inside it concatenated in
     * order, which is how the multi-line expressions in this codebase are written.
     */
    private static Guard guard(String file, int line, String raw) {
        StringBuilder expression = new StringBuilder();
        Matcher literal = STRING_LITERAL.matcher(raw);
        while (literal.find()) {
            expression.append(literal.group(1).replace("\\\"", "\""));
        }
        Set<String> authorities = new LinkedHashSet<>();
        Matcher authority = PERMISSION_AUTHORITY.matcher(expression);
        while (authority.find()) {
            authorities.add(authority.group());
        }
        return new Guard(file, line, expression.toString(), authorities);
    }

    private static int lineNumber(String source, int offset) {
        int line = 1;
        for (int i = 0; i < offset; i++) {
            if (source.charAt(i) == '\n') {
                line++;
            }
        }
        return line;
    }
}
