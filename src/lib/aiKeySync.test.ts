import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getKeyAccount, getOwnKey, setOwnKey } from './ai';
import { dropAccountKey, followAccountKey, keyStep, removeKey, replaceKey, shareKey, stopSharingKey } from './aiKeySync';

const A = `gsk_${'a'.repeat(52)}`, B = `gsk_${'b'.repeat(52)}`;

// The account's key, as Firestore would hold it.
const cloud = vi.hoisted(() => ({ key: null as string | null, fail: false, listener: null as null | ((k: string | null) => void) }));
vi.mock('./firestore', () => {
  const write = (key: string | null) => {
    if (cloud.fail) return Promise.reject(new Error('unavailable'));
    cloud.key = key; cloud.listener?.(key);
    return Promise.resolve();
  };
  return {
    saveAiKey: (_: string, key: string) => write(key),
    deleteAiKey: () => write(null),
    subscribeAiKey: (_: string, on: (k: string | null) => void) => { cloud.listener = on; on(cloud.key); return () => { cloud.listener = null; }; },
  };
});

beforeEach(() => {
  const m = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, removeItem: (k: string) => { m.delete(k); } });
  Object.assign(cloud, { key: null, fail: false, listener: null });
});
afterEach(() => vi.unstubAllGlobals());

describe('keyStep', () => {
  it.each([
    ['nothing anywhere', null, null, false, 'nothing'],
    ['a key of this device only', null, A, false, 'nothing'],
    ['a new device', A, null, false, 'use'],
    ['replaced on another device', B, A, true, 'use'],
    ['removed on another device', null, A, true, 'forget'],
    ['the same key', A, A, false, 'mark'],
    ['in step', A, A, true, 'nothing'],
    ['another key entered here', B, A, false, 'nothing'],
  ] as const)('%s', (_name, account, own, marked, step) => expect(keyStep(account, own, marked)).toBe(step));
});

describe('the key in the account', () => {
  it('arrives on a device, and leaves on sign-out', () => {
    cloud.key = A;
    followAccountKey('u1');
    expect([getOwnKey(), getKeyAccount()]).toEqual([A, 'u1']);
    dropAccountKey();
    expect(getOwnKey()).toBeNull();
  });

  it('is not left for the next account, but a key of the device is', () => {
    setOwnKey(A, 'u1');
    followAccountKey('u2');
    expect(getOwnKey()).toBeNull();
    setOwnKey(B);
    followAccountKey('u2');
    dropAccountKey();
    expect(getOwnKey()).toBe(B);
  });

  it('ignores something that is not a key', () => {
    cloud.key = 'javascript:alert(1)';
    followAccountKey('u1');
    expect(getOwnKey()).toBeNull();
  });

  it('can be shared, no longer shared (kept here), and removed everywhere', async () => {
    setOwnKey(A);
    followAccountKey('u1');
    await shareKey('u1');
    expect([cloud.key, getKeyAccount()]).toEqual([A, 'u1']);
    await stopSharingKey('u1');
    expect([cloud.key, getOwnKey(), getKeyAccount()]).toEqual([null, A, null]);
    await shareKey('u1');
    await removeKey('u1');
    expect([cloud.key, getOwnKey()]).toEqual([null, null]);
  });

  it('can be replaced: everywhere when shared, only here when not', async () => {
    setOwnKey(A);
    await replaceKey('u1', B);
    expect([cloud.key, getOwnKey(), getKeyAccount()]).toEqual([null, B, null]);
    followAccountKey('u1');
    await shareKey('u1');
    await replaceKey('u1', A);
    expect([cloud.key, getOwnKey(), getKeyAccount()]).toEqual([A, A, 'u1']);
    cloud.fail = true;
    await expect(replaceKey('u1', B)).rejects.toThrow();
    expect([cloud.key, getOwnKey()]).toEqual([A, A]);
  });

  it('changes nothing when the account can\'t be reached', async () => {
    setOwnKey(A);
    cloud.fail = true;
    await expect(shareKey('u1')).rejects.toThrow();
    expect(getKeyAccount()).toBeNull();
    setOwnKey(A, 'u1');
    await expect(stopSharingKey('u1')).rejects.toThrow();
    await expect(removeKey('u1')).rejects.toThrow();
    expect([getOwnKey(), getKeyAccount()]).toEqual([A, 'u1']);
  });
});
