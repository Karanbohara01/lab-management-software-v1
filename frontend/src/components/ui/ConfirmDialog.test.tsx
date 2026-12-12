import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ConfirmDialog } from './ConfirmDialog';

function open(props: { onConfirm: (reason: string) => Promise<void> | void; onClose?: () => void }) {
  const onClose = props.onClose ?? vi.fn();
  render(
    <ConfirmDialog
      open
      onClose={onClose}
      onConfirm={props.onConfirm}
      title="Rotate the portal token?"
      message="The client's existing link stops working immediately."
      confirmLabel="Rotate"
      tone="danger"
    />,
  );
  return { onClose };
}

const confirm = () => screen.getByRole('button', { name: 'Rotate' });

describe('ConfirmDialog', () => {
  afterEach(cleanup);

  it('closes once the action resolves', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const { onClose } = open({ onConfirm });

    await userEvent.click(confirm());

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(onConfirm).toHaveBeenCalledWith('');
  });

  // This is the contract callers rely on to report failure: reject, and the dialog is still there
  // with your message on it. Callers that swallow their own errors and resolve anyway get a dialog
  // that closes as though the action had worked — which is how a failed token rotation came to look
  // like a successful one on the B2B desk.
  it('stays open and shows the reason when the action rejects', async () => {
    const onConfirm = vi.fn().mockRejectedValue(new Error('The partner is not active any more.'));
    const { onClose } = open({ onConfirm });

    await userEvent.click(confirm());

    expect(await screen.findByText('The partner is not active any more.')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByText("The client's existing link stops working immediately.")).toBeInTheDocument();
  });

  it('lets you retry after a failure, and clears the stale message', async () => {
    const onConfirm = vi
      .fn()
      .mockRejectedValueOnce(new Error('Network unreachable.'))
      .mockResolvedValueOnce(undefined);
    const { onClose } = open({ onConfirm });

    await userEvent.click(confirm());
    expect(await screen.findByText('Network unreachable.')).toBeInTheDocument();

    await userEvent.click(confirm());

    await waitFor(() => expect(onClose).toHaveBeenCalledOnce());
    expect(screen.queryByText('Network unreachable.')).not.toBeInTheDocument();
  });

  it('refuses to submit a required reason that was left blank', async () => {
    const onConfirm = vi.fn();
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Void this payout?"
        message="It will be reversed in the ledger."
        confirmLabel="Void"
        reason="required"
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Void' }));

    expect(await screen.findByText('Please give a reason.')).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('passes the trimmed reason through', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        onConfirm={onConfirm}
        title="Void this payout?"
        message="It will be reversed in the ledger."
        confirmLabel="Void"
        reason="required"
      />,
    );

    await userEvent.type(screen.getByLabelText('Reason'), '  duplicate entry  ');
    await userEvent.click(screen.getByRole('button', { name: 'Void' }));

    await waitFor(() => expect(onConfirm).toHaveBeenCalledWith('duplicate entry'));
  });
});
