import { useEffect, useState } from 'react';
import { track } from '@/lib/analytics';
import { saveUserProfile } from '@/lib/firestore';
import { wipeLocalDataAndReload } from '@/lib/localData';
import { navigate } from '@/lib/router';
import type { Auth } from './useAuth';
import type { AddToast } from './useToast';
import type { Watchlist } from './useWatchlist';

/** Signing in and out and deleting the account, with the messages that go with them. */
export function useAccountActions(auth: Auth, list: Pick<Watchlist, 'syncBeforeSignOut' | 'eraseCloudData'>, addToast: AddToast, onSignedOut: () => void) {
  const { user, signIn, signOut, confirmRecentSignIn, deleteAccount, signInFailed, ackSignInFailed } = auth;
  const { syncBeforeSignOut, eraseCloudData } = list;
  const [confirmSignOut, setConfirmSignOut] = useState(false);   // signing out would lose unsynced edits

  useEffect(() => {
    if (user) saveUserProfile(user).catch(() => {});
  }, [user]);

  // A redirect sign-in that came back without a result (see useAuth): say so, don't leave it looking like nothing happened.
  useEffect(() => {
    if (!signInFailed) return;
    addToast('Sign-in did not finish. Please try again. Your list on this device is safe.', 'error');
    ackSignInFailed();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signInFailed]);

  const handleSignIn = async (redirectToWatchlist = false) => {
    try {
      const result = await signIn();
      if (result === 'retry') addToast('Google sign-in is ready now. Please click Sign in again.', 'info');
      if (result === 'ok') {
        addToast('Signed in — syncing your list', 'success');
        track('sign_in');
        if (redirectToWatchlist) navigate('/watchlist');
      }
    } catch {
      addToast('Sign-in failed. Check pop-up blockers and try again.', 'error');
    }
  };

  const handleSignOut = async () => {
    // Push queued edits while we are still authenticated; afterwards the rules reject the write. Signing
    // out clears the local list, so if they could not be saved the user decides.
    if (await syncBeforeSignOut()) await finishSignOut();
    else setConfirmSignOut(true);
  };

  const finishSignOut = async () => {
    setConfirmSignOut(false);
    try {
      track('sign_out');
      await signOut();
      onSignedOut();
      addToast('Signed out', 'info');
    } catch {
      addToast('Sign-out failed', 'error');
    }
  };

  /** Resolves with a message to show when something went wrong (nothing is left half-deleted that can't be retried). */
  const handleDeleteAccount = async (): Promise<string | null> => {
    try {
      // Google first: the sign-in must be recent, and nothing should be deleted if that fails.
      if (await confirmRecentSignIn() === 'resign') {
        return 'For security, Google needs a fresh sign-in first. Sign out, sign in again, then delete your account right away.';
      }
      await eraseCloudData();       // list + profile in Firestore (sync is halted so nothing recreates them)
      await deleteAccount();        // the sign-in record
      await wipeLocalDataAndReload('everything');
      return null;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return 'Cancelled. Nothing was deleted.';
      if (code === 'auth/requires-recent-login') return 'Your list and profile are deleted, but Google needs a fresh sign-in to remove the account itself. Sign out, sign in again and delete the account once more.';
      if ((err as Error).message === 'offline' || code === 'unavailable') return 'You are offline. Nothing was deleted; try again when you are connected.';
      console.error('Account deletion failed:', err);
      return 'Something went wrong and the account could not be fully deleted. Check your connection and try again; deleting again is safe.';
    }
  };

  return {
    handleSignIn, handleSignOut, finishSignOut, handleDeleteAccount,
    confirmSignOut, cancelSignOut: () => setConfirmSignOut(false),
  };
}
