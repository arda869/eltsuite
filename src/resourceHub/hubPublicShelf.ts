import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, doc, getDoc, getDocs, limit, onSnapshot, orderBy, query, setDoc, where, type Transaction } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { splitKey } from '../lib/questions';
import type { HubEditorSection, HubResourceDraft, HubResourceEdition } from './hubEditorData';

/** The public shelf: what signed-out visitors can see of the Resource Hub (spec C2). Every published
 * resource has a card with a first-page preview (answers taken out). Only resources ticked “Open to
 * visitors” carry their full pages. Written only by super admins, read by anyone. */
export type PublicHubCard = Pick<HubResourceEdition, 'id' | 'resourceType' | 'collectionId' | 'number' | 'title' | 'summary' | 'focus' | 'level' | 'minutes' | 'interaction' | 'prep' | 'mode' | 'lessonStyle'> & {
  aim?: string; publishedAt: number; open: boolean; homeAt: number | null;
  preview: HubEditorSection | null; sections?: HubEditorSection[];
};
export type VisitorFlags = { openToVisitors?: boolean; onHomeAt?: number | null };

const ref = (id: string) => doc(db, 'resourceHubPublic', id);
const stripped = (section: HubEditorSection): HubEditorSection => ({ ...section, content: splitKey(section.content as JSONContent, true).content });

export function publicCard(edition: HubResourceEdition, flags: VisitorFlags): PublicHubCard {
  const open = !!flags.openToVisitors;
  const first = edition.sections.find((section) => section.audience === 'learner') ?? null;
  return JSON.parse(JSON.stringify({
    id: edition.id, resourceType: edition.resourceType ?? 'activity', collectionId: edition.collectionId, number: edition.number, title: edition.title,
    summary: edition.summary, focus: edition.focus, ...(edition.aim ? { aim: edition.aim } : {}), level: edition.level, minutes: edition.minutes,
    interaction: edition.interaction, prep: edition.prep, mode: edition.mode, ...(edition.lessonStyle ? { lessonStyle: edition.lessonStyle } : {}),
    publishedAt: edition.publishedAt, open, homeAt: flags.onHomeAt ?? null,
    preview: first ? (open ? first : stripped(first)) : null,
    ...(open ? { sections: edition.sections } : {}),
  }));
}

const shownRef = (collectionId: string) => doc(db, 'resourceHubCollectionsPublished', collectionId);
/** A collection that isn't shown to teachers isn't shown to visitors either: it has no cards on the shelf. */
export const collectionHidden = async (collectionId: string, tx?: Transaction) => {
  const shown = await (tx ? tx.get(shownRef(collectionId)) : getDoc(shownRef(collectionId)));
  return shown.data()?.visible === false;
};
/** The shelf follows a collection that was hidden or shown again. */
export async function syncCollectionShelf(collectionId: string) {
  if (await collectionHidden(collectionId)) {
    const cards = await getDocs(query(collection(db, 'resourceHubPublic'), where('collectionId', '==', collectionId)));
    await Promise.all(cards.docs.map((card) => deleteDoc(card.ref)));
    return;
  }
  const [editions, there] = await Promise.all([getDocs(query(collection(db, 'resourceHubPublished'), where('collectionId', '==', collectionId))), getDocs(query(collection(db, 'resourceHubPublic'), where('collectionId', '==', collectionId)))]);
  const has = new Set(there.docs.map((card) => card.id));
  await Promise.all(editions.docs.filter((item) => !has.has(item.id)).map(async (item) => {
    const draft = await getDoc(doc(db, 'resourceHubDrafts', item.id));
    await setDoc(ref(item.id), publicCard(item.data() as HubResourceEdition, visitorFlagsOf((draft.data() ?? {}) as HubResourceDraft)));
  }));
}
/** Collections hidden before their cards left with them: their cards go now. */
export async function clearHiddenShelf() {
  const hidden = await getDocs(query(collection(db, 'resourceHubCollectionsPublished'), where('visible', '==', false)));
  for (const item of hidden.docs) await syncCollectionShelf(item.id);
}

/** Inside the publish transaction: the card follows the edition. */
export function writePublicCard(tx: Transaction, edition: HubResourceEdition, flags: VisitorFlags) { tx.set(ref(edition.id), publicCard(edition, flags)); }
export function removePublicCard(tx: Transaction, id: string) { tx.delete(ref(id)); }

/** The tick boxes act at once on a resource that is already published; otherwise at publishing. */
export async function syncVisitorFlags(id: string, flags: VisitorFlags) {
  const published = await getDoc(doc(db, 'resourceHubPublished', id));
  if (!published.exists() || await collectionHidden(String(published.data().collectionId))) return;
  await setDoc(ref(id), publicCard(published.data() as HubResourceEdition, flags));
}
export async function deletePublicCard(id: string) { await deleteDoc(ref(id)); }

export const visitorFlagsOf = (draft: Pick<HubResourceDraft, 'openToVisitors' | 'onHomeAt'>): VisitorFlags => ({ openToVisitors: !!draft.openToVisitors, onHomeAt: draft.onHomeAt ?? null });

export function subscribePublicShelf(onValue: (cards: PublicHubCard[]) => void, onError: (error: Error) => void) {
  return onSnapshot(collection(db, 'resourceHubPublic'), (snapshot) => onValue(snapshot.docs.map((item) => item.data() as PublicHubCard)), onError);
}
/** The newest ones ticked “Show on the homepage”, newest first. */
export async function homeCards(): Promise<PublicHubCard[]> {
  const rows = await getDocs(query(collection(db, 'resourceHubPublic'), where('homeAt', '>', 0), orderBy('homeAt', 'desc'), limit(12)));
  return rows.docs.map((item) => item.data() as PublicHubCard);
}
export async function getPublicCard(id: string): Promise<PublicHubCard | null> {
  const snapshot = await getDoc(ref(id));
  return snapshot.exists() ? snapshot.data() as PublicHubCard : null;
}
/** The saved picture of an activity's first printed page, if it is of what is published now. */
export async function publicPageOf(card: PublicHubCard): Promise<string | null> {
  const snapshot = await getDoc(doc(db, 'resourceHubPublicPreviews', card.id)).catch(() => null);
  const data = snapshot?.data();
  return typeof data?.page === 'string' && data.publishedAt === card.publishedAt ? data.page : null;
}
