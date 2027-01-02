import { MySupportNote } from '../components/LearnerSupport';
import { googleHere } from '../lib/native';
import { Select } from '../components/Select';
import { TypingSettings } from '../predict/TypingSettings';
import { byTouch } from '../lib/touch';
import { usePhone } from '../lib/useMedia';
import { SchwaSettings } from '../schwa/SchwaSettings';
import { PageFrame } from '../components/PageFrame';
import { scrollPageTo } from '../lib/pageScroll';
import { ShortcutSettings } from '../components/ShortcutSettings';
import { isFinished, setStartHidden, STEPS, useStart } from '../start/steps';
import { TeacherPassword } from '../components/TeacherPassword';
import { ChangeName } from '../components/ChangeName';
import { SpellingSettings } from '../spelling/SpellingSettings';
import { isLearnerEmail } from '../lib/learners';
import { cleanCode } from '../lib/codes';
import { askText } from '../lib/ask';
import { NSelect } from '../components/Select';
import { answerOf, profileFieldsOf, saveProfileAnswer, useAccount, useMyOrg, useTeacherProfile, type ProfileField } from '../lib/admin';
import { ProfileIcon } from '../components/ProfileIcons';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { notSession } from '../lib/classes';
import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { isLearningTab } from '../lib/learningTab';
import { TopBar } from '../components/TopBar';
import { MainNav } from './ColleaguesPage';
import { Avatar } from '../components/avatars';
import { AvatarPicker } from '../components/AvatarPicker';
import { DeleteAccountDialog } from '../components/DeleteAccountDialog';
import { AppSetupDialog, usePush } from '../components/AppSetup';
import { TextSizes, TextSizeSays } from '../components/TextSizeControl';
import { isStandalone } from '../lib/push';
import { radioKeys } from '../lib/radioKeys';
import { ThemeChoice } from '../lib/theme';
import { buzz, buzzOn, canBuzz, setBuzz } from '../lib/buzz';
import { AFTER, chime, enterSendOn, saveEnterSend, saveMsgPrefs, setSounds, soundsOn, useMsgPrefs } from '../lib/chat';
import { UiIcon } from '../components/UiIcon';
import { PIC_QUALITY, type PicQuality } from '../lib/picturePrepare';
import { SoundRecordings } from '../components/SoundRecordings';
import { SfxSettings } from '../components/SfxSettings';
import { isOwner } from '../lib/phonAudio';
import { useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { TOOL_FACE } from '../editor/TaskEditor';
import { TextColorTool } from '../editor/TextColor';
import { HighlightTool } from '../editor/Highlight';
import { EmojiTool } from '../emoji/EmojiPicker';
import { SymbolTool } from '../editor/Symbols';
import { ProsodyTool } from '../editor/Prosody';
import { MyPlan } from '../components/MyPlan';
import { TOOLS, resetTools, setToolPlace, useToolbarPrefs, type ToolPlace } from '../lib/toolbarPrefs';
import { Languages, LangChips, SELF as LANG_SELF } from '../components/LangChips';
import { BlockedPeople } from '../components/BlockedPeople';
import { AiYesSettings } from '../components/AiYes';
import { CalendarSettings } from './timetable/CalendarSettings';
import { setLessonStartHidden, useLessonStartHidden } from '../editor/LessonStart';
import { Window, WinCloseIcon } from '../components/Window';
import { maySignOut } from '../lib/unsentAnswers';
import './control.css';
import { NewsRow } from '../emails/NewsRow';
import { isProxyTab } from '../lib/proxy';
import './settings.css';

// Everything about you and how ELT Suite behaves for you, in one place.

const slug = (t: string) => 'set-' + t.toLowerCase().replace(/[^a-z]+/g, '-');
const narrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;
// While searching, every group is looked through; the parts and rows without the words are left out.
const SearchCtx = createContext('');
// Settings as one list of places, each a short page. `first` starts a new block in the list.
type Group = { k: string; label: string; icon: string; first?: boolean };
const GROUPS: Group[] = [
  { k: 'you', label: 'You', icon: 'person' },
  { k: 'plan', label: 'Plan and usage', icon: 'board' },
  { k: 'look', label: 'Appearance', icon: 'design', first: true },
  { k: 'messages', label: 'Notifications and tips', icon: 'announce' },
  { k: 'lessons', label: 'Writing lessons', icon: 'edit', first: true },
  { k: 'spelling', label: 'Spelling', icon: 'check' },
  { k: 'calendar', label: 'Calendar', icon: 'calendar' },
  { k: 'storage', label: 'Pictures', icon: 'picture' },
  { k: 'sounds', label: 'Sounds', icon: 'mic' },
  { k: 'keys', label: 'Keyboard shortcuts', icon: 'keyboard' },
  { k: 'ai', label: 'AI', icon: 'board' },
  { k: 'account', label: 'Sign-in and account', icon: 'lock', first: true },
];
const TEACHER_ONLY = ['plan', 'lessons', 'calendar', 'storage', 'sounds', 'keys'];
const useGroups = () => {
  const phone = usePhone(); // a phone has no keys to press
  const teacher = useAuth().profile?.role === 'teacher';
  return (teacher ? GROUPS.filter((g) => (g.k !== 'sounds' || !isOwner()) && (g.k !== 'keys' || !phone)) : GROUPS.filter((g) => !TEACHER_ONLY.includes(g.k) && !(g.k === 'account' && isLearningTab())).map((g) => (g.k === 'messages' ? { ...g, label: 'Messages', icon: 'message' } : g)));
};
const groupOf = (title: string) =>
  /^(Profile|Your profile)/.test(title) ? 'you'
  : /^Plan/.test(title) ? 'plan'
  : /^(Sign-in|Account)/.test(title) ? 'account'
  : /^(Appearance|Text size)/.test(title) ? 'look'
  : /^(Schwa|Messages|Home|Emails)/.test(title) ? 'messages'
  : /^AI$/.test(title) ? 'ai'
  : /^Spelling/.test(title) ? 'spelling'
  : /^Calendar/.test(title) ? 'calendar'
  : /^Pictures/.test(title) ? 'storage'
  : /^Sound/.test(title) ? 'sounds'
  : /^Keyboard/.test(title) ? 'keys'
  : 'lessons';
// The first part of a place needs no heading of its own: the place's name says it.
const PLAIN = /^(Profile|Plan|Appearance|Editing|Spelling|Calendar|Pictures|Sound|Keyboard|AI$)/;
const GroupCtx = createContext('');
function Section({ title, id = slug(title), children }: { icon?: string; title: string; id?: string; children: ReactNode }) {
  const q = useContext(SearchCtx);
  const group = useContext(GroupCtx);
  return (
    <section className="set-sec" id={id} data-title={title} data-group={groupOf(title)} hidden={!q && groupOf(title) !== group}>
      <h3 className={!q && PLAIN.test(title) ? 'sr-only' : 'stg-k'}>{title}</h3>
      <div className="set-card">{children}</div>
    </section>
  );
}

// The places down the left, you first. On a phone they are the first page, and each opens over it.
function SettingsNav({ group, setGroup, q, setSearch, me }: { group: string; setGroup: (g: string) => void; q: string; setSearch: (q: string) => void; me: ReactNode }) {
  const groups = useGroups();
  return (
    <aside className="stg-side">
      <label className="stg-search">
        <UiIcon name="search" size={16} />
        <input value={q} onChange={(e) => setSearch(e.target.value)} placeholder="Find a setting" aria-label="Find a setting" onKeyDown={(e) => e.key === 'Escape' && setSearch('')} />
        {q && <button type="button" onClick={() => setSearch('')} aria-label="Clear the search"><WinCloseIcon /></button>}
      </label>
      <nav className="stg-nav" aria-label="Settings">
        {groups.map((g) => {
          const on = group === g.k && !q.trim();
          return (
            <a key={g.k} href={'#set-group-' + g.k} className={'stg-place' + (g.k === 'you' ? ' is-you' : '') + (g.first ? ' is-first' : '') + (on ? ' on' : '')} aria-current={on ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setGroup(g.k); }}>
              {g.k === 'you' ? me : <><UiIcon name={g.icon} size={18} /><span>{g.label}</span></>}
              <span className="stg-go" aria-hidden="true"><UiIcon name="next" size={14} /></span>
            </a>
          );
        })}
      </nav>
    </aside>
  );
}

