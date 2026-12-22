import { z } from 'zod';

/**
 * The password rule the server actually enforces, as one schema both password forms use.
 *
 * `@StrongPassword` on the backend requires 10-100 characters with at least one letter and one
 * digit. `ResetPasswordPage` validated only `min(8)`, so a password the form accepted could still
 * come back as a 400 from the server — the user is told their password is fine, submits, and is
 * refused with no field highlighted. Keeping the rule in one place is what stops the two drifting
 * apart again.
 *
 * The messages are per-rule rather than the backend's single sentence because the field knows
 * which rule failed and can say so; the backend deliberately returns one combined message so it
 * never reveals which half of the policy a password missed.
 */
export const PASSWORD_POLICY_HINT = 'At least 10 characters, including a letter and a number';

export const passwordPolicy = z
  .string()
  .min(10, 'At least 10 characters')
  .max(100, 'At most 100 characters')
  .regex(/[A-Za-z]/, 'Include at least one letter')
  .regex(/[0-9]/, 'Include at least one number');
