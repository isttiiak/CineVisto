import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { PAGES, SITE_URL, canonicalUrl } from '../src/lib/seo.ts';
import type { AppRoute } from '../src/lib/router.ts';
import { PAGE_FILES, headFor } from './prerender.ts';
import { render } from '../src/prerender.tsx';

const file = (p: string) => readFileSync(path.resolve(import.meta.dirname, '..', p), 'utf8');
const routes = Object.keys(PAGES) as AppRoute[];

describe('page details', () => {
  it('gives every page its own title, description and address, short enough to be shown whole', () => {
    for (const key of ['title', 'description'] as const) expect(new Set(routes.map((r) => PAGES[r][key])).size).toBe(routes.length);
    for (const r of routes) {
      expect(PAGES[r].title.length, r).toBeLessThanOrEqual(65);
      expect(PAGES[r].description.length, r).toBeLessThanOrEqual(160);
      expect(headFor(r)).toContain(`<link rel="canonical" href="${canonicalUrl(r)}" />`);
      expect(headFor(r).match(/rel="canonical"/g)).toHaveLength(1);
    }
  });

  it('keeps unknown addresses out of search results', () => {
    expect(headFor(null)).toContain('noindex');
    expect(headFor(null)).not.toContain('canonical');
  });

  it('points at a preview image that exists and is 1200×630', () => {
    expect(headFor('/')).toContain(`content="${SITE_URL}/og.png"`);
    expect(existsSync(path.resolve(import.meta.dirname, '../public/og.png'))).toBe(true);
    const png = readFileSync(path.resolve(import.meta.dirname, '../public/og.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]);
  });

  it('lists the same addresses in the sitemap', () => {
    const listed = [...file('public/sitemap.xml').matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]).sort();
    expect(listed).toEqual(routes.map(canonicalUrl).sort());
  });

  it('serves each page\'s own file on Vercel', () => {
    const { rewrites } = JSON.parse(file('vercel.json')) as { rewrites: { source: string; destination: string }[] };
    for (const r of routes.filter((x) => x !== '/')) {
      expect(rewrites.find((x) => new RegExp(`^${x.source}$`).test(r))?.destination, r).toBe(`/${PAGE_FILES[r]}`);
    }
  });
});

describe('ready-made HTML', () => {
  const html = render();
  it('holds the text and links of the landing and privacy pages, with nothing left invisible', () => {
    expect(html['/']).toMatch(/<h1[^>]*>Every film you love/);
    expect(html['/privacy']).toContain('Privacy Policy &amp; Terms of Use');
    for (const to of ['/watchlist', '/discover', '/privacy']) expect(html['/']).toContain(`href="${to}"`);
    for (const page of Object.values(html)) expect(page).not.toMatch(/opacity:\s*0[;"]/);
  });
  it('shows what a new visitor sees', () => {
    expect(html['/']).toContain('Start as Guest');
    expect(html['/']).not.toContain('Open Watchlist');
  });
});
