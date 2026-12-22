import { useEffect, useState } from 'react';
import { deleteDoc, doc, getDoc, setDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { worksheetPictures } from '../lib/pdfMake';
import type { Density } from '../lib/worksheet';
import type { HubActivity, HubCollection } from './catalog';
import { learnerSheetHtml } from './ResourceLessonPdf';

// Pictures of an activity's own printed pages, drawn by our worksheet code (learnerSheetHtml, the same
// pages as Download PDF) in its level colour. When a super admin publishes, the first two pages are saved
// as small pictures in resourceHubPreviews/{editionId}, so the Hub loads quickly; publishing again makes
// them again. Activities published before that (or whose picture is from an older edition) are drawn here
// when their card comes on screen, one at a time, and kept for the rest of the visit.

export type PagePictures = { pages: string[]; count: number };
type Stored = PagePictures & { edition: number; madeAt: number };

const previewRef = (editionId: string) => doc(db, 'resourceHubPreviews', editionId);
/** Small pages for cards and lists: about 640 px wide. */
const SMALL = { max: 2, pixelRatio: 0.8, quality: 0.8 };

/** The first two pages of a just-published edition, saved for teachers. */
export async function savePagePictures(activity: HubActivity, collection: HubCollection | undefined, editionId: string, edition: number): Promise<void> {
  const html = await learnerSheetHtml(activity, collection);
  if (!html) { await deleteDoc(previewRef(editionId)).catch(() => {}); return; }
  const made = await worksheetPictures(html, SMALL);
  const stored: Stored = { pages: made.pages, count: made.count, edition, madeAt: Date.now() };
  await setDoc(previewRef(editionId), stored);
  memory.set(keyOf(activity, 'small'), Promise.resolve(made));
}

const memory = new Map<string, Promise<PagePictures | null>>();
const keyOf = (activity: HubActivity, size: string, density: Density = 'cozy') => `${activity.id}:${activity.publishedAt ?? 0}:${size}:${density}`;
// One drawing at a time: each lays out a whole worksheet in a hidden frame.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(work: () => Promise<T>): Promise<T> => { const next = queue.then(work, work); queue = next.catch(() => {}); return next; };

async function storedPictures(activity: HubActivity): Promise<PagePictures | null> {
  if (!activity.editionId) return null;
  const snap = await getDoc(previewRef(activity.editionId)).catch(() => null);
  const data = snap?.data() as Partial<Stored> | undefined;
  // A picture of an older edition is not this activity any more.
  if (!data || !Array.isArray(data.pages) || !data.pages.length || (activity.edition != null && data.edition !== activity.edition)) return null;
  return { pages: data.pages.filter((page): page is string => typeof page === 'string'), count: Number(data.count) || data.pages.length };
}

async function draw(activity: HubActivity, collection: HubCollection | undefined, options: { max?: number; pixelRatio: number; quality: number; density?: Density }): Promise<PagePictures | null> {
  const html = await learnerSheetHtml(activity, collection, options.density);
  return html ? worksheetPictures(html, options) : null;
}

/** The first pages, small: the saved picture, or drawn now and kept for this visit. */
export function smallPages(activity: HubActivity, collection?: HubCollection): Promise<PagePictures | null> {
  const key = keyOf(activity, 'small');
  let found = memory.get(key);
  if (!found) {
    found = storedPictures(activity).then(stored => stored ?? inTurn(() => draw(activity, collection, SMALL))).catch(() => null);
    memory.set(key, found);
  }
  return found;
}

/** Every learner page, large enough to read, in Cozy or Dense, for the Preview window. */
export function allPages(activity: HubActivity, collection: HubCollection | undefined, density: Density): Promise<PagePictures | null> {
  const key = keyOf(activity, 'large', density);
  let found = memory.get(key);
  if (!found) {
    found = inTurn(() => draw(activity, collection, { pixelRatio: 1.5, quality: 0.86, density }));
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
