import { SpellingFields } from '../spelling/SpellingFields';
import type {Spelling} from '../spelling/model';
import { changedSettings } from '../lib/classSettings';
import { ClassNameField, ClassAppearanceFields } from './ClassFields';
import { WinRail, Window } from './Window';
import { SheetRow } from './phone/PhoneSheet';
import { Chevron } from './Chevron';
import { usePhone } from '../lib/useMedia';
import { ask } from '../lib/ask';
import { AgesRow } from './ClassAges';
import { limitsLine, DiscussionFields, MessageFields } from './ClassTalk';
import { useOrgShown, type ClassDiscussion, type ClassMessaging } from '../lib/classRules';
import './class-windows.css';
import { lessonStyleOf, type LessonStyle } from '../lib/lessonStyle';
import { TrainingProfileFields, courseForProfile, courseName, NO_COURSE, profileForCourse, profileFromClass } from '../training/TrainingProfileFields';
import { ClassProfileFields, defaultProfile } from '../ai/ClassProfileFields';
import { NSelect } from './Select';
import { UiIcon } from './UiIcon';
import { emailChoicesOf, nameChoicesOf, useAppOn, useMyOrg } from '../lib/admin';
import { tr } from '../lib/terms';
import { useEffect, useRef, useState } from 'react';
import { LevelPicker } from './LevelPicker';
import { DEFAULT_CODES } from '../lib/annotations';
import { updateClass, type ClassDoc, type Meeting, type NameShow } from '../lib/classes';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useClassTimes } from './ClassTimesPanel';
import { THEMES, type ThemeKey } from '../lib/themes';
import { TeachersPanel } from './TeachersPanel';
import { CoverPicker } from './Covers';
import { ClassDatesFields, ClassKindPicker } from './NewClassDialog';
import { auth } from '../lib/firebase';
import { LEARNER_WORDS, TEACHER_WORDS, termsOf, type Terms } from '../lib/terms';
import { LEARNER_TOOLS, learnerToolOn } from '../lib/toolbarPrefs';
import { LIVE_AUDIO, type LiveAudioMode } from '../lib/liveAudio';
import { AGE_GROUP, classProfile } from '../../functions/messaging/class-rules.js';

export function meetingProvider(url: string) {
  const u = url.toLowerCase();
  if (u.includes('zoom.us')) return 'Zoom';
  if (u.includes('meet.google.com')) return 'Meet';
  if (u.includes('teams.microsoft.com') || u.includes('teams.live.com')) return 'Teams';
  return 'Link';
}

