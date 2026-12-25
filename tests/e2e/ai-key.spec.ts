import { expect, test, type Page } from '@playwright/test';
import { clickSignOut, newEmail, openDevice, signIn, signedOut } from './app.ts';

const KEY = `gsk_${'test'.repeat(13)}`;     // made up; Groq is a stand-in below
const stored = (page: Page) => page.evaluate(() => localStorage.getItem('cinevisto_ai_key'));
const shareSwitch = (page: Page) => page.getByRole('switch', { name: /Use this key on all my devices/ });

async function openAiSettings(page: Page) {
  await page.route('https://api.groq.com/**', (r) => r.fulfill({ json: { data: [{ id: 'openai/gpt-oss-20b', active: true, owned_by: 'OpenAI', context_window: 131072 }] } }));
  await page.locator('header').getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'AI', exact: true }).click();
}
async function addKey(page: Page) {
  await page.getByLabel('Groq API key').fill(KEY);
  await page.getByRole('button', { name: 'Save key' }).click();
  await expect(page.getByRole('button', { name: 'Remove key' })).toBeVisible();
}

test('a Groq key follows the account only when asked, and leaves every device again', async ({ browser }) => {
  const email = newEmail();
  const laptop = await openDevice(browser), phone = await openDevice(browser);
  await signIn(laptop, email);
  await signIn(phone, email);
  await openAiSettings(laptop);
  await openAiSettings(phone);
  await addKey(laptop);
  await expect(shareSwitch(laptop)).not.toBeChecked();
  await phone.waitForTimeout(1000);
  expect(await stored(phone)).toBeNull();

  await shareSwitch(laptop).click();
  await expect(shareSwitch(laptop)).toBeChecked();
  await expect(shareSwitch(phone)).toBeChecked();
  expect(await stored(phone)).toBe(KEY);

  await shareSwitch(laptop).click();                      // off: stays here, leaves the phone
  await expect(phone.getByLabel('Groq API key')).toBeVisible();
  expect(await stored(laptop)).toBe(KEY);

  await shareSwitch(laptop).click();
  await expect(shareSwitch(phone)).toBeChecked();
  await phone.getByRole('button', { name: 'Remove from all devices' }).click();
  await expect(laptop.getByLabel('Groq API key')).toBeVisible();
  expect([await stored(laptop), await stored(phone)]).toEqual([null, null]);
});

test('a key can be copied, and a changed key reaches the other devices', async ({ browser }) => {
  const NEW = `gsk_${'next'.repeat(13)}`;
  const email = newEmail();
  const laptop = await openDevice(browser), phone = await openDevice(browser);
  await laptop.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await signIn(laptop, email);
  await signIn(phone, email);
  await openAiSettings(laptop);
  await addKey(laptop);
  await laptop.getByRole('button', { name: 'Copy key' }).click();
  await expect(laptop.getByRole('button', { name: 'Copied' })).toBeVisible();
  expect(await laptop.evaluate(() => navigator.clipboard.readText())).toBe(KEY);
  await shareSwitch(laptop).click();
  await expect.poll(() => stored(phone)).toBe(KEY);

  await laptop.getByRole('button', { name: 'Change key' }).click();
  await laptop.getByLabel('New Groq API key').fill('not a key');
  await laptop.getByRole('button', { name: 'Save key' }).click();
  await expect(laptop.getByRole('alert').filter({ hasText: 'does not look like a Groq key' })).toBeVisible();
  expect(await stored(laptop)).toBe(KEY);
  await laptop.getByLabel('New Groq API key').fill(NEW);
  await laptop.getByRole('button', { name: 'Save key' }).click();
  await expect(laptop.getByLabel('New Groq API key')).toHaveCount(0);
  await expect(shareSwitch(laptop)).toBeChecked();
  expect(await stored(laptop)).toBe(NEW);
  await expect.poll(() => stored(phone)).toBe(NEW);
});

test('signing out takes the key off the device; offline it stays and can\'t be changed', async ({ browser }) => {
  const email = newEmail();
  const page = await openDevice(browser);
  await signIn(page, email);
  await openAiSettings(page);
  await addKey(page);
  await shareSwitch(page).click();
  await expect(shareSwitch(page)).toBeChecked();

  await page.context().setOffline(true);
  await shareSwitch(page).click();
  await expect(page.getByRole('alert').filter({ hasText: 'needs a connection' })).toBeVisible();
  await expect(shareSwitch(page)).toBeChecked();
  expect(await stored(page)).toBe(KEY);
  await page.context().setOffline(false);

  await page.keyboard.press('Escape');
  await clickSignOut(page);
  await signedOut(page);
  await expect.poll(() => stored(page)).toBeNull();
  await signIn(page, email);
  await expect.poll(() => stored(page)).toBe(KEY);
});
