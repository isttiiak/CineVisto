import { expect, test, type Page } from '@playwright/test';
import { deleteTitles, openDevice, row, status } from './app.ts';

// Long lists render only what is near the screen: everything must still be reachable and editable.
const titles = Array.from({ length: 600 }, (_, i) => `Film ${i} end`);     // shown newest first: 599 … 0
const cards = (page: Page) => page.locator('main [role=button]').count();
const toBottom = (page: Page) => page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));

for (const view of ['list', 'grid'] as const) {
  test(`${view}: draws a part of a long list, and all of it can be reached`, async ({ browser }) => {
    const page = await openDevice(browser, { titles });
    if (view === 'grid') await page.getByRole('button', { name: 'Grid view' }).click();
    await expect(row(page, 'Film 599 end')).toBeVisible();
    expect(await cards(page)).toBeLessThan(100);

    // Fast scrolling must never leave the screen empty.
    for (const part of [0.25, 0.8, 0.5]) {
      await page.evaluate((p) => window.scrollTo(0, document.documentElement.scrollHeight * p), part);
      await expect(page.locator('main [role=button]').first()).toBeAttached();
      await expect.poll(() => page.evaluate(() => !!document.elementFromPoint(300, 400)?.closest('[role=button]'))).toBe(true);
    }
    await expect.poll(async () => { await toBottom(page); return row(page, 'Film 0 end').isVisible(); }).toBe(true);
    expect(await cards(page)).toBeLessThan(100);

    // Editing at the bottom keeps your place.
    await status(page, 'Film 0 end').click();
    await expect(status(page, 'Film 0 end')).toHaveText('Watching');
    await expect(row(page, 'Film 0 end')).toBeInViewport();
  });
}

test('searching, selecting and deleting work on titles that were not drawn', async ({ browser }) => {
  const page = await openDevice(browser, { titles });
  await page.getByPlaceholder(/^Search/).fill('"Film 5 end"');
  await expect(row(page, 'Film 5 end')).toBeVisible();
  await deleteTitles(page, ['Film 5 end']);
  await page.getByPlaceholder(/^Search/).fill('');
  await expect(page.locator('header')).toContainText(/599\s*total/);
  await expect(row(page, 'Film 599 end')).toBeVisible();
});

test('the keyboard walks through a long list', async ({ browser }) => {
  const page = await openDevice(browser, { titles });
  await row(page, 'Film 599 end').focus();
  for (let i = 0; i < 80; i++) await page.keyboard.press('Tab');      // two stops per title: the row and its status
  await expect(row(page, 'Film 559 end')).toBeFocused();
  await expect(row(page, 'Film 559 end')).toBeInViewport();
});
