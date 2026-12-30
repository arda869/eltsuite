import { useEffect, useState } from 'react';
import { asHandedIn, type Versioned } from '../lib/versions';
import { collection, getCountFromServer, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isMarked, type NeedsAnswer } from '../lib/needs';
import type { SharedDoc } from '../lib/sharedDocs';
import { isFeedback, usesOf, type FeedbackKind, type UsedIn } from './model';

// What has happened to a writing or speaking task since it went into a lesson, for AI Language Feedback's list: how many
// wait for the teacher, and where the first ones are. Read once when the list opens.

export type WriteCount = { waiting: number; given: number };
/** How many texts or recordings wait for the teacher in one lesson, and how many have been sent back. */
export async function countTexts(use: Pick<UsedIn, 'classId' | 'taskId' | 'nodeId'>): Promise<WriteCount> {
  const s = await getDocs(query(collection(db, 'classes', use.classId, 'answers'), where('taskId', '==', use.taskId)));
  const out = { waiting: 0, given: 0 };
  for (const a of s.docs.map((x) => asHandedIn(x.data() as NeedsAnswer & Versioned))) {
    if (!a.checked || !a.toMark?.includes(use.nodeId)) continue;
    // Sent again after feedback: it waits once more.
    if (isMarked(a.marks?.[use.nodeId]) && a.corrections?.[use.nodeId]?.status !== 'resubmitted') out.given++; else out.waiting++;
  }
  return out;
}
/** How many of a conversation's learners wait for the teacher to check their feedback. */
async function countChecks(use: Pick<UsedIn, 'classId' | 'nodeId'>): Promise<WriteCount> {
  return { waiting: (await getDocs(query(collection(db, 'classes', use.classId, 'feedbackChecks'), where('taskKey', '==', `talk_${use.nodeId}`), where('state', '==', 'waiting')))).size, given: 0 };
}
async function talkLine(use: UsedIn): Promise<string> {
  const [sessions, learners] = await Promise.all([getDocs(collection(db, 'classes', use.classId, 'speakingActivities', use.nodeId, 'sessions')), getCountFromServer(collection(db, 'classes', use.classId, 'learners'))]);
  const talked = new Set(sessions.docs.filter((x) => !x.get('preview') && x.get('feedbackState') !== 'silent').map((x) => x.get('uid') as string)).size;
  return talked ? `${use.className}, ${talked} of ${Math.max(talked, learners.data().count)} have talked` : '';
}
/** The page where what learners sent is checked. */
export const checkPage = (kind: FeedbackKind, u: Omit<UsedIn, 'className' | 'lesson' | 'at'>) => (kind === 'talk' ? `/language-feedback/conversations/${u.classId}/${u.nodeId}` : `/language-feedback/${kind === 'say' ? 'recordings' : 'texts'}/${u.classId}/${u.itemId}/${u.taskId}/${u.nodeId}`);

/** `waits`: how many to check in all its lessons, and the way to the first. `line`: how it is going, when nothing waits. */
export type ToolNews = { waits: { n: number; to: string } | null; line: string };
async function newsOf(d: SharedDoc, withLine: boolean): Promise<ToolNews> {
  const kind = d.kind as FeedbackKind, uses = usesOf(d.used).slice(0, 5);
  const counts = await Promise.all(uses.map((u) => (kind === 'talk' ? countChecks(u) : countTexts(u)).catch((): WriteCount => ({ waiting: 0, given: 0 }))));
  const n = counts.reduce((sum, c) => sum + c.waiting, 0);
  if (n) return { waits: { n, to: checkPage(kind, uses[counts.findIndex((c) => c.waiting)]) }, line: '' };
  if (!withLine) return { waits: null, line: '' };
  if (kind === 'talk') { for (const u of uses) { const line = await talkLine(u).catch(() => ''); if (line) return { waits: null, line }; } return { waits: null, line: '' }; }
  const done = uses[counts.findIndex((c) => c.given)];
  return { waits: null, line: done ? `${done.className}, all sent back` : '' };
}

/** What waits for the teacher of this file, with the way there. */
export function useToWait(d: SharedDoc): ToolNews['waits'] {
  const [found, setFound] = useState<ToolNews['waits']>(null), key = usesOf(d.used).map((u) => u.taskId).join();
  useEffect(() => {
    let on = true;
    setFound(null);
    if (isFeedback(d.kind) && key) void newsOf(d, false).then((x) => on && setFound(x.waits));
    return () => void (on = false);
  }, [d.id, d.kind, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}

/** For one that stands on its own in a class: where its results are, and how many wait. Null until the task is known. */
export function useAloneResults(kind: FeedbackKind | null, at: { classId: string; itemId: string; taskId: string; nodeId: string } | null): { to: string; n: number } | null {
  const [n, setN] = useState(0), key = kind && at ? `${kind} ${at.classId} ${at.taskId} ${at.nodeId}` : '';
  useEffect(() => {
    let on = true;
    setN(0);
    if (kind && at) void (kind === 'talk' ? countChecks(at) : countTexts(at)).then((c) => on && setN(c.waiting), () => {});
    return () => void (on = false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return kind && at ? { to: checkPage(kind, at), n } : null;
}

const withNews = (docs: SharedDoc[] | null) => (docs ?? []).filter((d) => isFeedback(d.kind) && usesOf(d.used).length).slice(0, 60);
/** Whether the news of all these files has come, so what waits can be counted once and for all. */
export const newsIsIn = (docs: SharedDoc[] | null, news: Record<string, ToolNews>) => !!docs && withNews(docs).every((d) => news[d.id]);
/** The news of each of these files that has any, by file. The others say where they are used. */
export function useToolNews(docs: SharedDoc[] | null): Record<string, ToolNews> {
  const [news, setNews] = useState<Record<string, ToolNews>>({});
  const mine = withNews(docs);
  const key = mine.map((d) => d.id + usesOf(d.used).map((u) => u.taskId).join()).join('|');
  useEffect(() => {
    let on = true;
    for (const d of mine) void newsOf(d, true).then((x) => on && setNews((l) => ({ ...l, [d.id]: x })));
    return () => void (on = false);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return news;
}
