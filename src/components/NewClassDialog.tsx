import { DateField } from './DateField';
import { makeThing } from '../lib/useMaking';
import { fetchClassPage } from '../lib/fetchAhead';
import { ClassNameField } from './ClassFields';
import { CoverArt } from './Covers';
import { LessonStylePicker } from './LessonStylePicker';
import { UiIcon } from './UiIcon';
import { Window } from './Window';
import { closeUnlessTyped } from '../lib/ask';
import { AgesField, type Ages } from './ClassAges';
import { useAuth } from '../lib/auth';
import './class-windows.css';
import { type LessonStyle } from '../lib/lessonStyle';
import { TrainingProfileFields, courseForProfile, defaultTrainingProfile, NO_COURSE, profileForCourse } from '../training/TrainingProfileFields';
import { ClassProfileFields, defaultProfile } from '../ai/ClassProfileFields';
import { classDefaults, currentOrg, isTrainerIn, useAccount, useAppOn, type Account } from '../lib/admin';
import { LimitError } from '../lib/limitError';
import { LevelPicker } from './LevelPicker';
import { SuggestionInput } from './SuggestionInput';
import { useRef, useState } from 'react';
import { classIsMade, createClass, newClassId, TRAINING_ADDS, type ClassKind } from '../lib/classes';
import { theme, THEMES, type ThemeKey } from '../lib/themes';
import { hasTimes, keepTimes, seriesOf, sessionsFor, startTimes } from '../lib/classTimes';
import { useVideoPrefs } from '../lib/meetings';
import { localZone } from '../lib/tz';
import { notice } from '../schwa/store';
import { ClassTimesFields, timesFault, videosFor } from '../pages/timetable/ClassTimes';
import { AGE_GROUP } from '../../functions/messaging/class-rules.js';

const COURSES = ['CELTA', 'CertTESOL', 'Delta Module 1', 'Delta Module 2', 'Delta Module 3', 'DipTESOL', 'TKT', 'In-service training', 'MA TESOL'];

