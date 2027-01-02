import { saidOr } from '../lib/saidOr';
import { useEffect, useState } from 'react';
import { collection, getDocs, onSnapshot } from 'firebase/firestore';
import { useAuth } from '../lib/auth';
import { db } from '../lib/firebase';
import { HUB_COLLECTIONS, isHubCollection, type HubCollection } from './catalog';

export type PublishedCollectionOverride = Pick<HubCollection, 'id' | 'title' | 'promise' | 'cover' | 'accent'> & {
  paperAccent: string;
  headerImage: string;
  visible?: boolean;
  edition: number;
};

/** The collections teachers see, as they were published. */
export const shownCollections = (published: PublishedCollectionOverride[] | null): HubCollection[] => HUB_COLLECTIONS.map(collection => {
  const over = published?.find(item => item.id === collection.id);
  // The published identity can rename a collection and change its promise; the artwork stays the collection's own.
  return { ...collection, ...(over ? { title: over.title, promise: over.promise, accent: over.accent, paperAccent: over.paperAccent, headerImage: over.headerImage, visible: over.visible } : {}) };
}).filter(collection => collection.visible !== false);

const readCollections = (rows: PublishedCollectionOverride[]) => rows.filter(item =>
  isHubCollection(item.id) && !!item.title?.trim() && !!item.promise?.trim() && !!item.cover?.trim() && /^#[0-9a-fA-F]{6}$/.test(item.accent)
);
/** The same, asked once. */
export const getShownCollections = async () => shownCollections(readCollections((await getDocs(collection(db, 'resourceHubCollectionsPublished'))).docs.map(item => item.data() as PublishedCollectionOverride)));

/** Public editions only. The working collection identity is never read here. */
export function usePublishedHubCollections(): { items: PublishedCollectionOverride[] | null; error?: string } {
  const { user } = useAuth();
  const [items, setItems] = useState<PublishedCollectionOverride[] | null>(null);
  const [error, setError] = useState<string>();
  useEffect(() => {
    setItems(null); setError(undefined);
    if (!user) { setItems([]); return; }
    return onSnapshot(collection(db, 'resourceHubCollectionsPublished'), snapshot => {
      setItems(readCollections(snapshot.docs.map(item => item.data() as PublishedCollectionOverride)));
      setError(undefined);
    }, cause => { setItems([]); setError(saidOr(cause, 'We couldn’t load the published collections.')); });
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps
  return { items, error };
}
