import { useEffect, useState } from 'react';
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
  for (const a of s.docs.map((x) => x.data() as NeedsAnswer)) {
    if (!a.checked || !a.toMark?.includes(use.nodeId)) continue;
    if (isMarked(a.marks?.[use.nodeId])) out.given++; else out.waiting++;
  }
  return out;
}
export const writeLine = (name: string, c: WriteCount) => (c.waiting ? `${name}, ${texts(c.waiting)} to read` : c.given ? `${name}, all given back` : '');
export const sayLine = (name: string, c: WriteCount) => (c.waiting ? `${name}, ${c.waiting} to check` : c.given ? `${name}, all sent back` : '');
export async function talkLine(use: UsedIn): Promise<string> {
  const [sessions, learners] = await Promise.all([getDocs(collection(db, 'classes', use.classId, 'speakingActivities', use.nodeId, 'sessions')), getCountFromServer(collection(db, 'classes', use.classId, 'learners'))]);
  const talked = new Set(sessions.docs.filter((x) => !x.get('preview')).map((x) => x.get('uid') as string)).size;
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
