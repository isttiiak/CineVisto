import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { clearRatingsMemory, fromMdblist, fromOmdb, handleRatingsRequest } from './_ratings';

const req = (qs: string) => new Request(`http://localhost/api/ratings?${qs}`);

describe('normalising providers', () => {
  it('maps MDBList ratings', () => {
    const r = fromMdblist({
      imdb_id: 'tt1375666',
      ratings: [
        { source: 'imdb', value: 8.8, score: 88, votes: 2600000 },
        { source: 'tomatoes', value: 87, score: 87 },
        { source: 'popcorn', value: 91, score: 91 },
        { source: 'metacritic', value: 74, score: 74 },
        { source: 'letterboxd', value: 4.2, score: 84 },
        { source: 'tmdb', value: 84, score: 84 },
        { source: 'trakt', value: null, score: null },
      ],
    });
    expect(r).toMatchObject({ provider: 'mdblist', imdbId: 'tt1375666', imdb: 8.8, imdbVotes: 2600000, rt: 87, rtAudience: 91, metacritic: 74, letterboxd: 4.2, tmdb: 8.4 });
    expect(r.trakt).toBeUndefined();
  });

  it('maps OMDb ratings', () => {
    const r = fromOmdb({
      imdbID: 'tt1375666', imdbRating: '8.8', imdbVotes: '2,600,000', Metascore: '74',
      Ratings: [{ Source: 'Internet Movie Database', Value: '8.8/10' }, { Source: 'Rotten Tomatoes', Value: '87%' }, { Source: 'Metacritic', Value: '74/100' }],
    });
    expect(r).toMatchObject({ provider: 'omdb', imdb: 8.8, imdbVotes: 2600000, rt: 87, metacritic: 74 });
  });

  it('ignores N/A values', () => {
    expect(fromOmdb({ imdbRating: 'N/A', Metascore: 'N/A' })).toEqual({ provider: 'omdb', imdb: undefined, imdbVotes: undefined, metacritic: undefined });
  });
});

