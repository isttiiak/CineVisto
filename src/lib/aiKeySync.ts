import { looksLikeGroqKey } from '../../api/_groq';
import { clearOwnKey, getKeyAccount, getOwnKey, setKeyAccount, setOwnKey } from './ai';
import { deleteAiKey, saveAiKey, subscribeAiKey } from './firestore';

/**
 * "Use this key on all my devices" (Settings → AI): the user's Groq key kept in their account
 * (`users/{uid}/data/aiKey`). Off unless they turn it on. A key that belongs to an account is marked
 * on the device (`getKeyAccount`), so it can be taken away again when it is removed on another
 * device or when that account signs out. A key without the mark is this device's own.
 */

export type KeyStep = 'use' | 'mark' | 'forget' | 'nothing';

/** What this device does about the key in the account (null: there is none). */
export function keyStep(account: string | null, own: string | null, marked: boolean): KeyStep {
  if (!account) return marked ? 'forget' : 'nothing';
  if (own === account) return marked ? 'nothing' : 'mark';
  return marked || !own ? 'use' : 'nothing';         // a different key entered on this device stays
}

/** Follows the key in this account until the returned function is called. */
export function followAccountKey(uid: string): () => void {
  const owner = getKeyAccount();
  if (owner && owner !== uid) clearOwnKey();         // left behind by another account
  return subscribeAiKey(uid, (stored) => {
    const key = stored && looksLikeGroqKey(stored) ? stored : null;
    switch (keyStep(key, getOwnKey(), getKeyAccount() === uid)) {
      case 'use': setOwnKey(key!, uid); break;
      case 'mark': setKeyAccount(uid); break;
      case 'forget': clearOwnKey(); break;
    }
  });
}

/** After signing out: a key that came with the account leaves with it. */
export function dropAccountKey() {
  if (getKeyAccount()) clearOwnKey();
}

/** Stores this device's key in the account. Rejects when that fails; nothing has changed then. */
export async function shareKey(uid: string): Promise<void> {
  const key = getOwnKey();
  if (!key) return;
  await saveAiKey(uid, key);
  if (getOwnKey() === key) setKeyAccount(uid);
}

/** Takes the key out of the account, and so off the other devices. This device keeps it. */
export async function stopSharingKey(uid: string): Promise<void> {
  setKeyAccount(null);                               // first, or the listener above would forget it here too
  try { await deleteAiKey(uid); } catch (err) { setKeyAccount(uid); throw err; }
}

/** Saves a new key here and, when the old one is in the account, there too, so the other devices get it. */
export async function replaceKey(uid: string | null, key: string): Promise<void> {
  const account = uid && getKeyAccount() === uid ? uid : null;
  if (account) await saveAiKey(account, key.trim());
  setOwnKey(key, account);
}

/** Removes the key here and, when it is in the account, there too. */
export async function removeKey(uid: string | null): Promise<void> {
  if (uid && getKeyAccount() === uid) await deleteAiKey(uid);
  clearOwnKey();
}
