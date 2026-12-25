import { describe, expect, it } from 'vitest';
import type { WatchlistState } from '../types';
import { hasUnsyncedEdits } from './unsynced';

const state = (notes?: string): WatchlistState => ({
  entries: [{ id: 'a', title: 'A', section: 'General', type: 'Film', year: '2020', country: '', genre: '', imdbRating: '', imdbUrl: '', isCustom: true }],
  meta: { a: { id: 'a', status: 'plan', notes } },
  sectionOrder: ['General'], lastModified: new Date().toISOString(),
});

describe('hasUnsyncedEdits', () => {
  it('is false once everything has been saved', () => {
    expect(hasUnsyncedEdits({ cloudReady: true, savePending: false, local: state('x'), origin: null })).toBe(false);
  });
  it('is true while a save is queued or has failed', () => {
    expect(hasUnsyncedEdits({ cloudReady: true, savePending: true, local: state(), origin: state() })).toBe(true);
  });
  it('compares with the last cloud version when the cloud never loaded', () => {
    expect(hasUnsyncedEdits({ cloudReady: false, savePending: false, local: state(), origin: state() })).toBe(false);
    expect(hasUnsyncedEdits({ cloudReady: false, savePending: false, local: state('edited offline'), origin: state() })).toBe(true);
  });
  it('assumes edits exist when there is nothing to compare with', () => {
    expect(hasUnsyncedEdits({ cloudReady: false, savePending: false, local: state(), origin: null })).toBe(true);
  });
});
