import { describe, expect, it } from 'vitest';
import { RateLimiter, clientIp, fromOtherSite } from './_guard';

const req = (headers: Record<string, string>) => new Request('http://localhost/api/x', { headers });

describe('fromOtherSite', () => {
  it('refuses other websites only', () => {
    expect(fromOtherSite(req({ 'sec-fetch-site': 'cross-site' }))).toBe(true);
    for (const site of ['same-origin', 'same-site', 'none']) expect(fromOtherSite(req({ 'sec-fetch-site': site }))).toBe(false);
    expect(fromOtherSite(req({}))).toBe(false);     // older browsers
  });
});

describe('clientIp', () => {
  it('uses the address Vercel reports', () => {
    expect(clientIp(req({ 'x-real-ip': '1.2.3.4', 'x-forwarded-for': '9.9.9.9' }))).toBe('1.2.3.4');
    expect(clientIp(req({ 'x-forwarded-for': '1.2.3.4, 5.6.7.8' }))).toBe('1.2.3.4');
    expect(clientIp(req({}))).toBeNull();
  });
});

describe('RateLimiter', () => {
  it('counts each visitor separately and starts again after the window', () => {
    const l = new RateLimiter([{ max: 2, perMs: 1000 }]);
    expect([l.allow('a', 0), l.allow('a', 1), l.allow('a', 2), l.allow('b', 2)]).toEqual([true, true, false, true]);
    expect(l.allow('a', 1000)).toBe(true);
  });

  it('applies every limit, and refused requests do not use up the longer one', () => {
    const l = new RateLimiter([{ max: 1, perMs: 10 }, { max: 2, perMs: 1000 }]);
    expect([l.allow('a', 0), l.allow('a', 1), l.allow('a', 10), l.allow('a', 20)]).toEqual([true, false, true, false]);
  });

  it('forgets the visitor seen longest ago when full', () => {
    const l = new RateLimiter([{ max: 1, perMs: 1000 }], 2);
    l.allow('a', 0); l.allow('b', 0); l.allow('c', 0);
    expect(l.allow('c', 1)).toBe(false);
    expect(l.allow('a', 1)).toBe(true);
  });
});
