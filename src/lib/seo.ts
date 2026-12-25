import type { AppRoute } from './router';

/** The one public address of the site: every page names it as canonical, so copies on other domains don't compete in search. */
export const SITE_URL = 'https://cinevisto.vercel.app';
export const SITE_NAME = 'CineVisto';

export interface PageMeta { title: string; description: string }

/** What search engines and shared links show for each public page (written into the HTML at build time, see scripts/prerender.ts). */
export const PAGES: Record<AppRoute, PageMeta> = {
  '/': {
    title: 'CineVisto: free movie & TV watchlist, Top 250 and awards tracker',
    description: 'Track the films and series you watch, follow the IMDb Top 250, Oscars and Cannes winners, and see what is coming soon. Free, private, no account needed.',
  },
  '/discover': {
    title: 'Discover movies & TV: trending, Top 250, awards | CineVisto',
    description: 'Browse trending films and series, the IMDb and Letterboxd Top 250, Oscar, Cannes and BAFTA winners, and upcoming releases, with ratings and where to watch.',
  },
  '/watchlist': {
    title: 'Your movie & TV watchlist | CineVisto',
    description: 'Keep one list of what to watch, what you are watching and what you have seen, with ratings, notes and episode progress. Works at once, without an account.',
  },
  '/privacy': {
    title: 'Privacy policy & terms | CineVisto',
    description: 'What CineVisto stores, where it is kept, which services it talks to, and how to export or delete your data.',
  },
};

export const canonicalUrl = (route: AppRoute): string => `${SITE_URL}${route}`;

/** Keeps the tab title and the page's search details right while moving between pages without a reload. */
export function applyPageMeta(route: AppRoute): void {
  const { title, description } = PAGES[route];
  document.title = title;
  document.querySelector('meta[name="description"]')?.setAttribute('content', description);
  const link = document.querySelector('link[rel="canonical"]') ?? document.head.appendChild(Object.assign(document.createElement('link'), { rel: 'canonical' }));
  link.setAttribute('href', canonicalUrl(route));
}
