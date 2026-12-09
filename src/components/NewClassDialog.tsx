import { ClassNameField, ClassAppearanceFields } from './ClassFields';
import { FixedSteps } from './WorkWindows';
import './class-windows.css';
import { type LessonStyle } from '../lib/lessonStyle';
import { TrainingProfileFields, profileFromClass, defaultTrainingProfile } from '../training/TrainingProfileFields';
import { ClassProfileFields, defaultProfile } from '../ai/ClassProfileFields';
import { classDefaults, currentOrg, isTrainerIn, useAccount, type Account } from '../lib/admin';
import { LimitError } from '../lib/limitError';
import { LevelPicker } from './LevelPicker';
import { SuggestionInput } from './SuggestionInput';
import { useEffect, useState, type FormEvent } from 'react';
import { createClass, TRAINING_ADDS, type ClassKind } from '../lib/classes';
import { type ThemeKey } from '../lib/themes';

export function NewClassDialog({ teacherId, onClose, onCreated }: { teacherId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const account = useAccount(teacherId);
  const [step,setStep] = useState(0);
  const [trainingProfile,setTrainingProfile]=useState(defaultTrainingProfile);
  const [learningProfile,setLearningProfile]=useState(defaultProfile);
  const [name, setName] = useState('');
  const [level, setLevel] = useState('B1');
  const [lessonStyle, setLessonStyle] = useState<LessonStyle>('adult');
  const [themeColor, setThemeColor] = useState<ThemeKey>('flame');
  // In an organisation where admins make the classes, a teacher trainer still makes training classes.
  const onlyTraining = currentOrg()?.policy?.createClasses === false && isTrainerIn(currentOrg(), teacherId);
  const [kind, setKind] = useState<ClassKind>(onlyTraining ? 'training' : 'language');
  const [course, setCourse] = useState('CELTA');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [busy, onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {setStep(0);return;}
    if (start && end && end < start) {setStep(1);setError('The finish date must be on or after the start date.');return;}
    if (kind === 'training' && trainingBlock(teacherId, account)) { setError(trainingBlock(teacherId, account)); return; }
    setBusy(true);
    setError('');
    try {
      const org = currentOrg();
      const pol = org?.policy;
      const id = await createClass(teacherId, { name: name.trim(), level: kind === 'training' ? course.trim() || 'Teacher training' : level, themeColor, lessonStyle, kind, org: org?.id, extra: { ...classDefaults(pol), ...(kind==='language'?{learningProfile}:{trainingProfile}), ...(start || end ? { dates: { start: start || null, end: end || null } } : {}) } });
      onCreated(id);
    } catch (err) {
      console.error(err);
      setError(err instanceof LimitError ? err.message : 'We couldn’t make the class. Try again.');
      setBusy(false);
    }
  }

  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && !busy && onClose()}>
      <form className="dialog new-class-dialog" role="dialog" aria-modal="true" aria-labelledby="new-class-title" noValidate onSubmit={submit}>
        <h2 id="new-class-title">New class</h2>
        <FixedSteps steps={['About the class','Dates and profile','Looks']} current={step} onStep={next => {if (next === 0 || name.trim()) setStep(next);}} footer={<><button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button><span style={{flex:1}}/>{step > 0 && <button type="button" className="btn" disabled={busy} onClick={() => setStep(step - 1)}>Back</button>}{step < 2 && <button type="button" className="btn" disabled={busy || !name.trim()} onClick={() => setStep(step + 1)}>Next</button>}<button type="submit" className="btn primary" disabled={busy || !name.trim()}>{busy ? 'Making…' : 'Make class'}</button></>}>
        <section className="new-class-step" hidden={step !== 0} aria-label="About the class">
        <ClassNameField value={name} onChange={setName} autoFocus/>
        {onlyTraining ? <span className="hint">As a teacher trainer, you make teacher training classes. {currentOrg()?.name} makes the language classes.</span> : <ClassKindPicker kind={kind} onChange={setKind} uid={teacherId} />}
        {kind === 'language' ? (
          <LevelPicker value={level} onChange={setLevel} />
        ) : (
          <label className="field">
            Course
            <SuggestionInput value={course} onChange={(next) => {setCourse(next);setTrainingProfile(profileFromClass(null,next));}} suggestions={['CELTA', 'CertTESOL', 'Delta Module 1', 'Delta Module 2', 'Delta Module 3', 'DipTESOL', 'TKT', 'In-service training', 'MA TESOL']} placeholder="For example: CELTA, Delta Module 2, in-service training" aria-label="Course" />
          </label>
        )}
</section><section className="new-class-step" hidden={step !== 1} aria-label="Dates and profile"><p className="hint">These details are optional. You can add or change them in class settings.</p><details open={kind==='training'}><summary>{kind==='training'?'Training profile':'Learning profile'}</summary>{kind==='training'?<TrainingProfileFields value={trainingProfile} onChange={v=>{setTrainingProfile(v);setCourse(v.programme);}}/>:<ClassProfileFields value={learningProfile} onChange={setLearningProfile}/>}</details>
        <ClassDatesFields start={start} end={end} setStart={setStart} setEnd={setEnd} />
        </section><section className="new-class-step" hidden={step !== 2} aria-label="Looks"><p className="hint">Choose how lessons look to you and your learners. You can change this later.</p>
        <ClassAppearanceFields style={lessonStyle} onStyle={setLessonStyle} theme={themeColor} onTheme={setThemeColor}/>
        </section>
        {!name.trim() && <p className="hint">Enter a class name to continue. Dates and additional profile details are optional.</p>}
        {error && <span className="error" role="alert">{error}</span>}
        </FixedSteps>
      </form>
    </div>
  );
}

