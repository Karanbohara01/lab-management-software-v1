import { describe, expect, it, vi, afterEach } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import { ToastProvider, useToast } from './toast';

function Harness({ run }: { run: (toast: ReturnType<typeof useToast>) => void }) {
  const toast = useToast();
  return (
    <button type="button" onClick={() => run(toast)}>
      fire
    </button>
  );
}

function fire(run: (toast: ReturnType<typeof useToast>) => void) {
  render(
    <ToastProvider>
      <Harness run={run} />
    </ToastProvider>,
  );
  act(() => {
    screen.getByText('fire').click();
  });
}

describe('toast announcements', () => {
  afterEach(() => vi.useRealTimers());

  it('interrupts for a failure', () => {
    // Every tone used to be role="status" (polite), so a failure could sit behind other
    // announcements and never reach the user — on a clinical screen that is the one message
    // they most need.
    fire((toast) => toast.error('Could not save results'));

    const el = screen.getByText('Could not save results').closest('[role]');
    expect(el).toHaveAttribute('role', 'alert');
    expect(el).toHaveAttribute('aria-live', 'assertive');
  });

  it('waits its turn for a confirmation', () => {
    fire((toast) => toast.success('Results saved'));

    const el = screen.getByText('Results saved').closest('[role]');
    expect(el).toHaveAttribute('role', 'status');
    expect(el).toHaveAttribute('aria-live', 'polite');
  });

  it('leaves a failure on screen for longer than a confirmation', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Harness run={(toast) => toast.error('Could not save results')} />
      </ToastProvider>,
    );
    act(() => {
      screen.getByText('fire').click();
    });

    act(() => {
      vi.advanceTimersByTime(5_500);
    });
    expect(screen.queryByText('Could not save results')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.queryByText('Could not save results')).not.toBeInTheDocument();
  });

  it('dismisses a confirmation on the shorter timer', () => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Harness run={(toast) => toast.success('Results saved')} />
      </ToastProvider>,
    );
    act(() => {
      screen.getByText('fire').click();
    });

    act(() => {
      vi.advanceTimersByTime(5_500);
    });
    expect(screen.queryByText('Results saved')).not.toBeInTheDocument();
  });
});
