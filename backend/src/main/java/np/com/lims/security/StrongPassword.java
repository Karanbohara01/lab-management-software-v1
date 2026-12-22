package np.com.lims.security;

import jakarta.validation.Constraint;
import jakarta.validation.Payload;
import jakarta.validation.ReportAsSingleViolation;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;

/**
 * The one password policy, applied wherever a password is set — whether the person choosing it is
 * the account's owner or an administrator:
 * <ul>
 *   <li>self-serve clinic signup ({@code PlatformDtos.CreateOrganizationRequest.adminPassword})
 *       and the platform's own user creation;</li>
 *   <li>the reset-link flow ({@code auth.dto.ResetPasswordRequest.newPassword});</li>
 *   <li><b>both admin paths</b> — {@code AdminDtos.CreateUserRequest.password} and
 *       {@code AdminDtos.ResetPasswordRequest.newPassword}. Staff accounts are created
 *       <em>exclusively</em> through those two, so for as long as they carried a bare
 *       {@code @NotBlank @Size(min = 8, max = 100)} instead of this annotation, most real passwords
 *       in the system were governed by the weaker rule and {@code "aaaaaaaa"} was accepted.</li>
 * </ul>
 * A composed constraint rather than a copied {@code @Size}/{@code @Pattern} pair so the forms can
 * never drift apart again — they had: signup and reset each said "8 characters", and neither
 * required anything but length.
 *
 * <p>Policy: 10 to 100 characters, at least one letter and at least one digit. Length is what
 * actually resists guessing; the letter+digit rule is the minimum that stops "1234567890" and
 * "passwordpassword" while staying typeable on a Nepali-keyboard phone. Nothing about symbols or
 * case — those rules push people toward predictable substitutions, not stronger secrets.
 * {@code \p{L}} rather than {@code [A-Za-z]} so a Devanagari letter counts as a letter.
 *
 * <p>{@link ReportAsSingleViolation} collapses the three composed constraints into this one
 * message, so the client sees the same sentence from both endpoints regardless of which rule the
 * value tripped.
 */
@Documented
@Constraint(validatedBy = {})
@Target({ElementType.FIELD, ElementType.METHOD, ElementType.PARAMETER, ElementType.ANNOTATION_TYPE,
        ElementType.TYPE_USE})
@Retention(RetentionPolicy.RUNTIME)
@ReportAsSingleViolation
@NotBlank
@Size(min = StrongPassword.MIN_LENGTH, max = StrongPassword.MAX_LENGTH)
@Pattern(regexp = "^(?=.*\\p{L})(?=.*\\d)[\\s\\S]*$")
public @interface StrongPassword {

    int MIN_LENGTH = 10;
    int MAX_LENGTH = 100;

    String MESSAGE = "Password must be 10-100 characters and include at least one letter and one digit";

    String message() default MESSAGE;

    Class<?>[] groups() default {};

    Class<? extends Payload>[] payload() default {};
}
