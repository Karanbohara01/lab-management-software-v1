import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ChangePasswordDialog } from './ChangePasswordDialog';

const changePassword = vi.fn();

vi.mock('@/api/auth', () => ({
  authApi: {
    changePassword: (payload: { currentPassword: string; newPassword: string }) =>
      changePassword(payload) as Promise<void>,
  },
}));

const VALID = 'Replacement1';

describe('ChangePasswordDialog', () => {
  beforeEach(() => {
    changePassword.mockReset();
    changePassword.mockResolvedValue(undefined);
  });

  function open() {
    const onSignOut = vi.fn();
    const onClose = vi.fn();
    render(<ChangePasswordDialog open onClose={onClose} onSignOut={onSignOut} />);
    return { onSignOut, onClose };
  }

  async function fill(user: ReturnType<typeof userEvent.setup>, current: string, next: string, confirm = next) {
    await user.type(screen.getByLabelText('Current password'), current);
    await user.type(screen.getByLabelText('New password'), next);
    await user.type(screen.getByLabelText('Confirm new password'), confirm);
  }

  it('sends the change and then ends the session, because the server revokes this browser too', async () => {
    const user = userEvent.setup();
    const { onSignOut } = open();

    await fill(user, 'Current1234', VALID);
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    await waitFor(() =>
      expect(changePassword).toHaveBeenCalledWith({ currentPassword: 'Current1234', newPassword: VALID }),
    );

    // The success panel has to explain the sign-out rather than the user simply being dropped.
    expect(await screen.findByText(/every signed-in session for your account has been ended/i)).toBeInTheDocument();
    expect(onSignOut).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Sign in again' }));
    expect(onSignOut).toHaveBeenCalled();
  });

  /**
   * The old reset form accepted eight characters while the server required ten, so a password the
   * form called valid came back as a 400. The policy is shared now; this is the regression guard.
   */
  it('rejects a password the server would reject, without calling the API', async () => {
    const user = userEvent.setup();
    open();

    await fill(user, 'Current1234', 'Short1');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('At least 10 characters')).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('requires a letter and a number', async () => {
    const user = userEvent.setup();
    open();

    await fill(user, 'Current1234', 'alllettersnonumber');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Include at least one number')).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('catches a mistyped confirmation before spending a request', async () => {
    const user = userEvent.setup();
    open();

    await fill(user, 'Current1234', VALID, 'Replacement2');
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText("Passwords don't match")).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  /** Reported against the field rather than spending a request that revokes nothing. */
  it('refuses a new password identical to the current one', async () => {
    const user = userEvent.setup();
    open();

    await fill(user, VALID, VALID);
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Choose a password different from your current one')).toBeInTheDocument();
    expect(changePassword).not.toHaveBeenCalled();
  });

  it('shows the server message when the current password is wrong', async () => {
    const { ApiError } = await import('@/types/api');
    changePassword.mockRejectedValue(
      new ApiError({
        code: 'INVALID_CREDENTIALS',
        message: 'Your current password is incorrect.',
        status: 401,
        path: '/auth/change-password',
        timestamp: new Date().toISOString(),
      }),
    );
    const user = userEvent.setup();
    const { onSignOut } = open();

    await fill(user, 'Wrong1234567', VALID);
    await user.click(screen.getByRole('button', { name: 'Change password' }));

    expect(await screen.findByText('Your current password is incorrect.')).toBeInTheDocument();
    expect(onSignOut).not.toHaveBeenCalled();
  });
});
