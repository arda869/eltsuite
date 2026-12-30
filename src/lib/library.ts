import { useEffect, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import type { CollabAttrs } from '../collab/CollabTask';
import type { ClassDoc } from './classes';
import { allTeacherClasses } from './coteach';
import { db } from './firebase';

// Every task and every shared document in all the teacher's classes, read once for the start pages, My Files and People.
// Apart from the pages that show them (pages/ArchiveLibrary.tsx), so a list needn't fetch every editor.

type Node = { type?: string; attrs?: Record<string, unknown>; content?: Node[]; text?: string };
export type LibTask = { id: string; title: string; instructions: string; classId: string; className: string; itemId: string; itemTitle: string; itemType: string; content?: Node; updated: number; kinds: string[] };
export type LibDoc = { key: string; title: string; kind: 'doc' | 'slides'; scope: string; classId: string; className: string; updated: number; uses: LibTask[]; attrs?: Partial<CollabAttrs> };
type Lib = { classes: ClassDoc[]; tasks: LibTask[]; docs: LibDoc[] };

const ms = (v: unknown) => (v as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
const LABEL: Record<string, string> = { gap: 'Gaps', mcq: 'Choices', match: 'Matching', media: 'Sound or video', collab: 'Shared document', drawboard: 'Board', upload: 'File upload', image: 'Pictures', writing: 'Writing', board: 'Message board' };
function kindsOf(n?: Node, out = new Set<string>()) {
  if (!n) return out;
  if (n.type === 'collab') out.add(n.attrs?.kind === 'slides' ? 'Shared slides' : 'Shared document');
  else if (n.type && LABEL[n.type]) out.add(LABEL[n.type]);
  n.content?.forEach((c) => kindsOf(c, out));
  return out;
}
function collabsOf(n?: Node, out: Node[] = []) {
  if (!n) return out;
  if (n.type === 'collab') out.push(n);
  n.content?.forEach((c) => collabsOf(c, out));
  return out;
}

let cache: Promise<Lib> | null = null;
export function loadLibrary(uid: string, fresh = false): Promise<Lib> {
  if (cache && !fresh) return cache;
  cache = (async () => {
    const classes = (await allTeacherClasses(uid)).filter((c) => c.status !== 'deleted');
    const tasks: LibTask[] = [];
    const docs: LibDoc[] = [];
    await Promise.all(
      classes.map(async (c) => {
        const [items, reg] = await Promise.all([getDocs(collection(db, 'classes', c.id, 'items')).catch(() => null), getDocs(collection(db, 'classes', c.id, 'collabs')).catch(() => null)]);
        await Promise.all(
          (items?.docs ?? []).filter((it) => it.data().type !== 'material').map(async (it) => {
            const ts = await getDocs(collection(db, 'classes', c.id, 'items', it.id, 'tasks')).catch(() => null);
            for (const t of ts?.docs ?? []) {
              const d = t.data();
              if (d.kind === 'section') continue;
              tasks.push({ id: t.id, title: String(d.title || 'Untitled task'), instructions: String(d.instructions || ''), classId: c.id, className: c.name, itemId: it.id, itemTitle: String(it.data().title || 'Untitled'), itemType: String(it.data().type || 'lesson'), content: d.content, updated: ms(d.updatedAt) || ms(d.createdAt), kinds: [...kindsOf(d.content)] });
            }
          }),
        );
        for (const r of reg?.docs ?? []) {
          const d = r.data();
          docs.push({ key: r.id, title: String(d.title || 'Shared document'), kind: d.kind === 'slides' ? 'slides' : 'doc', scope: String(d.scope || 'class'), classId: c.id, className: c.name, updated: ms(d.updatedAt), uses: [] });
        }
      }),
    );
    // Where each document is used, and the settings of the block that uses it.
    for (const t of tasks)
      for (const n of collabsOf(t.content)) {
        const key = String(n.attrs?.docKey ?? '');
        let d = docs.find((x) => x.key === key && x.classId === t.classId) ?? docs.find((x) => x.key === key);
        if (!d && key) docs.push((d = { key, title: String(n.attrs?.title || 'Shared document'), kind: n.attrs?.kind === 'slides' ? 'slides' : 'doc', scope: String(n.attrs?.scope || 'class'), classId: t.classId, className: t.className, updated: t.updated, uses: [] }));
        if (d) {
          d.uses.push(t);
          d.attrs ??= n.attrs as Partial<CollabAttrs>;
        }
      }
    tasks.sort((a, b) => b.updated - a.updated);
    docs.sort((a, b) => b.updated - a.updated);
    return { classes, tasks, docs };
  })();
  cache.catch(() => (cache = null));
  return cache;
}

export function useLibrary(uid?: string) {
  const [lib, setLib] = useState<Lib | null>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!uid) return;
    loadLibrary(uid, n > 0).then(setLib, () => setLib({ classes: [], tasks: [], docs: [] }));
  }, [uid, n]);
  return { lib, reload: () => setN((x) => x + 1) };
}
