import path from 'node:path';
import { runnerImport, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { PAGES, SITE_NAME, canonicalUrl, SITE_URL } from '../src/lib/seo.ts';
import type { AppRoute } from '../src/lib/router.ts';

/** Which file each page is written to. `app.html` is the bare app: offline navigations and unknown addresses. */
export const PAGE_FILES: Record<AppRoute, string> = { '/': 'index.html', '/discover': 'discover.html', '/watchlist': 'watchlist.html', '/privacy': 'privacy.html' };

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function headFor(route: AppRoute | null): string {
  if (route === null) return `<title>${SITE_NAME}</title>\n    <meta name="robots" content="noindex" />\n    <meta name="description" content="" />`;
  const { title, description } = PAGES[route];
  const url = canonicalUrl(route), image = `${SITE_URL}/og.png`;
  const tags = [
    `<title>${esc(title)}</title>`,
    `<meta name="description" content="${esc(description)}" />`,
    '<meta name="robots" content="index, follow, max-image-preview:large" />',
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:site_name" content="${SITE_NAME}" />`,
    '<meta property="og:type" content="website" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:title" content="${esc(title)}" />`,
    `<meta property="og:description" content="${esc(description)}" />`,
    `<meta property="og:image" content="${image}" />`,
    '<meta property="og:image:width" content="1200" />',
    '<meta property="og:image:height" content="630" />',
    '<meta property="og:image:alt" content="CineVisto: movie and TV watchlist" />',
    '<meta name="twitter:card" content="summary_large_image" />',      // title, text and image fall back to og:*
  ];
  if (route === '/') {
    tags.push('<script src="/boot.js"></script>');
    tags.push(`<script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org', '@type': 'WebApplication', name: SITE_NAME, url: `${SITE_URL}/`, image, description,
      applicationCategory: 'EntertainmentApplication', operatingSystem: 'Any', offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    }).replace(/</g, '\\u003c')}</script>`);
  }
  return tags.join('\n    ');
}

const HEAD = '<!--page-head-->', ROOT = '<div id="root"></div>';

/** Writes one HTML file per public page: its own title, description and address, and the landing and privacy pages' content. */
export function prerenderPages(): Plugin {
  const root = path.resolve(import.meta.dirname, '..');
  return {
    name: 'cinevisto-prerender',
    apply: 'build',
    generateBundle: {
      order: 'post',
      async handler(_options, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset') return this.error('index.html is missing from the build');
        const template = String(index.source);
        const css = Object.values(bundle).map((f) => (f.type === 'asset' && f.fileName.endsWith('.css') ? String(f.source) : '')).join('');
        if (!css.includes('.skip-landing')) this.error('the .skip-landing rule (src/index.css, used by public/boot.js) is missing from the built CSS');
        for (const marker of [HEAD, ROOT]) if (template.split(marker).length !== 2) this.error(`index.html must contain ${marker} once`);
        const { module } = await runnerImport<typeof import('../src/prerender.tsx')>(path.join(root, 'src/prerender.tsx'), {
          root, configFile: false, logLevel: 'error', plugins: [react()], resolve: { alias: { '@': path.join(root, 'src') } },
        });
        const content: Partial<Record<AppRoute, string>> = module.render();
        const page = (route: AppRoute | null) => {
          const body = route ? content[route] : undefined;
          return template
            .replace(HEAD, () => headFor(route))
            .replace(ROOT, () => (body ? `<div id="root"><div data-prerendered>${body}</div></div>` : ROOT));
        };
        for (const [route, fileName] of Object.entries(PAGE_FILES) as [AppRoute, string][]) {
          if (fileName === 'index.html') index.source = page(route);
          else this.emitFile({ type: 'asset', fileName, source: page(route) });
        }
        this.emitFile({ type: 'asset', fileName: 'app.html', source: page(null) });
      },
    },
  };
}
