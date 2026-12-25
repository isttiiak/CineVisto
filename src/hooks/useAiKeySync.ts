import { useEffect, useRef } from 'react';
import { dropAccountKey, followAccountKey } from '@/lib/aiKeySync';

/** Keeps this device's Groq key in step with the one in the account, if the user stored it there. */
export function useAiKeySync(uid: string | null) {
  const previous = useRef<string | null>(null);
  useEffect(() => {
    // Only a real sign-out: without a connection to Firebase nobody is signed in either, and the key must stay.
    if (!uid && previous.current) dropAccountKey();
    previous.current = uid;
    return uid ? followAccountKey(uid) : undefined;
  }, [uid]);
}
