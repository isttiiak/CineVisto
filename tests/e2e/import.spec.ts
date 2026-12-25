import { expect, test, type Page } from '@playwright/test';
import { strToU8, zipSync } from 'fflate';
import { openDevice, row, status } from './app.ts';

// Files laid out like the real exports; TMDB is a stand-in that knows these titles.
const TITLES = [
  { id: 1, kind: 'movie', title: 'Heat', date: '1995-12-15', imdb: 'tt0113277' },
  { id: 2, kind: 'movie', title: 'Parasite', date: '2019-05-30', imdb: 'tt6751668' },
  { id: 3, kind: 'movie', title: 'Past Lives', date: '2023-06-02', imdb: 'tt13238346' },
  { id: 4, kind: 'tv', title: 'Dark', date: '2017-12-01', imdb: 'tt5753856' },
] as const;

async function withTmdb(page: Page) {
  await page.route(/\/api\/tmdb\?/, (r) => {
    const q = new URL(r.request().url()).searchParams;
    const path = q.get('path') ?? '';
    const hit = (t: typeof TITLES[number]) => (t.kind === 'tv'
      ? { id: t.id, name: t.title, first_air_date: t.date, media_type: 'tv', vote_average: 8 }
      : { id: t.id, title: t.title, release_date: t.date, media_type: 'movie', vote_average: 8 });
    if (path.startsWith('find/')) {
      const found = TITLES.filter((t) => path === `find/${t.imdb}`);
      return r.fulfill({ json: { movie_results: found.filter((t) => t.kind === 'movie').map(hit), tv_results: found.filter((t) => t.kind === 'tv').map(hit) } });
    }
    const search = path.match(/^search\/(movie|tv)$/);
    if (search) return r.fulfill({ json: { results: TITLES.filter((t) => t.kind === search[1] && t.title === q.get('query')).map(hit) } });
    return r.fulfill({ status: 503, json: {} });
  });
}
const upload = (page: Page, name: string, buffer: Buffer) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/octet-stream', buffer });
const review = (page: Page, title: string) => page.getByRole('dialog').getByRole('checkbox', { name: title });
const saved = (page: Page) => page.evaluate(() => {
  const { entries, meta } = JSON.parse(localStorage.getItem('cinevisto_state_v1')!);
  return Object.fromEntries(entries.map((e: { id: string; title: string; type: string }) => [e.title, { type: e.type, status: meta[e.id]?.status, rating: meta[e.id]?.personalRating, on: meta[e.id]?.watchedOn }]));
});

test('a Letterboxd export (.zip) brings status, rating and watch date', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Heat'] });         // already listed (2020): another year, so not the same film
  await withTmdb(page);
  // Films have one link in watched / ratings / watchlist; each diary entry has a link of its own.
  const zip = zipSync({
    'watched.csv': strToU8('Date,Name,Year,Letterboxd URI\n2024-01-02,Heat,1995,https://boxd.it/heat\n2024-01-03,Parasite,2019,https://boxd.it/para\n'),
    'ratings.csv': strToU8('Date,Name,Year,Letterboxd URI,Rating\n2024-01-03,Parasite,2019,https://boxd.it/para,4.5\n'),
    'diary.csv': strToU8('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n'
      + '2023-05-02,Parasite,2019,https://boxd.it/entry1,4,,,2023-05-01\n2024-01-03,Parasite,2019,https://boxd.it/entry2,3,Yes,"home, again",2024-01-02\n'),
    'watchlist.csv': strToU8('Date,Name,Year,Letterboxd URI\n2024-02-01,Past Lives,2023,https://boxd.it/past\n2024-02-01,No Such Film,2001,https://boxd.it/none\n'),
    'deleted/diary.csv': strToU8('Date,Name,Year,Letterboxd URI,Rating,Rewatch,Tags,Watched Date\n2020-01-01,Dark,2017,https://boxd.it/gone,1,,,2020-01-01\n'),
  });
  await upload(page, 'letterboxd-export.zip', Buffer.from(zip));
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Import from Letterboxd' })).toBeVisible();
  await expect(dialog.getByText('Found 4 titles: 3 matched, 1 not found')).toBeVisible();
  await expect(dialog.getByText('No Such Film')).toBeVisible();
  await dialog.getByRole('button', { name: 'Import 3 titles' }).click();
  await expect(page.getByText('Imported 3 titles')).toBeVisible();
  await expect(status(page, 'Past Lives')).toHaveText('Plan to Watch');
  await expect.poll(() => saved(page)).toMatchObject({
    Parasite: { type: 'Film', status: 'watched', rating: 9, on: '2024-01-02' },        // the current rating, the latest viewing
    'Past Lives': { status: 'plan' },
  });
  await expect(row(page, 'Heat')).toHaveCount(2);
});

test('an IMDb ratings file is matched by IMDb id, and importing it again adds nothing', async ({ browser }) => {
  const page = await openDevice(browser);
  await withTmdb(page);
  const csv = Buffer.from('Const,Your Rating,Date Rated,Title,Original Title,URL,Title Type,IMDb Rating,Runtime (mins),Year,Genres,Num Votes,Release Date,Directors\n'
    + 'tt0113277,8,2024-03-05,Heat,Heat,https://www.imdb.com/title/tt0113277/,Movie,8.3,170,1995,"Action, Crime",700000,1995-12-15,Michael Mann\n'
    + 'tt5753856,10,2024-04-06,Dark,Dark,https://www.imdb.com/title/tt5753856/,TV Series,8.7,60,2017,"Crime, Drama",400000,2017-12-01,\n');
  await upload(page, 'ratings.csv', csv);
  await expect(page.getByRole('heading', { name: 'Import from IMDb' })).toBeVisible();
  await page.getByRole('button', { name: 'Import 2 titles' }).click();
  await expect(page.getByText('Imported 2 titles')).toBeVisible();
  await expect.poll(() => saved(page)).toMatchObject({
    Heat: { type: 'Film', status: 'watched', rating: 8, on: '2024-03-05' },
    Dark: { type: 'Series', status: 'watched', rating: 10, on: '2024-04-06' },
  });

  await upload(page, 'ratings.csv', csv);
  await expect(review(page, 'Heat')).not.toBeChecked();
  await expect(page.getByText('Already in your list ·')).toHaveCount(2);
  await expect(page.getByRole('button', { name: /^Import\s+0?\s*titles$/ })).toBeDisabled();
});

test('a file without titles says so', async ({ browser }) => {
  const page = await openDevice(browser);
  await upload(page, 'notes.csv', Buffer.from('a,b\n1,2\n'));
  await expect(page.getByText('No titles found.')).toBeVisible();
});
