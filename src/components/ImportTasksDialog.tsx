import { ClassRows, ClassSelect } from './ClassPick';
import { usePhone } from '../lib/useMedia';
import { useBackCloses } from '../lib/touch';
import { UiIcon } from './UiIcon';
import { DestinationPicker } from './WorkWindows';
import { WinActions, Window } from './Window';
import { GROUP_ONE, groupOf } from '../lib/itemKind';
import { NSelect } from './Select';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, getDocs, orderBy, query } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { allTeacherClasses } from '../lib/coteach';
import { copyTasks, hasCollab, type CollabCopy } from '../lib/copy';
import { tasksCol } from '../lib/tasks';
import { theme } from '../lib/themes';
import type { ClassDoc } from '../lib/classes';
import { CollabChoice } from './CollabChoice';
import { copying, NOT_COPIED, setJob } from '../lib/fileJobs';

type T = { id: string; title: string; instructions: string; kind?: string; content?: unknown; hidden?: boolean };

// "+ From another lesson": copy tasks in from any lesson in any of your classes. The window closes at once and the copying goes
// on in the panel. `onStart` keeps the place the tasks are for, and gives what puts them there.
export function ImportTasksDialog({ classId, itemId, title, onClose, onStart, take }: { classId: string; itemId: string; /** The lesson they go into. */ title: string; onClose: () => void; onStart: () => (ids: string[]) => Promise<void>;
  /** They go somewhere else than a lesson (a message): what it says, which tasks fit there, and what takes them. The window waits for it. */
  take?: { hint: string; empty: string; fits: (content: unknown) => boolean; use: (fromClass: string, fromItem: string, ids: string[]) => Promise<void> } }) {
  const [taking, setTaking] = useState(false);
  const { user } = useAuth(), navigate = useNavigate();
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  const [fromClass, setFromClass] = useState(classId);
  const [lessons, setLessons] = useState<{ id: string; title: string; type: string }[]>([]);
  const [looked, setLooked] = useState(false); // the class's lessons have come
  const [fromItem, setFromItem] = useState('');
  const [tasks, setTasks] = useState<T[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [collab, setCollab] = useState<CollabCopy>('copy');
  const [err, setErr] = useState('');
  // On a phone one thing is chosen at a time: the class, its lesson, then the tasks.
  const phone = usePhone(), [step, setStep] = useState<'class' | 'lesson' | 'tasks'>('class');
  const stepBack = () => setStep(step === 'tasks' ? 'lesson' : 'class');
  useBackCloses(phone && step !== 'class' && step, stepBack);

  // From a message there is no class to start in: the first one.
  const show = (all: ClassDoc[]) => { setClasses(all); setFromClass((c) => c || (all[0]?.id ?? '')); if (!all.length) setLooked(true); };
  useEffect(() => {
    if (!user) return;
    allTeacherClasses(user.uid).then((all) => show(all.filter((c) => c.status !== 'deleted').sort((a, b) => (a.id === classId ? -1 : b.id === classId ? 1 : a.name.localeCompare(b.name)))));
  }, [user, classId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    setLessons([]);
    setLooked(false);
    setFromItem('');
    if (!fromClass) return;
    getDocs(collection(db, 'classes', fromClass, 'items'))
      .then((s) => {
        const list = s.docs.filter((d) => d.data().type !== 'material').map((d) => ({ id: d.id, title: String(d.data().title ?? 'Untitled'), type: String(d.data().type ?? 'lesson'), order: Number(d.data().order ?? 0) })).sort((a, b) => a.order - b.order);
        setLessons(list);
        setLooked(true);
        setFromItem(list.find((l) => l.id !== itemId)?.id ?? list[0]?.id ?? '');
      })
      .catch(() => { setLooked(true); setErr('We couldn’t open the lessons in that class.'); });
  }, [fromClass, itemId]);
  useEffect(() => {
    setTasks(null);
    setPicked([]);
    if (!fromItem) return;
    getDocs(query(tasksCol(fromClass, fromItem), orderBy('order')))
      .then((s) => setTasks(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) })).filter((t) => t.kind !== 'section' && (!take || take.fits(t.content)))))
      .catch(() => setTasks([]));
  }, [fromClass, fromItem]); // eslint-disable-line react-hooks/exhaustive-deps

  const chosen = useMemo(() => (tasks ?? []).filter((t) => picked.includes(t.id)), [tasks, picked]);
  const withCollab = chosen.some((t) => hasCollab(t.content));
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function use() {
    setTaking(true); setErr('');
    try { await take!.use(fromClass, fromItem, chosen.map((t) => t.id)); onClose(); }
    catch (e) { console.error(e); setTaking(false); setErr('We couldn’t copy the tasks just now. Check your connection and try again.'); }
  }
  function go() {
    if (take) return void use();
    const put = onStart(), from = lessons.find((l) => l.id === fromItem)?.title ?? 'another lesson';
    let made: string[] = [];
    void copying(chosen.length === 1 ? chosen[0].title || 'Untitled task' : `${chosen.length} tasks from “${from}”`, async (at) => {
      made = await copyTasks(fromClass, fromItem, chosen.map((t) => t.id), classId, itemId, fromClass === classId && fromItem === itemId ? ' (copy)' : '', collab, at);
      await put(made);
      return made[0];
    }, (id, job) => setJob(job, { says: `In “${title}”`, open: () => navigate(`/class/${classId}/lesson/${itemId}?task=${id}`) }), NOT_COPIED);
    onClose();
  }

  return (
    <Window steady title="From another lesson" label="From another lesson" size="md" className="it-dialog" onClose={onClose} contained>
      <span className="hint">{take?.hint ?? 'Copy tasks from any lesson or self-practice in your classes. Their pictures, sounds and answer keys come too.'}</span>
        {phone && step !== 'class' && <button type="button" className="it-back" onClick={stepBack}><UiIcon name="back" size={18} /><span>{step === 'tasks' ? lessons.find((l) => l.id === fromItem)?.title : classes.find((c) => c.id === fromClass)?.name}</span></button>}
        {phone && step === 'class' && <ClassRows classes={classes} picked={[]} label="Classes" onPick={(id) => { setFromClass(id); setStep('lesson'); }} />}
        {phone && step === 'class' && looked && !classes.length && <span className="hint">No classes yet. Make a class and its lessons will be here.</span>}
        {phone && step === 'lesson' && <DestinationPicker opens label="Lessons" loading={!looked} empty="No lessons in this class yet." selected="" items={lessons.map((l) => ({ id: l.id, label: l.title, icon: 'lessonF2f', detail: GROUP_ONE[groupOf(l.type)] + (l.id === itemId && fromClass === classId ? ' · this lesson' : '') }))} onSelect={(id) => { setFromItem(id); setStep('tasks'); }} />}
        {!phone && <div className="it-pick">
          <label className="field">
            Class
            <ClassSelect value={fromClass} classes={classes} note={(c) => (c.id === classId ? 'this class' : undefined)} onChange={setFromClass} />
          </label>
          <label className="field">
            Lesson
            <NSelect value={fromItem} onChange={(e) => setFromItem(e.target.value)} disabled={!lessons.length}>
              {lessons.map((l) => (
                <option key={l.id} value={l.id}>
                  {GROUP_ONE[groupOf(l.type)]} · {l.title}
                  {l.id === itemId && fromClass === classId ? ' (this lesson)' : ''}
                </option>
              ))}
            </NSelect>
          </label>
        </div>}
        {(!phone || step === 'tasks') && <div className="it-list" style={{ ['--accent' as string]: theme(classes.find((c) => c.id === fromClass)?.themeColor).accent }}>
          {tasks === null ? (
            <span className="hint">{!classes.some((c) => c.id === fromClass) ? 'Choose a class first.' : lessons.length || !looked ? 'Reading the tasks…' : 'No lessons in this class.'}</span>
          ) : tasks.length === 0 ? (
            <span className="hint">{take?.empty ?? 'This lesson has no tasks yet.'}</span>
          ) : (
            <>
              <label className="it-row it-all">
                <input type="checkbox" checked={picked.length === tasks.length} onChange={(e) => setPicked(e.target.checked ? tasks.map((t) => t.id) : [])} />
                <span>All tasks</span>
              </label>
              {tasks.map((t, i) => (
                <label key={t.id} className={'it-row' + (picked.includes(t.id) ? ' on' : '')}>
                  <input type="checkbox" checked={picked.includes(t.id)} onChange={() => toggle(t.id)} />
                  <span className="it-n">{i + 1}</span>
                  <span className="it-t">
                    <b>{t.title || 'Untitled task'}</b>
                    {t.instructions && <span className="hint">{t.instructions}</span>}
                  </span>
                  {hasCollab(t.content) && <span className="ld-tag">Shared document</span>}
                  {t.hidden && <span className="ld-tag">Hidden</span>}
                </label>
              ))}
            </>
          )}
        </div>}
        {withCollab && !take && <CollabChoice value={collab} onChange={setCollab} />}
        {err && <span className="error">{err}</span>}
        <WinActions>
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={!chosen.length || taking} onClick={go}>
            {taking ? 'Copying…' : chosen.length > 1 ? `Copy ${chosen.length} tasks` : 'Copy'}
          </button>
        </WinActions>
    </Window>
  );
}