export function NewClassDialog({ teacherId, onClose, onCreated }: { teacherId: string; onClose: () => void; onCreated: (id: string) => void }) {
  const { user } = useAuth();
  const account = useAccount(teacherId);
  const [more, setMore] = useState(false);
  const [trainingProfile,setTrainingProfile]=useState(defaultTrainingProfile);
  const [learningProfile,setLearningProfile]=useState(defaultProfile);
  const [name, setName] = useState('');
  const [level, setLevel] = useState('B1');
  const [ages, setAges] = useState<Ages>();
  const [lessonStyle, setLessonStyle] = useState<LessonStyle>('adult');
  // Under 13 chooses the look for children, unless the teacher has chosen one.
  const ownStyle = useRef(false);
  const pickAges = (a: Ages) => { setAges(a); setLearningProfile((p) => ({ ...p, ageGroup: AGE_GROUP[a] })); if (!ownStyle.current) setLessonStyle(a === 'under13' ? 'young' : 'adult'); };
  const [themeColor, setThemeColor] = useState<ThemeKey>('flame');
  // In an organisation where admins make the classes, a teacher trainer still makes training classes.
  const onlyTraining = currentOrg()?.policy?.createClasses === false && isTrainerIn(currentOrg(), teacherId);
  const [kind, setKind] = useState<ClassKind>(onlyTraining ? 'training' : 'language');
  const [course, setCourse] = useState('CELTA');
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Its times go in the teacher's own calendar: not with Calendar off, nor from somebody else's account.
  const appOn = useAppOn(), calendar = appOn('timetable') && user?.uid === teacherId, [times, setTimes] = useState(startTimes), meets = calendar && times.days.length > 0, prefs = useVideoPrefs(calendar ? teacherId : undefined);
  // One id for as long as the window is open: pressed again after the connection went, it is never made twice.
  const made = useRef({ id: '', tried: false });

  async function submit() {
    if (busy || missing.length) return;
    if (start && end && end < start) {setMore(true);setError('The finish date must be on or after the start date.');return;}
    if (kind === 'training' && trainingBlock(teacherId, account)) { setError(trainingBlock(teacherId, account)); return; }
    const fault = meets ? timesFault(times, start, end) : '';
    if (fault) { setError(fault); return; }
    setBusy(true);
    setError('');
    try {
      const org = currentOrg();
      const pol = org?.policy;
      let opened = false;
      await makeThing({ kind: 'class', line: 'Making your class…', thing: 'class', where: 'Classes', opens: fetchClassPage, failed: (e) => { throw e; } }, async () => {
        const id = (made.current.id ||= newClassId()), again = made.current.tried;
        if (again && await classIsMade(id)) return `/class/${id}`;
        const series = meets ? seriesOf(times, { from: start, until: end, tz: localZone() }) : [], videos = meets && times.online ? await videosFor(series, prefs, teacherId, name.trim()) : [];
        made.current.tried = true;
        await createClass(teacherId, { id, sessions: sessionsFor(series, { id, name: name.trim() }, { uid: teacherId, name: user?.displayName || 'Teacher' }, times, videos), teacherName: user?.uid === teacherId ? user.displayName : null, name: name.trim(), ages: kind === 'training' ? 'adults' : ages!, policy: pol, level: kind === 'training' ? course.trim() || NO_COURSE : level, themeColor, lessonStyle, kind, org: org?.id, extra: { ...classDefaults(pol), ...(kind==='language'?{learningProfile:{...learningProfile,ageGroup:AGE_GROUP[ages!]}}:{trainingProfile}), ...(start || end ? { dates: { start: start || null, end: end || null } } : {}) } });
        if (meets) { keepTimes(times); notice(['session-made', { cls: id, start: series[0].start, repeats: true }], { item: `${id}-0` }); }
        return `/class/${id}`;
      }, (to) => { opened = true; onCreated(to.slice('/class/'.length)); });
      if (!opened) onClose(); // left before it was made
    } catch (err) {
      console.error(err);
      setError(err instanceof LimitError ? err.message : 'We couldn’t make the class. Try again.');
      setBusy(false);
    }
  }

  // Closing by mistake never throws away what was filled in.
  const filled = JSON.stringify([name.trim(), ages, start, end, course, trainingProfile, learningProfile, times.days]);
  const [opened] = useState(filled);
  const close = () => void closeUnlessTyped(filled !== opened, onClose);
  const missing = [!name.trim() && 'a class name', kind !== 'training' && !ages && 'how old your learners are', meets && !hasTimes(times) && 'a start time'].filter(Boolean);
  const training = kind === 'training', trainer = !trainingBlock(teacherId, account), colour = theme(themeColor);
  const pick = <ClassKindPicker kind={kind} onChange={setKind} uid={teacherId} />;
  return (
    <Window title="Make a class" size="md" steady className="new-class" onClose={close} closeDisabled={busy} onSubmit={() => void submit()}
      note={error ? <span className="error" role="alert">{error}</span> : missing.length ? `Still needed: ${[missing.slice(0, -1).join(', '), missing.at(-1)].filter(Boolean).join(' and ')}` : undefined}
      actions={<>
        <button type="button" className="btn" onClick={close} disabled={busy}>Cancel</button>
        <button type="submit" className="btn primary" disabled={busy || !!missing.length}>{busy ? 'Making the class…' : 'Make the class'}</button>
      </>}>
      {/* The class as it will look on the Classes page, as the teacher types. */}
      <div className="nc-look" style={{ ['--accent' as string]: colour.accent, ['--accent-text' as string]: colour.text }} aria-hidden="true">
        <CoverArt cover={null} classId="" className="cw-cover-art" />
        <span><b>{name.trim() || 'Your new class'}</b><small>{training ? course.trim() || NO_COURSE : level}</small></span>
      </div>
      <ClassNameField value={name} onChange={setName} autoFocus />
      {onlyTraining && <span className="hint">Teacher trainers like you make the teacher training classes. {currentOrg()?.name} makes the language classes.</span>}
      {!onlyTraining && trainer && pick}
      {!training ? <LevelPicker value={level} onChange={setLevel} /> : (
        <label className="field">
          Course
          <SuggestionInput value={course} onChange={(next) => { setCourse(next); setTrainingProfile(profileForCourse(trainingProfile, course, next)); }} suggestions={COURSES} />
        </label>
      )}
      {!training && <AgesField value={ages} org={currentOrg()} onChange={pickAges} />}
      {calendar && <ClassTimesFields title="Days and times (optional)" hint="Choose the days it meets, and the lessons appear in your calendar. You can add them later." value={times} onChange={setTimes} uid={teacherId} from={start} until={end} setFrom={setStart} setUntil={setEnd} />}
      <div className="field"><span>Colour</span>
        <div className="nc-colours" role="radiogroup" aria-label="Colour">
          {THEMES.map((c) => <button type="button" key={c.key} role="radio" aria-checked={themeColor === c.key} aria-label={c.name} title={c.name} style={{ background: c.accent }} onClick={() => setThemeColor(c.key)} />)}
        </div>
      </div>
      <button type="button" className="nc-more" aria-expanded={more} onClick={(e) => { const b = e.currentTarget; setMore(!more); if (!more) requestAnimationFrame(() => b.scrollIntoView({ block: 'start', behavior: 'smooth' })); }}>
        <UiIcon name="next" size={16} />
        <span><b>More details</b><small>{!training && lessonStyle === 'young' && 'Lessons have the Young learner look. '}{meets ? 'Details' : 'Dates, details'} about your learners and how lessons look. You can add them later.</small></span>
      </button>
      {more && <div className="nc-extra">
        {!meets && <ClassDatesFields start={start} end={end} setStart={setStart} setEnd={setEnd} />}
        <LessonStylePicker value={lessonStyle} onChange={(v) => { ownStyle.current = true; setLessonStyle(v); }} colour={themeColor} />
        {training ? <TrainingProfileFields value={trainingProfile} onChange={(v) => { setTrainingProfile(v); setCourse(courseForProfile(course, trainingProfile, v)); }} /> : <ClassProfileFields value={learningProfile} onChange={setLearningProfile} />}
        {!onlyTraining && !trainer && pick}
      </div>}
    </Window>
  );
}

