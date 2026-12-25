/** Shared protection for the /api functions: other sites, slow providers and quota-hungry clients. */

/**
 * True when the browser says another website is making this request. Our keys are for our own pages.
 * Scripts can leave the header out, so this only stops sites that embed the API; opening an /api URL
 * by hand ("none") still works.
 */
export const fromOtherSite = (request: Request): boolean => request.headers.get('sec-fetch-site') === 'cross-site';

/** The visitor's address as reported by Vercel, which overwrites whatever the client sent. Missing in development. */
export const clientIp = (request: Request): string | null =>
  request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? null;

/** Gives up on a provider that doesn't answer in time, instead of leaving the visitor waiting. */
export const giveUpAfter = (ms: number): { signal: AbortSignal } => ({ signal: AbortSignal.timeout(ms) });

export interface Limit { max: number; perMs: number }

/**
 * Counts requests per visitor in this server instance's memory. Vercel may run several instances, each
 * with its own count, so this slows abuse down rather than ruling it out. Nothing is stored or logged.
 */
export class RateLimiter {
  private hits = new Map<string, { start: number; count: number }[]>();
  private limits: Limit[];
  private maxVisitors: number;
  constructor(limits: Limit[], maxVisitors = 5000) { this.limits = limits; this.maxVisitors = maxVisitors; }

  /** Counts one request; false when the visitor is over a limit (refused requests are not counted). */
  allow(visitor: string, now = Date.now()): boolean {
    const windows = (this.hits.get(visitor) ?? this.limits.map(() => ({ start: now, count: 0 })))
      .map((w, i) => (now - w.start >= this.limits[i].perMs ? { start: now, count: 0 } : w));
    const ok = windows.every((w, i) => w.count < this.limits[i].max);
    if (ok) windows.forEach((w) => { w.count++; });
    this.hits.delete(visitor);                       // re-insert: the map stays ordered by last use
    this.hits.set(visitor, windows);
    if (this.hits.size > this.maxVisitors) this.hits.delete(this.hits.keys().next().value!);
    return ok;
  }

  clear() { this.hits.clear(); }
}
