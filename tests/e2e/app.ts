import { expect, type Browser, type Page } from '@playwright/test';

/** An address no other test uses, so tests can run side by side. */
export const newEmail = (who = 'user') => `${who}-${crypto.randomUUID().slice(0, 8)}@example.com`;

export interface StoredList { titles: string[] }

/** Opens the app in a fresh browser profile, i.e. another device. `list` starts it with a guest list of these titles. */
export async function openDevice(browser: Browser, list?: StoredList): Promise<Page> {
  const context = await browser.newContext();
  // The movie APIs are not part of these tests: no keys, no quota, same answers every time.
  await context.route(/\/api\/(tmdb|ratings|toplist|ai)(\?|$)/, (r) => r.fulfill({ status: 503, json: { error: 'off in tests' } }));
  await context.route(/\/api\/region$/, (r) => r.fulfill({ json: { country: 'US', consentRequired: false } }));
  // Fonts, posters, and the styling library of the emulator's sign-in pop-up (it works without it, and is ready at once).
  await context.route(/fonts\.(googleapis|gstatic)\.com|unpkg\.com|image\.tmdb\.org/, (r) => r.abort());
  await context.addInitScript((titles) => {
    if (localStorage.getItem('test_ready')) return;      // only on the first visit: reloads keep what the app stored
    localStorage.setItem('test_ready', '1');
    localStorage.setItem('cinevisto_analytics', '"off"');
    localStorage.setItem('cinevisto_view', '"list"');
    localStorage.setItem('cinevisto_banner_dismissed_until', String(Date.now() + 86_400_000));
    if (!titles) return;
    const entries = titles.map((title, i) => ({
      id: `t${i}`, title, section: 'General', type: 'Film', year: '2020', country: '', genre: '', imdbRating: '', imdbUrl: '', isCustom: true,
      posterUrl: 'https://image.tmdb.org/t/p/w185/test.jpg',     // or the app would look one up for every title
    }));
    localStorage.setItem('cinevisto_state_v1', JSON.stringify({ entries, meta: {}, sectionOrder: ['General'], lastModified: new Date().toISOString() }));
  }, list?.titles);
  const page = await context.newPage();
  await page.goto('/watchlist');
  await expect(page.getByRole('button', { name: 'Watchlist', exact: true })).toBeVisible();
  return page;
}

export const row = (page: Page, title: string) => page.locator('main [role=button]').filter({ hasText: title });
export const status = (page: Page, title: string) => row(page, title).getByTitle('Click to change status');
export const signedOut = (page: Page) => expect(page.locator('header').getByRole('button', { name: 'Sign in' })).toBeVisible();
/** Every edit has reached the cloud. */
export const synced = (page: Page) => expect(page.locator('header').getByText(/^Synced/)).toBeVisible({ timeout: 20_000 });

/** Signs in through the auth emulator's stand-in for Google's pop-up; the first time, that creates the account. */
export async function signIn(page: Page, email: string) {
  const opening = page.waitForEvent('popup');
  await page.locator('header').getByRole('button', { name: 'Sign in' }).click();
  const popup = await opening;
  await popup.waitForLoadState('domcontentloaded');
  const known = popup.locator('.js-reuse-account').filter({ hasText: email });
  if (await known.count()) await known.click();
  else {
    await popup.locator('#add-account-button').click();
    await popup.locator('#email-input').fill(email);
    await popup.locator('#display-name-input').fill('Tester');
    await popup.locator('#sign-in').click();
  }
  await expect(page.locator('header').getByRole('button', { name: 'Tester' })).toBeVisible();
  await synced(page);
}

export async function clickSignOut(page: Page) {
  await page.locator('header').getByRole('button', { name: 'Tester' }).click();
  await page.getByRole('menuitem', { name: 'Sign Out' }).click();
}

export async function addTitle(page: Page, title: string) {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.locator('#ct-title').fill(title);
  await page.getByRole('button', { name: /^Add (Entry|Anyway)$/ }).click();
}

export async function deleteTitles(page: Page, titles: string[]) {
  await page.getByRole('button', { name: 'Select entries' }).click();
  for (const title of titles) await row(page, title).click();
  await page.getByRole('button', { name: 'Delete' }).click();
  await page.getByRole('button', { name: 'Delete' }).filter({ visible: true }).last().click();
}
