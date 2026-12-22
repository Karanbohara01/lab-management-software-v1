import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { KeyRound } from 'lucide-react';

import { Alert } from '@/components/ui/Alert';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { ApiError } from '@/types/api';
import { authApi } from '@/api/auth';
import { useT } from '@/i18n';
import { PASSWORD_POLICY_HINT, passwordPolicy } from './passwordPolicy';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password'),
    newPassword: passwordPolicy,
    confirmPassword: z.string().min(1, 'Confirm your new password'),
  })
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })
  .refine((v) => v.newPassword !== v.currentPassword, {
    // The server rejects this too. Catching it here saves a round trip that would otherwise
    // revoke nothing and report a validation error against no particular field.
    message: 'Choose a password different from your current one',
    path: ['newPassword'],
  });

type FormValues = z.infer<typeof schema>;

/**
 * Lets the signed-in user change their own password.
 *
 * <p>The server revokes every refresh token for the account on success, this browser's included,
 * so the session ends. That is deliberate — a password change is the remedy for "someone else may
 * know my password", and it has to end their session too — but it means the dialog has to say so
 * before the user commits, rather than appearing to drop them for no reason. `onSignOut` runs once
 * they acknowledge it.
 */
export function ChangePasswordDialog({
  open,
  onClose,
  onSignOut,
}: {
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}) {
  const t = useT();
  const [serverError, setServerError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) });

  // A reopened dialog must not still hold the previous attempt's values or its error.
  useEffect(() => {
    if (open) {
      reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setServerError(null);
      setDone(false);
    }
  }, [open, reset]);

  const submit = handleSubmit(async (values) => {
    setServerError(null);
    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setDone(true);
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : t('Unable to change the password.'));
    }
  });

  if (done) {
    return (
      <Modal
        open={open}
        onClose={onSignOut}
        title={t('Password changed')}
        icon={<KeyRound className="h-5 w-5" aria-hidden />}
        tone="success"
        size="sm"
        footer={
          <Button onClick={onSignOut} className="w-full">
            {t('Sign in again')}
          </Button>
        }
      >
        <p className="text-sm text-muted">
          {t(
            'Your password has been changed and every signed-in session for your account has been ended, including this one. Sign in again with your new password.',
          )}
        </p>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('Change password')}
      description={t('You will be signed out of every device, including this one.')}
      icon={<KeyRound className="h-5 w-5" aria-hidden />}
      size="sm"
      footer={
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {t('Cancel')}
          </Button>
          <Button onClick={() => void submit()} disabled={isSubmitting}>
            {isSubmitting ? t('Changing…') : t('Change password')}
          </Button>
        </div>
      }
    >
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {serverError && <Alert tone="danger">{serverError}</Alert>}
        <Input
          type="password"
          label={t('Current password')}
          autoComplete="current-password"
          error={errors.currentPassword?.message && t(errors.currentPassword.message)}
          {...register('currentPassword')}
        />
        <Input
          type="password"
          label={t('New password')}
          autoComplete="new-password"
          hint={t(PASSWORD_POLICY_HINT)}
          error={errors.newPassword?.message && t(errors.newPassword.message)}
          {...register('newPassword')}
        />
        <Input
          type="password"
          label={t('Confirm new password')}
          autoComplete="new-password"
          error={errors.confirmPassword?.message && t(errors.confirmPassword.message)}
          {...register('confirmPassword')}
        />
        {/* Lets Enter submit the form without a visible duplicate of the footer button. */}
        <button type="submit" className="hidden" aria-hidden tabIndex={-1} />
      </form>
    </Modal>
  );
}
