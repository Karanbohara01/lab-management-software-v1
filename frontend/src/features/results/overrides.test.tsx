import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import { ApiError } from '@/types/api';
import { resultsApi } from './api';
import { verifyWithPrompts, approveWithPrompts, RESULT_INCOMPLETE } from './overrides';
import { useOverrideReason } from './useOverrideReason';

/**
 * Verify and approve are the most-repeated actions in the app, and their override questions used
 * to be `window.prompt`. After two native dialogs Chrome offers "prevent this page from creating
 * additional dialogs"; once a technician ticks it, `prompt` returns `null` instantly and forever,
 * the helpers resolve `{ok: false}`, and the callers only toast on success — so Verify became a
 * button that did nothing at all, silently, for the rest of the session.
 */

vi.mock('./api', () => ({
  resultsApi: { verify: vi.fn(), approve: vi.fn() },
}));

const apiError = (status: number, code: string, message: string) =>
  new ApiError({ status, code, message, path: '/api/results', timestamp: '2026-12-22T00:00:00Z' });
const conflict = (code: string, message: string) => apiError(409, code, message);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('verifyWithPrompts / approveWithPrompts', () => {
  it('never touches window.prompt', async () => {
    const promptSpy = vi.spyOn(window, 'prompt');
    vi.mocked(resultsApi.verify)
      .mockRejectedValueOnce(conflict(RESULT_INCOMPLETE, 'Hb and MCV have no value.'))
      .mockResolvedValueOnce(undefined as never);

    const ask = vi.fn().mockResolvedValue('Analyser ran out of reagent mid-panel');
    const outcome = await verifyWithPrompts(1, { incomplete: 'Why?', other: 'Why?' }, ask);

    expect(promptSpy).not.toHaveBeenCalled();
    expect(outcome).toEqual({ ok: true, overridden: true });
    promptSpy.mockRestore();
  });

  it('asks the question the specific conflict calls for, with the server message', async () => {
    vi.mocked(resultsApi.verify)
      .mockRejectedValueOnce(conflict('SELF_VERIFY', 'You entered these values yourself.'))
      .mockResolvedValueOnce(undefined as never);

    const ask = vi.fn().mockResolvedValue('No second technician on the night shift');
    await verifyWithPrompts(
      7,
      { incomplete: 'Partial?', other: 'Verifying your own entry?' },
      ask,
    );

    expect(ask).toHaveBeenCalledWith({
      kind: 'other',
      serverMessage: 'You entered these values yourself.',
      question: 'Verifying your own entry?',
    });
    // The reason must land in the self-verify slot, not the incomplete one.
    expect(resultsApi.verify).toHaveBeenLastCalledWith(7, {
      selfVerifyOverrideReason: 'No second technician on the night shift',
    });
  });

  it('reports a declined question rather than retrying blind', async () => {
    vi.mocked(resultsApi.verify).mockRejectedValue(conflict(RESULT_INCOMPLETE, 'ESR has no value.'));

    const outcome = await verifyWithPrompts(
      2,
      { incomplete: 'Why?', other: 'Why?' },
      vi.fn().mockResolvedValue(null),
    );

    expect(outcome).toEqual({ ok: false });
    expect(resultsApi.verify).toHaveBeenCalledTimes(1);
  });

  it('routes a QC conflict to the QC override slot on approve', async () => {
    vi.mocked(resultsApi.approve)
      .mockRejectedValueOnce(conflict('QC_OUT_OF_CONTROL', 'Level 2 control is out of range.'))
      .mockResolvedValueOnce(undefined as never);

    await approveWithPrompts(
      5,
      { incomplete: 'Partial?', other: 'Despite the QC failure?' },
      vi.fn().mockResolvedValue('Control repeated and passed on the backup analyser'),
    );

    expect(resultsApi.approve).toHaveBeenLastCalledWith(5, {
      qcOverrideReason: 'Control repeated and passed on the backup analyser',
    });
  });

  it('rethrows anything that is not a 409 for the caller to toast', async () => {
    vi.mocked(resultsApi.verify).mockRejectedValue(
      apiError(500, 'INTERNAL', 'Database unavailable'),
    );

    await expect(
      verifyWithPrompts(3, { incomplete: 'Why?', other: 'Why?' }, vi.fn()),
    ).rejects.toBeInstanceOf(ApiError);
  });
});

/** Drives the hook the way a page does: ask once, then show what it resolved with. */
function Harness({ onSettled }: { onSettled: (reason: string | null) => void }) {
  const { ask, dialog } = useOverrideReason();
  return (
    <>
      <button
        type="button"
        onClick={() =>
          void ask({
            kind: 'incomplete',
            serverMessage: 'Hb and MCV have no value.',
            question: 'Give a documented reason for verifying it as partial.',
          }).then(onSettled)
        }
      >
        Verify
      </button>
      {dialog}
    </>
  );
}

describe('useOverrideReason', () => {
  it('puts the question in a real dialog carrying the server message', async () => {
    render(<Harness onSettled={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));

    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('Hb and MCV have no value.');
    expect(dialog).toHaveTextContent('Give a documented reason for verifying it as partial.');
  });

  it('will not settle without a reason, then hands the reason back', async () => {
    const settled = vi.fn();
    render(<Harness onSettled={settled} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: 'Confirm override' }));
    await waitFor(() => expect(screen.getByText('Please give a reason.')).toBeInTheDocument());
    expect(settled).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText('Reason'), {
      target: { value: 'Sample quantity insufficient for the remaining parameters' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm override' }));

    await waitFor(() =>
      expect(settled).toHaveBeenCalledWith(
        'Sample quantity insufficient for the remaining parameters',
      ),
    );
  });

  it('settles with null when dismissed, so the helper can report "not done"', async () => {
    const settled = vi.fn();
    render(<Harness onSettled={settled} />);
    fireEvent.click(screen.getByRole('button', { name: 'Verify' }));
    await screen.findByRole('dialog');

    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => expect(settled).toHaveBeenCalledWith(null));
  });
});
