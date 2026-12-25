import { describe, expect, it } from 'vitest';
import type { MovieEntry, WatchMeta } from '../types';
import { buildPhotocard, cardPoster, wrapLines } from './photocard';

const entry: MovieEntry = {
  id: '1', title: 'Parasite', year: '2019', type: 'Film', section: 'World Cinema', country: 'South Korea', genre: 'Thriller, Drama, Comedy',
  imdbRating: '8.5', imdbUrl: '', isCustom: true,
};
const meta: WatchMeta = { id: '1', status: 'watched', personalRating: 9, watchedOn: '2024-01-02', notes: 'secret note', watchLink: 'https://example.com/private', lists: 'Hidden list' };
const poster = 'https://image.tmdb.org/t/p/w185/abc.jpg';
const all = { rating: true, date: true };

describe('buildPhotocard', () => {
  it('holds the title, the facts, your rating and the date', () => {
    expect(buildPhotocard(entry, meta, poster, all)).toEqual({
      title: 'Parasite', details: '2019 · Film · Thriller, Drama', rating: '9', status: 'Watched', watched: 'Watched Jan 2, 2024',
      poster: 'https://image.tmdb.org/t/p/w780/abc.jpg', filename: 'cinevisto-parasite.png',
    });
  });
  it('never holds notes, links or lists', () => {
    expect(JSON.stringify(buildPhotocard(entry, meta, poster, all))).not.toMatch(/secret|private|Hidden/);
  });
  it('leaves out what was turned off or is not there', () => {
    expect(buildPhotocard(entry, meta, poster, { rating: false, date: false })).toMatchObject({ rating: null, watched: null });
    expect(buildPhotocard({ ...entry, year: '', genre: '' }, { id: '1', status: 'plan', watchedOn: '2024' }, undefined, all))
      .toMatchObject({ details: 'Film', rating: null, watched: null, status: 'On my watchlist', poster: null });
  });
  it('makes a usable file name in any script', () => {
    expect(buildPhotocard({ ...entry, title: 'পথের পাঁচালী / Pather: "Panchali"?' }, meta, poster, all).filename).toBe('cinevisto-পথের-পাঁচালী-pather-panchali.png');
    expect(buildPhotocard({ ...entry, title: '???' }, meta, poster, all).filename).toBe('cinevisto-title.png');
  });
});

it('cardPoster only takes TMDB posters', () => {
  expect(cardPoster('https://example.com/t/p/w185/abc.jpg')).toBeNull();
  expect(cardPoster(undefined)).toBeNull();
});

describe('wrapLines', () => {
  const width = (s: string) => s.length;
  it('breaks between words', () => expect(wrapLines('The Lord of the Rings', width, 12, 2)).toEqual({ lines: ['The Lord of', 'the Rings'], cut: false }));
  it('ends in … when it does not fit', () => expect(wrapLines('one two three four', width, 7, 2)).toEqual({ lines: ['one two', 'three…'], cut: true }));
  it('splits a word longer than a line', () => expect(wrapLines('abcdefghij', width, 4, 3)).toEqual({ lines: ['abcd', 'efgh', 'ij'], cut: false }));
  it('keeps vowel signs with their letter', () => {
    for (const line of wrapLines('পাঁচালীপাঁচালী', width, 5, 9).lines) expect(line).not.toMatch(/^\p{M}/u);
  });
});
