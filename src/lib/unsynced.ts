import type { WatchlistState } from '../types';
import { sameContent } from './merge';

export interface UnsyncedCheck {
  /** This session loaded the cloud list, so every edit since then has gone through the save queue. */
  cloudReady: boolean;
  /** A save is queued, running, or failed and waiting to be retried. */
  savePending: boolean;
  local: WatchlistState;
  /** What `local` started from when the cloud never loaded: the last cloud version seen, or the starter list. */
  origin: WatchlistState | null;
}

/**
 * True when this device holds edits the cloud doesn't have. Signing out clears the local list, so
 * those edits would be gone for good. When unsure (no known origin) it says true: asking once too
 * often is better than losing data.
 */
export function hasUnsyncedEdits({ cloudReady, savePending, local, origin }: UnsyncedCheck): boolean {
  if (savePending) return true;
  return !cloudReady && !sameContent(local, origin);
}
