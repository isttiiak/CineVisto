import { connectFirestoreEmulator, initializeFirestore } from 'firebase/firestore';
import { app } from './firebase';

/** The Firestore SDK. Only `import()` this file: guests never need it (see lib/firestore.ts). */
export { doc, getDoc, onSnapshot, runTransaction, setDoc, writeBatch } from 'firebase/firestore';

// Firestore throws on `undefined` field values; ignore them instead of failing the whole write.
export const db = initializeFirestore(app, { ignoreUndefinedProperties: true });

// See the emulator note in lib/firebase.ts. Removed from production builds.
if (import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATOR === 'true') connectFirestoreEmulator(db, '127.0.0.1', 8181);
