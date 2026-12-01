import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';

/**
 * Renders printable markup directly on document.body inside `.print-portal`,
 * completely detached from modal `[role="dialog"]`, `overflow-hidden`, and
 * `AppShell` scroll/sidebar wrappers during `window.print()`. Hidden on screen.
 */
export function PrintPortal({ children }: { children: ReactNode }) {
  if (typeof document === 'undefined') return null;
  return createPortal(
    <div className="hidden print:block print-portal bg-white text-black">{children}</div>,
    document.body,
  );
}
