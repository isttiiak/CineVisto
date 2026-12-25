import { expect, test, type Page } from '@playwright/test';
import { openDevice, row } from './app.ts';

// The parts App.tsx puts together, as a guest: each test follows one of them from the first click to the result.
const FILMS = ['Alpha', 'Bravo', 'Charlie'];
const search = (page: Page) => page.getByLabel('Search your watchlist');
const paste = (page: Page, text: string) => page.evaluate((t) => {
  const data = new DataTransfer();
  data.setData('text', t);
  document.body.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}, text);

test('search, "not in your list" and on to Discover', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  await expect(page.locator('main [role=button]')).toHaveText([/Charlie/, /Bravo/, /Alpha/]);      // newest first
  await page.keyboard.press('/');
  await expect(search(page)).toBeFocused();
  await search(page).fill('bravo');
  await expect(row(page, 'Alpha')).toHaveCount(0);
  await expect(row(page, 'Bravo')).toBeVisible();
  await search(page).fill('Zulu');
  await expect(page.getByText('Not in your list')).toBeVisible();
  await page.getByRole('button', { name: 'Find it on Discover' }).click();
  await expect(page).toHaveURL('/discover');
  await expect(page.getByLabel('Search movies and TV shows')).toHaveValue('zulu');
});

test('a personal list: create, fill, rename, delete', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  await page.getByTitle('Create a personal sub-watchlist').click();
  await page.getByLabel('List name').fill('Holiday');
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('Search watchlist')).toBeVisible();                                   // pick titles for it
  await page.getByRole('button', { name: 'Done' }).click();
  await expect(page.getByText('No titles in “Holiday” yet.')).toBeVisible();

  await page.getByRole('button', { name: /^All/ }).first().click();
  await page.getByRole('button', { name: 'Select entries' }).click();
  await row(page, 'Alpha').click();
  await row(page, 'Bravo').click();
  await page.getByTitle('Add selected titles to a personal list').click();
  await page.getByRole('menuitem', { name: 'Holiday' }).click();
  await expect(page.getByText('Added 2 titles to “Holiday”')).toBeVisible();

  await page.getByRole('button', { name: 'Done selecting' }).click();
  await page.getByRole('button', { name: /^Holiday/ }).first().click();
  await expect(row(page, 'Alpha')).toBeVisible();
  await expect(row(page, 'Charlie')).toHaveCount(0);

  await page.getByLabel('Rename Holiday').click();
  await page.getByLabel('List name').fill('Trip');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Charlie')).toHaveCount(0);                                                 // the renamed list stays open
  await page.getByLabel('Delete Trip').click();
  await page.getByRole('button', { name: 'Delete list' }).click();
  await expect(row(page, 'Charlie')).toBeVisible();
  await expect(row(page, 'Alpha')).toBeVisible();                                                    // titles are kept
});

test('selected titles change status together', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  await page.getByRole('button', { name: 'Select entries' }).click();
  await row(page, 'Alpha').click();
  await row(page, 'Charlie').click();
  await page.getByTitle('Mark as Watched').click();
  await expect(page.getByText('2 entries → watched')).toBeVisible();
  await page.getByRole('button', { name: 'Done selecting' }).click();
  await search(page).fill('is:watched');
  await expect(page.locator('main [role=button]')).toHaveText([/Charlie/, /Alpha/]);
});

test('a backup can be imported by merging', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  const entry = (id: string, title: string) => ({ id, title, section: 'General', type: 'Film', year: '2020', country: '', genre: '', imdbRating: '', imdbUrl: '', isCustom: true });
  const data = { entries: [entry('x1', 'Alpha'), entry('x2', 'Delta')], meta: {}, sectionOrder: ['General'], lastModified: new Date().toISOString() };
  const file = (name: string, text: string) => page.locator('input[type=file]').setInputFiles({ name, mimeType: 'application/json', buffer: Buffer.from(text) });
  await file('broken.json', 'not json');
  await expect(page.getByText('Not a valid CineVisto export')).toBeVisible();
  await file('backup.json', JSON.stringify({ app: 'cinevisto', version: 2, data }));
  await page.getByRole('button', { name: /^Merge/ }).click();
  await expect(page.getByText('Imported 1 new, skipped 1 duplicates')).toBeVisible();
  await expect(row(page, 'Delta')).toBeVisible();
  await expect(row(page, 'Alpha')).toHaveCount(1);
});

test('pasting anywhere: several lines open the import, a link opens Discover', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  await paste(page, 'Inception (2010)\nHeat (1995)');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('dialog').getByRole('textbox')).toHaveValue(/Inception \(2010\)\nHeat/);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await paste(page, 'https://www.imdb.com/title/tt1375666/');
  await expect(page).toHaveURL('/discover');
  await expect(page.getByLabel('Search movies and TV shows')).toHaveValue(/tt1375666/);
});

test('the command palette runs commands and opens titles; share links lead to Discover', async ({ browser }) => {
  const page = await openDevice(browser, { titles: FILMS });
  const run = async (text: string) => {
    await page.keyboard.press('ControlOrMeta+k');
    await page.getByLabel('Command palette search').fill(text);
    await page.keyboard.press('Enter');
    await expect(page.getByLabel('Command palette search')).toHaveCount(0);
  };
  await run('Switch to Grid');
  await expect(page.getByRole('button', { name: 'Grid view' })).toHaveAttribute('aria-pressed', 'true');
  await run('Go to Discover');
  await expect(page).toHaveURL('/discover');
  await run('Bravo');
  await expect(page).toHaveURL('/watchlist');
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Bravo' })).toBeVisible();
  await page.goto('/?url=https%3A%2F%2Fwww.imdb.com%2Ftitle%2Ftt1375666%2F');
  await expect(page).toHaveURL('/discover');
});

test('Settings closes completely from every tab', async ({ browser }) => {
  const page = await openDevice(browser);         // several sections, so Display has its draggable list
  const settings = page.getByRole('region', { name: 'Settings' });
  for (const tab of ['Display', 'AI', 'About']) {
    await page.locator('header').getByRole('button', { name: 'Settings' }).click();
    if (tab === 'Display') await expect(settings.getByText('Drag to reorder')).toBeVisible();
    await settings.getByRole('button', { name: tab, exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(settings).toHaveCount(0);        // it used to stay, invisible, and swallow every click
  }
  await page.getByRole('button', { name: 'Discover', exact: true }).click();
  await expect(page).toHaveURL('/discover');
});