// Independent trainers are granted access by Super Admin; organisations keep their own policy.
export function trainingBlock(uid?: string, account?: Account | null): string {
  const org = currentOrg();
  if (!account) return 'Checking teacher-training access…';
  if (!account.org) return account.teacherTrainer ? '' : 'Your account needs teacher trainer access. Ask ELT Suite support to turn it on. You don’t need an organisation.';
  if (!org || org.id !== account.org) return 'Loading your organisation’s teacher-training settings…';
  if (!org.allow?.trainers) return `${org.name} doesn’t have teacher training classes yet. Ask one of its admins to email ELT Suite support, who can turn them on.`;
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
          <DateField label="Starts" quick="today" value={start} max={end || undefined} onChange={setStart} />
        </label>
        <span className="cdates-dash" aria-hidden="true">–</span>
        <label>
          <span className="hint">Finishes</span>
          <DateField label="Finishes" quick="none" value={end} min={start || undefined} onChange={setEnd} />
        </label>
      </span>
      <span className="hint">Optional. The dates show on the class, and on Home while the course runs.</span>
    </div>
  );
}

export function ClassKindPicker({ kind, onChange, uid, inSettings = false }: { kind: ClassKind; onChange: (k: ClassKind) => void; uid?: string; inSettings?: boolean }) {
  const account = useAccount(uid);
  // Existing courses remain usable if permission to create new ones is removed.
  const blocked = kind === 'training' ? '' : trainingBlock(uid, account);
  return (
    <div className="field">
      <span>Type of class</span>
      <div className="ck" role="radiogroup" aria-label="Type of class">
        <button type="button" role="radio" aria-checked={kind === 'language'} className={'ck-o' + (kind === 'language' ? ' on' : '')} onClick={() => onChange('language')}>
          <b>A language class</b>
          <span className="hint">For learners of English: lessons, tasks, live teaching and messages.</span>
        </button>
        <button type="button" role="radio" aria-checked={kind === 'training'} aria-disabled={!!blocked || undefined} className={'ck-o' + (kind === 'training' ? ' on' : '') + (blocked ? ' blocked' : '')} onClick={() => !blocked && onChange('training')}>
          <b>
            Teacher training {blocked && <span className="ck-lock">Access needed</span>}
          </b>
          <span className="hint">{blocked || 'Everything in a language class, plus tools for training teachers.'}</span>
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
