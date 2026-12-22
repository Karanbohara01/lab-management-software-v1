package np.com.lims.admin;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.ValidatorFactory;
import np.com.lims.admin.dto.AdminDtos.CreateUserRequest;
import np.com.lims.admin.dto.AdminDtos.ResetPasswordRequest;
import np.com.lims.auth.dto.ForgotPasswordRequest;
import np.com.lims.platform.dto.PlatformDtos.CreateOrganizationRequest;
import np.com.lims.platform.dto.PlatformDtos.PublicSignupRequest;
import np.com.lims.security.StrongPassword;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import java.lang.reflect.RecordComponent;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * The two admin password paths must answer to the same {@link StrongPassword} policy as the
 * self-serve ones.
 *
 * <p>Staff accounts are created exclusively through {@code POST /admin/users} and their passwords
 * reset through {@code POST /admin/users/{id}/password}, so while those two carried a bare
 * {@code @NotBlank @Size(min = 8, max = 100)} the stated policy (10+ chars, a letter and a digit)
 * governed almost nothing in a real deployment: {@code "aaaaaaaa"} was a valid staff password.
 *
 * <p>Validates the real DTOs through a real Jakarta Bean Validation {@link Validator} — the same
 * engine {@code @Valid} runs in the controller — rather than asserting on annotations alone, so the
 * composed constraint is exercised end to end. No Spring context.
 */
class AdminPasswordPolicyTest {

    private static ValidatorFactory factory;
    private static Validator validator;

    @BeforeAll
    static void startValidator() {
        factory = Validation.buildDefaultValidatorFactory();
        validator = factory.getValidator();
    }

    @AfterAll
    static void closeValidator() {
        if (factory != null) {
            factory.close();
        }
    }

    /**
     * {@code aaaaaaaa} is the exact value the audit called out: eight characters, no digit —
     * accepted by the old {@code @Size(min = 8)} on both admin forms.
     */
    @ParameterizedTest
    @ValueSource(strings = {
            "aaaaaaaa",          // 8 chars, letters only — the audit's example
            "password",          // 8 chars, no digit
            "letters-only",      // long enough, still no digit
            "1234567890",        // long enough, no letter
            "Short1",            // has both, too short
            "ninechar1",         // 9 chars — one short of the policy
            " ",                 // blank
    })
    void adminCreateUserRejectsAPasswordTheSharedPolicyWouldReject(String weak) {
        assertThat(passwordViolations(createUserWith(weak)))
                .as("CreateUserRequest should reject %s", weak)
                .isNotEmpty()
                .allSatisfy(v -> assertThat(v.getMessage()).isEqualTo(StrongPassword.MESSAGE));
    }

    @ParameterizedTest
    @ValueSource(strings = {"aaaaaaaa", "password", "letters-only", "1234567890", "Short1", "ninechar1", " "})
    void adminResetPasswordRejectsAPasswordTheSharedPolicyWouldReject(String weak) {
        assertThat(violationPaths(new ResetPasswordRequest(weak)))
                .as("ResetPasswordRequest should reject %s", weak)
                .contains("newPassword");
    }

    @ParameterizedTest
    @ValueSource(strings = {
            "ward-nurse-7",      // 12 chars, letter + digit
            "Kathmandu2026",
            "बिरामी2026पासवर्ड",  // Devanagari counts as letters (\p{L}, not [A-Za-z])
    })
    void bothAdminFormsAcceptARealPassword(String strong) {
        assertThat(passwordViolations(createUserWith(strong))).isEmpty();
        assertThat(violationPaths(new ResetPasswordRequest(strong))).doesNotContain("newPassword");
    }

    /** A null password must still be refused — {@link StrongPassword} composes {@code @NotBlank}. */
    @Test
    void aMissingPasswordIsStillRefused() {
        assertThat(passwordViolations(createUserWith(null))).isNotEmpty();
        assertThat(violationPaths(new ResetPasswordRequest(null))).contains("newPassword");
    }

    /**
     * The drift guard {@link StrongPassword}'s javadoc claims: every place a password is set now
     * carries the annotation. Reflection rather than prose, so adding a fifth form without it fails
     * here instead of in production.
     */
    @Test
    void everyPasswordSettingFormCarriesTheSharedPolicy() {
        record Site(Class<?> dto, String component) {
        }
        List<Site> sites = List.of(
                new Site(CreateUserRequest.class, "password"),
                new Site(ResetPasswordRequest.class, "newPassword"),
                new Site(np.com.lims.auth.dto.ResetPasswordRequest.class, "newPassword"),
                new Site(CreateOrganizationRequest.class, "adminPassword"),
                new Site(PublicSignupRequest.class, "adminPassword"));

        assertThat(sites).allSatisfy(site -> assertThat(carriesStrongPassword(site.dto(), site.component()))
                .as("%s.%s must be @StrongPassword", site.dto().getSimpleName(), site.component())
                .isTrue());
    }

    /** Sanity: the validator used here really is the engine that enforces the annotation. */
    @Test
    void theValidatorUnderTestIsTheOneThatEnforcesTheAnnotation() {
        assertThat(validator.validate(new ForgotPasswordRequest("not-an-email"))).isNotEmpty();
    }

    // --- helpers -------------------------------------------------------------------------

    private static CreateUserRequest createUserWith(String password) {
        return new CreateUserRequest("newtech", "newtech@clinic.np", "New Technician", null,
                List.of("LAB_TECHNICIAN"), null, null, password);
    }

    private static Set<String> violationPaths(Object dto) {
        return validator.validate(dto).stream()
                .map(v -> v.getPropertyPath().toString())
                .collect(java.util.stream.Collectors.toSet());
    }

    private static List<ConstraintViolation<CreateUserRequest>> passwordViolations(CreateUserRequest request) {
        return validator.validate(request).stream()
                .filter(v -> "password".equals(v.getPropertyPath().toString()))
                .toList();
    }

    /**
     * Reads the annotation off the record's backing <em>field</em> rather than its
     * {@link RecordComponent}: {@code @StrongPassword}'s {@code @Target} lists {@code FIELD} but not
     * {@code RECORD_COMPONENT}, so the component itself reports nothing while the field it was
     * propagated to carries it.
     */
    private static boolean carriesStrongPassword(Class<?> record, String componentName) {
        boolean declared = Stream.of(record.getRecordComponents())
                .anyMatch(c -> c.getName().equals(componentName));
        if (!declared) {
            return false;
        }
        try {
            return record.getDeclaredField(componentName).isAnnotationPresent(StrongPassword.class);
        } catch (NoSuchFieldException e) {
            return false;
        }
    }
}
