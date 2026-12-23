import { useSyncExternalStore } from 'react';

const watch = (f: () => void) => {
  window.addEventListener('online', f);
  window.addEventListener('offline', f);
  return () => { window.removeEventListener('online', f); window.removeEventListener('offline', f); };
};
export const useOffline = () => useSyncExternalStore(watch, () => !navigator.onLine);
