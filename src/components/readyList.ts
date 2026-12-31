import { collection, getDocs, limit, query, where } from 'firebase/firestore';
import type { ClassDoc } from '../lib/classes';
import { db } from '../lib/firebase';
import { forChildren, levelsToAsk, pickReady, type Ready } from '../lib/readyLessons';
import { importLesson } from '../lib/textformat';
import { createLessonFromImport } from '../lib/transfer';
import type { HubActivity, HubCollection } from '../resourceHub/catalog';
import { recordAddedToClass } from '../resourceHub/hub-state';
import type { HubResourceEdition } from '../resourceHub/hubEditorData';
import { learnerParts, tasksFor } from '../resourceHub/resourceTasks';
import { recordResourceMetric } from '../resourceHub/usageMetrics';
import { getShownCollections } from '../resourceHub/usePublishedHubCollections';
import { publishedResourceToActivity } from '../resourceHub/usePublishedHubResources';
import { LESSON_TEMPLATES } from '../startPages/lessons';
import type { LessonTemplate } from '../startPages/types';

// The ready lessons a class is offered: from the Resource Hub (“Ready to teach”) and our own lesson templates.
export type ReadyLesson = Ready & { id: string; title: string; about: string; minutes: number; hub?: HubActivity; of?: HubCollection; template?: LessonTemplate };

const SHOWN = 3, ASKED = 8;
const templates = LESSON_TEMPLATES.filter((t) => t.ready).map((t): ReadyLesson => ({ id: t.id, title: t.name, about: t.about, ...t.ready!, template: t }));

/** Only what is needed is asked for: the class's level first, then a step away. For children, only what is checked for them. */
async function fromHub(c: ClassDoc): Promise<ReadyLesson[]> {
  const all = collection(db, 'resourceHubPublished'), shown = await getShownCollections(), found: ReadyLesson[] = [];
  const asks = forChildren(c) ? [query(all, where('suits.learners', 'array-contains', 'young'))] : levelsToAsk(c).map((levels) => query(all, where('level', 'in', levels), limit(ASKED)));
  for (const ask of asks) {
    for (const d of (await getDocs(ask)).docs) {
      const hub = publishedResourceToActivity(d.data() as HubResourceEdition), of = shown.find((x) => x.id === hub.collectionId);
      if (of && learnerParts(hub).length) found.push({ id: hub.id, title: hub.title, about: hub.focus.split(':')[0], level: hub.level, minutes: hub.minutes, suits: hub.suits, interaction: hub.interaction, hub, of });
    }
    if (pickReady(found, c, SHOWN).length === SHOWN) break;
  }
  return found;
}

/** Up to three. A lesson to get to know a new class leads when it fits; then the Hub's, then our other templates. */
export async function readyFor(c: ClassDoc, withHub: boolean, wait: number): Promise<ReadyLesson[]> {
  const hub = withHub ? await Promise.race([fromHub(c).catch(() => []), new Promise<ReadyLesson[]>((done) => window.setTimeout(() => done([]), wait))]) : [];
  return pickReady([...templates.filter((x) => x.id === 'first'), ...hub, ...templates.filter((x) => x.id !== 'first')], c, SHOWN);
}

/** Puts a copy in the class, where learners can open it, like any new lesson. Answers with its id. */
export async function copyReady(x: ReadyLesson, classId: string, topicId: string | null, uid?: string): Promise<string> {
  const tasks = x.hub ? tasksFor(x.hub, new Set(learnerParts(x.hub).map((p) => p.id))) : importLesson(x.template!.text).tasks;
  const id = await createLessonFromImport(classId, topicId, x.title, tasks, { hidden: false });
  if (x.hub) { recordResourceMetric(x.hub.id, 'copy'); recordAddedToClass(uid, x.hub.id); }
  return id;
}
