package np.com.lims.backup;

import np.com.lims.backup.web.BackupController;
import np.com.lims.rbac.entity.RoleName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TreeSet;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Pins the fix for the cross-tenant backup breach: {@code DatabaseBackupService} dumps every table
 * in the schema with no {@code organization_id} predicate, so the file it writes carries every
 * tenant's PHI, password hashes, portal/verification tokens and gateway credentials — yet
 * {@code BACKUP_READ} and {@code BACKUP_MANAGE} were held by {@code LAB_ADMINISTRATOR} (V28) and
 * {@code PATHOLOGY_ADMIN} (swept in by V126's grant-everything-but), roles every clinic gets,
 * including clinics created through the unauthenticated {@code POST /public/signup}.
 *
 * <p>Two independent locks, so neither alone is load-bearing, and one test per lock:
 *
 * <ul>
 *   <li>{@link #everyBackupEndpointAlsoDemandsPlatformManage} — the endpoint guards. Modelled on
 *       {@code ModuleEntitlementApiTest.everyModuleEndpointIsGatedByPlatformManage}, including its
 *       ruling that a guard must <em>be</em> the required expression rather than merely mention the
 *       authority: {@code hasAuthority('PERM_BACKUP_MANAGE') or hasAuthority('PERM_PLATFORM_MANAGE')}
 *       contains the right substring and is the hole itself.</li>
 *   <li>{@link #noTenantRoleIsLeftHoldingTheBackupPermissions} and
 *       {@link #noLaterMigrationReGrantsTheBackupPermissions} — the grants, read out of the
 *       migration SQL as text (same technique as {@code OrganizationModuleBackfillTest}), so the
 *       revoke is checked without a database.</li>
 * </ul>
 *
 * <p>Pure unit test — reflection over one class and text over the migration directory. No Spring
 * context and no database, deliberately: {@code @SpringBootTest} here would boot against the live
 * dev MySQL.
 */
class BackupEndpointAuthorizationTest {

    /** The revoke. Immutable once shipped, like every migration here. */
    private static final String REVOKE_MIGRATION = "V162__restrict_backup_to_platform_operators.sql";

    /** Each handler on {@link BackupController}, and the backup authority its guard must keep. */
    private static final List<String[]> ENDPOINTS = List.of(
            new String[]{"list", "PERM_BACKUP_READ"},
            new String[]{"run", "PERM_BACKUP_MANAGE"},
            new String[]{"download", "PERM_BACKUP_MANAGE"});

    /**
     * The two roles that hold {@code PLATFORM_MANAGE} and may therefore reach a whole-instance dump.
     * Every other {@link RoleName} is a tenant role whose users belong to one clinic.
     */
    private static final Set<String> PLATFORM_ROLES = Set.of("SUPER_ADMIN", "PLATFORM_ADMIN");

    // ----- lock 1: the endpoint guards ------------------------------------

    /**
     * A whole-instance dump is a platform-operator action by definition, so each guard requires
     * {@code PERM_PLATFORM_MANAGE} <em>and</em> its backup authority. Both halves matter and the
     * test asserts the exact expression for both reasons: drop {@code PERM_PLATFORM_MANAGE} and an
     * accidental re-grant of {@code BACKUP_*} re-opens the breach on its own; drop the
     * {@code BACKUP_*} half and the feature stops being separately revocable; swap the {@code and}
     * for an {@code or} and either half alone suffices, which is worse than before.
     */
    @Test
    void everyBackupEndpointAlsoDemandsPlatformManage() {
        for (String[] endpoint : ENDPOINTS) {
            String expected = "hasAuthority('" + endpoint[1] + "') and hasAuthority('PERM_PLATFORM_MANAGE')";
            PreAuthorize guard = handler(endpoint[0]).getAnnotation(PreAuthorize.class);
            assertThat(guard).as("@PreAuthorize on BackupController.%s", endpoint[0]).isNotNull();
            assertThat(guard.value()).as("the guard on BackupController.%s. It has to BE this "
                    + "expression, not merely mention PERM_PLATFORM_MANAGE: an 'or' beside the "
                    + "backup authority satisfies a substring check while letting either half alone "
                    + "through, and a whole-instance dump spans every tenant's data.", endpoint[0])
                    .isEqualTo(expected);
        }
    }

    /**
     * A handler moved to a controller without the guard is the same hole by another route, and a
     * renamed method would make the loop above vacuously pass.
     */
    @Test
    void everyBackupHandlerIsStillDeclaredOnTheGuardedController() {
        Set<String> guarded = Stream.of(BackupController.class.getDeclaredMethods())
                .filter(m -> m.getAnnotation(PreAuthorize.class) != null)
                .map(java.lang.reflect.Method::getName)
                .collect(Collectors.toCollection(TreeSet::new));
        assertThat(guarded).as("guarded handlers declared on BackupController")
                .containsExactlyInAnyOrderElementsOf(
                        ENDPOINTS.stream().map(e -> e[0]).collect(Collectors.toSet()));
    }

    // ----- lock 2: the grants, read out of the migrations ------------------

    /**
     * {@value #REVOKE_MIGRATION} deletes the {@code role_permission} rows pairing the backup
     * permissions with any role outside {@link #PLATFORM_ROLES}. Asserted by reading the revoke's
     * own role filter, so sparing one extra role — the easy way to quietly hand the dump back to a
     * tenant admin — fails here.
     */
    @Test
    void noTenantRoleIsLeftHoldingTheBackupPermissions() {
        String sql = statementsOf(migrationSource(REVOKE_MIGRATION)).stream()
                .filter(s -> s.toUpperCase(Locale.ROOT).startsWith("DELETE"))
                .filter(s -> s.contains("role_permission"))
                .findFirst()
                .orElseThrow(() -> new AssertionError(REVOKE_MIGRATION
                        + " no longer contains a DELETE against role_permission"));

        assertThat(literalsIn(sql, "p.name IN"))
                .as("the permissions %s revokes", REVOKE_MIGRATION)
                .containsExactlyInAnyOrder("BACKUP_READ", "BACKUP_MANAGE");

        Set<String> spared = literalsIn(sql, "r.name NOT IN");
        assertThat(spared).as("the roles %s spares. Every role here keeps the ability to dump the "
                + "whole instance — every tenant's PHI, password hashes and tokens — so only a "
                + "platform-operator role may appear.", REVOKE_MIGRATION)
                .isSubsetOf(PLATFORM_ROLES);

        List<String> stillHolding = Arrays.stream(RoleName.values()).map(Enum::name)
                .filter(role -> !PLATFORM_ROLES.contains(role))
                .filter(spared::contains)
                .toList();
        assertThat(stillHolding).as("tenant roles the revoke walks past").isEmpty();
    }

    /**
     * The revoke is a one-shot DELETE: anything that grants {@code BACKUP_*} again afterwards wins.
     * Both shapes are caught — naming the permissions outright, and V126's
     * {@code JOIN permission p ... WHERE p.name <> 'PLATFORM_MANAGE'} blanket grant, which is how
     * {@code PATHOLOGY_ADMIN} acquired them without the words {@code BACKUP_READ} appearing
     * anywhere. If a future migration must touch these rows for a platform role, extend
     * {@link #PLATFORM_ROLES}' reasoning in a comment there and narrow this test deliberately —
     * do not relax it to get a build green.
     */
    @Test
    void noLaterMigrationReGrantsTheBackupPermissions() {
        List<String> offenders = new ArrayList<>();
        for (Path file : migrationsAfter(162)) {
            for (String statement : statementsOf(read(file))) {
                String upper = statement.toUpperCase(Locale.ROOT);
                if (!upper.contains("INSERT") || !statement.contains("role_permission")) {
                    continue;
                }
                boolean namesBackup = statement.contains("BACKUP_READ") || statement.contains("BACKUP_MANAGE");
                // A grant that selects from `permission` without an explicit `p.name IN (...)`
                // allow-list is a blanket "everything" grant and therefore includes BACKUP_*,
                // unless it excludes them by name.
                boolean blanket = upper.contains("JOIN PERMISSION") && !upper.contains("P.NAME IN (")
                        && !namesBackup;
                if (namesBackup || blanket) {
                    offenders.add(file.getFileName() + (blanket
                            ? " grants every permission to a role without excluding BACKUP_READ/BACKUP_MANAGE"
                            : " names BACKUP_READ/BACKUP_MANAGE in a role_permission INSERT"));
                }
            }
        }
        assertThat(offenders).as("migrations after V162 that re-grant the backup permissions. "
                + "BACKUP_READ/BACKUP_MANAGE authorize a dump of EVERY tenant's data; they belong to "
                + "platform operators only. If a clinic needs to export its own data, build a "
                + "tenant-scoped export that filters on organization_id — do not re-grant these.")
                .isEmpty();
    }

    // ----- plumbing --------------------------------------------------------

    private static java.lang.reflect.Method handler(String name) {
        return Stream.of(BackupController.class.getDeclaredMethods())
                .filter(m -> m.getName().equals(name))
                .findFirst()
                .orElseThrow(() -> new AssertionError(
                        "BackupController no longer declares " + name + "() — was it moved to a "
                                + "controller without the platform guard?"));
    }

    /** SQL comments stripped, then split on {@code ;} — enough for this repo's migrations. */
    private static List<String> statementsOf(String sql) {
        String stripped = sql.replaceAll("(?m)^\\s*--.*$", "").replaceAll("--[^\n]*", "");
        return Arrays.stream(stripped.split(";"))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .toList();
    }

    /** The quoted literals of {@code <prefix> ('A', 'B')}, e.g. {@code p.name IN}. */
    private static Set<String> literalsIn(String statement, String prefix) {
        int at = statement.indexOf(prefix);
        assertThat(at).as("`%s (...)` inside the revoke — an absent clause would make this test "
                + "pass on an empty set rather than check anything", prefix).isNotNegative();
        int open = statement.indexOf('(', at);
        int close = statement.indexOf(')', open);
        assertThat(close).as("closing paren of `%s (...)`", prefix).isGreaterThan(open);

        Set<String> literals = new LinkedHashSet<>();
        Matcher m = Pattern.compile("'([^']*)'").matcher(statement.substring(open, close));
        while (m.find()) {
            literals.add(m.group(1));
        }
        assertThat(literals).as("literals parsed out of `%s (...)` — an empty set means the parser, "
                + "not the migration, is what broke", prefix).isNotEmpty();
        return literals;
    }

    private static List<Path> migrationsAfter(int version) {
        Pattern versioned = Pattern.compile("^V(\\d+)__.*\\.sql$");
        try (Stream<Path> files = Files.list(migrationDirectory())) {
            return files.filter(file -> {
                Matcher m = versioned.matcher(file.getFileName().toString());
                return m.matches() && Integer.parseInt(m.group(1)) > version;
            }).sorted().toList();
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot list the migration directory", e);
        }
    }

    private static String migrationSource(String name) {
        Path file = migrationDirectory().resolve(name);
        assertThat(Files.isRegularFile(file)).as("%s exists — it is the revoke this whole test is "
                + "about, and migrations here are immutable once committed", name).isTrue();
        return read(file);
    }

    /**
     * Surefire runs with the module directory as its working directory; the walk up covers running
     * from the repository root or from an IDE whose working directory is somewhere above.
     */
    private static Path migrationDirectory() {
        Path here = Path.of("").toAbsolutePath();
        for (Path candidate = here; candidate != null; candidate = candidate.getParent()) {
            for (String prefix : List.of("", "backend")) {
                Path dir = candidate.resolve(
                        Path.of(prefix, "src", "main", "resources", "db", "migration"));
                if (Files.isDirectory(dir)) {
                    return dir;
                }
            }
        }
        throw new IllegalStateException("Cannot find db/migration from " + here);
    }

    private static String read(Path file) {
        try {
            return Files.readString(file, StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read " + file, e);
        }
    }
}
