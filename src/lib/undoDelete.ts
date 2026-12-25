import type { MovieEntry, WatchMeta, WatchlistState } from '../types';
import { MAX_ENTRIES, withAllSections } from './schema';

/**
 * Puts deleted titles back where they were, with their data. `before` is the list as it was just before
 * the delete, `current` the list now; changes made in between are kept.
 *
 * Restored titles get new ids. In a merge a delete wins over everything, so a title coming back under
 * its old id could be removed again by a device or a save that still knows it as deleted.
 */
export function restoreDeleted(
  current: WatchlistState, before: WatchlistState, ids: string[], newId: () => string = () => crypto.randomUUID(),
): { state: WatchlistState; restored: number } {
  const wanted = new Set(ids);
  const present = new Set(current.entries.map((e) => e.id));
  // Up to the limit, or up to the old size for a list that was already over it.
  let room = Math.max(MAX_ENTRIES, before.entries.length) - current.entries.length;

  const meta: Record<string, WatchMeta> = { ...current.meta };
  const after = new Map<string | null, MovieEntry[]>();   // surviving neighbour → titles that followed it
  let neighbour: string | null = null;
  let restored = 0;
  for (const entry of before.entries) {
    if (present.has(entry.id)) { neighbour = entry.id; continue; }
    if (!wanted.has(entry.id) || room <= 0) continue;
    const id = newId();
    after.set(neighbour, [...(after.get(neighbour) ?? []), { ...entry, id }]);
    meta[id] = { ...(before.meta[entry.id] ?? { status: 'plan' }), id };
    restored++; room--;
  }
  if (restored === 0) return { state: current, restored };

  const entries = [...(after.get(null) ?? []), ...current.entries.flatMap((e) => [e, ...(after.get(e.id) ?? [])])];
  return { state: { ...current, entries, meta, sectionOrder: withAllSections(current.sectionOrder, entries) }, restored };
}
