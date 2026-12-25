import { expect, test, type Page } from '@playwright/test';
import { newEmail, openDevice, row, signIn, synced } from './app.ts';

// What is left on the server, read straight from the emulators.
const ADMIN = { authorization: 'Bearer owner', 'content-type': 'application/json' };
const DOCS = 'http://127.0.0.1:8181/v1/projects/demo-cinevisto/databases/(default)/documents';
const storedDocs = async (uid: string): Promise<string[]> => {
  const { documents = [] } = await (await fetch(`${DOCS}/users/${uid}/data`, { headers: ADMIN })).json() as { documents?: { name: string }[] };
  return documents.map((d) => d.name.split('/').pop()!).sort();
};
const accountExists = async (uid: string) => {
  const res = await fetch('http://127.0.0.1:9191/identitytoolkit.googleapis.com/v1/projects/demo-cinevisto/accounts:lookup', {
    method: 'POST', headers: ADMIN, body: JSON.stringify({ localId: [uid] }),
  });
  expect(res.ok).toBe(true);
  return ((await res.json() as { users?: unknown[] }).users ?? []).length > 0;
};
const uidOf = (page: Page) => page.evaluate(() => localStorage.getItem('cinevisto_last_uid')!.replace(/"/g, ''));

async function openSettings(page: Page) {
  await page.locator('header').getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('button', { name: 'Delete data' })).toBeVisible();
}

/** With Settings open. */
async function askToDelete(page: Page) {
  await page.getByRole('button', { name: 'Delete data' }).click();
  await page.getByRole('button', { name: 'Delete account…' }).click();
  const confirm = page.getByRole('button', { name: 'Delete my account' });
  await expect(confirm).toBeDisabled();
  await page.getByLabel(/^Type DELETE/).fill('delete');
  await confirm.click();
}

test('deleting the account removes it from the cloud, the sign-in service and this device', async ({ browser }) => {
  const email = newEmail();
  const page = await openDevice(browser, { titles: ['Film A'] });
  await signIn(page, email);
  const uid = await uidOf(page);
  await fetch(`${DOCS}/users/${uid}/data/aiUsage`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields: { count: { integerValue: '1' } } }) });
  await fetch(`${DOCS}/users/${uid}/data/aiKey`, { method: 'PATCH', headers: ADMIN, body: JSON.stringify({ fields: { key: { stringValue: `gsk_${'a'.repeat(52)}` } } }) });
  await expect.poll(() => storedDocs(uid)).toEqual(['aiKey', 'aiUsage', 'profile', 'watchlist']);
  expect(await accountExists(uid)).toBe(true);

  await openSettings(page);
  await askToDelete(page);
  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await accountExists(uid)).toBe(false);
  expect(await page.evaluate(() => [localStorage.getItem('cinevisto_last_uid'), localStorage.getItem('cinevisto_base_v1')])).toEqual([null, null]);
  expect(await page.evaluate(() => localStorage.getItem('cinevisto_state_v1') ?? '')).not.toContain('Film A');
  expect(await page.evaluate(() => localStorage.getItem('cinevisto_analytics'))).toBe('"off"');      // the privacy choice stays
  await page.waitForTimeout(2500);                                                                   // longer than a delayed save
  expect(await storedDocs(uid)).toEqual([]);

  const again = await openDevice(browser, { titles: [] });
  await signIn(again, email);
  await expect(row(again, 'Film A')).toHaveCount(0);
});

test('offline, nothing is deleted', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  await signIn(page, newEmail());
  const uid = await uidOf(page);
  await openSettings(page);      // its code loads while there is a connection
  await page.context().setOffline(true);
  await askToDelete(page);
  await expect(page.getByRole('alert').filter({ hasText: 'You are offline. Nothing was deleted' })).toBeVisible();
  expect(await accountExists(uid)).toBe(true);
  expect(await storedDocs(uid)).toEqual(['profile', 'watchlist']);

  await page.getByRole('button', { name: 'Cancel' }).click();
  await page.keyboard.press('Escape');
  await page.context().setOffline(false);
  await synced(page);
  await expect(row(page, 'Film A')).toBeVisible();
});
