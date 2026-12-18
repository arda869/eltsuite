import { AiButton } from '../components/AiMark';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../lib/firebase';
import { collection, getDocs } from 'firebase/firestore';
import { Select } from '../components/Select';
import { useAuth } from '../lib/auth';
import { allTeacherClasses } from '../lib/coteach';
import { updateItem, type ClassDoc, type Item } from '../lib/classes';
import { appendTasksFromImport, createLessonFromImport, visibleTaskCount } from '../lib/transfer';
import { tasksCol } from '../lib/tasks';
import type { HubActivity } from './catalog';
import { adaptedResourceTasks, publishedTasks, type AdaptedResource } from './resourceTasks';
import { adaptedSections, editionChanges, levelChangeSuggested, requestEditionAdaptation, type AdaptReviewValue } from './hubAdapt';
import { HubAdaptReview } from './HubAdaptReview';
import type { HubAdaptSection } from '../../functions/ai/hub-adapt.js';
import { recordResourceMetric } from './usageMetrics';
import './resourceAdapt.css';

const quickChanges = [
  { id: 'easier', label: 'Make it easier', detail: 'Shorter, more concrete questions' },
  { id: 'challenge', label: 'Add challenge', detail: 'Richer follow-up questions' },
  { id: 'context', label: 'Refresh the context', detail: 'New, relevant experiences' },
];

const call = httpsCallable<Record<string, unknown>, { status: string; adaptation: AdaptedResource }>(getFunctions(app, 'us-central1'), 'lessonAssistant', { timeout: 240000 });

