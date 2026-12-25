// Draws scripts/og-image.html into public/og.png (1200×630). Needs Google Chrome and a connection (fonts).
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const at = (p) => fileURLToPath(new URL(p, import.meta.url));
const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.goto(pathToFileURL(at('./og-image.html')).href, { waitUntil: 'load', timeout: 20_000 });
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: at('../public/og.png') });
await browser.close();
