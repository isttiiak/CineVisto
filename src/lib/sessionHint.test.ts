import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mayBeSignedIn } from './sessionHint';
import { markSignInPending, signInPending, takeSignInPending } from './signInFlag';

describe('mayBeSignedIn', () => {
  let store: Map<string, string>;
  beforeEach(() => {
    store = new Map();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('is false for a guest and true for someone who was signed in', () => {
    expect(mayBeSignedIn()).toBe(false);
    store.set('cinevisto_last_uid', '"abc"');
    expect(mayBeSignedIn()).toBe(true);
  });

  it('is true when coming back from a redirect sign-in, without using up the mark', () => {
    markSignInPending();
    expect(mayBeSignedIn()).toBe(true);
    expect(takeSignInPending()).toBe(true);
    expect(mayBeSignedIn()).toBe(false);
  });

  it('forgets a redirect sign-in after 15 minutes', () => {
    markSignInPending(0);
    expect(signInPending(14 * 60_000)).toBe(false);     // 0 is not a valid time
    markSignInPending(1000);
    expect(signInPending(14 * 60_000)).toBe(true);
    expect(signInPending(16 * 60_000)).toBe(false);
  });

  it('treats blocked storage as a guest', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked'); } });
    expect(mayBeSignedIn()).toBe(false);
  });
});
