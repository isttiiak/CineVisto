/**
 * Ratings from every major site for one title, normalised to a single shape.
 * GET /api/ratings?tmdb=<id>&type=movie|tv   (or ?imdb=tt…)
 *
 * Sources, in order of preference (both optional, both free with ~1 000 requests/day):
 *  - MDBList (MDBLIST_API_KEY): IMDb, Rotten Tomatoes (critics + audience), Metacritic,
 *    Letterboxd, TMDB, Trakt — looked up directly by TMDB id.
 *  - OMDb (OMDB_API_KEY): IMDb, Rotten Tomatoes, Metacritic — needs the IMDb id, which is
 *    fetched from TMDB first.
 * Responses are CDN-cached for a day, so popular titles cost one upstream call per day in total.
 * The batch endpoint (POST) can't be, so ratings are also remembered in memory. What still has to be
 * looked up counts towards a limit per visitor: everyone shares the same daily quota.
 */

import { RateLimiter, clientIp, fromOtherSite, giveUpAfter } from './_guard.js';

export interface Ratings {
  imdbId?: string;
  imdb?: number;          // 0–10
  imdbVotes?: number;
  rt?: number;            // Rotten Tomatoes critics, 0–100 %
  rtAudience?: number;    // Rotten Tomatoes audience ("Popcornmeter"), 0–100 %
  metacritic?: number;    // 0–100
  letterboxd?: number;    // 0–5
  tmdb?: number;          // 0–10
  trakt?: number;         // 0–100 %
  provider: 'mdblist' | 'omdb';
}

export interface RatingsKeys { mdblist?: string; omdb?: string; tmdb?: string }

