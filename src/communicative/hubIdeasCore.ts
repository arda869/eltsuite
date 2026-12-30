// Ideas from the Resource Hub, inside a communicative task (tracker 4.03): the Hub's published activities,
// read once for the whole lesson however many activities it has. The ideas themselves come from hubIdeasModel.
import { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import type { HubActivity } from '../resourceHub/catalog';
import type { HubResourceEdition } from '../resourceHub/hubEditorData';
import { publishedResourceToActivity } from '../resourceHub/usePublishedHubResources';
import { hubIdeasFor, type HubIdea } from './hubIdeasModel';
import type { ActivityKind } from './model';

export { cardWords, hubIdeasFor, ideaFitsLevel, ideaPreview, ideaReplaces, mergeHubIdea, ownItems, type HubIdea } from './hubIdeasModel';

// One subscription for the whole lesson, however many activities it has. It stays open for a minute after
// the last activity lets go, so moving from task to task doesn't read the Hub again each time.
type Shared = { uid: string; items: HubActivity[] | null; listeners: Set<(items: HubActivity[] | null) => void>; stop: () => void; idle?: ReturnType<typeof setTimeout> };
const KEEP_MS = 60_000;
let shared: Shared | null = null;
function close(current: Shared) {
  if (current.idle) clearTimeout(current.idle);
  current.stop();
  if (shared === current) shared = null;
}
function subscribe(uid: string, listener: (items: HubActivity[] | null) => void): () => void {
  if (shared && shared.uid !== uid) close(shared);
  if (!shared) {
    const next: Shared = { uid, items: null, listeners: new Set(), stop: () => {} };
    next.stop = onSnapshot(collection(db, 'resourceHubPublished'), snapshot => {
      next.items = snapshot.docs.map(item => publishedResourceToActivity(item.data() as HubResourceEdition));
      next.listeners.forEach(fn => fn(next.items));
    }, () => { next.items = []; next.listeners.forEach(fn => fn(next.items)); });
    shared = next;
  }
  const current = shared;
  if (current.idle) { clearTimeout(current.idle); current.idle = undefined; }
  current.listeners.add(listener);
  listener(current.items);
  return () => {
    current.listeners.delete(listener);
    if (!current.listeners.size && !current.idle) current.idle = setTimeout(() => { current.idle = undefined; if (!current.listeners.size) close(current); }, KEEP_MS);
  };
}

/** The Hub's ideas for this kind of activity, for teachers editing a lesson. Null while they load. */
export function useHubIdeas(kind: ActivityKind, enabled: boolean): HubIdea[] | null {
  const { user, profile } = useAuth();
  const [items, setItems] = useState<HubActivity[] | null>(null);
  const uid = enabled && user && profile?.role === 'teacher' ? user.uid : '';
  useEffect(() => { if (!uid) { setItems(null); return; } return subscribe(uid, setItems); }, [uid]);
  return useMemo(() => items ? hubIdeasFor(items, kind) : null, [items, kind]);
}
