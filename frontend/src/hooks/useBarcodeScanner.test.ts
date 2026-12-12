import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook } from '@testing-library/react';
import { useBarcodeScanner } from './useBarcodeScanner';

describe('useBarcodeScanner', () => {
  it('triggers onScan when characters arrive rapidly followed by Enter', () => {
    const onScan = vi.fn();
    renderHook(() => useBarcodeScanner(onScan, { maxIntervalMs: 50, minChars: 3 }));

    const barcode = 'SMP123';
    // Simulate rapid barcode scanner keystrokes (10ms apart)
    for (const char of barcode) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true }));
    }
    // Enter key completes scan
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onScan).toHaveBeenCalledWith('SMP123');
  });

  it('does NOT trigger onScan when keys arrive slowly (human typing)', async () => {
    const onScan = vi.fn();
    renderHook(() => useBarcodeScanner(onScan, { maxIntervalMs: 20, minChars: 3 }));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true }));

    // Wait longer than maxIntervalMs
    await new Promise((r) => setTimeout(r, 40));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onScan).not.toHaveBeenCalled();
  });

  it('does not trigger onScan when buffer length is less than minChars', () => {
    const onScan = vi.fn();
    renderHook(() => useBarcodeScanner(onScan, { minChars: 5 }));

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'A', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'B', bubbles: true }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));

    expect(onScan).not.toHaveBeenCalled();
  });

  it('does nothing at all when disabled', () => {
    const onScan = vi.fn();
    renderHook(() => useBarcodeScanner(onScan, { enabled: false }));

    burst('SMP123');

    expect(onScan).not.toHaveBeenCalled();
  });

  describe('while the cursor is in a field', () => {
    let input: HTMLInputElement;

    beforeEach(() => {
      input = document.createElement('input');
      document.body.appendChild(input);
    });
    afterEach(() => {
      input.remove();
    });

    it('stands down, so a scan cannot be typed into the field', () => {
      // The regression: a scan taken with the cursor in a result value field wrote the barcode
      // digits into that analyte and then navigated away. Only the terminating Enter was ever
      // suppressed; the characters never were.
      const onScan = vi.fn();
      renderHook(() => useBarcodeScanner(onScan));

      burst('SMP123', input);

      expect(onScan).not.toHaveBeenCalled();
    });

    it('leaves the field’s own Enter alone, so a scan station’s form still submits', () => {
      // The Samples page runs Scan-to-Collect and Scan-to-Receive off a form submit. Swallowing
      // this Enter is what made those modes unreachable with real scanner hardware — they only
      // fired when a human typed slowly enough to fail burst detection.
      const onScan = vi.fn();
      renderHook(() => useBarcodeScanner(onScan));

      const enter = burst('SMP123', input);

      expect(enter.defaultPrevented).toBe(false);
    });
  });

  it('still claims the Enter it acted on, so a scan does not also submit something', () => {
    const onScan = vi.fn();
    renderHook(() => useBarcodeScanner(onScan));

    const enter = burst('SMP123');

    expect(onScan).toHaveBeenCalledOnce();
    expect(enter.defaultPrevented).toBe(true);
  });
});

/** A scanner-speed burst terminated by Enter, dispatched at `target`. Returns the Enter event. */
function burst(code: string, target: EventTarget = window) {
  for (const char of code) {
    target.dispatchEvent(new KeyboardEvent('keydown', { key: char, bubbles: true, cancelable: true }));
  }
  const enter = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  target.dispatchEvent(enter);
  return enter;
}
