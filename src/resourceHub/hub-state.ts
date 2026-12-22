import { useCallback, useEffect, useState } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';

// What a teacher keeps in the Resource Hub: the activities they saved, the ones they opened last, and
// the ones they added to one of their classes from here (In my classes).
export type HubState = { savedIds: string[]; recentIds: string[]; addedIds: string[] };
const EMPTY: HubState = { savedIds: [], recentIds: [], addedIds: [] };
const EVENT = 'elt-resource-hub-state';
const storageKey = (uid?: string) => `elt-resource-hub:v1:${uid || 'guest'}`;
const cloudRef = (uid: string) => doc(db, 'resourceHubUserState', uid);
const strings = (value: unknown): string[] => Array.isArray(value) ? [...new Set(value.filter((item): item is string => typeof item === 'string'))] : [];
const normalize = (raw: Record<string, unknown>): HubState => ({ savedIds: strings(raw.savedIds), recentIds: strings(raw.recentIds), addedIds: strings(raw.addedIds) });

export function readHubState(uid?: string): HubState {
  if (typeof window === 'undefined') return EMPTY;
  try {
    const stored = window.localStorage.getItem(storageKey(uid));
    if (!stored) {
      // Keep bookmarks made in the first Resource Hub version.
      const previousSaved = JSON.parse(window.localStorage.getItem(`rh-shelf:${uid || 'guest'}`) || '[]');
      return { ...EMPTY, savedIds: strings(previousSaved) };
    }
    const raw = JSON.parse(stored);
    return normalize(raw);
  } catch { return EMPTY; }
}

export function updateHubState(uid: string | undefined, change: (current: HubState) => HubState): HubState {
  const next = change(readHubState(uid));
  if (typeof window !== 'undefined') {
    try { window.localStorage.setItem(storageKey(uid), JSON.stringify(next)); } catch { /* Browser storage may be disabled. The current view still updates. */ }
    window.dispatchEvent(new CustomEvent(EVENT, { detail: { key: storageKey(uid), state: next } }));
    if (uid) void setDoc(cloudRef(uid), { ...next, updatedAt: Date.now() }, { merge: true }).catch(error => console.error('Could not sync Resource Hub shelves', error));
  }
  return next;
}

/** An activity added to one of the teacher's classes from the Hub, for In my classes. */
export const recordAddedToClass = (uid: string | undefined, id: string) => updateHubState(uid, current => ({ ...current, addedIds: [id, ...current.addedIds.filter(item => item !== id)].slice(0, 200) }));

export function useHubState(uid?: string) {
  const key = storageKey(uid);
  const [state, setState] = useState<HubState>(() => readHubState(uid));
  const [syncStatus, setSyncStatus] = useState<'browser' | 'syncing' | 'synced' | 'error'>(uid ? 'syncing' : 'browser');
  useEffect(() => {
    setState(readHubState(uid));
    const sameTab = (event: Event) => {
      const detail = (event as CustomEvent<{ key: string; state: HubState }>).detail;
      if (detail?.key === key) setState(detail.state);
    };
    const anotherTab = (event: StorageEvent) => { if (event.key === key || event.key === null) setState(readHubState(uid)); };
    window.addEventListener(EVENT, sameTab);
    window.addEventListener('storage', anotherTab);
    return () => { window.removeEventListener(EVENT, sameTab); window.removeEventListener('storage', anotherTab); };
  }, [key, uid]);
  useEffect(() => {
    if (!uid) { setSyncStatus('browser'); return; }
    setSyncStatus('syncing');
    return onSnapshot(cloudRef(uid), { includeMetadataChanges: true }, snapshot => {
      if (snapshot.exists()) {
        const remote = normalize(snapshot.data());
        try { localStorage.setItem(storageKey(uid), JSON.stringify(remote)); } catch { /* Local cache unavailable. */ }
        setState(remote);
        window.dispatchEvent(new CustomEvent(EVENT, { detail: { key: storageKey(uid), state: remote } }));
        setSyncStatus(snapshot.metadata.hasPendingWrites || snapshot.metadata.fromCache ? 'syncing' : 'synced');
      } else if (!snapshot.metadata.fromCache) {
        const cached = readHubState(uid);
        const hasSavedData = cached.savedIds.length || cached.recentIds.length || cached.addedIds.length;
        if (hasSavedData) void setDoc(cloudRef(uid), { ...cached, updatedAt: Date.now() }).catch(error => { console.error('Could not migrate Resource Hub shelves', error); setSyncStatus('error'); });
        else setSyncStatus('synced');
      }
    }, error => { console.error('Could not read Resource Hub shelves', error); setSyncStatus('error'); });
  }, [uid]);
  const update = useCallback((change: (current: HubState) => HubState) => setState(updateHubState(uid, change)), [uid]);
  return {
    ...state,
    syncStatus,
    toggleSaved: (id: string) => update(current => ({ ...current, savedIds: current.savedIds.includes(id) ? current.savedIds.filter(item => item !== id) : [...current.savedIds, id] })),
    recordViewed: (id: string) => update(current => ({ ...current, recentIds: [id, ...current.recentIds.filter(item => item !== id)].slice(0, 12) })),
  };
}
