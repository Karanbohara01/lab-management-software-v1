import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
  /** Shown above the message — the area that failed, so the user knows what still works. */
  area?: string;
}

interface State {
  error: Error | null;
}

/**
 * Catches a render-time throw and shows something recoverable instead of a blank page.
 *
 * <p>Without one, any uncaught error during render unmounts the whole React tree and leaves the
 * user looking at white — no message, no navigation, nothing to click, and on a clinical worklist
 * no way to tell whether the work was saved. There was none anywhere in this app.
 *
 * <p>Deliberately a class: `componentDidCatch` has no hook equivalent.
 *
 * <p>Reload is offered rather than "try again". A render that already threw usually throws again
 * on the same state, so a retry button that silently does nothing is worse than an honest reload.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // Keeps the component stack, which the error alone does not carry.
    console.error('Unhandled render error', error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;

    return (
      <div role="alert" className="mx-auto max-w-lg px-4 py-16 text-center">
        <h1 className="text-heading-3 text-foreground">Something broke on this screen</h1>
        <p className="mt-2 text-sm text-muted">
          {this.props.area
            ? `The ${this.props.area} failed to render. Anything you had already saved is safe — unsaved changes on this screen are not.`
            : 'This screen failed to render. Anything you had already saved is safe — unsaved changes on this screen are not.'}
        </p>
        <p className="mt-4 break-words rounded-md border border-border bg-surface-muted/40 px-3 py-2 text-left font-mono text-xs text-muted">
          {error.message || String(error)}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"
          >
            Reload
          </button>
          <button
            type="button"
            onClick={() => {
              window.location.href = '/app';
            }}
            className="rounded-md border border-border bg-surface px-4 py-2 text-sm font-semibold text-foreground hover:bg-surface-muted"
          >
            Back to dashboard
          </button>
        </div>
      </div>
    );
  }
}
