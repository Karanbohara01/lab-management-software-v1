package np.com.lims.rbac;

import np.com.lims.rbac.entity.RoleName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The role vocabulary, and the separation of duties the hospital roles added in V165 depend on.
 *
 * <p>Until V165 the vocabulary was a laboratory's: nursing is the largest staff group in any
 * hospital and had no role at all, and neither did pharmacy or radiology, even though
 * {@code PHARMACY_*}, {@code RADIOLOGY_*} and {@code IPD_*} permissions had existed since V90-V103.
 * The practical effect was that staffing a hospital meant handing ward nurses and radiographers
 * either {@code LAB_ADMINISTRATOR} — which V2 grants every permission but {@code ROLE_WRITE} — or
 * nothing at all. A vocabulary with no word for "nurse" does not keep nurses out of the system; it
 * makes them administrators, which is how a clinic admin came to be able to dump every tenant's
 * database until V162.
 *
 * <p>Reads the migrations as text rather than querying a database, for the same reason
 * {@code BackupEndpointAuthorizationTest} does: these grants only ever exist as SQL, and the
 * failure message can then name the file to go and fix.
 *
 * <p>Pure unit test — no Spring context, no database.
 */
class HospitalRoleVocabularyTest {

    /** Roles that exist only in the enum because they are assigned by the platform, not seeded per clinic. */
    private static final Set<RoleName> NOT_SEEDED_AS_CLINIC_ROLES = Set.of();

    /**
     * Permissions that move money or commit a clinical opinion. Nursing roles must hold none of
     * them: recording a blood pressure and approving a result are different jobs, and the role that
     * decides a bed is free must not also be the role that prices the stay.
     */
    private static final List<String> MONEY_AND_SIGN_OFF = List.of(
            "INVOICE_WRITE", "INVOICE_CANCEL", "PAYMENT_WRITE", "REFUND_APPROVE",
            "IPD_BILLING", "DENTAL_BILLING", "DERMATOLOGY_BILLING",
            "ACCOUNTING_POST", "ACCOUNTING_ADMIN",
            "RESULT_VERIFY", "RESULT_APPROVE", "RESULT_AMEND",
            "RADIOLOGY_REPORT", "RADIOLOGY_VERIFY");

    /**
     * A {@link RoleName} with no {@code role} row cannot be assigned to anyone: the enum compiles,
     * the UI may even offer it, and every attempt to grant it fails on a lookup that finds nothing.
     * Nothing else in the build catches that drift.
     */
    @Test
    void everyRoleInTheEnumIsSeededByAMigration() {
        Set<String> seeded = seededRoleNames();
        List<String> missing = Arrays.stream(RoleName.values())
                .filter(r -> !NOT_SEEDED_AS_CLINIC_ROLES.contains(r))
                .map(Enum::name)
                .filter(name -> !seeded.contains(name))
                .toList();

        assertThat(missing)
                .as("RoleName constants with no `INSERT INTO role` in any migration. Such a role "
                        + "cannot be assigned to anyone — the enum compiles and every grant fails on "
                        + "a lookup that returns nothing. Add it to a migration, or, if it is "
                        + "deliberately not a seeded clinic role, to NOT_SEEDED_AS_CLINIC_ROLES with "
                        + "the reason.")
                .isEmpty();
    }

    /** The reverse drift: a seeded role the enum does not know about cannot be resolved at runtime. */
    @Test
    void everySeededRoleExistsInTheEnum() {
        Set<String> known = Arrays.stream(RoleName.values()).map(Enum::name)
                .collect(java.util.stream.Collectors.toCollection(LinkedHashSet::new));

        assertThat(seededRoleNames())
                .as("roles seeded by a migration but absent from RoleName")
                .allMatch(known::contains);
    }

    @ParameterizedTest(name = "{0} is a real role a hospital can staff")
    @ValueSource(strings = {
            "HOSPITAL_ADMINISTRATOR", "NURSE", "WARD_INCHARGE",
            "PHARMACIST", "RADIOLOGIST", "RADIOLOGY_TECHNOLOGIST"})
    void theHospitalRolesAreSeeded(String role) {
        assertThat(seededRoleNames()).contains(role);
    }

    /**
     * Nursing records what happens at the bedside. It must not be able to approve a result, sign a
     * radiology report, or touch money — those are other people's jobs and other people's
     * accountability.
     */
    @ParameterizedTest(name = "{0} holds no money or sign-off permission")
    @ValueSource(strings = {"NURSE", "WARD_INCHARGE"})
    void nursingRolesHoldNoMoneyOrClinicalSignOff(String role) {
        Set<String> granted = permissionsGrantedTo(role);

        assertThat(granted).isNotEmpty();
        assertThat(granted)
                .as("%s must not hold a money or clinical sign-off permission", role)
                .doesNotContainAnyElementsOf(MONEY_AND_SIGN_OFF);
    }