export function ResourceAdapt({ activity, onClose, preferredClassId }: { activity: HubActivity; onClose: () => void; preferredClassId?: string }) {
  const { user } = useAuth();
  const [classes, setClasses] = useState<ClassDoc[] | null>(null);
  const [classId, setClassId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [lessons, setLessons] = useState<Item[] | null>([]);
  const [changes, setChanges] = useState<string[]>([]);
  const [instruction, setInstruction] = useState('');
  const [adapted, setAdapted] = useState<AdaptedResource | null>(null);
  const [requestId, setRequestId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState<{ itemId: string; classId: string; title: string } | null>(null);
  const [draftItemId, setDraftItemId] = useState('');
  // Where the adapted copy goes: a new lesson, or the end of a lesson the class already has.
  const [where, setWhere] = useState<'new' | 'existing'>('new');
  // Every published activity is adapted by changing its words (tracker 3.07); the built-in kit keeps its own five stages.
  const edition = activity.id !== 'otp-002';
  const sections = (activity.editorSections ?? []) as HubAdaptSection[];
  const [review, setReview] = useState<AdaptReviewValue | null>(null);
  const [kept, setKept] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    let active = true;
    allTeacherClasses(user.uid).then(rows => { if (active) { const available = rows.filter(row => row.status === 'active'); setClasses(available); const preferred = available.find(row => row.id === preferredClassId); if (preferred) { setClassId(current => current || preferred.id); if (edition && levelChangeSuggested(activity.level, preferred.level)) setChanges(current => current.length ? current : ['level']); } } })
      .catch(() => { if (active) { setClasses([]); setError('We couldn’t load your Classes. Check your connection and try again.'); } });
    return () => { active = false; };
  }, [user, preferredClassId]);

  useEffect(() => {
    setLessonId('');
    if (!classId) { setLessons([]); return; }
    let active = true;
    setLessons(null);
    getDocs(collection(db, 'classes', classId, 'items')).then(snapshot => {
      if (active) setLessons(snapshot.docs.map(doc => ({ ...doc.data(), id: doc.id } as Item)).filter(item => item.type === 'lesson').sort((a, b) => a.order - b.order));
    }).catch(() => { if (active) { setLessons([]); setError('We couldn’t load this Class’s lessons. You can still use the Class context.'); } });
    return () => { active = false; };
  }, [classId]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' && !busy) onClose(); };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [busy, onClose]);

  // On a phone the review sits under the choices: bring it into view when it arrives, so the teacher
  // reads the changes before the button that adds them. Beside the choices (a laptop) it is already there.
  const reviewBox = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = reviewBox.current, frame = box?.parentElement?.getBoundingClientRect();
    if (!box || !frame || !(review || adapted)) return;
    const top = box.getBoundingClientRect().top;
    if (top < frame.top || top > frame.bottom - 120) box.scrollIntoView({ block: 'start' });
  }, [review, adapted]);

  const selectedClass = classes?.find(row => row.id === classId);
  const changeRequest = (next: string[], custom: string, classChoice = classId) => {
    if (draftItemId) { setError('Finish adding the saved draft to its Class before changing this request.'); return; }
    // A new class with a different level starts with “Make it B1” chosen; its own level is in the chip.
    const chosen = classes?.find(row => row.id === classChoice);
    const levelled = edition && classChoice !== classId ? (levelChangeSuggested(activity.level, chosen?.level) ? [...new Set(['level', ...next])] : next.filter(id => id !== 'level')) : next;
    setChanges(levelled); setInstruction(custom); setClassId(classChoice); setAdapted(null); setReview(null); setRequestId(''); setError('');
  };
  const choices = edition ? editionChanges(selectedClass?.level) : quickChanges;

  const suggest = async () => {
    if (!classId || !selectedClass) { setError('Choose a class for this adaptation.'); return; }
    if (!changes.length && !instruction.trim()) { setError('Choose a quick change or describe what you want to change.'); return; }
    if (busy) return;
    const id = requestId || crypto.randomUUID();
    setRequestId(id); setBusy(true); setError('');
    try {
      if (edition) {
        const value = await requestEditionAdaptation(sections, { classId, lessonId, resourceId: activity.id, editionId: activity.editionId, quickChanges: changes.filter(change => choices.some(choice => choice.id === change)), instruction: instruction.trim(), requestId: id });
        setReview(value); setKept(new Set(value.changes.map(change => change.path)));
        return;
      }
      const result = (await call({ action: 'resourceAdapt', classId, lessonId, resourceId: activity.id, quickChanges: changes, instruction: instruction.trim(), requestId: id })).data;
      if (result.status !== 'completed' || !result.adaptation) throw new Error('The adaptation is not ready. Try again shortly.');
      adaptedResourceTasks(result.adaptation); // Validate before showing the review.
      setAdapted(result.adaptation);
    } catch (cause) {
      const failure = cause as { message?: string; code?: string };
      setError(failure.message || 'We couldn’t prepare the adaptation. Your original activity is unchanged.');
      // A completed request may have lost its response; reuse the same ID on retry.
      const recoverable = ['functions/unavailable', 'functions/deadline-exceeded', 'functions/internal'].includes(failure.code ?? '') || failure.message?.includes('still being prepared');
      if (!recoverable) setRequestId('');
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!(adapted || review) || !selectedClass || busy) return;
    if (review && !kept.size) { setError('Keep at least one change. To use the activity as it is, choose Copy tasks to a Class.'); return; }
    setBusy(true); setError('');
    try {
      // Only the changes the teacher kept go into the copy; the Hub's activity stays as it is.
      const tasks = review ? publishedTasks({ ...activity, title: review.title || activity.title, editorSections: adaptedSections(sections, review, kept) as typeof activity.editorSections }, new Set(sections.filter(section => section.audience === 'learner').map(section => section.id ?? ''))) : adaptedResourceTasks(adapted!);
      const title = (review ? review.title || activity.title : adapted!.title).trim();
      let itemId = draftItemId;
      if (!itemId && where === 'existing' && lessonId) {
        const existing = await getDocs(tasksCol(selectedClass.id, lessonId));
        const order = existing.docs.reduce((max, task) => Math.max(max, Number(task.data().order) || 0), -1) + 1;
        await appendTasksFromImport(selectedClass.id, lessonId, tasks, order);
        const before = existing.docs.filter(task => task.data().kind !== 'section' && !task.data().hidden).length;
        await updateItem(selectedClass.id, lessonId, { taskCount: before + visibleTaskCount(tasks) });
        itemId = lessonId;
      } else if (!itemId) {
        itemId = await createLessonFromImport(selectedClass.id, null, title, tasks);
        await updateItem(selectedClass.id, itemId, { hidden: false });
      }
      setDraftItemId(itemId);
      const into = where === 'existing' ? lessons?.find(item => item.id === lessonId)?.title ?? title : title;
      setSaved({ itemId, classId: selectedClass.id, title: into });
      recordResourceMetric(activity.id, 'adapt');
    } catch (cause) {
      console.error('Resource Hub adaptation copy failed', cause);
      setError('We couldn’t confirm that the adapted lesson was added. Check your Class before trying again to avoid a duplicate.');
    } finally { setBusy(false); }
  };

  return createPortal(<div className="rh-overlay" onMouseDown={event => event.target === event.currentTarget && !busy && onClose()}>
    <section className="rh-dialog rh-adapt" role="dialog" aria-modal="true" aria-labelledby="rh-adapt-title">
      <header className="rh-dialog-head"><div><span className="rh-eyebrow">Adapt for my class</span><h2 id="rh-adapt-title">{activity.title}</h2><p>We’ll make an editable copy that fits your class. You see it before it’s added. The original stays as it is.</p></div><button type="button" className="rh-icon-button" aria-label="Close" onClick={onClose} disabled={busy}>×</button></header>
      {saved ? <div className="rh-copy-success"><div className="rh-success-mark" aria-hidden="true">✓</div><h3>Ready in {selectedClass?.name}</h3><p>{where === 'existing' ? `The adapted tasks are at the end of “${saved.title}”.` : `“${saved.title}” is ready to edit.`} The original activity is unchanged. Answer keys and teaching notes are in the private teacher area.</p><div className="rh-dialog-actions"><button type="button" className="rh-secondary" onClick={onClose}>Done</button><a className="rh-primary" href={`/class/${saved.classId}/lesson/${saved.itemId}`}>Open the lesson</a></div></div> : <>
        <div className="rh-adapt-body">
          <div className="rh-adapt-setup">
            <h3>1 · Which class?</h3>
            {classes === null ? <p className="rh-muted">Loading your classes…</p> : classes.length === 0 ? <p className="rh-empty">No classes yet. Make a class first, then come back to adapt this activity.</p> : <div className="rh-adapt-classes" role="group" aria-label="Which class?">{classes.map(row => <button type="button" key={row.id} aria-pressed={classId === row.id} className={`rh-class-card ${classId === row.id ? 'selected' : ''}`} onClick={() => changeRequest(changes, instruction, row.id)} disabled={busy}><span className="rh-class-avatar">{row.name.slice(0, 1).toUpperCase()}</span><span><b>{row.name}</b><small>{row.level || 'Class'} · {row.learnerCount ?? 0} {(row.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}</small></span><span className="rh-radio" aria-hidden="true" /></button>)}</div>}
            {selectedClass && <>
              <h3>2 · Where should it go?</h3>
              <div className="rh-adapt-where" role="radiogroup" aria-label="Where should it go?">
                <button type="button" role="radio" aria-checked={where === 'new'} className={where === 'new' ? 'on' : ''} disabled={busy || !!draftItemId} onClick={() => { setWhere('new'); setLessonId(''); setAdapted(null); setReview(null); setRequestId(''); }}><b>A new lesson</b><small>Named after the activity. It appears in {selectedClass.name} straight away.</small></button>
                <button type="button" role="radio" aria-checked={where === 'existing'} className={where === 'existing' ? 'on' : ''} disabled={busy || !!draftItemId || !lessons?.some(item => item.type === 'lesson')} onClick={() => { setWhere('existing'); setAdapted(null); setReview(null); setRequestId(''); }}><b>A lesson you already have</b><small>The tasks go at the end. The copy uses the lesson’s words and topic.</small></button>
              </div>
              {where === 'existing' && <label className="rh-field"><span>Lesson</span><Select value={lessonId} options={[{ v: '', label: 'Choose a lesson' }, ...(lessons ?? []).filter(item => item.type === 'lesson').map(item => ({ v: item.id, label: item.title }))]} onChange={value => { if (draftItemId) return; setLessonId(value); setAdapted(null); setReview(null); setRequestId(''); setError(''); }} disabled={busy || lessons === null || !!draftItemId} label="Lesson" /></label>}
              <p className="rh-muted">{selectedClass.name} · {selectedClass.level || 'Level not set'} · {selectedClass.learnerCount ?? 0} {(selectedClass.learnerCount ?? 0) === 1 ? 'learner' : 'learners'}. The adaptation reads the class{lessonId ? ` and “${lessons?.find(item => item.id === lessonId)?.title ?? 'the lesson'}”` : ''}.</p>
            </>}
            <h3>{selectedClass ? '3' : '2'} · What should change?</h3>
            <div className="rh-adapt-chips" role="group" aria-label="Quick changes">{choices.map(choice => <button type="button" key={choice.id} aria-pressed={changes.includes(choice.id)} onClick={() => changeRequest(changes.includes(choice.id) ? changes.filter(id => id !== choice.id) : [...changes, choice.id], instruction)} disabled={busy}><b>{choice.label}</b><small>{choice.detail}</small></button>)}</div>
            <label className="rh-field">Your instructions (optional)<textarea maxLength={1000} rows={3} value={instruction} onChange={event => changeRequest(changes, event.target.value)} placeholder={edition ? 'For example: use work situations, and keep every item short.' : 'For example: use travel and food experiences, but keep the ten matching questions.'} disabled={busy} /></label>
            <p className="rh-muted">{edition ? 'The Resource Hub’s activity stays as it is. Only its words change: the tasks, pictures and how it works stay the same.' : 'The source kit stays unchanged.'} The suggestion waits here until you add it to the class.</p>
          </div>
          {review ? <div className="rh-adapt-review" ref={reviewBox}>
            <div className="rh-adapt-review-head"><span className="rh-eyebrow">Before and after</span><h3>{review.title || activity.title}</h3><p>{review.changeSummary || 'Check each change. Untick any you don’t want.'}</p></div>
            <HubAdaptReview sections={sections} review={review} kept={kept} disabled={busy || !!draftItemId} onToggle={path => setKept(current => { const next = new Set(current); if (next.has(path)) next.delete(path); else next.add(path); return next; })} />
          </div> : adapted ? <div className="rh-adapt-review" ref={reviewBox}>
            <div className="rh-adapt-review-head"><span className="rh-eyebrow">Before and after</span><h3>Review the suggested version</h3><p>{adapted.changeSummary}</p></div>
            <div className="rh-adapt-compare"><div><h4>Original kit</h4><p>Have You Ever…? · present perfect life experiences and past-simple follow-ups</p><img src="/resource-hub/otp-002-p2.png" alt="Original learner Practice A and B page" /><img src="/resource-hub/otp-002-p3.png" alt="Original learner Practice C and Find Someone Who page" /></div>
              <div><h4>{adapted.title}</h4><h5>Lead-in</h5><p>{adapted.leadIn}</p>
                <h5>Practice A · Complete the questions</h5><ol>{adapted.practiceA.map((item, index) => <li key={index}>{item.question}</li>)}</ol>
                <h5>Practice B · Match the follow-ups</h5><ol type="a">{adapted.practiceB.map((item, index) => <li key={index}>{item.question}</li>)}</ol>
                <h5>Practice C · Write your questions</h5><p>{adapted.practiceC.instructions}</p><p><b>Model:</b> {adapted.practiceC.firstModel} · <b>Starter:</b> {adapted.practiceC.secondStarter}…</p><ul>{adapted.practiceC.experiences.map((item, index) => <li key={index}>{item}</li>)}</ul>
                <h5>Produce · Mingle and report</h5><p>{adapted.produce.instructions}</p><p>{adapted.produce.followUpExamples.join(' · ')}</p><p>{adapted.produce.reportInstruction}</p>
                <details><summary>Teacher-only answers and notes · hidden until opened</summary><p><b>Practice A:</b> {adapted.practiceA.map((item, index) => `${index + 1} ${item.answer}`).join(' · ')}</p><p><b>Practice B:</b> {adapted.practiceB.map((item, index) => `${item.targetNumber} ${String.fromCharCode(97 + index)}`).join(' · ')}</p><p>{adapted.teacherNotes}</p></details>
              </div></div>
          </div> : <div className="rh-adapt-placeholder"><span aria-hidden="true">✦</span><h3>Your original stays safe</h3><p>Choose a class and a change. We’ll suggest an editable version for you to check{edition ? ', one change at a time' : ''}. Nothing is added to the class yet.</p>{edition ? <ul className="rh-adapt-parts">{sections.filter(section => section.audience === 'learner').map((section, index) => <li key={section.id ?? index}>{section.title || `Task ${index + 1}`}</li>)}</ul> : <img src="/resource-hub/otp-002-p2.png" alt="Preview of the original learner worksheet" />}</div>}
        </div>
          <footer className="rh-dialog-foot">{!adapted && !review && <span className="rh-adapt-cost">Uses 1 AI credit. Nothing runs until you press Suggest adaptation.</span>}<span className="rh-form-error" role="alert">{error || (!classId ? 'Choose a class to continue.' : where === 'existing' && !lessonId ? 'Choose the lesson it goes into.' : !changes.length && !instruction.trim() ? 'Choose a change or add an instruction.' : '')}</span><div className="rh-dialog-actions"><button type="button" className="rh-secondary" onClick={onClose} disabled={busy}>Cancel</button>{adapted || review ? <><button type="button" className="rh-secondary" onClick={() => { setAdapted(null); setReview(null); setRequestId(''); }} disabled={busy || !!draftItemId}>Try another version</button><button type="button" className="rh-primary" onClick={() => void save()} disabled={busy || (!!review && !kept.size)}>{busy ? 'Adding…' : draftItemId ? 'Finish adding it to the class' : 'Add it to the class'}</button></> : <AiButton type="button" credits={1} className="rh-primary" onClick={() => void suggest()} disabled={busy || !classId || (where === 'existing' && !lessonId) || (!changes.length && !instruction.trim())}>{busy ? 'Preparing…' : 'Suggest adaptation'}</AiButton>}</div></footer>
      </>}
    </section>
  </div>, document.body);
}
