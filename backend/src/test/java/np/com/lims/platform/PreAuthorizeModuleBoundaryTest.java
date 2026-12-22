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
import java.util.EnumSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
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
 * <h2>{@code or} is the risk; {@code and} is not</h2>
 * The rule is about <em>disjunctions</em>, so the expression is split into its top-level
 * alternatives and each is judged on its own. A conjunction inside one alternative may name
 * authorities from two modules, because requiring both can only ever make the endpoint harder to
 * reach: switch either module off and the intersection drops one half, the {@code and} fails, and
 * the door is shut — the safe direction. {@code PatientController.portalLink}'s
 * {@code PERM_PATIENT_READ and PERM_REPORT_READ} (CORE and PATHOLOGY) is exactly that, and so is
 * the {@code ... and PERM_PLATFORM_MANAGE} pattern {@code BackupController} and
 * {@code MicrobiologyController} use to reserve a write for platform operators.
 *
 * <p>What still fails is an alternative that can be satisfied without any authority from a module
 * every other alternative needs — the escape described above, which is unchanged whether the
 * alternatives are bare authorities or conjunctions.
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
    /** SpEL's string delimiter — the authorities are quoted with it. */
    private static final char QUOTE = '\'';

    /** Scanned once: every {@code @PreAuthorize} in {@code src/main/java}, in file order. */
    private static final List<Guard> GUARDS = scanMainSources();

    /**
     * One {@code @PreAuthorize}: every authority its expression names, plus those authorities
     * grouped by the top-level {@code or} alternative that names them — an expression with no
     * {@code or} has exactly one group.
     */
    private record Guard(String file, int line, String expression, Set<String> authorities,
                         List<Set<String>> alternatives) {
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
            // Alternatives naming no authority at all (`isAuthenticated()` and friends) carry no
            // module and are not what this rule is about; they are left to the guards below.
            List<Set<ModuleName>> perAlternative = guard.alternatives().stream()
                    .map(PreAuthorizeModuleBoundaryTest::modulesOf)
                    .filter(modules -> !modules.isEmpty())
                    .toList();
            if (perAlternative.isEmpty()) {
                continue;
            }
            // The module whose absence closes this endpoint is one that EVERY alternative needs.
            // No such module means some alternative still answers with the endpoint's module off.
            Set<ModuleName> commonToEvery = EnumSet.copyOf(perAlternative.getFirst());
            perAlternative.forEach(commonToEvery::retainAll);
            if (commonToEvery.isEmpty()) {
                offenders.add(guard.where() + " alternatives require " + perAlternative
                        + ", with no module common to all :: " + guard.expression());
            }
        }

        assertThat(offenders)
                .as("@PreAuthorize expressions with no ModuleName required by every one of their "
                        + "top-level `or` alternatives. Each is an endpoint that stays reachable with "
                        + "its own module switched off, because some alternative is satisfied by an "
                        + "authority the intersection did not filter. Narrow the expression to its own "
                        + "module (an `and` across modules is fine — it only ever closes the door "
                        + "sooner), or — if the extra reach is genuinely wanted — add the exact "
                        + "expression to DELIBERATELY_CROSS_MODULE with a comment saying why that "
                        + "escape is acceptable.")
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

    /**
     * The whole {@code and}/{@code or} distinction rests on the split being right, and the split is
     * invisible in the codebase scan: every guard in {@code src/main/java} could pass while the
     * splitter returned one group for everything (which would make conjunctions legal <em>and</em>
     * stop catching cross-module disjunctions) or a group per authority (which would re-ban the
     * conjunctions the rule now allows). So the splitter is checked against expressions written
     * here, including the shapes this codebase actually uses.
     */
    @Test
    void theSplitterSeparatesOnlyTopLevelOr() {
        assertThat(alternativesOf("hasAuthority('PERM_SAMPLE_READ')"))
                .containsExactly(Set.of("PERM_SAMPLE_READ"));

        // A conjunction is ONE alternative: both authorities are required, so neither module can be
        // switched off without closing the endpoint. PatientController.portalLink's shape.
        assertThat(alternativesOf(
                "hasAuthority('PERM_PATIENT_READ') and hasAuthority('PERM_REPORT_READ')"))
                .containsExactly(Set.of("PERM_PATIENT_READ", "PERM_REPORT_READ"));

        // A disjunction is two, and `||` behaves as `or`.
        assertThat(alternativesOf(
                "hasAuthority('PERM_SAMPLE_READ') or hasAuthority('PERM_LAB_ORDER_READ')"))
                .containsExactly(Set.of("PERM_SAMPLE_READ"), Set.of("PERM_LAB_ORDER_READ"));
        assertThat(alternativesOf(
                "hasAuthority('PERM_SAMPLE_READ')||hasAuthority('PERM_LAB_ORDER_READ')"))
                .containsExactly(Set.of("PERM_SAMPLE_READ"), Set.of("PERM_LAB_ORDER_READ"));

        // RadiologyController.saveReport's shape: a parenthesised conjunction as one alternative.
        assertThat(alternativesOf("hasAuthority('PERM_RADIOLOGY_VERIFY') or "
                + "(hasAuthority('PERM_RADIOLOGY_REPORT') and #req.status() != null "
                + "and !#req.status().equalsIgnoreCase('FINAL'))"))
                .containsExactly(Set.of("PERM_RADIOLOGY_VERIFY"), Set.of("PERM_RADIOLOGY_REPORT"));

        // `or` inside an authority name or an identifier is not an operator. PERM_LAB_ORDER_READ
        // contains it twice, and splitting there would silently drop the authority.
        assertThat(alternativesOf("hasAuthority('PERM_LAB_ORDER_READ')"))
                .containsExactly(Set.of("PERM_LAB_ORDER_READ"));
    }

    /**
     * The relaxation has to be exactly "a conjunction is safe", not "anything with two modules is
     * safe": a cross-module {@code or} is the original hole and must still fail.
     */
    @Test
    void theRuleStillRejectsACrossModuleDisjunctionButAcceptsAConjunction() {
        // CORE or PATHOLOGY: the PATHOLOGY half answers with PATHOLOGY switched off.
        assertThat(commonModulesOf("hasAuthority('PERM_PATIENT_READ') or hasAuthority('PERM_REPORT_READ')"))
                .as("a cross-module disjunction has no module every alternative needs").isEmpty();
        // CORE and PATHOLOGY: either module off closes it, so both are "the" module.
        assertThat(commonModulesOf("hasAuthority('PERM_PATIENT_READ') and hasAuthority('PERM_REPORT_READ')"))
                .as("a conjunction is closed by switching off either module")
                .containsExactlyInAnyOrder(ModuleName.CORE, ModuleName.PATHOLOGY);
    }

    /** The modules required by every top-level alternative of {@code expression}. */
    private static Set<ModuleName> commonModulesOf(String expression) {
        List<Set<ModuleName>> perAlternative = alternativesOf(expression).stream()
                .map(PreAuthorizeModuleBoundaryTest::modulesOf)
                .filter(modules -> !modules.isEmpty())
                .toList();
        Set<ModuleName> common = EnumSet.copyOf(perAlternative.getFirst());
        perAlternative.forEach(common::retainAll);
        return common;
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
        String joined = expression.toString();
        return new Guard(file, line, joined, authoritiesIn(joined), alternativesOf(joined));
    }

    private static Set<String> authoritiesIn(String expression) {
        Set<String> authorities = new LinkedHashSet<>();
        Matcher authority = PERMISSION_AUTHORITY.matcher(expression);
        while (authority.find()) {
            authorities.add(authority.group());
        }
        return authorities;
    }

    private static Set<ModuleName> modulesOf(Set<String> authorities) {
        Set<ModuleName> modules = EnumSet.noneOf(ModuleName.class);
        for (String authority : authorities) {
            PermissionName permission = permissionOrNull(authority);
            if (permission != null) {
                modules.add(ModuleName.of(permission));
            }
        }
        return modules;
    }

    /**
     * The expression's top-level {@code or} alternatives, each as the set of authorities it names.
     * An {@code or} inside parentheses belongs to a nested sub-expression and is not a split point:
     * the group is left whole, which treats every authority in it as required and so can only make
     * this test stricter, never laxer. {@code ||} is SpEL's synonym for {@code or} and splits
     * identically.
     */
    private static List<Set<String>> alternativesOf(String expression) {
        List<Set<String>> alternatives = new ArrayList<>();
        int depth = 0;
        boolean quoted = false;
        int start = 0;
        for (int i = 0; i < expression.length(); i++) {
            char c = expression.charAt(i);
            if (quoted) {
                quoted = c != QUOTE;
            } else if (c == QUOTE) {
                quoted = true;
            } else if (c == '(') {
                depth++;
            } else if (c == ')') {
                depth--;
            } else if (depth == 0) {
                int width = orOperatorWidth(expression, i);
                if (width > 0) {
                    alternatives.add(authoritiesIn(expression.substring(start, i)));
                    start = i + width;
                    i += width - 1;
                }
            }
        }
        alternatives.add(authoritiesIn(expression.substring(start)));
        return List.copyOf(alternatives);
    }

    /** Width of the {@code or} / {@code ||} operator starting at {@code i}, or 0 if none starts there. */
    private static int orOperatorWidth(String expression, int i) {
        if (expression.startsWith("||", i)) {
            return 2;
        }
        if (!expression.regionMatches(true, i, "or", 0, 2)) {
            return 0;
        }
        // `or` has to stand alone: `PERM_LAB_ORDER_READ` contains it, and so does `orElse`.
        boolean freeBefore = i == 0 || !isWordChar(expression.charAt(i - 1));
        int after = i + 2;
        boolean freeAfter = after >= expression.length() || !isWordChar(expression.charAt(after));
        return freeBefore && freeAfter ? 2 : 0;
    }

    private static boolean isWordChar(char c) {
        return Character.isLetterOrDigit(c) || c == '_';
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