describe('handleRatingsRequest', () => {
  beforeEach(clearRatingsMemory);
  afterEach(() => vi.unstubAllGlobals());

  it('validates input and needs a provider key', async () => {
    expect((await handleRatingsRequest(req('tmdb=1&type=movie'), {})).status).toBe(503);
    expect((await handleRatingsRequest(req('tmdb=abc&type=movie'), { mdblist: 'k' })).status).toBe(400);
    expect((await handleRatingsRequest(req('tmdb=1&type=person'), { mdblist: 'k' })).status).toBe(400);
    expect((await handleRatingsRequest(req('imdb=../x'), { mdblist: 'k' })).status).toBe(400);
  });

  it('queries MDBList by TMDB id with the key server-side, and caches', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ imdb_id: 'tt1', ratings: [{ source: 'imdb', value: 7.1 }] })));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleRatingsRequest(req('tmdb=1399&type=tv'), { mdblist: 'secret' });
    const [url] = fetchMock.mock.calls[0] as unknown as [URL];
    expect(String(url)).toBe('https://api.mdblist.com/tmdb/show/1399?apikey=secret');
    expect(res.headers.get('cache-control')).toContain('s-maxage=86400');
    const body = await res.text();
    expect(body).not.toContain('secret');
    expect(JSON.parse(body).imdb).toBe(7.1);
  });

  it('falls back to OMDb via the IMDb id from TMDB', async () => {
    const fetchMock = vi.fn(async (u: URL) => String(u).includes('themoviedb')
      ? new Response(JSON.stringify({ imdb_id: 'tt1375666' }))
      : new Response(JSON.stringify({ imdbID: 'tt1375666', imdbRating: '8.8', Response: 'True' })));
    vi.stubGlobal('fetch', fetchMock);
    const res = await handleRatingsRequest(req('tmdb=27205&type=movie'), { omdb: 'o', tmdb: 't' });
    expect(res.status).toBe(200);
    expect(String((fetchMock.mock.calls[1] as unknown as [URL])[0])).toContain('omdbapi.com/?i=tt1375666');
  });

  it('batches MDBList lookups on POST /api/ratings', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify([
      { id: 278, imdb_id: 'tt0111161', ratings: [{ source: 'imdb', value: 9.3 }] },
      { ids: { tmdb: 238 }, imdb_id: 'tt0068646', ratings: [{ source: 'imdb', value: 9.2 }] },
    ])));
    vi.stubGlobal('fetch', fetchMock);
    const postReq = new Request('http://localhost/api/ratings', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'movie', ids: [278, 238, 278] }),
    });
    const res = await handleRatingsRequest(postReq, { mdblist: 'secret' });
    expect(res.status).toBe(200);
    const body = await res.json() as { items: Record<string, { imdb?: number }> };
    expect(body.items['278']?.imdb).toBe(9.3);
    expect(body.items['238']?.imdb).toBe(9.2);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [URL, RequestInit];
    expect(String(url)).toBe('https://api.mdblist.com/tmdb/movie?apikey=secret');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({ ids: ['278', '238'] });
  });

  const post = (ids: unknown, headers: Record<string, string> = {}) => new Request('http://localhost/api/ratings', {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify({ type: 'movie', ids }),
  });
  /** MDBList knowing every title except 404. */
  const mdblist = () => {
    const mock = vi.fn(async (_url: URL, init?: RequestInit) => {
      const ids = init?.body ? (JSON.parse(String(init.body)) as { ids: string[] }).ids : [];
      return new Response(JSON.stringify(init?.body
        ? ids.filter((id) => id !== '404').map((id) => ({ id: Number(id), ratings: [{ source: 'imdb', value: 7 }] }))
        : { ratings: [{ source: 'imdb', value: 7 }] }));
    });
    vi.stubGlobal('fetch', mock);
    return mock;
  };

  it('asks MDBList only for titles it has not looked up yet', async () => {
    const mock = mdblist();
    await handleRatingsRequest(post([1, 2, 404]), { mdblist: 'k' });
    const res = await handleRatingsRequest(post([1, 2, 3, 404]), { mdblist: 'k' });
    expect(Object.keys((await res.json() as { items: object }).items)).toEqual(['1', '2', '3']);
    expect(JSON.parse(String(mock.mock.calls[1][1]!.body))).toEqual({ ids: ['3'] });
    await handleRatingsRequest(req('tmdb=1&type=movie'), { mdblist: 'k' });
    await handleRatingsRequest(post([1, 404]), { mdblist: 'k' });
    expect(mock).toHaveBeenCalledTimes(2);
  });

  it('limits lookups per visitor; known titles stay free', async () => {
    const mock = mdblist();
    const from = (ip: string) => ({ 'x-real-ip': ip });
    for (let i = 1; i <= 60; i++) expect((await handleRatingsRequest(post([i], from('1.1.1.1')), { mdblist: 'k' })).status).toBe(200);
    const refused = await handleRatingsRequest(post([999], from('1.1.1.1')), { mdblist: 'k' });
    expect(refused.status).toBe(429);
    expect(refused.headers.get('cache-control')).toBe('no-store');
    expect((await handleRatingsRequest(post([1], from('1.1.1.1')), { mdblist: 'k' })).status).toBe(200);
    expect((await handleRatingsRequest(post([999], from('2.2.2.2')), { mdblist: 'k' })).status).toBe(200);
    expect(mock).toHaveBeenCalledTimes(61);
  });

  it('refuses other sites and oversized requests', async () => {
    const mock = mdblist();
    expect((await handleRatingsRequest(post([1], { 'sec-fetch-site': 'cross-site' }), { mdblist: 'k' })).status).toBe(403);
    expect((await handleRatingsRequest(post(Array(3000).fill(1)), { mdblist: 'k' })).status).toBe(400);
    expect(mock).not.toHaveBeenCalled();
  });

  it('tries OMDb when MDBList does not answer in time', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: URL) => {
      if (String(u).includes('mdblist')) throw new DOMException('timed out', 'TimeoutError');
      return new Response(JSON.stringify({ imdbID: 'tt1375666', imdbRating: '8.8', Response: 'True' }));
    }));
    const res = await handleRatingsRequest(req('imdb=tt1375666'), { mdblist: 'k', omdb: 'o' });
    expect((await res.json() as { imdb: number }).imdb).toBe(8.8);
    expect((await handleRatingsRequest(req('imdb=tt0000001'), { mdblist: 'k' })).status).toBe(502);
  });

  it('normalizes 0-10 Letterboxd values from MDBList to 0-5 scale', () => {
    expect(fromMdblist({ ratings: [{ source: 'letterboxd', value: 9.2 }] }).letterboxd).toBe(4.6);
    expect(fromMdblist({ ratings: [{ source: 'letterboxd', value: 4.2 }] }).letterboxd).toBe(4.2);
  });
});
