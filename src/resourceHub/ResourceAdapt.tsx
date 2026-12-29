import { useWeekOn } from '../ai/week';
import { ClassRows } from '../components/ClassPick';
import { AiButton } from '../components/AiMark';
import { useEffect, useRef, useState } from 'react';
import { WinActions, Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { db } from '../lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Select } from '../components/Select';
import { useAuth } from '../lib/auth';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { appendTasksFromImport, createLessonFromImport, visibleTaskCount, withOwnDocuments } from '../lib/transfer';
import { tasksCol } from '../lib/tasks';
import type { HubActivity } from './catalog';
import { publishedTasks } from './resourceTasks';
import { adaptedSections, editionChanges, levelChangeSuggested, requestEditionAdaptation, type AdaptReviewValue } from './hubAdapt';
import { AiLive } from '../ai/live/AiLive';
import { useLiveAi, wasStopped } from '../ai/live/run';
import { suiteWork } from '../ai/live/words';
import { HubAdaptReview } from './HubAdaptReview';
import type { HubAdaptSection } from '../../functions/ai/hub-adapt.js';
import { recordResourceMetric } from './usageMetrics';
import { recordAddedToClass } from './hub-state';
import './resourceAdapt.css';
import './hub.css';

export function ResourceAdapt({ activity, onClose, preferredClassId }: { activity: HubActivity; onClose: () => void; preferredClassId?: string }) {
  const weekOn = useWeekOn();
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [lessons, setLessons] = useState<Item[] | null>([]);
  const [changes, setChanges] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');
  const [requestId, setRequestId] = useState('');
  const live = useLiveAi();
  const [working, setBusy] = useState(false), busy = working || live.showing;
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ itemId: string; classId: string; title: string } | null>(null);
  const [draftItemId, setDraftItemId] = useState('');
  // Where the adapted copy goes: a new lesson, or the end of a lesson the class already has.
  const [where, setWhere] = useState<'new' | 'existing'>('new');
  // Every published activity is adapted by changing its words (tracker 3.07).
  const sections = (activity.editorSections ?? []) as HubAdaptSection[];
  const [made, setReview] = useState<AdaptReviewValue | null>(null), review = live.showing ? null : made;
  const [kept, setKept] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    let active = true;
    allTeacherClasses(user.uid).then(rows => { if (active) { const available = rows.filter(row => row.status === 'active' && canEdit(row, user.uid)); setClasses(available); const preferred = available.find(row => row.id === preferredClassId); if (preferred) { setClassId(current => current || preferred.id); if (levelChangeSuggested(activity.level, preferred.level)) setChanges(current => current.length ? current : ['level']); } } })
      .catch(() => { if (active) { setClasses([]); setError('We couldn’t load your classes. Check your connection and try again.'); } });
    return () => { active = false; };
  }, [user, preferredClassId]);

  useEffect(() => {
    setLessonId('');
    if (!classId) { setLessons([]); return; }
    let active = true;
    setLessons(null);
    getDocs(collection(db, 'classes', classId, 'items')).then(snapshot => {
      if (active) setLessons(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Item)).filter(item => item.type === 'lesson').sort((a, b) => a.order - b.order));
    }).catch(() => { if (active) { setLessons([]); setError('We couldn’t load this class’s lessons. You can still use the class details.'); } });
    return () => { active = false; };
  }, [classId]);


  // On a phone the review sits under the choices: bring it into view when it arrives, so the teacher
  // reads the changes before the button that adds them. Beside the choices (a laptop) it is already there.
  const reviewBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = reviewBox.current, frame = box?.closest('.wn-body')?.getBoundingClientRect();
    if (!box || !frame || !review) return;
    const top = box.getBoundingClientRect().top;
    if (top < frame.top || top > frame.bottom - 120) box.scrollIntoView({ block: 'start' });
  }, [review]);

  const selectedClass = classes?.find(row => row.id === classId);
  const changeRequest = (next: string[], custom: string, classChoice = classId) => {
    if (draftItemId) { setError('Finish adding the saved draft to its class before you change your request.'); return; }
    // A new class with a different level starts with “Make it B1” chosen; its own level is in the chip.
    const chosen = classes?.find(row => row.id === classChoice);
    const levelled = classChoice !== classId ? (levelChangeSuggested(activity.level, chosen?.level) ? [...new Set(['level', ...next])] : next.filter(id => id !== 'level')) : next;
    setChanges(levelled); setInstruction(custom); setClassId(classChoice); setReview(null); setRequestId(''); setError('');
  };
  const choices = editionChanges(selectedClass?.level);

  const suggest = async () => {
    if (!classId || !selectedClass) { setError('Choose a class for this adaptation.'); return; }
    if (!changes.length && !instruction.trim()) { setError('Choose a quick change or describe what you want to change.'); return; }
    if (busy) return;
    const id = requestId || crypto.randomUUID();
    setRequestId(id); setBusy(true); setError('');
    try {
      const value = await requestEditionAdaptation(live, sections, { classId, lessonId, resourceId: activity.id, editionId: activity.editionId, quickChanges: changes.filter(change => choices.some(choice => choice.id === change)), instruction: instruction.trim(), requestId: id });
      setReview(value); setKept(new Set(value.changes.map(change => change.path)));
    } catch (cause) {
      if (wasStopped(cause)) { setRequestId(''); return; }
      const failure = cause as { message?: string; code?: string };
      setError(failure.message || 'We couldn’t adapt the activity. The original is still here.');
      // A completed request may have lost its response; reuse the same ID on retry.
      const recoverable = ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal'].includes(failure.code ?? '') || failure.message?.includes('still being prepared');
      if (!recoverable) setRequestId('');
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!review || !selectedClass || busy) return;
    if (!kept.size) { setError('Keep at least one change. To use the activity as it is, choose Add to a class.'); return; }
    setBusy(true); setError('');
    try {
      // Only the changes the teacher kept go into the copy; the Hub's activity stays as it is.
      const tasks = publishedTasks({ ...activity, title: review.title || activity.title, editorSections: adaptedSections(sections, review, kept) as typeof activity.editorSections }, new Set(sections.filter(section => section.audience === 'learner').map(section => section.id ?? '')));
      const title = (review.title || activity.title).trim();
      let itemId = draftItemId;
      if (!itemId && where === 'existing' && lessonId) {
        const existing = await getDocs(tasksCol(selectedClass.id, lessonId));
        const order = existing.docs.reduce((max, task) => Math.max(max, Number(task.data().order) || 0), -1) + 1;
        await appendTasksFromImport(selectedClass.id, lessonId, await withOwnDocuments(tasks), order);
        const before = existing.docs.filter(task => task.data().kind !== 'section' && !task.data().hidden).length;
        await updateItem(selectedClass.id, lessonId, { taskCount: before + visibleTaskCount(tasks) });
        itemId = lessonId;
      } else if (!itemId) {
        itemId = await createLessonFromImport(selectedClass.id, null, title, tasks, { hidden: false });
      }
      setDraftItemId(itemId);
      const into = where === 'existing' ? lessons?.find(item => item.id === lessonId)?.title ?? title : title;
      setSaved({ itemId, classId: selectedClass.id, title: into });
      recordResourceMetric(activity.id, 'adapt');
      recordAddedToClass(user?.uid, activity.id);
    } catch (cause) {
      console.error('Resource Hub adaptation copy failed', cause);
      setError('We don’t know whether the adapted lesson was added. Look in your class before you try again, or you may add it twice.');
    } finally { setBusy(false); }
  };

  return <Window steady className="rh-dialog rh-adapt" size="xl" title="Adapt for my class" kicker={activity.title} sub="We’ll make a copy that fits your class. You check it, and edit it if you like, before it’s added. The original stays as it is." onClose={onClose} closeDisabled={busy}>
      {saved ? <div className="rh-copy-success"><div className="rh-success-mark" aria-hidden="true"><UiIcon name="check" size={26} /></div><h3>It’s in {selectedClass?.name}</h3><p>{where === 'existing' ? `The adapted tasks are at the end of “${saved.title}”.` : `“${saved.title}” is a new lesson, and your learners can see it now.`} The original is still in the Resource Hub. Only teachers can see the answers and your notes.</p><WinActions><button type="button" className="btn" onClick={onClose}>Done</button><a className="btn primary" href={`/class/${saved.classId}/lesson/${saved.itemId}`}>Open the lesson</a></WinActions></div> : <>
        <div className="rh-adapt-body">
          <div className="rh-adapt-setup">
            <h3>1 · Which class?</h3>
            {classes === null ? <p className="rh-muted">Loading your classes…</p> : classes.length === 0 ? <p className="rh-empty">No classes yet. Make a class first, then adapt this activity.</p> : <div className="rh-adapt-classes"><ClassRows label="Which class?" classes={classes} picked={[classId]} onPick={id => changeRequest(changes, instruction, id)} disabled={busy} /></div>}
            {selectedClass && <>
              <h3>2 · Where should it go?</h3>
              <div className="rh-adapt-where" role="radiogroup" aria-label="Where should it go?">
                <button type="button" role="radio" aria-checked={where === 'new'} className={where === 'new' ? 'on' : ''} disabled={busy || !!draftItemId} onClick={() => { setWhere('new'); setLessonId(''); setReview(null); setRequestId(''); }}><b>A new lesson</b><small>Named after the activity. Learners in {selectedClass.name} can see the lesson straight away.</small></button>
                <button type="button" role="radio" aria-checked={where === 'existing'} className={where === 'existing' ? 'on' : ''} disabled={busy || !!draftItemId || !lessons?.some(item => item.type === 'lesson')} onClick={() => { setWhere('existing'); setReview(null); setRequestId(''); }}><b>A lesson you already have</b><small>The tasks are added at the end, and use the lesson’s words and topic.</small></button>
              </div>
              {where === 'existing' && <label className="rh-field"><span>Lesson</span><Select value={lessonId} options={[{ v: '', label: 'Choose a lesson' }, ...(lessons ?? []).filter(item => item.type === 'lesson').map(item => ({ v: item.id, label: item.title }))]} onChange={value => { if (draftItemId) return; setLessonId(value); setReview(null); setRequestId(''); setError(''); }} disabled={busy || lessons === null || !!draftItemId} label="Lesson" /></label>}
              <p className="rh-muted">{selectedClass.name} · {selectedClass.level || 'Level not set'} · {selectedClass.learnerCount ?? 0} {(selectedClass.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}. The new version will suit the class{lessonId ? ` and “${lessons?.find(item => item.id === lessonId)?.title ?? 'the lesson'}”` : ''}.</p>
            </>}
            <h3>{selectedClass ? '3' : '2'} · What should change?</h3>
            <div className="rh-adapt-chips" role="group" aria-label="Quick changes">{choices.map(choice => <button type="button" key={choice.id} aria-pressed={changes.includes(choice.id)} onClick={() => changeRequest(changes.includes(choice.id) ? changes.filter(id => id !== choice.id) : [...changes, choice.id], instruction)} disabled={busy}><b>{choice.label}</b><small>{choice.detail}</small></button>)}</div>
            <label className="rh-field">Your instructions (optional)<textarea maxLength={1000} rows={3} value={instruction} onChange={event => changeRequest(changes, event.target.value)} placeholder="For example: use work situations, and keep every item short." disabled={busy} /></label>
            <p className="rh-muted">Only the words change. The tasks, the pictures and how the activity works stay the same, and so does the original in the Resource Hub. You check the new version before you add it to the class.</p>
          </div>
          {review ? <div className="rh-adapt-review" ref={reviewBox}>
            <div className="rh-adapt-review-head"><span className="rh-eyebrow">Before and after</span><h3>{review.title || activity.title}</h3><p>{review.changeSummary || 'Check each change. Untick any you don’t want.'}</p></div>
            <HubAdaptReview sections={sections} review={review} kept={kept} disabled={busy || !!draftItemId} onToggle={path => setKept(current => { const next = new Set(current); if (next.has(path)) next.delete(path); else next.add(path); return next; })} />
          </div> : live.showing ? <AiLive live={live} {...suiteWork.adapt} classId={classId} className="rh-adapt-live" /> : <div className="rh-adapt-placeholder"><span aria-hidden="true"><UiIcon name="ai" size={22} /></span><h3>Your original stays safe</h3><p>Choose a class and a change. We’ll suggest a new version for you to check, one change at a time. Nothing is added to the class yet.</p><ul className="rh-adapt-parts">{sections.filter(section => section.audience === 'learner').map((section, index) => <li key={section.id ?? index}>{section.title || `Task ${index + 1}`}</li>)}</ul></div>}
        </div>
          <WinActions note={<>{!review && <span className="rh-adapt-cost">{weekOn ? 'Nothing is used until you press Suggest adaptation.' : 'Uses 1 AI credit, but only when you press Suggest adaptation.'}</span>}<span className="rh-form-error" role="alert">{error || (!classId ? 'Choose a class to continue.' : where === 'existing' && !lessonId ? 'Choose a lesson.' : !changes.length && !instruction.trim() ? 'Choose a change or add an instruction.' : '')}</span></>}><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>{review ? <><button type="button" className="btn" onClick={() => { setReview(null); setRequestId(''); }} disabled={busy || !!draftItemId}>Try another version</button><button type="button" className="btn primary" onClick={() => void save()} disabled={busy || !kept.size}>{busy ? 'Adding…' : draftItemId ? 'Finish adding it to the class' : 'Add it to the class'}</button></> : <AiButton type="button" credits={1} className="btn primary" onClick={() => void suggest()} disabled={busy || !classId || (where === 'existing' && !lessonId) || (!changes.length && !instruction.trim())}>{busy ? 'Preparing…' : 'Suggest adaptation'}</AiButton>}</WinActions>
      </>}
  </Window>;
}
