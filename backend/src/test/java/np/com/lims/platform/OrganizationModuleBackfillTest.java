package np.com.lims.platform;

import np.com.lims.platform.entity.ModuleName;
import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * {@code V161__organization_module_entitlement.sql} backfills one {@code organization_module} row
 * per optional module for every clinic that existed when it ran, and it spells that list out as SQL
 * literals because a migration cannot read a Java enum. The list was tied to
 * {@link ModuleName#optional()} by a comment alone, which is not a constraint.
 *
 * <p>The failure that costs is quiet, not loud. Add a fifteenth optional module to
 * {@link ModuleName} and all 143 existing clinics keep their 14 rows: {@code ModuleEntitlementService}
 * sees a non-empty row set, so the no-rows fail-open never triggers and no WARN is logged, and the
 * new module is simply off for every tenant with nothing anywhere saying so. The clinic's screens
 * disappear and the only clue is an absent row.
 *
 * <p>V161 is applied and immutable, so the fix is not to edit it: it is this test, which fails the
 * build the moment the enum and the shipped backfill disagree. Satisfy it with a <em>new</em>
 * migration that backfills the new module for existing clinics and extend
 * {@link #BACKFILLED_BY_A_LATER_MIGRATION} with it, naming that migration — the point of the
 * allowlist is that provisioning for every new module is written down somewhere, not that it is in
 * V161.
 *
 * <p>Pure unit test — no Spring context, no database: the migration is read as a text file.
 */
class OrganizationModuleBackfillTest {

    private static final String MIGRATION = "V161__organization_module_entitlement.sql";

    /**
     * Optional modules introduced after V161, each provisioned for existing clinics by its own
     * migration. Add an entry here only once that migration exists, with its version in the
     * comment. Empty today: V161 still covers every optional module.
     */
    private static final Set<ModuleName> BACKFILLED_BY_A_LATER_MIGRATION = Set.of();

    /** Each module in the backfill's {@code CROSS JOIN (SELECT 'X' ... UNION ALL SELECT 'Y')}. */
    private static final Pattern BACKFILLED_MODULE = Pattern.compile("SELECT\\s+'([A-Z_]+)'");

    @Test
    void theMigrationBackfillsEveryOptionalModule() {
        Set<String> expected = ModuleName.optional().stream()
                .filter(module -> !BACKFILLED_BY_A_LATER_MIGRATION.contains(module))
                .map(Enum::name)
                .collect(Collectors.toCollection(LinkedHashSet::new));

        assertThat(backfilledModules())
                .as("the module list inside %s. A module in ModuleName.optional() that this backfill "
                        + "never wrote a row for is silently OFF for every clinic that existed before it: "
                        + "the row set is non-empty, so the no-rows fail-open does not apply and no WARN "
                        + "is logged. V161 is immutable — add a NEW migration that backfills the module "
                        + "and list it in BACKFILLED_BY_A_LATER_MIGRATION.", MIGRATION)
                .containsExactlyInAnyOrderElementsOf(expected);
    }

    /**
     * CORE is always on, is never offered as a toggle and deliberately has no row at all — a
     * backfilled {@code CORE} row would be the one piece of state able to contradict
     * {@link ModuleEntitlement#allows}'s unconditional core answer.
     */
    @Test
    void theMigrationNeverBackfillsCore() {
        assertThat(backfilledModules()).doesNotContain(ModuleName.CORE.name());
    }

    /** Every literal in the backfill is a real module — a typo would write a row nothing reads. */
    @Test
    void everyBackfilledModuleIsARealModuleName() {
        Set<String> known = java.util.Arrays.stream(ModuleName.values()).map(Enum::name)
                .collect(Collectors.toSet());
        assertThat(backfilledModules()).isSubsetOf(known);
    }

    // --- the migration itself ------------------------------------------------------------

    private static Set<String> backfilledModules() {
        Set<String> modules = new LinkedHashSet<>();
        Matcher matcher = BACKFILLED_MODULE.matcher(migrationSource());
        while (matcher.find()) {
            modules.add(matcher.group(1));
        }
        assertThat(modules).as("modules parsed out of %s — an empty set means the parser, not the "
                + "migration, is what broke", MIGRATION).isNotEmpty();
        return modules;
    }

    private static String migrationSource() {
        Path here = Path.of("").toAbsolutePath();
        for (Path candidate = here; candidate != null; candidate = candidate.getParent()) {
            for (String prefix : List.of("", "backend")) {
                Path file = candidate.resolve(Path.of(prefix, "src", "main", "resources", "db", "migration", MIGRATION));
                if (Files.isRegularFile(file)) {
                    try {
                        return Files.readString(file, StandardCharsets.UTF_8);
                    } catch (IOException e) {
                        throw new UncheckedIOException("Cannot read " + file, e);
                    }
                }
            }
        }
        throw new IllegalStateException("Cannot find " + MIGRATION + " from " + here);
    }
}
