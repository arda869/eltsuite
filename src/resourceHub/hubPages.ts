import { useEffect, useState } from 'react';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Density } from '../lib/worksheet';
import type { HubActivity, HubCollection } from './catalog';
import type { PagePictures, SavedPictures } from './pagePictures';

// The small pictures of an activity's printed pages. Publishing saves the first two in
// resourceHubPreviews/{editionId}, and the first for visitors in resourceHubPublicPreviews/{editionId}, so the
// Hub loads quickly. Every release checks them and makes again any that no longer match the print
// (scripts/hub-pictures.mjs). One that is missing, of an older edition or in an older look is drawn here when
// its card comes on screen, one at a time, and kept for the rest of the visit.

export type { PagePictures };

// The worksheet itself (its styles say whether a saved picture is still right) comes after the list, not before it.
const paper = () => import('./pagePictures');

const previewRef = (editionId: string) => doc(db, 'resourceHubPreviews', editionId);
const publicRef = (editionId: string) => doc(db, 'resourceHubPublicPreviews', editionId);

/** The pictures of a just-published edition, saved for teachers and for visitors. */
export async function savePagePictures(activity: HubActivity, collection: HubCollection | undefined, editionId: string, edition: number): Promise<void> {
  const { picturesToSave, publicPicture } = await paper();
  const saved = await picturesToSave(activity, collection, edition);
  if (!saved) { await Promise.all([deleteDoc(previewRef(editionId)), deleteDoc(publicRef(editionId))]).catch(() => {}); return; }
  await Promise.all([setDoc(previewRef(editionId), saved), setDoc(publicRef(editionId), publicPicture(saved, activity.publishedAt ?? 0))]);
}

const memory = new Map<string, Promise<PagePictures | null>>();
const keyOf = (activity: HubActivity, size: string, density: Density = 'cozy') => `${activity.id}:${activity.publishedAt ?? 0}:${size}:${density}`;
// One drawing at a time: each lays out a whole worksheet in a hidden frame.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => { const next = queue.then(work, work); queue = next.catch(() => {}); return next; };

async function storedPictures(activity: HubActivity, collection: HubCollection | undefined): Promise<PagePictures | null> {
  if (!activity.editionId) return null;
  const [snap, { sheetLook }] = await Promise.all([getDoc(previewRef(activity.editionId)).catch(() => null), paper()]);
  const data = snap?.data() as Partial<SavedPictures> | undefined;
  // A picture of an older edition, or in an older look, is not this activity's page any more.
  if (!data || !Array.isArray(data.pages) || !data.pages.length || (activity.edition != null && data.edition !== activity.edition) || data.look !== sheetLook(activity, collection)) return null;
  return { pages: data.pages.filter((page): page is string => typeof page === 'string'), count: Number(data.count) || data.pages.length, ...(typeof data.start === 'number' ? { start: data.start } : {}) };
}

/** The first pages, small: the saved picture, or drawn now and kept for this visit. */
export function smallPages(activity: HubActivity, collection?: HubCollection): Promise<PagePictures | null> {
  const key = keyOf(activity, 'small');
  let found = memory.get(key);
  if (!found) {
    found = storedPictures(activity, collection).then(stored => stored ?? inTurn(async () => (await paper()).drawSmallPages(activity, collection))).catch(() => null);
    memory.set(key, found);
  }
  return found;
}

/** Every learner page, large enough to read, in Cozy or Dense, for the Preview window. */
export function allPages(activity: HubActivity, collection: HubCollection | undefined, density: Density): Promise<PagePictures | null> {
  const key = keyOf(activity, 'large', density);
  let found = memory.get(key);
  if (!found) {
    found = inTurn(async () => (await paper()).drawPages(activity, collection, { pixelRatio: 1.5, quality: 0.86, density }));
    found.catch(() => memory.delete(key));
    memory.set(key, found);
  }
  return found;
}

/** The small pages of an activity, once `on` (its card is on screen). */
export function useSmallPages(activity: HubActivity, collection: HubCollection | undefined, on: boolean): PagePictures | null | undefined {
  const [pages, setPages] = useState<PagePictures | null | undefined>(undefined);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void smallPages(activity, collection).then(found => { if (live) setPages(found); });
    return () => { live = false; };
  }, [on, activity.id, activity.publishedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  return pages;
}
