/** Everything useAuth needs from Firebase. Only `import()` this file, so it stays out of the first download. */
export { deleteUser, getRedirectResult, onAuthStateChanged, reauthenticateWithPopup, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth';
export { auth, googleProvider } from './firebase';
