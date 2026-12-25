import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { isIosStandalone } from '../lib/pwa';
import { mayBeSignedIn, whenIdle } from '../lib/sessionHint';
import { markSignInPending, takeSignInPending } from '../lib/signInFlag';
import type { UserProfile } from '../types';

// Pop-ups don't work in an iOS home-screen app, so it signs in with a full-page redirect instead.

const POPUP_UNSUPPORTED = new Set(['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment']);

/** Firebase Auth, downloaded on first use. A failed download is tried again on the next call. */
type AuthModule = typeof import('../lib/firebaseAuth');
let loadedAuth: AuthModule | null = null;
const loadAuth = async (): Promise<AuthModule> => (loadedAuth ??= await import('../lib/firebaseAuth'));

/** `retry`: Firebase had to be downloaded first and the browser then blocked the pop-up; a second click works. */
export type SignInResult = 'ok' | 'cancelled' | 'retry';

export function useAuth() {
  const [user, setUser] = useState<UserProfile | null>(null);
  // Only someone who was signed in here has to wait for Firebase; a guest's page shows at once.
  const [loading, setLoading] = useState(mayBeSignedIn);
  const [signInFailed, setSignInFailed] = useState(false);
  const startRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    let stopped = false;
    let unsubscribe: (() => void) | null = null;
    let starting: Promise<void> | null = null;

    const start = () => (starting ??= (async () => {
      const { auth, getRedirectResult, onAuthStateChanged } = await loadAuth();
      if (stopped) return;
      // Completes a redirect sign-in; the user itself arrives through onAuthStateChanged. Coming back from
      // a redirect we started without a result, and not signed in, is a failure the user should hear about
      // (the browser may have dropped the result; this used to look like nothing had happened).
      getRedirectResult(auth)
        .then((result) => { if (takeSignInPending() && !result && !auth.currentUser) setSignInFailed(true); })
        .catch((err) => { takeSignInPending(); console.error('Redirect sign-in failed:', err); setSignInFailed(true); });
      unsubscribe = onAuthStateChanged(auth, (firebaseUser: User | null) => {
        if (firebaseUser) {
          setUser({
            uid: firebaseUser.uid,
            name: firebaseUser.displayName || 'User',
            email: firebaseUser.email || '',
            avatar: firebaseUser.photoURL || '',
          });
        } else {
          setUser(null);
        }
        setLoading(false);
      });
    })().catch((err) => {
      starting = null;                    // tried again when the connection returns, or on sign-in
      if (!stopped) setLoading(false);    // the list stored on this device still works
      throw err;
    }));
    startRef.current = start;

    const quietly = () => { start().catch((err) => console.error('Firebase did not load:', err)); };
    let cancelIdle = () => {};
    if (mayBeSignedIn()) {
      quietly();
      void import('../lib/firestoreDb').catch(() => {});     // needed next: download both at the same time
    } else {
      // Ready before the visitor clicks "Sign in": browsers only allow a pop-up right after a click.
      cancelIdle = whenIdle(quietly);
    }
    window.addEventListener('online', quietly);
    return () => { stopped = true; cancelIdle(); window.removeEventListener('online', quietly); unsubscribe?.(); };
  }, []);

  /** Throws on real failures. */
  const signIn = useCallback(async (): Promise<SignInResult> => {
    const wasLoaded = loadedAuth !== null;
    const { auth, googleProvider, signInWithPopup, signInWithRedirect } = await loadAuth();
    await startRef.current();
    if (isIosStandalone()) {
      markSignInPending();
      await signInWithRedirect(auth, googleProvider);   // navigates away; never resolves meaningfully
      return 'cancelled';
    }
    try {
      await signInWithPopup(auth, googleProvider);
      return 'ok';
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'cancelled';
      if (code === 'auth/popup-blocked' && !wasLoaded) return 'retry';
      if (code && POPUP_UNSUPPORTED.has(code)) {
        markSignInPending();
        await signInWithRedirect(auth, googleProvider);
        return 'cancelled';
      }
      console.error('Sign in error:', err);
      throw err;
    }
  }, []);

  const signOut = async () => {
    const { auth, signOut: firebaseSignOut } = await loadAuth();
    await firebaseSignOut(auth);
  };

  /**
   * Deleting an account needs a recent sign-in. Call this *before* deleting any data: it asks
   * Google again (pop-up) when the last sign-in is older than a few minutes. Resolves 'resign'
   * where a pop-up isn't possible (iOS home-screen app): the user must sign out and in again.
   */
  const confirmRecentSignIn = async (): Promise<'ok' | 'resign'> => {
    const { auth, googleProvider, reauthenticateWithPopup } = await loadAuth();
    const current = auth.currentUser;
    if (!current) throw new Error('Not signed in');
    const last = Date.parse(current.metadata.lastSignInTime ?? '');
    if (Number.isFinite(last) && Date.now() - last < 4 * 60_000) return 'ok';
    if (isIosStandalone()) return 'resign';
    await reauthenticateWithPopup(current, googleProvider);
    return 'ok';
  };

  /** Deletes the sign-in record (name, email, photo link) from Firebase Authentication. */
  const deleteAccount = async (): Promise<void> => {
    const { auth, deleteUser } = await loadAuth();
    const current = auth.currentUser;
    if (!current) throw new Error('Not signed in');
    await deleteUser(current);
  };

  return { user, loading, signIn, signOut, confirmRecentSignIn, deleteAccount, signInFailed, ackSignInFailed: () => setSignInFailed(false) };
}

export type Auth = ReturnType<typeof useAuth>;
