import { describe, expect, it } from 'vitest';
import type { MovieEntry, WatchlistState } from '../types';
import { fitToCap, mergeStates, roomLeft } from './listImport';
import { mergeWatchlist } from './merge';
import { MAX_ENTRIES, normalizeState } from './schema';

const list = (n: number, prefix = 'e', extra: Partial<MovieEntry> = {}): WatchlistState => {
  const entries = Array.from({ length: n }, (_, i): MovieEntry => ({
    id: `${prefix}${i}`, title: `${prefix} title ${i}`, section: 'General', type: 'Film', year: '2020',
    country: '', genre: '', imdbRating: '', imdbUrl: '', isCustom: true, ...extra,
  }));
  return {
    entries, meta: Object.fromEntries(entries.map((e) => [e.id, { id: e.id, status: 'plan' as const }])),
    sectionOrder: ['General'], lastModified: '2026-01-01T00:00:00.000Z',
  };
};

describe('a list longer than the cap', () => {
  it('survives a reload and a cloud round trip untouched', () => {
    const big = list(MAX_ENTRIES + 90);
    const reread = normalizeState(JSON.parse(JSON.stringify(big)))!;
    expect(reread.entries).toHaveLength(MAX_ENTRIES + 90);
    const merged = mergeWatchlist(big, big, reread);
    expect(merged.entries).toHaveLength(MAX_ENTRIES + 90);
    expect(merged.entries.at(-1)!.id).toBe(`e${MAX_ENTRIES + 89}`);
  });

  it('has no room left', () => {
    expect(roomLeft(list(MAX_ENTRIES + 5))).toBe(0);
    expect(roomLeft(list(MAX_ENTRIES - 5))).toBe(5);
  });
});

describe('mergeStates', () => {
  it('stops at the limit and reports what did not fit', () => {
    const res = mergeStates(list(3), list(5, 'new'), { limit: 2 });
    expect(res).toMatchObject({ added: 2, skipped: 0, overflow: 3 });
    expect(res.state.entries).toHaveLength(5);
  });

  it('counts duplicates as skipped, not as overflow', () => {
    expect(mergeStates(list(3), list(3), { limit: 0 })).toMatchObject({ added: 0, skipped: 3, overflow: 0 });
  });

  it('leaves out starter titles when only custom ones are wanted', () => {
    expect(mergeStates(list(1), list(2, 'seed', { isCustom: false }), { onlyCustom: true }).added).toBe(0);
  });
});

describe('fitToCap', () => {
  it('keeps the first titles with their data and reports the rest', () => {
    const { state, overflow } = fitToCap(list(5), 3);
    expect(overflow).toBe(2);
    expect(state.entries.map((e) => e.id)).toEqual(['e0', 'e1', 'e2']);
    expect(Object.keys(state.meta)).toEqual(['e0', 'e1', 'e2']);
  });
});
