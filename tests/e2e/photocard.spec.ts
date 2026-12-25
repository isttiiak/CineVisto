import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { openDevice, row } from './app.ts';

const picture = (page: Page) => page.getByRole('dialog', { name: 'Photocard' }).getByRole('img', { name: 'Film A' });
async function openCard(page: Page) {
  await row(page, 'Film A').click();
  await page.getByRole('button', { name: 'Photocard' }).click();
  await expect(picture(page)).toBeVisible();
}

test('a photocard shows the poster and rating, and is saved as a picture', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  const icon = readFileSync('public/icon-512.png');
  let asked = 0;
  await page.route('https://image.tmdb.org/t/p/w780/**', (r) => { asked++; return r.fulfill({ body: icon, contentType: 'image/png', headers: { 'access-control-allow-origin': '*' } }); });
  await row(page, 'Film A').click();
  await page.getByRole('button', { name: 'Rate 9 out of 10' }).click();
  await page.getByRole('button', { name: 'Photocard' }).click();
  await expect(picture(page)).toBeVisible();
  expect(asked).toBeGreaterThan(0);
  await expect(page.getByText('poster could not be loaded')).toHaveCount(0);
  expect(await picture(page).evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([1080, 1350]);

  const save = async () => {
    const saving = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Save picture' }).click();
    const file = await saving;
    expect(file.suggestedFilename()).toBe('cinevisto-film-a.png');
    return readFileSync(await file.path());
  };
  const withRating = await save();
  await page.getByLabel('My rating').uncheck();
  await expect(picture(page)).toBeVisible();
  expect((await save()).equals(withRating)).toBe(false);

  await page.keyboard.press('Escape');                      // closes the card, not the details under it
  await expect(page.getByRole('dialog', { name: 'Photocard' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Edit details' })).toBeVisible();
});

test('without a connection to the posters there is still a card, and it says so', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });      // the posters are switched off here
  await openCard(page);
  await expect(page.getByText('The poster could not be loaded')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save picture' })).toBeEnabled();
});

test('the Analytics card opens in the same way', async ({ browser }) => {
  const page = await openDevice(browser, { titles: ['Film A'] });
  await page.locator('header').getByRole('button', { name: 'Analytics' }).click();
  await page.getByRole('button', { name: 'Share card' }).click();
  await expect(page.getByRole('dialog', { name: 'Shareable taste card' }).getByRole('img')).toBeVisible();
  const saving = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save picture' }).click();
  expect((await saving).suggestedFilename()).toBe('cinevisto-taste-card.png');
});
