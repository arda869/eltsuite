import type { JSONContent } from '@tiptap/react';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import type { Item } from '../lib/classes';
import type { ToolAlone } from '../lib/itemKind';
import { addTask, newId, taskRef } from '../lib/tasks';
import { modesFor, noteClass, type DocRole, type SharedDoc } from '../lib/sharedDocs';
import type { CollabAttrs } from '../collab/CollabTask';
import { newCollab, registryCol } from '../editor/CollabNode';
import { youtubeId } from '../editor/linkUrl';
import { linkUrl } from './link';
import { saveLink, type ArchiveItem } from '../lib/archive';
import { mediaTask } from '../tools/toLesson';
import { desk, openNow, roundNow, whyNot, type SurveyState } from '../surveys/store';
import { takeSurvey } from '../surveys/inLesson';
import { cleanAsk, type Ask } from './ask';
import { cleanNote, noteTitle } from './noteText';
import { questionsOf } from '../../functions/surveys/model.js';

// What stands beside the lessons of a class: materials (a document, a PDF, a link, a recording, a file, a folder, a note) and a
// quick question. Each is one item. They are of type `material`: nothing is handed in, so nothing counts them. A document
// learners write in is `practice`, as everything they hand in is (lib/itemKind.ts).

export type At = { classId: string; className: string; topicId: string | null; due?: number | null };
type Task = { title: string; instructions: string; content: JSONContent };

/** The item goes last: until its task is in, it isn't in the class at all. */
async function put(at: At, title: string, more: Partial<Item> & { tool: ToolAlone; type: Item['type'] }, task?: Task, id?: string): Promise<string> {
  const items = collection(db, 'classes', at.classId, 'items'), ref = id ? doc(items, id) : doc(items);
  const order = (await getDocs(items)).docs.reduce((m, d) => Math.max(m, (d.data().order as number) ?? 0), -1) + 1;
  const taskId = task ? await addTask(at.classId, ref.id, 0, 'task', task) : '';
  try {
    await setDoc(ref, { topicId: at.topicId, title: title.trim().slice(0, 120) || 'Untitled', order, hidden: false, locked: false, taskCount: task ? 1 : 0, ...more, ...(at.due && more.type !== 'material' ? { due: at.due } : {}), createdAt: serverTimestamp() });
  } catch (e) {
    if (taskId) await deleteDoc(taskRef(at.classId, ref.id, taskId)).catch(() => {});
    throw e;
  }
  return ref.id;
}
const said = (words: string) => Object.assign(new Error(words), { said: words });

// ------------------------------------------------------------------ a Collab document
/** What learners do with it, and who writes together. */
export type DocWay = { role: DocRole; scope: CollabAttrs['scope'] };
export const DOC_WAY: DocWay = { role: 'view', scope: 'class' };
/** They write or suggest in it, so they hand it in and it can have a date. */
export const docWrites = (role: DocRole) => role === 'edit' || role === 'suggest';
export const modesOf = (role: DocRole) => modesFor(role).filter((m) => m !== 'view' || role === 'view');
/** The words in a document now, its tabs too: what each group's or learner's own copy begins with. */
export async function wordsOf(docKey: string): Promise<JSONContent | null> {
  const [{ readState }, { allTabsJSON }, Y, { yXmlFragmentToProsemirrorJSON }] = await Promise.all([import('../collab/provider'), import('../collab/tabs'), import('yjs'), import('y-prosemirror')]);
  const state = await readState(docKey, true);
  if (!state) return null;
  const y = new Y.Doc();
  Y.applyUpdate(y, state);
  return JSON.parse(JSON.stringify(allTabsJSON(y, (f) => yXmlFragmentToProsemirrorJSON(f)))) as JSONContent;
}
/** Only its owner can give a document: the class's learners get exactly the access chosen, and taking the item out of the
 *  class takes the access away again (functions/learning/lesson-deleted.js). */
export async function giveDoc(d: SharedDoc, way: DocWay, at: At): Promise<string> {
  const writes = docWrites(way.role), scope = writes ? way.scope : 'class', modes = modesOf(way.role), whole = scope === 'class', docKey = whole ? d.docKey : newId() + newId();
  const kept = doc(registryCol(at.classId), docKey), there = whole ? await getDoc(kept) : null, start = whole ? null : await wordsOf(d.docKey);
  if (there?.exists() && [...((there.data().modes as string[]) ?? [])].sort().join() !== [...modes].sort().join())
    throw said(`“${d.title}” is in this class already, and learners can do something else with it there. Choose the same here, or take it out of the class first.`);
  const text = start ? JSON.stringify(start) : '';
  if (text.length > 400_000) throw said('This document is too long to make a copy for each group or learner. Choose “The whole class”, or make a shorter document.');
  if (!there?.exists()) await setDoc(kept, { title: d.title, kind: 'doc', scope, groupSet: '', modes, fileDoc: whole ? d.id : '', start: text, textSize: d.textSize ?? null, ...(whole ? { before: d.classes?.[at.classId]?.role ?? null } : {}), updatedAt: serverTimestamp() });
  try {
    if (whole) await noteClass(d, at.classId, at.className, way.role);
    const attrs = { ...newCollab().attrs, docKey, title: d.title, scope, modes, display: 'full', start, fileDoc: whole ? d.id : '', textSize: d.textSize ?? null, alone: true };
    // Everyone in one document: there is nothing of one learner’s to mark, so it is only handed in.
    const hand = writes ? [{ type: 'upload', attrs: { id: newId(), kinds: ['documents'], maxFiles: 1, maxMB: 5, shrink: false, note: '', doc: true, ...(scope === 'class' ? { noCorrectAnswer: true } : {}) } }] : [];
    return await put(at, d.title, { type: writes ? 'practice' : 'material', tool: 'doc', docKey }, { title: d.title, instructions: '', content: { type: 'doc', content: [{ type: 'collab', attrs }, ...hand, { type: 'paragraph' }] } });
  } catch (e) {
    if (!there?.exists()) {
      const was = d.classes?.[at.classId];
      await Promise.all([deleteDoc(kept), whole ? updateDoc(doc(db, 'sharedDocs', d.id), { [`classes.${at.classId}`]: was ?? deleteField() }) : null]).catch(() => {});
    }
    throw e;
  }
}

