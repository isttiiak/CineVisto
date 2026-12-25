import { LS_UID_KEY } from './localData';
import { signInPending } from './signInFlag';

/**
 * Whether this browser was probably signed in, known before Firebase has loaded. When it was, the app waits
 * for Firebase before showing a list; everyone else sees the page at once. Only a hint: a session it misses
 * is still picked up when Firebase has loaded.
 */
export function mayBeSignedIn(): boolean {
  try { return localStorage.getItem(LS_UID_KEY) !== null || signInPending(); } catch { return false; }
}

/** Runs `fn` once the page has loaded and the browser has nothing better to do. Returns a cancel function. */
export function whenIdle(fn: () => void): () => void {
  let cancelled = false;
  const run = () => { if (!cancelled) fn(); };
  const schedule = () => {
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 3000 });
    else setTimeout(run, 1000);                     // Safari
  };
  if (document.readyState === 'complete') schedule();
  else window.addEventListener('load', schedule, { once: true });
  return () => { cancelled = true; window.removeEventListener('load', schedule); };
}
