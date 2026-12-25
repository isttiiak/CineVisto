import { migratedStates, normalizeState, stripUndefined } from './schema';
import { mergeWatchlist, sameContent } from './merge';
import type { WatchlistState, UserProfile } from '../types';

/** The Firestore SDK (the largest part of Firebase) is downloaded on first use, so guests never wait for it. */
async function store() {
  const sdk = await import('./firestoreDb');
  return { ...sdk, ref: (uid: string, name: 'watchlist' | 'profile' | 'aiUsage') => sdk.doc(sdk.db, 'users', uid, 'data', name) };
}

export async function loadUserWatchlist(uid: string): Promise<WatchlistState | null> {
  const { getDoc, ref } = await store();
  const snap = await getDoc(ref(uid, 'watchlist'));
  return snap.exists() ? normalizeState(snap.data()) : null;
}

/**
 * Saves `local` without losing edits another device made meanwhile. Inside a transaction it reads
 * the current cloud copy, three-way merges it with `local` using `base` (the cloud version this
 * device last saw), and writes the result. Firestore re-runs the function if the document changes
 * before the write commits, so two devices saving at once can't overwrite each other.
 * Resolves with what the cloud now holds.
 */
export async function syncUserWatchlist(uid: string, base: WatchlistState | null, local: WatchlistState): Promise<WatchlistState> {
  const { db, ref: refOf, runTransaction } = await store();
  const ref = refOf(uid, 'watchlist');
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const remote = snap.exists() ? normalizeState(snap.data()) : null;
    const merged = remote ? mergeWatchlist(base, local, remote) : local;
    // Nothing new to write, unless the cloud copy is in an old format that was just converted.
    if (remote && !migratedStates.has(remote) && sameContent(merged, remote)) return remote;
    const out = { ...merged, lastModified: new Date().toISOString() };
    tx.set(ref, stripUndefined(out));
    return out;
  });
}

/** Streams changes made by other tabs/devices. Local (pending) writes are skipped. */
export function subscribeUserWatchlist(uid: string, onRemote: (state: WatchlistState) => void): () => void {
  let stopped = false;
  let unsubscribe = () => {};
  store().then(({ onSnapshot, ref }) => {
    if (stopped) return;
    unsubscribe = onSnapshot(ref(uid, 'watchlist'), (snap) => {
      if (!snap.exists() || snap.metadata.hasPendingWrites) return;
      const state = normalizeState(snap.data());
      if (state) onRemote(state);
    }, () => { /* transient listener errors are surfaced by the next save */ });
  }).catch(() => { /* the list was loaded with the same SDK just before, so this can't normally fail */ });
  return () => { stopped = true; unsubscribe(); };
}

/** Stores only what's needed to show the account; the email stays in Firebase Auth. */
export async function saveUserProfile(profile: UserProfile): Promise<void> {
  const { ref, setDoc } = await store();
  // Full overwrite (no merge) so fields from older versions, such as `email`, are removed.
  await setDoc(ref(profile.uid, 'profile'), { uid: profile.uid, name: profile.name, avatar: profile.avatar, updatedAt: new Date().toISOString() });
}

/**
 * Permanently deletes everything stored for this account in Firestore: the list, the profile
 * record and the AI usage counter. One atomic batch, so it's all or nothing. Needs a connection: the promise only settles
 * once the server has confirmed. (The sign-in record in Firebase Authentication is deleted
 * separately, see useAuth.)
 */
export async function deleteUserCloudData(uid: string): Promise<void> {
  const { db, ref, writeBatch } = await store();
  const batch = writeBatch(db);
  batch.delete(ref(uid, 'watchlist'));
  batch.delete(ref(uid, 'profile'));
  batch.delete(ref(uid, 'aiUsage'));     // AI search usage counter (a day and a number)
  await batch.commit();
}
