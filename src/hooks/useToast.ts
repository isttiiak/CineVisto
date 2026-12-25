import { useState, useCallback } from 'react';
import type { ToastMessage } from '../types';

const uuid = () => crypto.randomUUID();

export function useToast() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = useCallback((message: string, type: ToastMessage['type'] = 'success', action?: ToastMessage['action']) => {
    const id = uuid();
    setToasts((prev) => [...prev, { id, type, message, action }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, action ? 10_000 : type === 'error' ? 7000 : 3500);   // time to react, or to read a problem
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { toasts, addToast, removeToast };
}

export type AddToast = ReturnType<typeof useToast>['addToast'];
