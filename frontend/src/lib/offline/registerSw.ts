/**
 * Registers the PWA Service Worker in production so the LIMS shell & hashed JS/CSS chunks
 * continue loading even when the clinic's internet drops.
 */
export function registerOfflineServiceWorker(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (import.meta.env.DEV) return;

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal: app still runs normally with IndexedDB cache even if SW is blocked
    });
  });
}