export function ClassSettingsDialog({ c, onClose }: { c: ClassDoc; onClose: () => void }) {
  const calendar = useAppOn()('timetable'), times = useClassTimes(c);
  const sections = [{id:'about',label:'About',holds:'Name, level and dates',icon:'info'},{id:'times',label:'Class times',holds:'Days, times and place',icon:'calendar'},{id:'looks',label:'Looks',holds:'Colour, cover and lesson style',icon:'design'},{id:'meeting',label:'Meeting link',holds:'Your own link for calls',icon:'video'},{id:'live',label:'Live',holds:'Lessons you teach live',icon:'present'},{id:'messages',label:'Messages',holds:'Who can write to whom',icon:'message'},{id:'discussion',label:'Discussion',holds:'Who can post and reply',icon:'discuss'},{id:'people',label:'People',holds:'Names, pictures and teachers',icon:'groups'},{id:'writing',label:'Writing',holds:'Correction codes and spelling',icon:'pen'},{id:'printing',label:'Printing',holds:'What learners can print',icon:'print'}];
  const offered = sections.filter(x => x.id !== 'times' || calendar); // a part that only the calendar fills
  const [section,setSection] = useState('about');
  // On a phone the parts are a list, and one opens at a time.
  const phone = usePhone(), [inPart,setInPart] = useState(false), part = phone && inPart ? sections.find(x => x.id === section) : undefined;
  const [trainingProfile,setTrainingProfile]=useState(profileFromClass(c.trainingProfile,c.level));
  const [learningProfile,setLearningProfile]=useState(() => ({ ...defaultProfile, ...classProfile(c) }));
  const [spelling,setSpelling]=useState<Spelling>(c.spelling??{});
  const [name, setName] = useState(c.name);
  const [level, setLevel] = useState(c.level);
  // A language class has a level, a training class a course in its place: a class that changes kind starts with no course.
  const [course, setCourse] = useState(c.kind === 'training' ? (c.trainingProfile ? c.level === NO_COURSE ? '' : c.level : courseName(c.level)) : '');
  const [start, setStart] = useState(c.dates?.start ?? '');
  const [end, setEnd] = useState(c.dates?.end ?? '');
  const [lessonStyle, setLessonStyle] = useState<LessonStyle>(lessonStyleOf(c));
  const [themeColor, setThemeColor] = useState<ThemeKey>(c.themeColor);
  const [url, setUrl] = useState(c.meeting?.url ?? '');
  const [meetingId, setMeetingId] = useState(c.meeting?.meetingId ?? '');
  const [passcode, setPasscode] = useState(c.meeting?.passcode ?? '');
  const [visibility, setVisibility] = useState<Meeting['visibility']>(c.meeting?.visibility ?? 'live');
  const [codes, setCodes] = useState(c.codes ?? DEFAULT_CODES);
  const [cover, setCover] = useState<string>(c.cover ?? 'preset:waves');
  const [showMarker, setShowMarker] = useState(c.teaching?.showMarker !== false);
  const [seeLearners, setSeeLearners] = useState(c.teaching?.seeLearners !== false);
  const [ages, setAges] = useState(c.ages);
  const [messaging, setMessaging] = useState<ClassMessaging>(c.messaging ?? {});
  const [discussion, setDiscussion] = useState<ClassDiscussion>(c.discussion ?? {});
  const [photos, setPhotos] = useState(c.profile?.photos === true);
  const org = useMyOrg(), shown = useOrgShown(c.org), limits = shown && org?.id === c.org ? { ...shown, name: org?.name } : shown;
  // What the organisation lets its teachers choose from.
  const nameOk = nameChoicesOf(org?.policy);
  const emailOk = emailChoicesOf(org?.policy);
  const orgNames = org && nameOk.length < 4;
  const orgEmail = org && emailOk.length < 3;
  const [names, setNames] = useState<NameShow>(c.profile?.names && nameOk.includes(c.profile.names) ? c.profile.names : nameOk.includes('full') ? 'full' : nameOk[0]);
  const [nicks, setNicks] = useState<Record<string, string>>(c.nicknames ?? {});
  const [emailLink, setEmailLink] = useState<'off' | 'optional' | 'required'>(c.accounts?.email && emailOk.includes(c.accounts.email) ? c.accounts.email : emailOk.includes('optional') ? 'optional' : emailOk[0]);
  const [tools, setTools] = useState<Record<string, boolean>>(() => Object.fromEntries(LEARNER_TOOLS.map((t) => [t.k, learnerToolOn(t.k, c.learnerTools)])));
  const [showTools, setShowTools] = useState(false);
  const [kind, setKind] = useState<'language' | 'training'>(c.kind ?? 'language');
  const [terms, setTerms] = useState<Terms>(() => termsOf(c));
  const [liveAudio, setLiveAudio] = useState<LiveAudioMode>(c.liveAudio ?? 'self');
  // Learners printing lessons as worksheets, and the answer key with them. Both start off.
  const [printLearners, setPrintLearners] = useState(c.printing?.learners === true);
  const [printKey, setPrintKey] = useState(c.printing?.key === true);
  const [learners, setLearners] = useState<{ id: string; name: string }[] | null>(null);
  useEffect(() => {
    if (names !== 'nick' || learners) return;
    getDocs(collection(db, 'classes', c.id, 'learners'))
      .then((s) => setLearners(s.docs.map((d) => ({ id: d.id, name: String(d.data().displayName ?? '') })).sort((a, b) => a.name.localeCompare(b.name))))
      .catch(() => setLearners([]));
  }, [names, learners, c.id]);
  const [showCodes, setShowCodes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [leaving, setLeaving] = useState(false);

  const panel = (id: string): { role: string; 'aria-label'?: string; 'aria-labelledby'?: string } => (phone ? { role: 'region', 'aria-label': sections.find(x => x.id === id)?.label } : { role: 'tabpanel', 'aria-labelledby': `cs-nav-${id}` }), there = (id: string) => ({ ...panel(id), id: `cs-panel-${id}`, hidden: section !== id });
  const panels = useRef<HTMLDivElement>(null);
  useEffect(() => { if (phone) panels.current?.closest('.wn-body')?.scrollTo(0, 0); }, [phone, inPart]);
  const link = url.trim();
  const changes = () => ({
    name: name.trim() || c.name,
    level: kind === 'training' ? course.trim() || NO_COURSE : level,
    learningProfile,
    spelling,
    trainingProfile,
    dates: { start: start || null, end: end || null },
    themeColor,
    lessonStyle,
    cover,
    teaching: { showMarker, seeLearners },
    ages,
    messaging,
    discussion,
    profile: { photos, names },
    nicknames: Object.fromEntries(Object.entries(nicks).map(([k, v]) => [k, v.trim().slice(0, 30)]).filter(([, v]) => v)),
    accounts: { email: emailLink },
    learnerTools: tools,
    liveAudio,
    kind,
    terms,
    printing: { learners: printLearners, key: printLearners && printKey },
    meeting: link ? { url: link, meetingId: meetingId.trim(), passcode: passcode.trim(), visibility } : null,
    codes: codes.filter((x) => x.code.trim()).map((x) => ({ code: x.code.trim().slice(0, 6), meaning: x.meaning.trim().slice(0, 60) })),
  });
  // Unsaved changes: what would be saved now, against what was there when the window opened.
  const now = JSON.stringify(changes());
  const opened = useRef(now);
  const dirty = now !== opened.current;
  // Closing with unsaved changes asks first, so a stray Escape or click outside doesn't lose them.
  const tryClose = () => {
    if (busy) return;
    if (dirty && phone) void ask('Close without saving? You’ll lose your changes to this class. You can’t undo this.', { ok: 'Close without saving', cancel: 'Keep editing' }).then((ok) => { if (ok) onClose(); });
    else if (dirty) setLeaving(true);
    else onClose();
  };

  async function submit() {
    if (start && end && end < start) {setSection('about');setInPart(true);setError('The finish date must be on or after the start date.');return;}
    if (link && !/^https:\/\/[^\s]+\.[^\s]+/i.test(link)) return setError('The meeting link should start with https://');
    setBusy(true);
    setError('');
    try {
      const save = changedSettings(JSON.parse(opened.current) as Record<string, unknown>, JSON.parse(now) as Record<string, unknown>, c as unknown as Record<string, unknown>);
      if (save.kind && !c.terms) save.terms = terms; // another kind of class has other words: keep the ones shown here
      // A choice the organisation no longer allows is shown here as one it does: saving keeps what is shown.
      if (c.profile?.names && !nameOk.includes(c.profile.names)) save['profile.names'] = names;
      if (c.accounts?.email && !emailOk.includes(c.accounts.email)) save['accounts.email'] = emailLink;
      if (Object.keys(save).length) await updateClass(c, save);
      onClose();
    } catch (err) {
      console.error(err);
      setError('We couldn’t save these class settings. Try again. If the problem continues, contact support.');
      setBusy(false);
    }
  }

  return (<>
    <Window
      kicker={part ? 'Class settings' : c.name} title={part ? part.label : 'Class settings'} label="Class settings" up={part && (() => setInPart(false))} size="lg" steady className="cs-dialog" bodyClassName="wn-split"
      onClose={() => (leaving ? setLeaving(false) : tryClose())} closeDisabled={busy} onSubmit={() => void submit()}
      note={leaving
        ? <span className="cs-foot-msg" role="alert">Close without saving? You’ll lose your changes to this class. You can’t undo this.</span>
        : error ? <span className="error cs-foot-msg" role="alert">{error}</span> : dirty ? 'You have unsaved changes.' : undefined}
      actions={leaving ? (
        <>
          <button type="button" className="btn" onClick={() => setLeaving(false)} autoFocus>
            Keep editing
          </button>
          <button type="button" className="btn set-danger" onClick={onClose}>
            Close without saving
          </button>
        </>
      ) : (
        <>
          <button type="button" className="btn" onClick={tryClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save changes'}
          </button>
        </>
      )}>
        {/* The sections down the left (the shared rail), one at a time on the right. */}
        <div className="cs-layout">{phone ? !part && <ul className="cs-list">{offered.map(x => <li key={x.id}><SheetRow icon={x.icon} label={x.label} hint={x.holds} end={<Chevron side size={16}/>} onClick={() => {setSection(x.id);setInPart(true);}}/></li>)}</ul> : <WinRail label="Class settings sections" items={offered.map(item => ({ k: item.id, label: item.label, icon: item.icon }))} value={section} onChange={setSection} idFor={id => `cs-panel-${id}`} tabIdFor={id => `cs-nav-${id}`}/>}<div className="cs-panels" hidden={phone && !part} ref={panels}>
        <section className="cs-panel" {...there('about')}>
        <h3 className="cs-sec">About the class</h3>

        <ClassNameField value={name} onChange={setName}/>
        <ClassKindPicker kind={kind} onChange={setKind} uid={auth.currentUser?.uid} inSettings />
        <ClassDatesFields start={start} end={end} setStart={setStart} setEnd={setEnd} />
        {c.kind === 'training' && kind === 'language' && (
          <span className="error" role="alert">
            In a language class, lessons don’t show the teacher training tools: language analysis cards, lesson plans, observation forms, video comments and loop input notes. To get them back, change this setting again.
          </span>
        )}
        {kind === 'language' ? (
          <LevelPicker value={level} onChange={setLevel} />
        ) : (
          <label className="field">
            Course
            <input value={course} onChange={(e) => {setCourse(e.target.value);setTrainingProfile(profileForCourse(trainingProfile,course,e.target.value));}} placeholder="For example: CELTA" />
          </label>
        )}

        {kind === 'language' && <ClassProfileFields value={learningProfile} onChange={setLearningProfile} askAge={!ages || learningProfile.ageGroup !== AGE_GROUP[ages]}/>}
        {kind === 'training' && <TrainingProfileFields value={trainingProfile} onChange={v=>{setTrainingProfile(v);setCourse(courseForProfile(course,trainingProfile,v));}}/>}

        </section>
        {calendar && <section className="cs-panel" {...there('times')}>{times.panel}</section>}
        <section className="cs-panel" {...there('looks')}>
        <h3 className="cs-sec">Style</h3>
        <ClassAppearanceFields style={lessonStyle} onStyle={setLessonStyle} theme={themeColor} onTheme={setThemeColor}/>
        <div style={{ ['--accent' as string]: THEMES.find((t) => t.key === themeColor)?.accent }}>
          <CoverPicker classId={c.id} value={cover} onChange={setCover} />
        </div>

        </section>
        <section className="cs-panel" {...there('meeting')}>
        <h3 className="cs-sec">Your own meeting link</h3>
        <div className="field">
          <span className="sr-only">Meeting link</span>
          <span className="hint">{tr('Zoom, Google Meet, Microsoft Teams or any other link. Learners get a Join call button.')}</span>
          <span style={{ position: 'relative', display: 'block' }}>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://" style={{ width: '100%', paddingRight: 70 }} aria-label="Meeting link" />
            {url.trim() && <span className="provider">{meetingProvider(url).toUpperCase()}</span>}
          </span>
        </div>
        {url.trim() && (
          <>
            <div className="two">
              <label className="field">
                <span>
                  Meeting ID <span className="hint">(optional)</span>
                </span>
                <input value={meetingId} onChange={(e) => setMeetingId(e.target.value)} />
              </label>
              <label className="field">
                <span>
                  Passcode <span className="hint">(optional)</span>
                </span>
                <input value={passcode} onChange={(e) => setPasscode(e.target.value)} />
              </label>
            </div>
            <label className="field">
              When learners see the link
              <NSelect value={visibility} onChange={(e) => setVisibility(e.target.value as Meeting['visibility'])}>
                <option value="live">Only during a live lesson</option>
                <option value="before15">From 15 minutes before the lesson</option>
                <option value="always">Always</option>
              </NSelect>
            </label>
          </>
        )}

        </section>
        <section className="cs-panel" {...there('live')}>
        <h3 className="cs-sec">Live lessons</h3>
        <div className="field">
          <span>While teaching</span>
          <label className="switch-row">
            <span>
              Show learners where I am
              <span className="hint">{tr('Learners see which task you’re teaching')}</span>
            </span>
            <input type="checkbox" checked={showMarker} onChange={() => setShowMarker((v) => !v)} />
          </label>
          <label className="switch-row">
            <span>
              Show me where learners are
              <span className="hint">{tr('See which task each learner is doing')}</span>
            </span>
            <input type="checkbox" checked={seeLearners} onChange={() => setSeeLearners((v) => !v)} />
          </label>
        </div>
        <div className="field">
          <span>Sounds and videos in live lessons</span>
          <div className="cs-audio" role="radiogroup" aria-label="Sounds and videos in live lessons">
            {LIVE_AUDIO.map((o) => (
              <button key={o.k} type="button" role="radio" aria-checked={liveAudio === o.k} className={'cs-audio-o' + (liveAudio === o.k ? ' on' : '')} onClick={() => setLiveAudio(o.k)}>
                <b>{o.label}</b>
                <span className="hint">{o.about}</span>
              </button>
            ))}
          </div>
          <span className="hint">{tr('Outside live lessons, learners always play sounds themselves.')}</span>
        </div>
        </section>
        <section className="cs-panel" {...there('messages')}>
        <h3 className="cs-sec">Messages</h3>
        <div className="talk-list"><AgesRow value={ages} was={c.ages} now={{ messaging, discussion }} org={limits} onChange={(a) => { setAges(a); setLearningProfile((p) => ({ ...p, ageGroup: AGE_GROUP[a] })); }} onStart={(x) => { setMessaging((m) => ({ ...m, ...x.messaging })); setDiscussion((d) => ({ ...d, ...x.discussion })); }} />
        <MessageFields value={messaging} ages={{ ages, learningProfile }} org={limits} onChange={(x) => setMessaging((m) => ({ ...m, ...x }))} /></div>
        </section>
        <section className="cs-panel" {...there('discussion')}>
        <h3 className="cs-sec">Discussion</h3>
        <div className="talk-list"><DiscussionFields value={discussion} org={limits} onChange={(x) => setDiscussion((d) => ({ ...d, ...x }))} nameOf={learners ? (id) => learners.find((l) => l.id === id)?.name ?? 'Someone who left' : undefined} /></div>
        </section>
        <section className="cs-panel" {...there('people')}>
        <h3 className="cs-sec">People</h3>
        <div className="field">
          <span>What to call people in this class</span>
          <span className="hint">The app uses these words in this class, for you and for them.</span>
          <TermRow label="Name for learners" words={LEARNER_WORDS} one={terms.learner} many={terms.learners} onChange={(a, b) => setTerms({ ...terms, learner: a, learners: b })} />
          <TermRow label="Name for teachers" words={TEACHER_WORDS} one={terms.teacher} many={terms.teachers} onChange={(a, b) => setTerms({ ...terms, teacher: a, teachers: b })} />
        </div>
        <div className="field cs-learners">
          <span>{tr('Learners')}</span>
          <label className="cs-row">
            <span>
              Profile pictures
              <span className="hint">Everyone in the class can see the photos</span>
            </span>
            <NSelect value={photos ? 'photos' : 'icons'} onChange={(e) => setPhotos(e.target.value === 'photos')}>
              <option value="icons">Only the ready-made pictures</option>
              <option value="photos">Ready-made pictures or their own photo</option>
            </NSelect>
          </label>
          <label className="cs-row">
            <span>
              Names other learners see
              <span className="hint">{orgNames ? (nameOk.length === 1 ? `Set by ${org?.name}` : limitsLine(org?.name)) : 'You always see full names'}</span>
            </span>
            <NSelect value={names} disabled={nameOk.length === 1} onChange={(e) => setNames(e.target.value as NameShow)}>
              {nameOk.includes('first') && <option value="first">First name only (Anna)</option>}
              {nameOk.includes('initial') && <option value="initial">First name and initial (Anna S.)</option>}
              {nameOk.includes('full') && <option value="full">Full name (Anna Silva)</option>}
              {nameOk.includes('nick') && <option value="nick">{tr('A nickname from me')}</option>}
            </NSelect>
          </label>
          {names === 'nick' && (
            <div className="cs-nicks">
              {learners === null ? (
                <span className="hint">{tr('Opening the learners…')}</span>
              ) : learners.length === 0 ? (
                <span className="hint">{tr('No learners in this class yet.')}</span>
              ) : (
                learners.map((l) => (
                  <label key={l.id} className="cs-nick">
                    <span>{l.name}</span>
                    <input value={nicks[l.id] ?? ''} placeholder={l.name.split(' ')[0]} maxLength={30} onChange={(e) => setNicks((n) => ({ ...n, [l.id]: e.target.value }))} aria-label={`Nickname for ${l.name}`} />
                  </label>
                ))
              )}
              <span className="hint">{tr('Learners without a nickname show their first name.')}</span>
            </div>
          )}
          <label className="cs-row">
            <span>
              Email and Google sign-in
              <span className="hint">{tr('Learners can link a Google account to sign in, and add an email for message summaries')}</span>
            </span>
            {orgEmail && <span className="hint cs-org">{emailOk.length === 1 ? `Set by ${org?.name}` : limitsLine(org?.name)}</span>}
            <NSelect value={emailLink} disabled={emailOk.length === 1} onChange={(e) => setEmailLink(e.target.value as 'off' | 'optional' | 'required')}>
              {emailOk.includes('off') && <option value="off">Not for this class</option>}
              {emailOk.includes('optional') && <option value="optional">{tr('Learners can if they want')}</option>}
              {emailOk.includes('required') && <option value="required">{tr('Every learner must')}</option>}
            </NSelect>
          </label>
          <div className="cs-row cs-tools-row">
            <span>
              Writing tools
              <span className="hint">The tools {terms.learners} can use in messages, notes and shared documents. {LEARNER_TOOLS.filter((t) => tools[t.k]).length} of {LEARNER_TOOLS.length} on.</span>
            </span>
            <button type="button" className="btn small-btn" onClick={() => setShowTools((v) => !v)}>
              {showTools ? 'Done' : 'Choose…'}
            </button>
          </div>
          {showTools && (
            <div className="cs-tools">
              {LEARNER_TOOLS.map((t) => (
                <label key={t.k} className={'cs-tool' + (tools[t.k] ? ' on' : '')}>
                  <input type="checkbox" checked={!!tools[t.k]} onChange={() => setTools((x) => ({ ...x, [t.k]: !x[t.k] }))} />
                  <span>{t.label}</span>
                </label>
              ))}
              <span className="hint">{tr('Pronunciation, grammar labels and definitions start switched off. Turn them on when learners are ready for them.')}</span>
            </div>
          )}
        </div>
        <TeachersPanel c={c} />

        </section>
        <section className="cs-panel" {...there('writing')}>
        <h3 className="cs-sec">Writing</h3>
        <div className="field">
          <span className="row-between">
            Correction codes for writing
            <button type="button" className="btn small-btn" aria-expanded={showCodes} aria-label={showCodes ? 'Close the correction codes' : 'Edit the correction codes'} onClick={() => setShowCodes((v) => !v)}>
              {showCodes ? 'Close' : 'Edit'}
            </button>
          </span>
          {!showCodes ? (
            <span className="hint">{codes.map((x) => x.code).join(' · ')}</span>
          ) : (
            <span className="codes-edit">
              {codes.map((x, i) => (
                <span key={i} className="code-row">
                  <input value={x.code} maxLength={6} aria-label="Code" onChange={(e) => setCodes(codes.map((y, k) => (k === i ? { ...y, code: e.target.value } : y)))} />
                  <input value={x.meaning} maxLength={60} aria-label="Meaning" onChange={(e) => setCodes(codes.map((y, k) => (k === i ? { ...y, meaning: e.target.value } : y)))} />
                  <button type="button" className="icon-btn" aria-label="Remove code" onClick={() => setCodes(codes.filter((_, k) => k !== i))}>
                    <UiIcon name="close" size={16} />
                  </button>
                </span>
              ))}
              <span style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn small-btn" onClick={() => setCodes([...codes, { code: '', meaning: '' }])}>
                  <UiIcon name="plus" size={14} /> Add a code
                </button>
                <button type="button" className="btn small-btn" onClick={() => setCodes(DEFAULT_CODES)}>
                  Use the standard codes
                </button>
              </span>
            </span>
          )}
        </div>
        <SpellingFields label="Class spelling" value={spelling} onChange={setSpelling} inherit/>
        </section>
        <section className="cs-panel" {...there('printing')}>
        <h3 className="cs-sec">Printing</h3>
        <div className="field">
          <span>{tr('What learners can print')}</span>
          <label className="switch-row">
            <span>
              {tr('Learners can print lessons')}
              <span className="hint">{tr('Learners get a Print button in each lesson, like yours, and choose whether to include their answers. Exams never print.')}</span>
            </span>
            <input type="checkbox" checked={printLearners} onChange={() => setPrintLearners((v) => !v)} />
          </label>
          <label className={'switch-row' + (printLearners ? '' : ' off')}>
            <span>
              {tr('Learners can print the answer key')}
              <span className="hint">{printLearners ? tr('The key prints on a separate page, so learners can see the answers before they check their work.') : tr('Turn on printing lessons first.')}</span>
            </span>
            <input type="checkbox" checked={printLearners && printKey} disabled={!printLearners} onChange={() => setPrintKey((v) => !v)} />
          </label>
        </div>
        </section></div></div>
    </Window>
    {times.windows}
  </>);
}

function TermRow({ label, words, one, many, onChange }: { label: string; words: [string, string][]; one: string; many: string; onChange: (one: string, many: string) => void }) {
  const preset = words.some(([a]) => a === one);
  const [own, setOwn] = useState(!preset);
  const cap = (x: string) => x.slice(0, 1).toUpperCase() + x.slice(1);
  return (
    <div className="cs-term">
      <span className="cs-term-l">{label}</span>
      <span className="cs-term-opts" role="radiogroup" aria-label={label}>
        {words.map(([a, b]) => (
          <button key={a} type="button" role="radio" aria-checked={!own && one === a} className={'ap-chip' + (!own && one === a ? ' on' : '')} onClick={() => (setOwn(false), onChange(a, b))}>
            {cap(b)}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={own} className={'ap-chip' + (own ? ' on' : '')} onClick={() => setOwn(true)}>
          Your own…
        </button>
      </span>
      {own && (
        <span className="cs-term-own">
          <input value={one} placeholder="One: apprentice" maxLength={24} onChange={(e) => onChange(e.target.value.toLowerCase(), many)} aria-label="One person" />
          <input value={many} placeholder="Plural: apprentices" maxLength={26} onChange={(e) => onChange(one, e.target.value.toLowerCase())} aria-label="More than one" />
        </span>
      )}
    </div>
  );
}
