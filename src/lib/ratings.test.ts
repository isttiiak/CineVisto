import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

type Reply = { status: number; body?: unknown };
let requests: string[];
let reply: (method: string, url: string) => Reply;

/** A fresh copy of the module: what matters here is what happens to the first lookups after a page load. */
async function freshGetRatings() {
  vi.resetModules();
  return (await import('./titleData')).getRatings;
}

/** The result, or 'hangs' when nothing has come back long after every timer ran. */
async function settle<T>(p: Promise<T>): Promise<T | 'hangs'> {
  const result = Promise.race([p, new Promise<'hangs'>((r) => setTimeout(() => r('hangs'), 10_000))]);
  await vi.advanceTimersByTimeAsync(10_000);
  return result;
}

describe('getRatings', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    requests = [];
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) => {
      const method = init?.method ?? 'GET';
      requests.push(method);
      const { status, body } = reply(method, url);
      return new Response(JSON.stringify(body ?? {}), { status });
    });
  });
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

  it('answers when the first lookup after a page load is a single title', async () => {
    reply = () => ({ status: 200, body: { imdb: 8.5 } });
    const getRatings = await freshGetRatings();
    expect(await settle(getRatings('movie', 1))).toEqual({ imdb: 8.5 });
    expect(await settle(getRatings('movie', 2))).toEqual({ imdb: 8.5 });
    expect(requests).toEqual(['GET', 'GET']);
  });

  it('answers when a film and a series are the first lookups, one of each', async () => {
    reply = () => ({ status: 200, body: { imdb: 8 } });
    const getRatings = await freshGetRatings();
    expect(await settle(Promise.all([getRatings('movie', 1), getRatings('tv', 2)]))).toEqual([{ imdb: 8 }, { imdb: 8 }]);
  });

  it('falls back to single lookups when the server has no batch support', async () => {
    reply = (method) => (method === 'POST' ? { status: 503 } : { status: 200, body: { imdb: 7 } });
    const getRatings = await freshGetRatings();
    expect(await settle(Promise.all([getRatings('movie', 1), getRatings('movie', 2)]))).toEqual([{ imdb: 7 }, { imdb: 7 }]);
    expect(requests).toEqual(['POST', 'GET', 'GET']);
  });

  it('asks only once when the server has no ratings provider', async () => {
    reply = () => ({ status: 503 });
    const getRatings = await freshGetRatings();
    expect(await settle(Promise.all([1, 2, 3].map((id) => getRatings('movie', id))))).toEqual([null, null, null]);
    expect(requests).toEqual(['POST', 'GET']);
  });

  it('a failed first lookup does not block the next one', async () => {
    reply = (_, url) => { if (url.includes('tmdb=1&')) throw new Error('offline'); return { status: 200, body: { imdb: 6 } }; };
    const getRatings = await freshGetRatings();
    expect(await settle(getRatings('movie', 1))).toBeNull();
    expect(await settle(getRatings('movie', 2))).toEqual({ imdb: 6 });
  });
});