function Row({ title, hint, children }: { title: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="set-row">
      <span className="set-row-t">
        <b>{title}</b>
        {hint && <span className="hint">{hint}</span>}
      </span>
      <span className="set-row-c">{children}</span>
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className={'set-toggle' + (on ? ' on' : '')} onClick={() => onChange(!on)} />;
}

export function SettingsPage() {
  const { user, profile, signOutNow } = useAuth();
  const teacher = profile?.role === 'teacher';
  const [picking, setPicking] = useState(false);
  const [appOpen, setAppOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [enter, setEnter] = useState(enterSendOn());
  const lessonStartHidden = useLessonStartHidden();
  const [sounds, setS] = useState(soundsOn()), [vibrates, setVibrates] = useState(buzzOn);
  const push = usePush();
  const [naming, setNaming] = useState(false);
  const [nameSaid, setNameSaid] = useState('');
  const mine = useGroups();
  const navigate = useNavigate();
  const [soundsOpen, setSoundsOpen] = useState<'' | 'sounds' | 'effects'>('');
  const prefs = useMsgPrefs(teacher ? user?.uid : undefined);
  const [classIds, setClassIds] = useState<string[]>([]);
  useEffect(() => {
    if (!user || !teacher) return;
    const add = (ids: string[]) => setClassIds((cur) => [...new Set([...cur, ...ids])]);
    const u1 = onSnapshot(query(collection(db, 'classes'), where('teacherId', '==', user.uid)), (s) => add(s.docs.filter((d) => notSession(d.data())).map((d) => d.id)), () => {});
    const u2 = onSnapshot(query(collection(db, 'classes'), where('teacherIds', 'array-contains', user.uid)), (s) => add(s.docs.filter((d) => notSession(d.data())).map((d) => d.id)), () => {});
    return () => (u1(), u2());
  }, [user, teacher]);
  useEffect(() => {
    if (profile?.role === 'learner' && profile.classId) setClassIds([profile.classId]);
  }, [profile]);
  const [quality, setQ] = useState<PicQuality>(() => {
    try {
      const v = localStorage.getItem('ll.picQuality');
      return v === 'high' || v === 'small' ? v : 'standard';
    } catch {
      return 'standard';
    }
  });
  const pickQ = (v: PicQuality) => {
    setQ(v);
    try {
      localStorage.setItem('ll.picQuality', v);
    } catch {
      /* fine */
    }
  };
  const learnerAcct = isLearnerEmail(user?.email);
  const name = (learnerAcct ? (profile as { displayName?: string } | null)?.displayName : '') || user?.displayName || (learnerAcct ? 'Learner' : '');
  // Searching: only the parts and rows that mention the words stay in view.
  const [q, setSearch] = useState('');
  // The open place comes from the address (#set-group-look, or one part of it: #set-messages). With none, it is
  // you; on a phone, the list.
  const { hash, key: arrived, state: cameBy } = useLocation(), phone = usePhone();
  const asked = decodeURIComponent(hash.slice(1));
  const [group, setGroupState] = useState('you');
  useEffect(() => {
    if (asked.startsWith('set-group-')) { setGroupState(asked.slice(10)); return scrollPageTo(0); }
    const go = () => {
      const el = asked && document.getElementById(asked);
      if (!el) return;
      setGroupState(el.getAttribute('data-group') || 'you');
      window.setTimeout(() => document.getElementById(asked)?.scrollIntoView({ block: 'start' }), 60);
    };
    if (!asked) setGroupState('you');
    go();
    const t = window.setTimeout(go, 500);
    return () => window.clearTimeout(t);
  }, [asked, arrived]);
  const setGroup = (g: string) => { setSearch(''); navigate({ hash: 'set-group-' + g }, { replace: !narrow(), state: { list: narrow() } }); };
  // Out of a part, to the list of them: the step back it is, when that is where they were.
  const toList = () => { setSearch(''); if (asked && (cameBy as { list?: boolean } | null)?.list) navigate(-1); else if (asked) navigate({ hash: '' }, { replace: true }); };
  const inPart = phone && !!(asked || q.trim());
  const [none, setNone] = useState(false);
  useEffect(() => {
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const has = (el: Element) => words.every((w) => (el.textContent ?? '').toLowerCase().includes(w) || (el.querySelector('input, select') as HTMLInputElement | null)?.placeholder?.toLowerCase().includes(w));
    let shown = 0;
    document.querySelectorAll<HTMLElement>('.set-sec').forEach((sec) => {
      const titleHit = words.length > 0 && words.every((w) => (sec.dataset.title ?? '').toLowerCase().includes(w));
      const rows = [...sec.querySelectorAll<HTMLElement>('.set-row')];
      let any = !words.length || titleHit;
      rows.forEach((r) => {
        const hit = !words.length || titleHit || has(r);
        r.style.display = hit ? '' : 'none';
        if (hit) any = true;
      });
      if (!rows.length && words.length && has(sec)) any = true;
      sec.style.display = any ? '' : 'none';
      if (any) shown++;
    });
    setNone(words.length > 0 && shown === 0);
  }, [q]);

  return (
    <div className="shell">
      <TopBar {...(inPart ? { title: q.trim() ? 'Find a setting' : mine.find((g) => g.k === group)?.label, path: [{ label: 'Settings', to: '/settings' }], onUp: toList } : {})}>{teacher && <MainNav on="" />}</TopBar>
      <PageFrame as="div" kind="read">
      <div className={'stg' + (asked || q.trim() ? ' is-open' : '') + (q ? ' is-finding' : '')}>
      <SettingsNav group={group} setGroup={setGroup} q={q} setSearch={setSearch} me={
        <>
          <span className="stg-me-av">{profile?.avatar ? <Avatar k={profile.avatar} size={44} /> : <span className="set-av-i">{(name || user?.email || '').slice(0, 1).toUpperCase()}</span>}</span>
          <span className="stg-me-t"><b>{name || 'Add your name'}</b><span>{learnerAcct ? 'Learner' : user?.email || 'Learner'}</span></span>
        </>
      } />
      <GroupCtx.Provider value={group}>
      <SearchCtx.Provider value={q.trim()}>
      <main className="stg-main">
        <h1 className="sr-only">Settings</h1>
        <button type="button" className="stg-back" onClick={toList}><UiIcon name="prev" size={18} /> Settings</button>
        <h2 className="stg-title">{q.trim() ? `Results for “${q.trim()}”` : mine.find((g) => g.k === group)?.label}</h2>
        {q.trim() && none && <p className="hint set-none">No setting has those words. Try another word, such as “sound” or “picture”.</p>}

        <Section icon="person" title="Profile">
          <div className="set-me">
            <span className="set-av">{profile?.avatar ? <Avatar k={profile.avatar} size={56} /> : <span className="set-av-i">{(name || user?.email || '').slice(0, 1).toUpperCase()}</span>}</span>
            <span className="set-row-t">
              {naming ? <ChangeName name={name} onClose={(said) => { setNaming(false); setNameSaid(said ?? ''); }} /> : <b className="set-name">{name || 'You haven’t added your name yet'}</b>}
              {nameSaid && <span className="hint" role="status">{nameSaid}</span>}
              <span className="hint">{learnerAcct ? 'Learner' : user?.email || (teacher ? '' : 'Learner')}</span>
            </span>
            <span className="set-me-acts">
              {teacher && !naming && <button type="button" className="btn small-btn" onClick={() => { setNameSaid(''); setNaming(true); }}>{name ? 'Change name' : 'Add your name'}</button>}
              <button type="button" className="btn small-btn" onClick={() => setPicking(true)}>
                Change picture
              </button>
            </span>
          </div>
        </Section>

        {teacher && user && <Section icon="board" title="Plan and usage"><MyPlan uid={user.uid} /></Section>}

        <Section icon="design" title="Appearance and this device">
          <Row title="Light or dark" hint="Or the same as your device">
            <ThemeChoice />
          </Row>
          {canBuzz() && <Row title="Vibration" hint="Your phone vibrates when you hold, move or finish something.">
            <Toggle label="Vibration" on={vibrates} onChange={(v) => { setBuzz(v); setVibrates(v); buzz('tick'); }} />
          </Row>}
          {!isStandalone() && <Row title="Add ELT Suite to your home screen" hint="ELT Suite then opens like an app">
            <button type="button" className="btn small-btn" onClick={() => setAppOpen(true)}>
              Show me how
            </button>
          </Row>}
        </Section>

        <Section icon="textSize" title="Text size and reading">
          <ReadingRows />
          {!teacher && profile?.role === 'learner' && profile.classId && <MyLanguages classId={profile.classId} learnerId={profile.learnerId} />}
          <MySupportNote />
        </Section>

        {teacher && user && <OrgProfile uid={user.uid} />}

        {teacher && user && <Section icon="edit" title="Predictive typing"><TypingSettings uid={user.uid} Row={Row} Toggle={Toggle} /></Section>}
        {teacher && <Section icon="task" title="Editing">
          <Row title="Ways to start a blank lesson" hint="Show ideas under task 1 of a new lesson: make a task with AI, import one, or use an activity from the Resource Hub">
            <Toggle label="Ways to start a blank lesson" on={!lessonStartHidden} onChange={(v) => setLessonStartHidden(!v)} />
          </Row>
        </Section>}
        {user&&<Section icon="edit" title="Spelling"><SpellingSettings uid={user.uid} learner={!teacher} /></Section>}
        {teacher && user && <SchwaSettings uid={user.uid} Section={Section} Row={Row} Toggle={Toggle} />}
        <Section icon="message" title="Messages">
          {!isLearningTab() && <PushRow push={push} more={() => setAppOpen(true)} />}
          <Row title="Enter to send" hint="When this setting is off, Enter starts a new line and you press the button to send">
            <Toggle label="Enter to send" on={enter} onChange={(v) => (saveEnterSend(v), setEnter(v))} />
          </Row>
          <Row title="Sounds" hint="Play a soft sound for new messages">
            <Toggle label="Sounds" on={sounds} onChange={(v) => (setSounds(v), setS(v), v && chime('in'))} />
          </Row>
          {teacher && user && (
            <>
              <Row title="Read receipts" hint={prefs.receipts !== false ? 'Others see when you’ve read their messages, and you see when they’ve read yours' : 'Off: nobody sees when you’ve read their messages, and you don’t see when they’ve read yours'}>
                <Toggle label="Read receipts" on={prefs.receipts !== false} onChange={(v) => saveMsgPrefs(user.uid, { receipts: v })} />
              </Row>
              <Row title="Email me about unread messages" hint="A short summary of unread messages">
                <Toggle label="Email me about unread messages" on={prefs.email} onChange={(v) => saveMsgPrefs(user.uid, { email: v, after: prefs.after })} />
              </Row>
              {prefs.email && (
                <Row title="How long to wait before sending">
                  <NSelect aria-label="When unread messages are emailed" className="set-select" value={prefs.after} onChange={(e) => saveMsgPrefs(user.uid, { after: Number(e.target.value) })}>
                    {AFTER.map(([m, l]) => (
                      <option key={m} value={m}>
                        {l}
                      </option>
                    ))}
                  </NSelect>
                </Row>
              )}
            </>
          )}
          <BlockedPeople />
        </Section>
        {teacher && user && !isLearningTab() && !isProxyTab() && <Section icon="mail" title="Emails from ELT Suite"><NewsRow uid={user.uid} Row={Row} Toggle={Toggle} /></Section>}

        {user && (
          <Section title="AI">
            <AiYesSettings learner={!teacher} Row={Row} Toggle={Toggle} />
          </Section>
        )}

        {teacher && user && (
          <Section icon="calendar" title="Calendar">
            <CalendarSettings uid={user.uid} owner={isOwner()} Row={Row} Toggle={Toggle} />
          </Section>
        )}

        {teacher && !phone && (
          <Section icon="settings" title="Keyboard shortcuts">
            <ShortcutSettings Row={Row} Toggle={Toggle} />
          </Section>
        )}
        {teacher && user && (
          <Section icon="home" title="Home">
            <StartSetting uid={user.uid} />
          </Section>
        )}
        {teacher && user && (
          <Section icon="picture" title="Pictures">
            <Row title="Picture quality" hint={PIC_QUALITY.find((p) => p.k === quality)?.about}>
              <span className="seg small-seg">
                {PIC_QUALITY.map((p) => (
                  <button key={p.k} type="button" className={quality === p.k ? 'on' : ''} onClick={() => pickQ(p.k)}>
                    {p.label}
                  </button>
                ))}
              </span>
            </Row>
          </Section>
        )}

        {teacher && <ToolbarSettings />}

        {teacher && !isOwner() && (
          <Section icon="mic" title="Sounds">
            <Row title="The sounds of English" hint="Every sound has a recording. Add your own, and your learners hear your voice.">
              <button type="button" className="btn small-btn" onClick={() => setSoundsOpen('sounds')}>Listen or record</button>
            </Row>
            <Row title="Sound effects" hint="Your own sound effects for recordings and videos. You’ll find them in the Media Editor.">
              <button type="button" className="btn small-btn" onClick={() => setSoundsOpen('effects')}>Open</button>
            </Row>
          </Section>
        )}

        {!teacher && user && profile?.role === 'learner' && !isLearningTab() && <LearnerAccount uid={user.uid} classId={profile.classId} />}

        {teacher && user?.email && !learnerAcct && <Section icon="lock" title="Sign-in and security"><TeacherPassword key={user.uid} user={user} /></Section>}

        {!isLearningTab() && <Section icon="lock" title="Account">
          <Row title="Sign out" hint="On this device">
            <button type="button" className="btn small-btn" onClick={() => void maySignOut(user?.uid).then((ok) => { if (ok) void signOutNow(); })}>
              Sign out
            </button>
          </Row>
          {teacher && !learnerAcct && <JoinRow uid={user?.uid} />}
          {teacher && (
            <Row title="Download my work" hint="Your files, lessons and learners’ marks, with archived classes">
              <button type="button" className="btn small-btn" onClick={() => user && void import('../lib/downloadMyWork').then((m) => m.downloadMyWork(user.uid))}>Download</button>
            </Row>
          )}
          {teacher && (
            <Row title="Delete my account" hint="Deletes your classes, lessons and learners’ work">
              <button type="button" className="btn small-btn set-danger" onClick={() => setDeleting(true)}>
                Delete…
              </button>
            </Row>
          )}
        </Section>}
      </main>
      </SearchCtx.Provider>
      </GroupCtx.Provider>
      </div>
      </PageFrame>
      {soundsOpen && <Window size="lg" title={soundsOpen === 'sounds' ? 'The sounds of English' : 'Sound effects'} onClose={() => setSoundsOpen('')}>{soundsOpen === 'sounds' ? <SoundRecordings /> : <SfxSettings />}</Window>}
      {picking && <AvatarPicker classIds={classIds} onClose={() => setPicking(false)} />}
      {appOpen && <AppSetupDialog onClose={() => { setAppOpen(false); void push.look(); }} />}
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
    </div>
  );
}

// For a teacher in no organisation: joining one with the code its admin gave them.
function JoinRow({ uid }: { uid?: string }) {
  const acc = useAccount(uid), nav = useNavigate();
  if (!acc || acc.org) return null;
  const type = async () => {
    const typed = await askText('Type the invitation code your admin gave you.', '', { ok: 'Continue', title: 'Join an organisation', check: (v) => (cleanCode(v).length < 8 ? 'The code has eight letters and numbers, such as ABCD-EF23.' : '') });
    if (typed) nav(`/?code=${encodeURIComponent(cleanCode(typed))}`);
  };
  return (
    <Row title="Join an organisation" hint="With an invitation code from its admin">
      <button type="button" className="btn small-btn" onClick={() => void type()}>
        Type the code
      </button>
    </Row>
  );
}

// Notifications on this device: a switch where one press is enough, or what to do first.
function PushRow({ push: { st, busy, err, turnOn, turnOff }, more }: { push: ReturnType<typeof usePush>; more: () => void }) {
  const title = 'Notifications on this device';
  if (st === null || st === 'unsupported' || st === 'not-ready' || st === 'denied')
    return <Row title={title} hint={st === null ? 'Checking…' : st === 'unsupported' ? 'This browser can’t show notifications' : st === 'not-ready' ? 'They are being set up and will be ready soon' : 'Blocked for ELT Suite. Allow them in this device’s settings'}>{null}</Row>;
  if (st === 'on' || st === 'off')
    return (
      <Row title={title} hint={err || (busy ? 'One moment…' : 'When a message or an announcement comes in')}>
        <Toggle label={title} on={st === 'on'} onChange={(v) => { if (!busy) void (v ? turnOn() : turnOff()); }} />
      </Row>
    );
  return (
    <Row title={title} hint={st === 'install-first' ? 'Add ELT Suite to your home screen first' : 'They need to be turned on again on this device'}>
      <button type="button" className="btn small-btn" onClick={more}>{st === 'install-first' ? 'Show me how' : 'Repair notifications'}</button>
    </Row>
  );
}

// The size of the words in tasks, and what makes them easier to read. The same as in your menu.
function ReadingRows() {
  const { profile, setReading } = useAuth();
  const r = profile?.reading ?? {};
  const seg = (label: string, names: string[], value: number, set: (i: 0 | 1 | 2) => void) => (
    <span className="seg small-seg" role="radiogroup" aria-label={label} onKeyDown={radioKeys}>
      {names.map((n, i) => <button key={n} type="button" role="radio" aria-checked={value === i} tabIndex={value === i ? 0 : -1} className={value === i ? 'on' : ''} onClick={() => set(i as 0 | 1 | 2)}>{n}</button>)}
    </span>
  );
  return (
    <>
      <Row title="Text size" hint={profile?.role === 'learner' ? 'In tasks, on Home and in flashcards' : <TextSizeSays />}><span className="set-sizes"><TextSizes /></span></Row>
      <Row title="Clearer font" hint="Dyslexia-friendly letters"><Toggle label="Clearer font" on={r.font === 'clear'} onChange={(v) => setReading({ font: v ? 'clear' : 'default' })} /></Row>
      <Row title="Line focus" hint={byTouch() ? 'Marks the paragraph you tap' : 'Dims everything except the paragraph you point at or type in'}><Toggle label="Line focus" on={!!r.focus} onChange={(v) => setReading({ focus: v })} /></Row>
      <Row title="High contrast" hint="Darker words and lines"><Toggle label="High contrast" on={!!r.contrast} onChange={(v) => setReading({ contrast: v })} /></Row>
      <Row title="Letter spacing">{seg('Letter spacing', ['Normal', 'Wide', 'Wider'], r.letter ?? 0, (i) => setReading({ letter: i }))}</Row>
      <Row title="Line spacing">{seg('Line spacing', ['Normal', 'Open', 'Wide'], r.line ?? 0, (i) => setReading({ line: i }))}</Row>
    </>
  );
}

// Which tools the text toolbar shows, which wait behind the › arrow, and which are hidden.
// The real toolbar, drawn with the real buttons: drag a tool between the bar, the › tray and the shelf.
function ToolbarSettings() {
  const place = useToolbarPrefs(), phone = usePhone();
  const ed = useEditor({ extensions: [StarterKit], content: '', editable: false });
  const face = (k: string) =>
    !ed ? null : k === 'color' ? <TextColorTool editor={ed} /> : k === 'highlight' ? <HighlightTool editor={ed} /> : k === 'icons' ? <EmojiTool editor={ed} /> : k === 'symbols' ? <SymbolTool editor={ed} /> : k === 'pron' ? <ProsodyTool editor={ed} /> : <span className="tool">{TOOL_FACE[k]}</span>;
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<ToolPlace | null>(null);
  const ORDER: ToolPlace[] = ['show', 'more', 'hide'];
  const NAMES: Record<ToolPlace, string> = { show: 'On the toolbar', more: 'Behind ›', hide: 'Not shown' };
  const drop = (z: ToolPlace) => (e: React.DragEvent) => {
    e.preventDefault();
    const k = e.dataTransfer.getData('text/tool') || drag;
    if (k) setToolPlace(k, z);
    setDrag(null);
    setOver(null);
  };
  const zone = (z: ToolPlace) => ({
    onDragOver: (e: React.DragEvent) => {
      if (!drag) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (over !== z) setOver(z);
    },
    onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null),
    onDrop: drop(z),
    'data-over': over === z || undefined,
  });
  const chip = (t: (typeof TOOLS)[number], big: boolean) => {
    const z = place(t.k);
    return (
      <span
        key={t.k}
        role="button"
        tabIndex={0}
        draggable
        className={'tbs-chip' + (big ? '' : ' wide') + (drag === t.k ? ' dragging' : '')}
        data-tip={big ? t.label : undefined}
        aria-label={`${t.label}: ${NAMES[z]}. Use the up and down arrows to move it.`}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/tool', t.k);
          e.dataTransfer.effectAllowed = 'move';
          setDrag(t.k);
        }}
        onDragEnd={() => {
          setDrag(null);
          setOver(null);
        }}
        onKeyDown={(e) => {
          const i = ORDER.indexOf(z);
          const to = e.key === 'ArrowDown' ? ORDER[i + 1] : e.key === 'ArrowUp' ? ORDER[i - 1] : undefined;
          if (!to) return;
          e.preventDefault();
          setToolPlace(t.k, to);
          requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-tool="${t.k}"]`)?.focus());
        }}
        data-tool={t.k}
      >
        <span className="tbs-face" aria-hidden="true" {...{ inert: "" }}>{face(t.k)}</span>
        {!big && <span className="tbs-name">{t.label}</span>}
      </span>
    );
  };
  const of = (z: ToolPlace) => TOOLS.filter((t) => place(t.k) === z);
  const more = of('more');
  const hidden = of('hide');
  // On a phone: a line for each tool, and where it is chosen from a sheet.
  if (phone) return (
    <Section icon="settings" title="Text toolbar">
      <span className="hint set-tb-intro">Choose where each tool is while you write. You can still find everything in + Add.</span>
      <ul className="tbs-rows">
        {TOOLS.map((t) => <li key={t.k}><span className="tbs-face" aria-hidden="true" {...{ inert: '' }}>{face(t.k)}</span><b>{t.label}</b>
          <Select label={`Where ${t.label} is`} value={place(t.k)} options={[{ v: 'show', label: 'On the toolbar' }, { v: 'more', label: 'With more tools', hint: 'Behind the arrow at the end' }, { v: 'hide', label: 'Not shown' }]} onChange={(v) => setToolPlace(t.k, v)} /></li>)}
      </ul>
      <div className="tbs-foot"><button type="button" className="btn small-btn" onClick={resetTools}>Back to the default</button></div>
    </Section>
  );
  return (
    <Section icon="settings" title="Text toolbar">
      <span className="hint set-tb-intro">Drag tools onto the toolbar, into the › tray, or onto the shelf to hide them. You can still find everything in + Add and the / menu.</span>
      <div className={'tbs' + (drag ? ' is-dragging' : '')}>
        <div className="tbs-bar toolbar" {...zone('show')} aria-label="On the toolbar">
          {of('show').map((t) => chip(t, true))}
          {of('show').length === 0 && <span className="tbs-empty">Drop tools here</span>}
          <span className="tbs-arrow" aria-hidden="true">›</span>
        </div>
        <div className="tbs-tray" {...zone('more')} aria-label="Behind the arrow">
          <span className="tbs-cap">Behind ›</span>
          <div className="tbs-list">
            {more.map((t) => chip(t, false))}
            {more.length === 0 && <span className="tbs-empty">Tools you use less often</span>}
          </div>
        </div>
        <div className="tbs-shelf" {...zone('hide')} aria-label="Not shown">
          <span className="tbs-cap">Not shown</span>
          <div className="tbs-list">
            {hidden.map((t) => chip(t, false))}
            {hidden.length === 0 && <span className="tbs-empty">Drop a tool here to hide it</span>}
          </div>
        </div>
        <div className="tbs-foot">
          <span className="hint">Or select a tool and press the up or down arrow.</span>
          <button type="button" className="btn small-btn" onClick={resetTools}>
            Back to the default
          </button>
        </div>
      </div>
    </Section>
  );
}

// The languages a learner sees translations in. Their teacher can set them too, and sees the change.
function MyLanguages({ classId, learnerId }: { classId: string; learnerId: string }) {
  const phone = usePhone(), [me, setMe] = useState<{ id: string; displayName: string; langs?: string[] } | null>(null), [open, setOpen] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'classes', classId, 'learners', learnerId), (s) => setMe(s.exists() ? { id: s.id, displayName: String(s.data().displayName ?? ''), langs: s.data().langs ?? [] } : null), () => setMe(null)), [classId, learnerId]);
  if (!me) return null;
  return (
    <Row title="Language for translations" hint={LANG_SELF}>
      {phone ? <button type="button" className="btn small-btn" aria-label={`Change your languages${me.langs?.length ? `: ${me.langs.join(', ')}` : ''}`} onClick={() => setOpen(true)}>{me.langs?.length ? me.langs.join(', ') : 'Choose'}</button> : <LangChips classId={classId} learner={me} all={[me]} edits self />}
      {open && <Languages classId={classId} learner={me} all={[me]} self onClose={() => setOpen(false)} />}
    </Row>
  );
}

// A learner's own sign-in and email, when their class allows it: Google sign-in, and an email for
// message summaries.
export function LearnerAccount({ uid, classId }: { uid: string; classId: string }) {
  const prefs = useMsgPrefs(uid);
  const [mode, setMode] = useState<'off' | 'optional' | 'required' | null>(null);
  const [email, setEmail] = useState('');
  const [saved, setSaved] = useState('');
  const [google, setGoogle] = useState(() => auth.currentUser?.providerData?.find((p) => p.providerId === 'google.com')?.email ?? '');
  const [msg, setMsg] = useState('');
  useEffect(() => {
    getDoc(doc(db, 'classes', classId)).then((s) => setMode(s.data()?.accounts?.email ?? 'optional'), () => setMode('optional'));
    getDoc(doc(db, 'users', uid)).then((s) => {
      const e = String(s.data()?.contactEmail ?? '');
      setEmail(e);
      setSaved(e);
    }, () => {});
  }, [uid, classId]);
  if (mode === null || (mode === 'off' && !saved)) return null;
  const linkGoogle = async () => {
    setMsg('');
    try {
      const { linkGoogle: link } = await import('../lib/providerSignIn');
      const r = await link(auth.currentUser!);
      const g = r.user.providerData.find((p) => p.providerId === 'google.com')?.email ?? '';
      setGoogle(g);
      if (g && !saved) await saveEmail(g);
      setMsg('Your Google account is linked. You can use it to sign in next time.');
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      setMsg(code.includes('credential-already-in-use') || code.includes('email-already-in-use') ? 'That Google account is already used by another ELT Suite account.' : code.includes('popup') ? 'The Google window closed before you finished. Try again.' : 'We couldn’t link it. Try again.');
    }
  };
  const saveEmail = async (v = email) => {
    const e = v.trim();
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setMsg('That email address doesn’t look right. Check it and try again.');
    try {
      const profile = await getDoc(doc(db, 'users', uid));
      const previous = profile.data()?.msgPrefs as { email?: boolean; after?: number } | undefined;
      await updateDoc(doc(db, 'users', uid), {
        contactEmail: e,
        'msgPrefs.email': !!e && previous?.email !== false,
        'msgPrefs.after': previous?.after ?? 15,
      });
    } catch {
      return setMsg('We couldn’t save your email. Check your connection and try again.');
    }
    setSaved(e);
    setEmail(e);
    setMsg(e ? 'Your email address is saved. Choose below when we email you.' : 'Email removed.');
  };
  return (
    <Section icon="lock" title="Sign-in and email">
      {mode === 'required' && !google && !saved && <div className="set-must">Your teacher asks everyone to link an email. Link Google, or add your email below.</div>}
      {mode !== 'off' && (google || googleHere()) && <Row title="Sign in with Google" hint={google ? `Linked to ${google}` : 'You can then sign in with Google instead of your class code and PIN'}>
        {google ? (
          <span className="set-done">Linked</span>
        ) : (
          <button type="button" className="btn small-btn" onClick={() => void linkGoogle()}>
            Link Google
          </button>
        )}
      </Row>}
      <Row title="Email for message summaries" hint="When you have unread messages, we’ll send you a short email">
        <span className="set-email">
          <input type="email" value={email} placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void saveEmail()} aria-label="Email" />
          <button type="button" className="btn small-btn" disabled={email.trim() === saved} onClick={() => void saveEmail()}>
            Save
          </button>
        </span>
      </Row>
      {saved && <Row title="Email me about unread messages" hint="One summary for new messages after 15 minutes by default">
        <Toggle label="Email me about unread messages" on={prefs.email} onChange={(v) => void saveMsgPrefs(uid, { email: v, after: prefs.after })} />
      </Row>}
      {saved && prefs.email && <Row title="How long to wait before sending">
        <NSelect aria-label="When unread messages are emailed" className="set-select" value={prefs.after} onChange={(e) => void saveMsgPrefs(uid, { after: Number(e.target.value) })}>
          {AFTER.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
        </NSelect>
      </Row>}
      {msg && <span className="hint set-msg">{msg}</span>}
    </Section>
  );
}

// The profile an organisation asks its teachers for: the fields its admins chose, saved as you type.
function OrgProfile({ uid }: { uid: string }) {
  const org = useMyOrg();
  const mine = useTeacherProfile(uid);
  if (!org?.policy?.profiles) return null;
  const fields = profileFieldsOf(org.policy).filter((f) => f.on);
  return (
    <Section icon="person" title={`Your profile in ${org.name}`}>
      <div className="set-pf-wrap">
        <p className="hint set-pf-intro">Teachers in {org.name} see this in People.</p>
        {mine === undefined ? (
          <span className="hint">Opening your profile…</span>
        ) : (
          fields.map((f) => <ProfileAnswer key={f.id} f={f} value={answerOf(mine, f.id)} onSave={(v) => void saveProfileAnswer(uid, org.id, f.id, v)} />)
        )}
      </div>
    </Section>
  );
}
function ProfileAnswer({ f, value, onSave }: { f: ProfileField; value: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const save = () => v !== value && onSave(v);
  return (
    <label className="set-pf">
      <span className="set-pf-h">
        <ProfileIcon name={f.icon} size={16} />
        {f.label}
      </span>
      {f.kind === 'long' ? (
        <textarea rows={3} value={v} onChange={(e) => setV(e.target.value)} onBlur={save} maxLength={1200} />
      ) : (
        <input aria-label={f.kind === 'list' ? 'Separate them with commas' : ''} value={v} onChange={(e) => setV(e.target.value)} onBlur={save} maxLength={300} placeholder={f.kind === 'list' ? 'Separate them with commas' : ''} />
      )}
    </label>
  );
}

// The Get started list on Home: hidden from Home, it can be shown again here. Finished, there is nothing to show.
function StartSetting({ uid }: { uid: string }) {
  const s = useStart(uid);
  const [busy, setBusy] = useState(false);
  const done = s ? STEPS.filter((x) => s.done[x.id]).length : 0;
  if (s && isFinished(s.done)) return <Row title="Get started list" hint="You’ve finished the list."><span /></Row>;
  return (
    <Row title="Get started list" hint={s?.hidden ? `Hidden from Home. ${done} of ${STEPS.length} steps done.` : `On Home. ${done} of ${STEPS.length} steps done.`}>
      <button type="button" className="btn small-btn" disabled={!s || busy} onClick={async () => { setBusy(true); try { await setStartHidden(!s?.hidden); } finally { setBusy(false); } }}>
        {s?.hidden ? 'Show it on Home' : 'Hide it'}
      </button>
    </Row>
  );
}