const num = (v: unknown): number | undefined => {
  const n = typeof v === 'string' ? parseFloat(v.replace(/,/g, '')) : typeof v === 'number' ? v : NaN;
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Maps an MDBList `ratings` array ({ source, value, score, votes }) to our shape. */
export function fromMdblist(data: { imdb_id?: unknown; ratings?: unknown }): Ratings {
  const out: Ratings = { provider: 'mdblist' };
  if (typeof data.imdb_id === 'string' && /^tt\d+$/.test(data.imdb_id)) out.imdbId = data.imdb_id;
  for (const r of Array.isArray(data.ratings) ? data.ratings : []) {
    if (!r || typeof r !== 'object') continue;
    const { source, value, score, votes } = r as Record<string, unknown>;
    switch (source) {
      case 'imdb': out.imdb = num(value); out.imdbVotes = num(votes); break;
      case 'tomatoes': out.rt = num(value) ?? num(score); break;
      case 'popcorn': out.rtAudience = num(value) ?? num(score); break;
      case 'metacritic': out.metacritic = num(value) ?? num(score); break;
      case 'letterboxd': { const v = num(value); out.letterboxd = v !== undefined && v > 5 ? Math.round((v / 2) * 10) / 10 : v; break; }
      case 'tmdb': { const v = num(value) ?? num(score); out.tmdb = v !== undefined && v > 10 ? v / 10 : v; break; }
      case 'trakt': out.trakt = num(value) ?? num(score); break;
    }
  }
  return out;
}

/** Maps an OMDb response to our shape. */
export function fromOmdb(data: Record<string, unknown>): Ratings {
  const out: Ratings = { provider: 'omdb' };
  if (typeof data.imdbID === 'string') out.imdbId = data.imdbID;
  out.imdb = num(data.imdbRating);
  out.imdbVotes = num(data.imdbVotes);
  out.metacritic = num(data.Metascore);
  for (const r of Array.isArray(data.Ratings) ? data.Ratings : []) {
    const { Source, Value } = (r ?? {}) as { Source?: string; Value?: string };
    if (Source === 'Rotten Tomatoes') out.rt = num(Value?.replace('%', ''));
    if (Source === 'Metacritic' && out.metacritic === undefined) out.metacritic = num(Value?.split('/')[0]);
  }
  return out;
}

const json = (status: number, body: unknown, cache = 'no-store') =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': cache } });

const CACHE_OK = 'public, s-maxage=86400, stale-while-revalidate=604800';

const TIMEOUT_MS = 5000;

/** Lookups per visitor. Generous: a university or a mobile network can share one address. */
const limiter = new RateLimiter([{ max: 60, perMs: 60_000 }, { max: 400, perMs: 86_400_000 }]);
const overLimit = (request: Request): boolean => {
  const ip = clientIp(request);
  return ip !== null && !limiter.allow(ip);
};
const tooMany = () => json(429, { error: 'Too many ratings requests, try again later' });

const MEMORY_MS = 6 * 3600_000;
const MEMORY_MAX = 3000;
/** "movie/27205" → its ratings; null = the provider doesn't know the title. */
const memory = new Map<string, { at: number; ratings: Ratings | null }>();
function recall(key: string): Ratings | null | undefined {
  const hit = memory.get(key);
  return hit && Date.now() - hit.at < MEMORY_MS ? hit.ratings : undefined;
}
function remember(key: string, ratings: Ratings | null) {
  memory.delete(key);
  memory.set(key, { at: Date.now(), ratings });
  if (memory.size > MEMORY_MAX) memory.delete(memory.keys().next().value!);
}

/** Test hook. */
export function clearRatingsMemory() { memory.clear(); limiter.clear(); }

async function imdbIdFromTmdb(tmdbId: string, type: 'movie' | 'tv', tmdbKey: string): Promise<string | undefined> {
  const url = new URL(`https://api.themoviedb.org/3/${type}/${tmdbId}/external_ids`);
  const headers: Record<string, string> = { accept: 'application/json' };
  if (tmdbKey.length > 64) headers.authorization = `Bearer ${tmdbKey}`; else url.searchParams.set('api_key', tmdbKey);
  const res = await fetch(url, { headers, ...giveUpAfter(TIMEOUT_MS) });
  if (!res.ok) return undefined;
  const id = (await res.json() as { imdb_id?: string }).imdb_id;
  return id && /^tt\d+$/.test(id) ? id : undefined;
}

const MAX_BATCH_IDS = 50;
const MAX_BATCH_BODY = 4000;

/**
 * POST /api/ratings { type: 'movie' | 'tv', ids: number[] }
 * Uses MDBList's batch endpoint so scrolling Discover cards costs a single MDBList request
 * instead of one per card.
 */
async function handleBatchRatings(request: Request, keys: RatingsKeys): Promise<Response> {
  if (!keys.mdblist) return json(503, { error: 'Batch ratings require MDBLIST_API_KEY' });
  let body: unknown;
  try {
    const text = await request.text();
    if (text.length > MAX_BATCH_BODY) return json(400, { error: 'Request too large' });
    body = JSON.parse(text);
  } catch { return json(400, { error: 'Invalid JSON body' }); }
  const { type, ids } = (body && typeof body === 'object' ? body : {}) as { type?: unknown; ids?: unknown };
  if (type !== 'movie' && type !== 'tv') return json(400, { error: 'Bad type' });
  if (!Array.isArray(ids) || ids.length === 0) return json(400, { error: 'Pass non-empty ids array' });
  const cleanIds = [...new Set(
    ids.map((x) => (typeof x === 'number' ? x : typeof x === 'string' && /^\d{1,10}$/.test(x) ? Number(x) : NaN))
      .filter((n) => Number.isInteger(n) && n > 0),
  )].slice(0, MAX_BATCH_IDS);
  if (cleanIds.length === 0) return json(400, { error: 'No valid TMDB ids' });

  const items: Record<string, Ratings> = {};
  const missing: number[] = [];
  for (const id of cleanIds) {
    const known = recall(`${type}/${id}`);
    if (known) items[String(id)] = known;
    else if (known === undefined) missing.push(id);
  }
  if (missing.length === 0) return json(200, { items });
  if (overLimit(request)) return tooMany();

  try {
    const url = new URL(`https://api.mdblist.com/tmdb/${type === 'tv' ? 'show' : 'movie'}`);
    url.searchParams.set('apikey', keys.mdblist);
    const res = await fetch(url, {
      method: 'POST',
      headers: { accept: 'application/json', 'content-type': 'application/json' },
      body: JSON.stringify({ ids: missing.map(String) }),
      ...giveUpAfter(TIMEOUT_MS),
    });
    if (!res.ok) return json(res.status === 429 ? 429 : 502, { error: 'Ratings unavailable' });
    const raw = await res.json();
    const list = Array.isArray(raw) ? raw : [];
    for (const row of list) {
      if (!row || typeof row !== 'object') continue;
      const r = row as { id?: unknown; ids?: { tmdb?: unknown }; imdb_id?: unknown; ratings?: unknown };
      const tmdbId = typeof r.ids?.tmdb === 'number' ? r.ids.tmdb : typeof r.id === 'number' ? r.id : NaN;
      if (Number.isInteger(tmdbId) && tmdbId > 0) items[String(tmdbId)] = fromMdblist(r);
    }
    // An empty answer is more likely a hiccup than 40 unknown titles: don't remember it.
    if (list.length > 0) for (const id of missing) remember(`${type}/${id}`, items[String(id)] ?? null);
    return json(200, { items });
  } catch {
    return json(502, { error: 'Ratings provider unreachable' });
  }
}

export async function handleRatingsRequest(request: Request, keys: RatingsKeys): Promise<Response> {
  if (fromOtherSite(request)) return json(403, { error: 'Not available to other sites' });
  if (request.method === 'POST') return handleBatchRatings(request, keys);
  if (request.method !== 'GET') return json(405, { error: 'Method not allowed' });
  if (!keys.mdblist && !keys.omdb) return json(503, { error: 'No ratings provider configured (set MDBLIST_API_KEY or OMDB_API_KEY)' });

  const params = new URL(request.url).searchParams;
  const tmdbId = params.get('tmdb');
  const type = params.get('type') as 'movie' | 'tv' | null;
  let imdbId = params.get('imdb') ?? undefined;
  if (tmdbId !== null && !/^\d{1,10}$/.test(tmdbId)) return json(400, { error: 'Bad tmdb id' });
  if (type !== null && type !== 'movie' && type !== 'tv') return json(400, { error: 'Bad type' });
  if (imdbId !== undefined && !/^tt\d{5,10}$/.test(imdbId)) return json(400, { error: 'Bad imdb id' });
  if (!(tmdbId && type) && !imdbId) return json(400, { error: 'Pass tmdb + type, or imdb' });

  const key = tmdbId && type ? `${type}/${Number(tmdbId)}` : `imdb/${imdbId}`;
  const known = recall(key);
  if (known) return json(200, known, CACHE_OK);
  if (overLimit(request)) return tooMany();
  const answer = (ratings: Ratings) => { remember(key, ratings); return json(200, ratings, CACHE_OK); };

  try {
    if (keys.mdblist) {
      const url = tmdbId && type
        ? new URL(`https://api.mdblist.com/tmdb/${type === 'tv' ? 'show' : 'movie'}/${tmdbId}`)
        : new URL(`https://api.mdblist.com/imdb/any/${imdbId}`);
      url.searchParams.set('apikey', keys.mdblist);
      try {
        const res = await fetch(url, { headers: { accept: 'application/json' }, ...giveUpAfter(TIMEOUT_MS) });
        if (res.ok) return answer(fromMdblist(await res.json()));
        if (!keys.omdb) return json(res.status === 404 ? 404 : 502, { error: 'Ratings unavailable' });
      } catch (err) {
        if (!keys.omdb) throw err;                  // no answer in time: OMDb may still have one
      }
    }
    // OMDb fallback (or the only provider).
    if (!imdbId && tmdbId && type && keys.tmdb) imdbId = await imdbIdFromTmdb(tmdbId, type, keys.tmdb);
    if (!imdbId) return json(404, { error: 'No IMDb id for this title' });
    const url = new URL('https://www.omdbapi.com/');
    url.searchParams.set('i', imdbId);
    url.searchParams.set('apikey', keys.omdb!);
    const res = await fetch(url, { headers: { accept: 'application/json' }, ...giveUpAfter(TIMEOUT_MS) });
    const data = await res.json() as Record<string, unknown>;
    if (!res.ok || data.Response === 'False') return json(404, { error: 'Ratings unavailable' });
    return answer(fromOmdb(data));
  } catch {
    return json(502, { error: 'Ratings provider unreachable' });
  }
}
