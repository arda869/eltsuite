import { useEffect, useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { allTeacherClasses } from '../lib/coteach';
import { tasksCol } from '../lib/tasks';
import { theme } from '../lib/themes';
import type { ImportedTask } from '../lib/textformat';
import { HUB_ACTIVITIES, type HubActivity } from '../resourceHub/catalog';
import { usePublishedHubResources } from '../resourceHub/usePublishedHubResources';
import { learnerParts, tasksFor } from '../resourceHub/resourceTasks';
import { TaskRenderer } from './TaskRenderer';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { UiIcon } from './UiIcon';

// Find a task to add in the Add a task window: one search across every lesson in the teacher's
// classes and the Resource Hub, or the classes listed one by one (From my classes). Choosing a
// result shows it beside the list, as learners would see it, before anything is added.

export type FoundTask =
  | { kind: 'class'; classId: string; itemId: string; taskId: string; title: string }
  | { kind: 'hub'; tasks: ImportedTask[]; title: string; activity: HubActivity };

type Row = { key: string; preview?: string; title: string; instructions: string; where: string; text: string; content: JSONContent | null; accent?: string; found: FoundTask };
type Lesson = { id: string; title: string; type: string; tasks: Row[] };
type Klass = { id: string; name: string; level: string; accent: string; lessons: Lesson[] };

const TYPE: Record<string, string> = { lesson: 'Lesson', homework: 'Homework', exam: 'Exam', practice: 'Practice' };
const textOf = (node: JSONContent | null | undefined, out: string[] = []): string[] => {
  if (!node || out.join(' ').length > 600) return out;
  if (node.text) out.push(node.text);
  for (const child of node.content ?? []) textOf(child, out);
  return out;
};
const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();

// Every task in the teacher's classes, read once and kept for a minute, so moving between Search and
// From my classes (or opening the window again) doesn't read it all again.
const cache = new Map<string, Promise<Klass[]>>();
function loadClasses(uid: string): Promise<Klass[]> {
  if (!cache.has(uid)) {
    window.setTimeout(() => cache.delete(uid), 60_000);
    const p = allTeacherClasses(uid).then(all => Promise.all(all.filter(c => c.status !== 'deleted').sort((a, b) => a.name.localeCompare(b.name)).map(async c => {
      const accent = theme(c.themeColor).accent;
      const items = await getDocs(collection(db, 'classes', c.id, 'items')).catch(() => null);
      const lessons = await Promise.all((items?.docs ?? []).filter(d => d.data().type !== 'flashcards').sort((a, b) => Number(a.data().order ?? 0) - Number(b.data().order ?? 0)).map(async item => {
        const title = String(item.data().title ?? 'Untitled lesson');
        const s = await getDocs(query(tasksCol(c.id, item.id), orderBy('order'))).catch(() => null);
        const tasks: Row[] = (s?.docs ?? []).filter(t => t.data().kind !== 'section').map(t => {
          const d = t.data();
          const content = (d.content as JSONContent | null) ?? null;
          return { key: `${c.id}/${item.id}/${t.id}`, title: String(d.title || 'Untitled task'), instructions: String(d.instructions ?? ''), where: `${c.name} · ${title}`, text: textOf(content).join(' '), content, accent, found: { kind: 'class', classId: c.id, itemId: item.id, taskId: t.id, title: String(d.title || 'Untitled task') } };
        });
        return { id: item.id, title, type: String(item.data().type ?? 'lesson'), tasks };
      }));
      return { id: c.id, name: c.name, level: c.level ?? '', accent, lessons };
    })));
    p.catch(() => cache.delete(uid));
    cache.set(uid, p);
  }
  return cache.get(uid)!;
}

function useHubRows(): Row[] | null {
  const published = usePublishedHubResources();
  return useMemo(() => {
    if (published.items === null) return null;
    const items = published.items ?? [];
    const builtIn = HUB_ACTIVITIES.filter(item => item.id === 'otp-002' && !items.some(p => p.id === item.id));
    return [...builtIn, ...items].filter(a => a.status === 'ready').map(a => {
      const tasks = tasksFor(a, new Set(learnerParts(a).map(p => p.id)));
      // The preview shows the first part learners see (teacher notes come first and stay private).
      const first = tasks.find(t => t.kind !== 'section' && !t.hidden && !!t.content?.content?.length) ?? tasks.find(t => t.kind !== 'section');
      return { key: 'hub/' + a.id, preview: first ? `First part: ${first.title}` : undefined, title: a.title, instructions: first?.instructions ?? '', where: ['Resource Hub', a.level, a.focus].filter(Boolean).join(' · '), text: [a.focus, a.interaction, ...a.tags, ...tasks.map(t => t.title)].join(' '), content: first?.content ?? null, found: { kind: 'hub', tasks, title: a.title, activity: a } } satisfies Row;
    });
  }, [published.items]);
}

/** Search (mode 'search') or browse the classes (mode 'browse'). `classes` false: the Resource Hub only. */
export function TaskFinder({ mode, classes: withClasses, here, picked, onPick }: { mode: 'search' | 'browse'; classes: boolean; here?: { classId: string; itemId: string }; picked: FoundTask | null; onPick: (f: FoundTask | null) => void }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<Klass[] | null>(withClasses ? null : []);
  const [error, setError] = useState('');
  const hub = useHubRows();
  const [q, setQ] = useState('');
  const [openClass, setOpenClass] = useState<string | null>(null);
  const [openLesson, setOpenLesson] = useState<string | null>(null);
  useEffect(() => {
    if (!withClasses || !user) return;
    let live = true;
    loadClasses(user.uid).then(list => { if (live) setClasses(list); }, () => { if (live) { setClasses([]); setError('We couldn’t open your classes just now. Check your connection and try again.'); } });
    return () => { live = false; };
  }, [withClasses, user]);
  const classRows = useMemo(() => (classes ?? []).flatMap(c => c.lessons.flatMap(l => l.tasks)), [classes]);
  const words = fold(q).split(/\s+/).filter(Boolean);
  const match = (r: Row) => words.every(w => fold([r.title, r.instructions, r.where, r.text].join(' ')).includes(w));
  const rank = (r: Row) => words.filter(w => fold(r.title).includes(w)).length;
  const sorted = (rows: Row[]) => rows.filter(match).sort((a, b) => rank(b) - rank(a)).slice(0, 40);
  const foundClass = words.length ? sorted(classRows) : [];
  const foundHub = words.length ? sorted(hub ?? []) : [];
  const all = [...classRows, ...(hub ?? [])];
  const pickedRow = picked ? all.find(r => keyOf(r.found) === keyOf(picked)) ?? null : null;
  const loading = (withClasses && classes === null) || hub === null;

  const row = (r: Row, showWhere = true) => (
    <button key={r.key} type="button" className={'tf-row' + (pickedRow?.key === r.key ? ' on' : '')} aria-pressed={pickedRow?.key === r.key} onClick={() => onPick(r.found)} style={r.accent ? { ['--cc' as string]: r.accent } : undefined}>
      <UiIcon name={r.found.kind === 'hub' ? 'bank' : 'task'} size={18} />
      <span><strong>{r.title}</strong>{showWhere && <small>{r.where}</small>}</span>
    </button>
  );

  let list;
  if (mode === 'search') {
    list = <>
      <label className="tf-search">
        <UiIcon name="search" size={16} />
        <input type="search" autoFocus value={q} onChange={e => { setQ(e.target.value); onPick(null); }} placeholder={withClasses ? 'Search your classes and the Resource Hub' : 'Search the Resource Hub'} aria-label={withClasses ? 'Search your classes and the Resource Hub' : 'Search the Resource Hub'} />
      </label>
      {!words.length ? <p className="hint">{withClasses ? 'Type a few words from a task’s title, instruction or text. Every lesson in your classes and the Resource Hub are searched.' : 'Type a few words to find an activity.'}</p>
        : loading && !foundClass.length && !foundHub.length ? <p className="hint">Searching…</p>
        : !foundClass.length && !foundHub.length ? <p className="hint">Nothing matches “{q.trim()}”. Try fewer or other words.</p>
        : <div className="tf-results">
          {withClasses && !!foundClass.length && <section aria-label="From my classes"><h4>From my classes</h4>{foundClass.map(r => row(r))}</section>}
          {!!foundHub.length && <section aria-label="Resource Hub"><h4>Resource Hub</h4>{foundHub.map(r => row(r))}</section>}
        </div>}
    </>;
  } else {
    const c = classes?.find(x => x.id === openClass);
    const l = c?.lessons.find(x => x.id === openLesson);
    list = <>
      <nav className="tf-path" aria-label="Where you are">
        <button type="button" className={!c ? 'on' : ''} onClick={() => { setOpenClass(null); setOpenLesson(null); onPick(null); }}>My classes</button>
        {c && <><span aria-hidden="true">›</span><button type="button" className={!l ? 'on' : ''} onClick={() => { setOpenLesson(null); onPick(null); }}>{c.name}</button></>}
        {l && <><span aria-hidden="true">›</span><span className="on">{l.title}</span></>}
      </nav>
      {classes === null ? <p className="hint">Opening your classes…</p>
        : !c ? (classes.length ? <div className="tf-results">{classes.map(k => <button key={k.id} type="button" className="tf-row" style={{ ['--cc' as string]: k.accent }} onClick={() => setOpenClass(k.id)}><i className="tf-dot" /><span><strong>{k.name}</strong><small>{[k.level, `${k.lessons.length} ${k.lessons.length === 1 ? 'lesson' : 'lessons'}`].filter(Boolean).join(' · ')}</small></span><span aria-hidden="true">›</span></button>)}</div> : <p className="hint">No classes yet. Your classes’ lessons appear here once you make a class.</p>)
        : !l ? (c.lessons.length ? <div className="tf-results">{c.lessons.map(x => <button key={x.id} type="button" className="tf-row" onClick={() => setOpenLesson(x.id)}><UiIcon name="task" size={18} /><span><strong>{x.title}{here && here.classId === c.id && here.itemId === x.id ? ' (this lesson)' : ''}</strong><small>{TYPE[x.type] ?? 'Lesson'} · {x.tasks.length} {x.tasks.length === 1 ? 'task' : 'tasks'}</small></span><span aria-hidden="true">›</span></button>)}</div> : <p className="hint">No lessons in this class yet.</p>)
        : (l.tasks.length ? <div className="tf-results">{l.tasks.map(r => row(r, false))}</div> : <p className="hint">This lesson has no tasks yet.</p>)}
    </>;
  }

  return (
    <div className="tf">
      <div className="tf-list">{list}{error && <p className="hint" role="alert">{error}</p>}</div>
      <aside className="tf-preview" aria-label="Preview">
        {pickedRow ? <>
          <span className="tf-preview__where">{pickedRow.where}</span>
          <h4 className="tf-preview__title">{pickedRow.title}</h4>
          {pickedRow.found.kind === 'hub' && pickedRow.preview && <span className="tf-preview__part">{pickedRow.preview}</span>}
          {pickedRow.instructions && <p className="tf-preview__instr">{pickedRow.instructions}</p>}
          <div className="tf-preview__body">
            {pickedRow.content ? <LocalActivityMode.Provider value={true}><TaskRenderer content={pickedRow.content} responses={{}} disabled teacher classId={pickedRow.found.kind === 'class' ? pickedRow.found.classId : ''} /></LocalActivityMode.Provider> : <p className="hint">This task has no preview, but it copies in whole.</p>}
          </div>
        </> : <p className="hint tf-preview__empty">Choose a task to see it here before you add it.</p>}
      </aside>
    </div>
  );
}

export const keyOf = (f: FoundTask) => (f.kind === 'class' ? `${f.classId}/${f.itemId}/${f.taskId}` : 'hub/' + f.activity.id);
