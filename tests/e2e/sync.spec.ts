import { expect, test } from '@playwright/test';
import { addTitle, clickSignOut, deleteTitles, newEmail, openDevice, row, signedOut, signIn, status, synced } from './app.ts';

const WARNING = 'Sign out and lose unsynced changes?';

test.describe('signing in', () => {
  test('keeps what a guest added and brings it to another device', async ({ browser }) => {
    const email = newEmail();
    const laptop = await openDevice(browser);
    await addTitle(laptop, 'Guest Film');
    await signIn(laptop, email);
    await expect(row(laptop, 'Guest Film')).toBeVisible();

    const phone = await openDevice(browser);
    await signIn(phone, email);
    await expect(row(phone, 'Guest Film')).toBeVisible();
  });

  test('adds a guest list to the one already in the account', async ({ browser }) => {
    const email = newEmail();
    await signIn(await openDevice(browser, { titles: ['Cloud Film'] }), email);

    const phone = await openDevice(browser, { titles: ['Phone Film'] });
    await signIn(phone, email);
    await expect(row(phone, 'Cloud Film')).toBeVisible();
    await expect(row(phone, 'Phone Film')).toBeVisible();
  });

  test('never shows one account the list of another', async ({ browser }) => {
    const page = await openDevice(browser, { titles: ['Private Film'] });
    await signIn(page, newEmail('first'));
    await clickSignOut(page);
    await signedOut(page);
    await expect(row(page, 'Private Film')).toHaveCount(0);

    await signIn(page, newEmail('second'));
    await expect(row(page, 'Private Film')).toHaveCount(0);
  });
});

test.describe('two devices', () => {
  test('keep both edits when one of them was offline', async ({ browser }) => {
    const email = newEmail();
    const laptop = await openDevice(browser, { titles: ['Film A', 'Film B'] });
    await signIn(laptop, email);
    const phone = await openDevice(browser);
    await signIn(phone, email);

    await phone.context().setOffline(true);
    await status(phone, 'Film A').click();
    await expect(status(phone, 'Film A')).toHaveText('Watching');
    await status(laptop, 'Film B').click();
    await addTitle(laptop, 'Film C');
    await synced(laptop);
    await phone.context().setOffline(false);

    for (const page of [laptop, phone]) {
      await expect(status(page, 'Film A')).toHaveText('Watching', { timeout: 25_000 });
      await expect(status(page, 'Film B')).toHaveText('Watching', { timeout: 25_000 });
      await expect(row(page, 'Film C')).toBeVisible();
    }
  });

  test('a deleted title goes away on both and stays away', async ({ browser }) => {
    const email = newEmail();
    const laptop = await openDevice(browser, { titles: ['Keep Me', 'Drop Me'] });
    await signIn(laptop, email);
    const phone = await openDevice(browser);
    await signIn(phone, email);
    await expect(row(phone, 'Drop Me')).toBeVisible();

    await deleteTitles(laptop, ['Drop Me']);

    await expect(row(phone, 'Drop Me')).toHaveCount(0);
    await synced(laptop);
    await phone.reload();
    await expect(row(phone, 'Keep Me')).toBeVisible();
    await expect(row(phone, 'Drop Me')).toHaveCount(0);
  });
});

test('undo brings deleted titles back on every device, with their data', async ({ browser }) => {
  const email = newEmail();
  const laptop = await openDevice(browser, { titles: ['Film A', 'Film B', 'Film C'] });
  await status(laptop, 'Film B').click();
  await signIn(laptop, email);
  const phone = await openDevice(browser);
  await signIn(phone, email);

  await deleteTitles(laptop, ['Film A', 'Film B']);
  await expect(row(phone, 'Film B')).toHaveCount(0);       // the delete has gone through the cloud
  await laptop.getByRole('button', { name: 'Undo' }).click();

  for (const page of [laptop, phone]) {
    await expect(row(page, 'Film A')).toBeVisible();
    await expect(status(page, 'Film B')).toHaveText('Watching');
  }
  await synced(laptop);
  await laptop.reload();
  await synced(laptop);
  await expect(status(laptop, 'Film B')).toHaveText('Watching');
});

