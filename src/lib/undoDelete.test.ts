import { describe, expect, it } from 'vitest';
import type { MovieEntry, WatchMeta, WatchlistState } from '../types';
import { mergeWatchlist } from './merge';
import { MAX_ENTRIES } from './schema';
import { restoreDeleted } from './undoDelete';

const entry = (id: string): MovieEntry => ({
  id, title: `Title ${id}`, section: 'General', type: 'Film', year: '2024', country: '', genre: '', imdbRating: '', imdbUrl: '', isCustom: true,
});
const list = (ids: string[], meta: Record<string, Partial<WatchMeta>> = {}): WatchlistState => ({
  entries: ids.map(entry),
  meta: Object.fromEntries(ids.map((id) => [id, { id, status: 'plan', ...meta[id] } as WatchMeta])),
  sectionOrder: ['General'], lastModified: '2026-01-01T00:00:00.000Z',
});
const without = (s: WatchlistState, ids: string[]): WatchlistState => ({
  ...s,
  entries: s.entries.filter((e) => !ids.includes(e.id)),
  meta: Object.fromEntries(Object.entries(s.meta).filter(([id]) => !ids.includes(id))),
});
const titles = (s: WatchlistState) => s.entries.map((e) => e.title.replace('Title ', '')).join('');
const undo = (current: WatchlistState, before: WatchlistState, ids: string[]) => {
  let n = 0;
  return restoreDeleted(current, before, ids, () => `new${n++}`);
};

describe('restoreDeleted', () => {
  const before = list(['a', 'b', 'c', 'd'], { b: { status: 'watched', personalRating: 9, notes: 'great', watchedOn: '2025-05' } });

  it('puts titles back in place with their data', () => {
    const { state, restored } = undo(without(before, ['a', 'b', 'd']), before, ['a', 'b', 'd']);
    expect(restored).toBe(3);
    expect(titles(state)).toBe('abcd');
    expect(state.meta[state.entries[1].id]).toEqual({ id: 'new1', status: 'watched', personalRating: 9, notes: 'great', watchedOn: '2025-05' });
  });

  it('keeps what changed since the delete, and restores only what this delete removed', () => {
    const now = without(before, ['b', 'd']);
    const current = { ...now, entries: [...now.entries, entry('x')], meta: { ...now.meta, a: { id: 'a', status: 'watching' as const }, x: { id: 'x', status: 'plan' as const } } };
    const { state } = undo(current, before, ['b']);
    expect(titles(state)).toBe('abcx');
    expect(state.meta.a.status).toBe('watching');
  });

  it('restores an emptied list', () => {
    expect(titles(undo(without(before, ['a', 'b', 'c', 'd']), before, ['a', 'b', 'c', 'd']).state)).toBe('abcd');
  });

  it('survives a merge with a device that still sees the titles as deleted', () => {
    const cloud = without(before, ['b']);
    const { state } = undo(cloud, before, ['b']);
    expect(titles(mergeWatchlist(before, state, cloud))).toBe('abcd');     // base from before the delete
    expect(titles(mergeWatchlist(cloud, state, cloud))).toBe('abcd');      // base from after it
  });

  it('brings a list over the limit back to its old size, but no further', () => {
    const ids = Array.from({ length: MAX_ENTRIES + 20 }, (_, i) => `t${i}`);
    const big = list(ids);
    expect(undo(without(big, ids.slice(0, 5)), big, ids.slice(0, 5)).restored).toBe(5);
    expect(undo(big, list(['gone']), ['gone']).restored).toBe(0);
  });
});
