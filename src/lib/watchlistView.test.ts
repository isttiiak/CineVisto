import { describe, expect, it } from 'vitest';
import { parseQuery } from './search';
import { filterTitles, groupTitles } from './watchlistView';
import type { MovieEntry, WatchMeta } from '../types';

const entry = (id: string, title: string, over: Partial<MovieEntry> = {}): MovieEntry => ({
  id, title, section: 'General', type: 'Film', year: '2020', country: 'USA', genre: '', imdbRating: '', imdbUrl: '', isCustom: true, ...over,
});
const entries = [
  entry('a', 'Heat', { year: '1995', imdbRating: '8.3' }),
  entry('b', 'Dark', { type: 'Series', country: 'Germany', year: '2017', imdbRating: '8.7', section: 'Series' }),
  entry('c', 'The Heat', { year: '', section: 'Comedy' }),
];
const meta: Record<string, WatchMeta> = {
  a: { id: 'a', status: 'watched', lists: 'Weekend|Crime', watchPlatform: 'Netflix' },
  b: { id: 'b', status: 'watching' },
};
const none = { type: '', status: '', platform: '' } as const;
const ids = (list: MovieEntry[]) => list.map((e) => e.id).join('');
const filter = (over: object = {}, query = '') => filterTitles({ entries, meta }, { query: parseQuery(query), filters: none, list: '', country: '', ...over });
const group = (over: object = {}) => groupTitles(entries, { section: '', sort: '', scoreOf: null, sections: null, ...over });

describe('filterTitles', () => {
  it('keeps everything without filters', () => { expect(ids(filter().filtered)).toBe('abc'); });
  it('applies each filter; a title without details counts as planned', () => {
    expect(ids(filter({ filters: { ...none, type: 'Series' } }).filtered)).toBe('b');
    expect(ids(filter({ filters: { ...none, status: 'plan' } }).filtered)).toBe('c');
    expect(ids(filter({ filters: { ...none, platform: 'Netflix' } }).filtered)).toBe('a');
    expect(ids(filter({ list: 'weekend' }).filtered)).toBe('a');
    expect(ids(filter({ country: 'Germany' }).filtered)).toBe('b');
  });
  it('combines them with the search', () => {
    expect(ids(filter({}, 'heat').filtered).split('').sort().join('')).toBe('ac');
    expect(ids(filter({ filters: { ...none, status: 'watched' } }, 'heat').filtered)).toBe('a');
  });
});

describe('groupTitles', () => {
  it('shows the newest first in one list by default', () => { expect(group()).toEqual([{ section: null, entries: [entries[2], entries[1], entries[0]] }]); });
  it('sorts, with unknown years and ratings last', () => {
    expect(ids(group({ sort: 'title_asc' })[0].entries)).toBe('bac');
    expect(ids(group({ sort: 'year_asc' })[0].entries)).toBe('abc');
    expect(ids(group({ sort: 'year_desc' })[0].entries)).toBe('bac');
    expect(ids(group({ sort: 'imdb_desc' })[0].entries)).toBe('bac');
  });
  it('puts the best matches first while searching; ties stay newest first', () => {
    expect(ids(group({ scoreOf: new Map([['a', 9], ['b', 1], ['c', 1]]) })[0].entries)).toBe('acb');
  });
  it('groups in the given order and leaves out empty sections', () => {
    expect(group({ sections: ['Series', 'Empty', 'General'] }).map((g) => g.section)).toEqual(['Series', 'General']);
    expect(ids(group({ section: 'Comedy' })[0].entries)).toBe('c');
  });
  it('does not reorder the list it was given', () => { group({ sort: 'title_asc' }); expect(ids(entries)).toBe('abc'); });
});