test('undo cannot put one account\'s titles in another list', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Private Film', 'Other Film'] });
  await signIn(page, newEmail());
  await deleteTitles(page, ['Private Film']);
  await clickSignOut(page);
  await signedOut(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText('This can no longer be undone')).toBeVisible();
  await expect(row(page, 'Private Film')).toHaveCount(0);
});

test.describe('signing out', () => {
  test('saves a last-second edit first, without asking', async ({ browser }) => {
    const email = newEmail();
    const page = await openDevice(browser, { titles: ['Film A'] });
    await signIn(page, email);
    await status(page, 'Film A').click();
    await clickSignOut(page);          // well within the 1.5 s before edits are normally sent
    await signedOut(page);

    await signIn(page, email);
    await expect(status(page, 'Film A')).toHaveText('Watching');
  });

  test('waits for a save that is already on its way, without asking', async ({ browser }) => {
    const email = newEmail();
    const page = await openDevice(browser, { titles: ['Film A'] });
    await signIn(page, email);
    await page.route(/documents:commit/, async (r) => { await new Promise((done) => { setTimeout(done, 3000); }); await r.continue(); });
    const sending = page.waitForRequest(/documents:commit/);
    await status(page, 'Film A').click();
    await sending;
    await clickSignOut(page);
    await signedOut(page);

    await signIn(page, email);
    await expect(status(page, 'Film A')).toHaveText('Watching');
  });

  test('asks when offline edits would be lost; cancelling keeps them', async ({ browser }) => {
    const email = newEmail();
    const page = await openDevice(browser, { titles: ['Film A'] });
    await signIn(page, email);

    await page.context().setOffline(true);
    await status(page, 'Film A').click();
    await clickSignOut(page);
    await expect(page.getByText(WARNING).filter({ visible: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel' }).filter({ visible: true }).click();
    await expect(status(page, 'Film A')).toHaveText('Watching');

    await page.context().setOffline(false);
    await synced(page);
    await clickSignOut(page);
    await signedOut(page);
    await signIn(page, email);
    await expect(status(page, 'Film A')).toHaveText('Watching');
  });

  test('goes ahead when the user accepts losing them', async ({ browser }) => {
    const email = newEmail();
    const page = await openDevice(browser, { titles: ['Film A'] });
    await signIn(page, email);

    await page.context().setOffline(true);
    await status(page, 'Film A').click();
    await clickSignOut(page);
    await page.getByRole('button', { name: 'Sign out', exact: true }).filter({ visible: true }).click();
    await signedOut(page);
    await expect(row(page, 'Film A')).toHaveCount(0);

    await page.context().setOffline(false);
    await signIn(page, email);
    await expect(status(page, 'Film A')).toHaveText('Plan to Watch');
  });
});

test('a list over the 1200 limit syncs whole, and refuses new titles', async ({ browser }) => {
  test.slow();
  const email = newEmail();
  const titles = Array.from({ length: 1230 }, (_, i) => `Film ${i} end`);
  const laptop = await openDevice(browser, { titles });
  const total = (n: number) => new RegExp(`${n}\\s*total`);
  await signIn(laptop, email);
  await expect(laptop.locator('header')).toContainText(total(1230));

  await addTitle(laptop, 'One Too Many');
  await expect(laptop.getByText(/Your list is full/)).toBeVisible();
  await expect(laptop.locator('#ct-title')).toHaveValue('One Too Many');

  const phone = await openDevice(browser);
  await signIn(phone, email);
  await expect(phone.locator('header')).toContainText(total(1230));
  await expect(row(phone, 'Film 1229 end')).toBeVisible();
});
