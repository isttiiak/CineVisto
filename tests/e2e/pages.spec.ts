import { expect, test } from '@playwright/test';

test('each page has its own title and address, also when moving without a reload', async ({ page }) => {
  const canonical = page.locator('link[rel="canonical"]');
  await page.goto('/');
  await expect(page).toHaveTitle(/^CineVisto: free movie/);
  await expect(canonical).toHaveAttribute('href', 'https://cinevisto.vercel.app/');

  await page.evaluate(() => { (window as unknown as { kept: boolean }).kept = true; });
  await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL('/privacy');
  await expect(page).toHaveTitle(/^Privacy policy/);
  await expect(canonical).toHaveAttribute('href', 'https://cinevisto.vercel.app/privacy');
  await expect(canonical).toHaveCount(1);
  expect(await page.evaluate(() => (window as unknown as { kept?: boolean }).kept)).toBe(true);     // same page: no reload

  await page.goBack();
  await expect(page).toHaveTitle(/^CineVisto: free movie/);
});

test('the landing page\'s links open in a new tab with Ctrl+click', async ({ page, context }) => {
  await page.goto('/');
  const opened = context.waitForEvent('page');
  await page.getByRole('contentinfo').getByRole('link', { name: 'Discover' }).click({ modifiers: ['ControlOrMeta'] });
  await expect(await opened).toHaveURL('/discover');
  await expect(page).toHaveURL('/');
});