// Independent trainers are granted access by Super Admin; organisations keep their own policy.
export function trainingBlock(uid?: string, account?: Account | null): string {
  const org = currentOrg();
  if (!account) return 'Checking teacher-training access…';
  if (!account.org) return account.teacherTrainer ? '' : 'Ask ELT Suite support to enable teacher-trainer access for your account. You do not need an organisation.';
  if (!org || org.id !== account.org) return 'Loading your organisation’s teacher-training settings…';
  if (!org.allow?.trainers) return `${org.name} doesn’t have teacher training classes.`;
  if (!isTrainerIn(org, uid)) return `Ask an admin in ${org.name} to make you a teacher trainer.`;
  return '';
}
// The course's first and last day, both optional.
export function ClassDatesFields({ start, end, setStart, setEnd }: { start: string; end: string; setStart: (v: string) => void; setEnd: (v: string) => void }) {
  return (
    <div className="field cdates">
      <span>Course dates</span>
      <span className="cdates-row">
        <label>
          <span className="hint">Starts</span>
          <input type="date" value={start} max={end || undefined} onChange={(e) => setStart(e.target.value)} />
        </label>
        <span aria-hidden="true">–</span>
        <label>
          <span className="hint">Finishes</span>
          <input type="date" value={end} min={start || undefined} onChange={(e) => setEnd(e.target.value)} />
        </label>
      </span>
      <span className="hint">Optional. They show on the class, and on the home page while the course runs.</span>
    </div>
  );
}

export function ClassKindPicker({ kind, onChange, uid, inSettings = false }: { kind: ClassKind; onChange: (k: ClassKind) => void; uid?: string; inSettings?: boolean }) {
  const account = useAccount(uid);
  // Existing courses remain usable if permission to create new ones is removed.
  const blocked = kind === 'training' ? '' : trainingBlock(uid, account);
  return (
    <div className="field">
      <span>What kind of class</span>
      <div className="ck" role="radiogroup" aria-label="What kind of class">
        <button type="button" role="radio" aria-checked={kind === 'language'} className={'ck-o' + (kind === 'language' ? ' on' : '')} onClick={() => onChange('language')}>
          <b>A language class</b>
          <span className="hint">Learners of English: lessons, tasks, live teaching, messages.</span>
        </button>
        <button type="button" role="radio" aria-checked={kind === 'training'} aria-disabled={!!blocked || undefined} className={'ck-o' + (kind === 'training' ? ' on' : '') + (blocked ? ' blocked' : '')} onClick={() => !blocked && onChange('training')}>
          <b>
            Teacher training {blocked && <span className="ck-lock">Access needed</span>}
          </b>
          <span className="hint">{blocked || 'Everything in a language class, and tools for training teachers.'}</span>
        </button>
      </div>
      {kind === 'training' && (
        <ul className="ck-adds">
          {TRAINING_ADDS.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
      {!inSettings && <span className="hint">You can change this later in class settings.</span>}
    </div>
  );
}
