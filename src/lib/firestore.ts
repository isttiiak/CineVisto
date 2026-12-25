import { migratedStates, normalizeState, stripUndefined } from './schema';
import { mergeWatchlist, sameContent } from './merge';
import type { WatchlistState, UserProfile } from '../types';

/** The Firestore SDK (the largest part of Firebase) is downloaded on first use, so guests never wait for it. */
async function store() {
  const sdk = await import('./firestoreDb');
  return { ...sdk, ref: (uid: string, name: 'watchlist' | 'profile' | 'aiUsage' | 'aiKey') => sdk.doc(sdk.db, 'users', uid, 'data', name) };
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
 * record, the AI usage counter and a stored Groq key. One atomic batch, so it's all or nothing. Needs a connection: the promise only settles
 * once the server has confirmed. (The sign-in record in Firebase Authentication is deleted
 * separately, see useAuth.)
 */
export async function deleteUserCloudData(uid: string): Promise<void> {
  const { db, ref, writeBatch } = await store();
  const erase = (names: ('watchlist' | 'profile' | 'aiUsage' | 'aiKey')[]) => {
    const batch = writeBatch(db);
    for (const name of names) batch.delete(ref(uid, name));
    return batch.commit();
  };
  try {
    await erase(['watchlist', 'profile', 'aiUsage', 'aiKey']);
  } catch (err) {
    // Rules from before `aiKey` refuse the whole batch. No key can be stored under them, so leave it out.
    if ((err as { code?: string }).code !== 'permission-denied') throw err;
    await erase(['watchlist', 'profile', 'aiUsage']);
  }
}

// The user's Groq key, only if they chose to keep it in their account (see lib/aiKeySync.ts). Transactions,
// because they fail without a connection; a plain write would wait and go out later, after we said it failed.

export async function saveAiKey(uid: string, key: string): Promise<void> {
  const { db, ref, runTransaction } = await store();
  await runTransaction(db, async (tx) => { tx.set(ref(uid, 'aiKey'), { key, updatedAt: new Date().toISOString() }); });
}

export async function deleteAiKey(uid: string): Promise<void> {
  const { db, ref, runTransaction } = await store();
  await runTransaction(db, async (tx) => { tx.delete(ref(uid, 'aiKey')); });
}

/** Streams the stored key (null: none). Says nothing while offline: "not known" must not look like "removed". */
export function subscribeAiKey(uid: string, onKey: (key: string | null) => void): () => void {
  let stopped = false;
  let unsubscribe = () => {};
  store().then(({ onSnapshot, ref }) => {
    if (stopped) return;
    unsubscribe = onSnapshot(ref(uid, 'aiKey'), { includeMetadataChanges: true }, (snap) => {
      if (snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
      const key: unknown = snap.data()?.key;
      onKey(typeof key === 'string' ? key : null);
    }, () => { /* rules not published yet, or signed out: the key on this device keeps working */ });
  }).catch(() => { /* Firebase did not load; the key on this device keeps working */ });
  return () => { stopped = true; unsubscribe(); };
}
