import { expect, test } from '@playwright/test';
import { newEmail, openDevice, row, signIn, status, synced } from './app.ts';

// Firebase is downloaded after the page is shown. These hold back or break that download.
const AUTH = /\/src\/lib\/firebaseAuth\.ts/;
const DATABASE = /\/src\/lib\/firestoreDb\.ts/;
const later = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('a guest sees the list without waiting for Firebase, and never downloads the database', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  let database = false;
  page.on('request', (r) => { if (DATABASE.test(r.url())) database = true; });
  let release = () => {};
  const held = new Promise<void>((r) => { release = r; });
  await page.route(AUTH, async (r) => { await held; await r.continue(); });
  await page.reload();
  await expect(row(page, 'Film A')).toBeVisible();
  const loaded = page.waitForResponse(AUTH);
  release();
  await loaded;
  await status(page, 'Film A').click();
  await expect(status(page, 'Film A')).toHaveText('Watching');
  expect(database).toBe(false);
});

test('clicking Sign in before Firebase has loaded still works', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  await page.route(AUTH, async (r) => { await later(1500); await r.continue(); });
  await page.reload();
  await signIn(page, newEmail());
  await expect(row(page, 'Film A')).toBeVisible();
});

test('a signed-in user stays signed in after a reload, with no glimpse of the guest page', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  await signIn(page, newEmail());
  await page.route(AUTH, async (r) => { await later(1000); await r.continue(); });
  await page.reload({ waitUntil: 'commit' });
  await expect(page.getByText('Loading CineVisto…')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in' })).toHaveCount(0);
  await synced(page);
  await expect(row(page, 'Film A')).toBeVisible();
});

test('without Firebase the list on this device still works, and its edits sync once it is back', async ({ browser }) => {
  const email = newEmail();
  const page = await openDevice(browser, { titles: ['Film A'] });
  await signIn(page, email);
  await page.route(AUTH, (r) => r.abort());
  await page.reload();
  await status(page, 'Film A').click();
  await expect(status(page, 'Film A')).toHaveText('Watching');

  await page.unroute(AUTH);
  await page.context().setOffline(true);
  await page.context().setOffline(false);          // the connection returns: Firebase is tried again
  await synced(page);
  await expect(status(page, 'Film A')).toHaveText('Watching');

  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(status(phone, 'Film A')).toHaveText('Watching');
});