// ------------------------------------------------------------------ a link
export type LinkGiven = { url: string; title: string; about: string };
/** A YouTube video plays on a page of the class, in the one player. Anything else opens in a new tab. */
export async function giveLink(l: LinkGiven, at: At): Promise<string> {
  const url = linkUrl(l.url), about = l.about.trim().slice(0, 200);
  if (!url) throw said('This address doesn’t work. Copy it again from the page. It starts with https://');
  if (!youtubeId(url)) return put(at, l.title, { type: 'material', tool: 'link', link: { url, about } });
  const id = await saveLink(at.classId, url, { title: l.title, video: true });
  return put(at, l.title, { type: 'material', tool: 'link', video: true, link: { url, about } }, { title: l.title, instructions: about, content: { type: 'doc', content: [{ type: 'media', attrs: { media: id, archiveId: '', kind: 'video', title: l.title, scriptMode: 'karaoke', plays: 0 } }, { type: 'paragraph' }] } });
}

// ------------------------------------------------------------------ a recording or a video
export async function giveMedia(item: ArchiveItem, uid: string, script: boolean, at: At): Promise<string> {
  const { nodeId: _id, ...task } = await mediaTask(item, uid, at.classId), [node, ...rest] = task.content.content!;
  void _id;
  return put(at, item.name, { type: 'material', tool: 'media', video: item.kind === 'video' }, { ...task, instructions: '', content: { type: 'doc', content: [{ ...node, attrs: { ...node.attrs, scriptMode: script ? 'karaoke' : 'none' } }, ...rest] } });
}

// ------------------------------------------------------------------ a note, a question
export const giveNote = (note: JSONContent, at: At) => put(at, noteTitle(note), { type: 'material', tool: 'note', note: cleanNote(note) });
export const giveAsk = (a: Ask, at: At) => { const ask = cleanAsk(a); return put(at, ask.q, { type: 'material', tool: 'ask', ask }); };

// ------------------------------------------------------------------ a survey
/** Where a survey is in a class, of the things it was asked through: on its own, only in a lesson, or gone. What can't be read just now counts as there. */
export async function surveyIn(classId: string, items: string[]): Promise<'own' | 'lesson' | ''> {
  const all = await Promise.all(items.map((i) => getDoc(doc(db, 'classes', classId, 'items', i)).then((x) => (!x.exists() ? '' : x.get('type') === 'material' ? 'own' : 'lesson'), () => 'own' as const)));
  return all.includes('own') ? 'own' : all.includes('lesson') ? 'lesson' : '';
}
/** The class is asked, then the survey stands in it. Whether it may be asked (its size, the organisation's limit) is for the
 *  server to say, so nothing is put in a class that can't answer. The item says which survey it is, never what was answered. */
export async function giveSurvey(id: string, at: At): Promise<string> {
  const { form, when: _when, ...held } = await takeSurvey(id), kept = await getDoc(doc(db, 'surveys', id)).catch(() => null), state = kept?.exists() ? (kept.data() as SurveyState) : null, round = roundNow(state), open = openNow(round);
  void _when;
  const itemId = doc(collection(db, 'classes', at.classId, 'items')).id;
  // Opening it again would open it for everybody it was sent to before.
  if ((round?.count || round?.hidden) && !open) throw said(`“${held.title}” is closed. ${round.final ? 'Choose Ask again under its Answers in Surveys' : 'Open the survey again in Surveys, or ask again there'}. Then add the survey here.`);
  try {
    // Until somebody has answered, it goes out as it is now: with names or anonymous may have changed since it was opened.
    if (!open || !round?.count) await desk(id, 'start');
    // Through this item: hiding, locking or deleting it stops the class's answers, unless it was asked another way too.
    await desk(id, 'to', { classes: [...new Set([...Object.keys(state?.to.classes ?? {}), at.classId])], via: { classId: at.classId, itemId } });
  } catch (e) { throw said(whyNot(e, `We couldn’t ask ${at.className}. Check your connection and try again.`)); }
  return put(at, held.title, { type: 'material', tool: 'survey', survey: { ...held, n: questionsOf(form!).length } }, undefined, itemId);
}
