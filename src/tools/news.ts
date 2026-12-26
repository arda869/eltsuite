import { useEffect, useState } from 'react';
import { asHandedIn, type Versioned } from '../lib/versions';
import { collection, getCountFromServer, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isMarked, type NeedsAnswer } from '../lib/needs';
import type { SharedDoc } from '../lib/sharedDocs';
import { usesOf, type ToolKind, type UsedIn } from './model';

// What has happened to a writing task or a conversation since it went into a lesson, for the list on the start page:
// “Demo class, 9 texts to read”, “Demo class, 9 of 12 have talked”. Read once when the list opens.

const texts = (n: number) => `${n} ${n === 1 ? 'text' : 'texts'}`;
export type WriteCount = { waiting: number; given: number };
/** How many texts wait for the teacher in one lesson, and how many have been given back. */
export async function countTexts(use: UsedIn): Promise<WriteCount> {
  const s = await getDocs(query(collection(db, 'classes', use.classId, 'answers'), where('taskId', '==', use.taskId)));
  const out = { waiting: 0, given: 0 };
  for (const a of s.docs.map((x) => asHandedIn(x.data() as NeedsAnswer & Versioned))) {
    if (!a.checked || !a.toMark?.includes(use.nodeId)) continue;
    // Sent again after feedback: it waits once more.
    if (isMarked(a.marks?.[use.nodeId]) && a.corrections?.[use.nodeId]?.status !== 'resubmitted') out.given++; else out.waiting++;
  }
  return out;
}
export const writeLine = (name: string, c: WriteCount) => (c.waiting ? `${name}, ${texts(c.waiting)} to read` : c.given ? `${name}, all given back` : '');
export const sayLine = (name: string, c: WriteCount) => (c.waiting ? `${name}, ${c.waiting} to check` : c.given ? `${name}, all sent back` : '');
/** How many of a conversation's learners wait for the teacher to check their feedback. */
async function countChecks(use: UsedIn): Promise<number> {
  return (await getDocs(query(collection(db, 'classes', use.classId, 'feedbackChecks'), where('taskKey', '==', `talk_${use.nodeId}`), where('state', '==', 'waiting')))).size;
}
/** The first lesson where something waits for this file's teacher, with the way there. */
export function useToWait(d: SharedDoc): { to: string; words: string } | null {
  const [found, setFound] = useState<{ to: string; words: string } | null>(null), uses = usesOf(d.used).slice(0, 5), key = uses.map((u) => u.taskId).join();
  useEffect(() => {
    let on = true;
    setFound(null);
    if (d.kind === 'write' || d.kind === 'talk' || d.kind === 'say') void (async () => {
      for (const u of uses) {
        const n = await (d.kind === 'talk' ? countChecks(u) : countTexts(u).then((c) => c.waiting)).catch(() => 0);
        if (!n) continue;
        if (on) setFound(d.kind === 'talk' ? { to: `/ai-conversation/check/${u.classId}/${u.nodeId}`, words: `${n} to check` } : d.kind === 'say' ? { to: `/pronunciation/check/${u.classId}/${u.itemId}/${u.taskId}/${u.nodeId}`, words: `${n} to check` } : { to: `/writing-feedback/read/${u.classId}/${u.itemId}/${u.taskId}/${u.nodeId}`, words: `${texts(n)} to read` });
        return;
      }
    })();
    return () => void (on = false);
  }, [d.id, d.kind, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return found;
}
export async function talkLine(use: UsedIn): Promise<string> {
  const waiting = await countChecks(use).catch(() => 0);
  if (waiting) return `${use.className}, ${waiting} to check`;
  const [sessions, learners] = await Promise.all([getDocs(collection(db, 'classes', use.classId, 'speakingActivities', use.nodeId, 'sessions')), getCountFromServer(collection(db, 'classes', use.classId, 'learners'))]);
  const talked = new Set(sessions.docs.filter((x) => !x.get('preview') && x.get('feedbackState') !== 'silent').map((x) => x.get('uid') as string)).size;
  return talked ? `${use.className}, ${talked} of ${Math.max(talked, learners.data().count)} have talked` : '';
}

/** A line for each file with something to say, by file. The others say where they are used. */
export function useToolNews(docs: SharedDoc[] | null, kind?: ToolKind): Record<string, string> {
  const [lines, setLines] = useState<Record<string, string>>({});
  const mine = kind === 'write' || kind === 'talk' || kind === 'say' ? (docs ?? []).filter((d) => d.kind === kind && usesOf(d.used).length).slice(0, 40) : [];
  const key = mine.map((d) => d.id + usesOf(d.used).map((u) => u.taskId).join()).join('|');
  useEffect(() => {
    let on = true;
    for (const d of mine) void (async () => {
      const uses = usesOf(d.used).slice(0, 5);
      let line = '';
      for (const u of uses) {
        const said = await (kind === 'talk' ? talkLine(u) : countTexts(u).then((c) => (kind === 'say' ? sayLine : writeLine)(u.className, c))).catch(() => '');
        // Texts to read come before anything that is finished.
        if (said && (!line || / to (read|check)$/.test(said))) line = said;
        if (/ to (read|check)$/.test(line)) break;
      }
      if (on && line) setLines((l) => ({ ...l, [d.id]: line }));
    })();
    return () => void (on = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, kind]);
  return lines;
}
