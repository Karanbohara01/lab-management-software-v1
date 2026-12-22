import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, within } from '@testing-library/react';
import { RefundsToApprove } from './RefundsToApprove';
import { refundsApi } from '@/features/billing/api';

/**
 * Money leaving the till must take a deliberate second click, in a dialog that says how much and
 * to whom.
 *
 * <p>This queue is the segregated second-person approval step, and it used to ask with
 * `window.prompt('Approval note (optional):')` — so a single Enter keypress on the empty note
 * approved the refund, with nothing on screen naming the amount, the patient or the invoice. Worse,
 * after two native dialogs Chrome offers "prevent this page from creating additional dialogs";
 * once ticked, `prompt` returns `null` instantly and the approve button goes dead for the session.
 */

vi.mock('@/components/ui/toast', () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

vi.mock('@/features/auth/useAuth', () => ({
  useAuth: () => ({ hasPermission: () => true, user: { id: 2, fullName: 'Bimala Shrestha' } }),
}));

vi.mock('@/lib/navigation', () => ({ useNavigateFrom: () => vi.fn() }));

vi.mock('@/features/billing/api', () => ({
  refundsApi: { list: vi.fn(), approve: vi.fn(), reject: vi.fn() },
}));

const REFUND = {
  id: 31,
  invoiceId: 77,
  invoiceNumber: 'INV-2026-0077',
  patientId: 9,
  patientName: 'Sita Kumari Thapa',
  amount: 4500,
  reason: 'Test cancelled after payment',
  status: 'REQUESTED' as const,
  paymentId: 12,
  requestedBy: 'Hari Prasad',
  requestedAt: '2026-12-20T04:00:00Z',
  decidedBy: null,
  decidedAt: null,
  decisionNote: null,
};

const page = {
  content: [REFUND],
  page: 0,
  size: 8,
  totalElements: 1,
  totalPages: 1,
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(refundsApi.list).mockResolvedValue(page as never);
  vi.mocked(refundsApi.approve).mockResolvedValue(REFUND as never);
  vi.mocked(refundsApi.reject).mockResolvedValue(REFUND as never);
});

async function openQueue() {
  render(<RefundsToApprove />);
  await waitFor(() => expect(screen.getByText(/Sita Kumari Thapa/)).toBeInTheDocument());
}

describe('RefundsToApprove', () => {
  it('does not approve on the first click, and never asks on a native dialog', async () => {
    const promptSpy = vi.spyOn(window, 'prompt');
    await openQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    expect(promptSpy).not.toHaveBeenCalled();
    expect(refundsApi.approve).not.toHaveBeenCalled();
    promptSpy.mockRestore();
  });

  it('shows the amount, the patient and the invoice before anything is approved', async () => {
    await openQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));

    await screen.findByText('Approve this refund?');
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('Sita Kumari Thapa');
    expect(dialog).toHaveTextContent('INV-2026-0077');
    expect(dialog).toHaveTextContent('4,500');
    expect(dialog).toHaveTextContent(/cannot be undone/i);
    expect(refundsApi.approve).not.toHaveBeenCalled();
  });

  it('approves only once the dialog is confirmed', async () => {
    await openQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await screen.findByText('Approve this refund?');
    fireEvent.click(screen.getByRole('button', { name: 'Approve refund' }));

    await waitFor(() => expect(refundsApi.approve).toHaveBeenCalledWith(31, undefined));
  });

  it('approves nothing when the dialog is dismissed', async () => {
    await openQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
    await screen.findByText('Approve this refund?');
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(screen.queryByText('Approve this refund?')).not.toBeInTheDocument());
    expect(refundsApi.approve).not.toHaveBeenCalled();
  });

  it('will not reject without a recorded reason', async () => {
    await openQueue();

    fireEvent.click(screen.getByRole('button', { name: 'Reject' }));
    await screen.findByText('Reject refund request?');
    // Both the row button and the dialog's confirm button read "Reject"; this is the dialog's.
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Reject' }));

    await waitFor(() => expect(screen.getByText('Please give a reason.')).toBeInTheDocument());
    expect(refundsApi.reject).not.toHaveBeenCalled();
  });
});