    /**
     * The radiographer positions the patient and uploads the acquisition; the radiologist
     * interprets it. Collapsing the two would put an unqualified name on a signed diagnostic
     * opinion — and V102 shipped a seeded FINAL report attributed to a named radiologist under an
     * NMC registration number, which is what that looks like when it is not taken seriously.
     */
    @Test
    void theRadiographerCannotReportOrVerifyAStudy() {
        Set<String> granted = permissionsGrantedTo("RADIOLOGY_TECHNOLOGIST");

        assertThat(granted).contains("RADIOLOGY_ACQUIRE");
        assertThat(granted)
                .as("acquiring an image and signing off on what it shows are different jobs")
                .doesNotContain("RADIOLOGY_REPORT", "RADIOLOGY_VERIFY");
    }

    /** The counterpart: a radiologist reads and signs, and has no business acquiring. */
    @Test
    void theRadiologistCanReportAndVerify() {
        assertThat(permissionsGrantedTo("RADIOLOGIST"))
                .contains("RADIOLOGY_REPORT", "RADIOLOGY_VERIFY");
    }

    /**
     * {@code PHARMACY_DISPENSE} guards dispensing, sale returns and collect-payment alike, so a
     * pharmacist taking cash at the counter needs no {@code PAYMENT_WRITE} — which matters, because
     * {@code PAYMENT_WRITE} currently also authorizes rewriting B2B contract pricing.
     */
    @Test
    void thePharmacistDispensesWithoutTheBroadPaymentPermission() {
        Set<String> granted = permissionsGrantedTo("PHARMACIST");

        assertThat(granted).contains("PHARMACY_DISPENSE");
        assertThat(granted).doesNotContain("PAYMENT_WRITE");
    }

    // ----- plumbing --------------------------------------------------------

    // `INSERT IGNORE INTO role` is how V126 seeds PATHOLOGY_ADMIN, so the optional modifier is not
    // cosmetic: without it this test reports an already-seeded role as missing, which is exactly
    // what the first run did.
    private static final Pattern ROLE_INSERT = Pattern.compile(
            "INSERT\\s+(?:IGNORE\\s+)?INTO\\s+`?role`?\\s*\\(", Pattern.CASE_INSENSITIVE);
    private static final Pattern QUOTED = Pattern.compile("'([A-Z][A-Z0-9_]{2,})'");

    /** Role names seeded by any {@code INSERT INTO role (...) VALUES (...)} across all migrations. */
    private static Set<String> seededRoleNames() {
        Set<String> names = new LinkedHashSet<>();
        for (String statement : allStatements()) {
            if (!ROLE_INSERT.matcher(statement).find()) {
                continue;
            }
            // The first quoted token of each VALUES tuple is the role name; descriptions are mixed
            // case and so cannot match QUOTED, which requires SCREAMING_SNAKE.
            Matcher m = QUOTED.matcher(statement);
            while (m.find()) {
                names.add(m.group(1));
            }
        }
        names.remove("NOW");
        return names;
    }

    /** The permissions one role is granted, read from its {@code p.name IN (...)} allow-list. */
    private static Set<String> permissionsGrantedTo(String role) {
        Set<String> granted = new LinkedHashSet<>();
        for (String statement : allStatements()) {
            String upper = statement.toUpperCase(Locale.ROOT);
            if (!upper.contains("INSERT") || !statement.contains("role_permission")
                    || !statement.contains("'" + role + "'")) {
                continue;
            }
            int in = upper.indexOf("P.NAME IN (");
            if (in < 0) {
                continue;
            }
            Matcher m = QUOTED.matcher(statement.substring(in));
            while (m.find()) {
                granted.add(m.group(1));
            }
        }
        granted.remove(role);
        return granted;
    }

    private static List<String> allStatements() {
        List<String> statements = new ArrayList<>();
        Path root = migrationRoot();
        try (Stream<Path> files = Files.walk(root)) {
            files.filter(p -> p.getFileName().toString().endsWith(".sql")).sorted().forEach(file -> {
                String sql = read(file).replaceAll("(?m)^\\s*--.*$", "");
                statements.addAll(Arrays.asList(sql.split(";")));
            });
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot walk " + root, e);
        }
        return statements;
    }

    private static Path migrationRoot() {
        Path here = Path.of("").toAbsolutePath();
        for (Path candidate = here; candidate != null; candidate = candidate.getParent()) {
            for (Path relative : List.of(
                    Path.of("src", "main", "resources", "db", "migration"),
                    Path.of("backend", "src", "main", "resources", "db", "migration"))) {
                Path root = candidate.resolve(relative);
                if (Files.isDirectory(root)) {
                    return root;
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
