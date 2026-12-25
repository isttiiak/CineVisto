import type { WatchlistState } from '../types';
import { findDuplicate } from './duplicates';
import { MAX_ENTRIES, withAllSections } from './schema';
import { SECTIONS } from './utils';

/** How many more titles fit in a list. */
export const roomLeft = (state: WatchlistState): number => Math.max(0, MAX_ENTRIES - state.entries.length);

export interface MergeOptions {
  /** Ignore untouched starter titles, so a guest's starter list can't resurrect titles deleted from the cloud list. */
  onlyCustom?: boolean;
  /** At most this many titles are added; the others are counted in `overflow`, never dropped silently. */
  limit?: number;
}

/** Adds entries from `incoming` that are not already in `base` (by duplicate rules, not just id). */
export function mergeStates(base: WatchlistState, incoming: WatchlistState, { onlyCustom = false, limit = Infinity }: MergeOptions = {}) {
  const entries = [...base.entries];
  const meta = { ...base.meta };
  let added = 0, skipped = 0, overflow = 0;
  for (const entry of incoming.entries) {
    if (onlyCustom && !entry.isCustom) continue;
    if (findDuplicate(entries, entry)) { skipped++; continue; }
    if (added >= limit) { overflow++; continue; }
    const id = meta[entry.id] || entries.some((e) => e.id === entry.id) ? crypto.randomUUID() : entry.id;
    entries.push({ ...entry, id });
    meta[id] = { ...(incoming.meta[entry.id] ?? { status: 'plan' }), id };
    added++;
  }
  const sectionOrder = withAllSections(
    [...base.sectionOrder, ...incoming.sectionOrder.filter((s) => !base.sectionOrder.includes(s))],
    entries,
  ).filter((s) => SECTIONS.includes(s as typeof SECTIONS[number]) || entries.some((e) => e.section === s));
  return { state: { ...base, entries, meta, sectionOrder }, added, skipped, overflow };
}

/** The first `max` titles of a list that replaces the current one, and how many did not fit. */
export function fitToCap(state: WatchlistState, max = MAX_ENTRIES): { state: WatchlistState; overflow: number } {
  const overflow = Math.max(0, state.entries.length - max);
  if (overflow === 0) return { state, overflow };
  const entries = state.entries.slice(0, max);
  return { state: { ...state, entries, meta: Object.fromEntries(entries.map((e) => [e.id, state.meta[e.id]])) }, overflow };
}

export const LIST_FULL = `Your list is full (${MAX_ENTRIES} titles). Delete some titles to add more.`;
export const overflowNote = (n: number) => (n ? ` ${n} did not fit: a list holds up to ${MAX_ENTRIES} titles.` : '');
