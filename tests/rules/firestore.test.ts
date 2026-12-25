import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, setDoc, type Firestore } from 'firebase/firestore';
import { utcDay } from '../../api/_ai.ts';

const PROJECT = 'demo-cinevisto';
const HOST = '127.0.0.1', PORT = 8181;
const DOCS = `http://${HOST}:${PORT}/v1/projects/${PROJECT}/databases/(default)/documents`;

const apps: FirebaseApp[] = [];
/** Firestore as this user (or as a visitor who isn't signed in). */
function as(uid: string | null): Firestore {
  const app = initializeApp({ projectId: PROJECT, apiKey: 'demo-key' }, uid ?? 'visitor');
  apps.push(app);
  const db = getFirestore(app);
  connectFirestoreEmulator(db, HOST, PORT, uid ? { mockUserToken: { sub: uid } } : {});
  return db;
}
const alice = as('alice'), bob = as('bob'), visitor = as(null);
afterAll(() => Promise.all(apps.map(deleteApp)));

// A user's data only, so this can't disturb browser tests using the same emulator.
const DOC_NAMES = ['watchlist', 'profile', 'aiUsage', 'aiKey', 'other'];
const asAdmin = { authorization: 'Bearer owner', 'content-type': 'application/json' };
beforeEach(async () => {
  for (const name of DOC_NAMES) await fetch(`${DOCS}/users/alice/data/${name}`, { method: 'DELETE', headers: asAdmin });
});

const allowed = (p: Promise<unknown>) => expect(p).resolves.not.toThrow();
const denied = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: 'permission-denied' });
const at = (db: Firestore, name: string, uid = 'alice') => doc(db, 'users', uid, 'data', name);

const list = (n: number) => ({
  entries: Array.from({ length: n }, (_, i) => ({ id: `e${i}`, title: `Title ${i}` })),
  meta: {}, sectionOrder: ['General'], lastModified: new Date().toISOString(),
});

describe('watchlist', () => {
  it('can be written, read and deleted by its owner', async () => {
    await allowed(setDoc(at(alice, 'watchlist'), list(3)));
    expect((await getDoc(at(alice, 'watchlist'))).data()?.entries).toHaveLength(3);
    await allowed(deleteDoc(at(alice, 'watchlist')));
  });

  it.each([['another user', bob], ['a visitor', visitor]])('is closed to %s', async (_who, db) => {
    await setDoc(at(alice, 'watchlist'), list(1));
    await denied(getDoc(at(db, 'watchlist')));
    await denied(setDoc(at(db, 'watchlist'), list(1)));
    await denied(deleteDoc(at(db, 'watchlist')));
  });

  it('has room above the app limit of 1200, but not without end', async () => {
    await allowed(setDoc(at(alice, 'watchlist'), list(1290)));
    await denied(setDoc(at(alice, 'watchlist'), list(2001)));
  });

  it('refuses unknown fields and wrong types', async () => {
    await denied(setDoc(at(alice, 'watchlist'), { ...list(1), extra: 1 }));
    await denied(setDoc(at(alice, 'watchlist'), { ...list(1), entries: 'none' }));
    await denied(setDoc(at(alice, 'watchlist'), { ...list(1), lastModified: 5 }));
  });
});

describe('profile', () => {
  const profile = { uid: 'alice', name: 'Alice', avatar: '', updatedAt: '2026-01-01' };

  it('is private to its owner', async () => {
    await allowed(setDoc(at(alice, 'profile'), profile));
    await denied(getDoc(at(bob, 'profile')));
  });

  it('never stores an email address or someone else\'s id', async () => {
    await denied(setDoc(at(alice, 'profile'), { ...profile, email: 'a@example.com' }));
    await denied(setDoc(at(alice, 'profile'), { ...profile, uid: 'bob' }));
  });
});

describe('AI usage counter', () => {
  const today = utcDay(new Date());
  const yesterday = utcDay(new Date(Date.now() - 86_400_000));
  /** Writes past the rules, to start from a given count. */
  const seed = async (day: string, count: number) => {
    const res = await fetch(`${DOCS}/users/alice/data/aiUsage`, {
      method: 'PATCH', headers: asAdmin,
      body: JSON.stringify({ fields: { day: { stringValue: day }, count: { integerValue: String(count) } } }),
    });
    expect(res.ok).toBe(true);
  };

  it('starts at one and goes up one at a time', async () => {
    await denied(setDoc(at(alice, 'aiUsage'), { day: today, count: 0 }));
    await allowed(setDoc(at(alice, 'aiUsage'), { day: today, count: 1 }));
    await denied(setDoc(at(alice, 'aiUsage'), { day: today, count: 3 }));
    await allowed(setDoc(at(alice, 'aiUsage'), { day: today, count: 2 }));
    await denied(setDoc(at(alice, 'aiUsage'), { day: today, count: 1 }));
  });

  it('stops at 100 a day', async () => {
    await seed(today, 99);
    await allowed(setDoc(at(alice, 'aiUsage'), { day: today, count: 100 }));
    await denied(setDoc(at(alice, 'aiUsage'), { day: today, count: 101 }));
  });

  it('starts again on a new day, and only for today', async () => {
    await seed(yesterday, 100);
    await denied(setDoc(at(alice, 'aiUsage'), { day: yesterday, count: 1 }));
    await denied(setDoc(at(alice, 'aiUsage'), { day: today, count: 2 }));
    await allowed(setDoc(at(alice, 'aiUsage'), { day: today, count: 1 }));
  });

  it('is closed to other users', async () => {
    await denied(setDoc(at(bob, 'aiUsage'), { day: today, count: 1 }));
  });
});

describe('stored Groq key', () => {
  const stored = { key: `gsk_${'a'.repeat(52)}`, updatedAt: '2026-01-01' };

  it('can be written, read and deleted by its owner only', async () => {
    await allowed(setDoc(at(alice, 'aiKey'), stored));
    expect((await getDoc(at(alice, 'aiKey'))).data()).toEqual(stored);
    for (const db of [bob, visitor]) {
      await denied(getDoc(at(db, 'aiKey')));
      await denied(setDoc(at(db, 'aiKey'), stored));
      await denied(deleteDoc(at(db, 'aiKey')));
    }
    await allowed(deleteDoc(at(alice, 'aiKey')));
  });

  it('holds a Groq key and nothing else', async () => {
    await denied(setDoc(at(alice, 'aiKey'), { ...stored, key: 'my password' }));
    await denied(setDoc(at(alice, 'aiKey'), { ...stored, key: `gsk_${'a'.repeat(201)}` }));
    await denied(setDoc(at(alice, 'aiKey'), { ...stored, note: 'x' }));
    await denied(setDoc(at(alice, 'aiKey'), { updatedAt: stored.updatedAt }));
  });
});

it('everything else is closed, even to its owner', async () => {
  await denied(setDoc(at(alice, 'other'), { a: 1 }));
  await denied(getDoc(doc(alice, 'users', 'alice')));
});
