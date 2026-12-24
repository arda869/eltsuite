import { PageFrame } from '../components/PageFrame';
import { scrollPageTo } from '../lib/pageScroll';
import { ShortcutSettings } from '../components/ShortcutSettings';
import { setStartHidden, STEPS, useStart } from '../start/steps';
import { TeacherPassword } from '../components/TeacherPassword';
import { ChangeName } from '../components/ChangeName';
import { SpellingSettings } from '../spelling/SpellingSettings';
import { isLearnerEmail } from '../lib/learners';
import { NSelect } from '../components/Select';
import { answerOf, profileFieldsOf, saveProfileAnswer, useMyOrg, useTeacherProfile, type ProfileField } from '../lib/admin';
import { ProfileIcon } from '../components/ProfileIcons';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { notSession } from '../lib/classes';
import { collection, doc, getDoc, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { auth, db, googleProvider } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { TopBar } from '../components/TopBar';
import { MainNav, LearnerNav } from './ColleaguesPage';
import { Avatar } from '../components/avatars';
import { AvatarPicker } from '../components/AvatarPicker';
import { DeleteAccountDialog } from '../components/DeleteAccountDialog';
import { AppSetupDialog, usePush } from '../components/AppSetup';
import { TextSizes } from '../components/TextSizeControl';
import { isStandalone } from '../lib/push';
import { ThemeChoice } from '../lib/theme';
import { AFTER, chime, enterSendOn, saveEnterSend, saveMsgPrefs, setSounds, soundsOn, useMsgPrefs } from '../lib/chat';
import { UiIcon } from '../components/UiIcon';
import { PIC_QUALITY, type PicQuality } from '../editor/PackNode';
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
import { StorageCard } from '../components/StorageCard';
import { TOOLS, resetTools, setToolPlace, useToolbarPrefs, type ToolPlace } from '../lib/toolbarPrefs';
import { CalendarSettings } from './timetable/CalendarSettings';
import { setLessonStartHidden, useLessonStartHidden } from '../editor/LessonStart';
import './control.css';

// Everything about you and how ELT Suite behaves for you, in one place.

const slug = (t: string) => 'set-' + t.toLowerCase().replace(/[^a-z]+/g, '-');
const narrow = () => typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches;
// One part of settings. On a phone each part folds, so the page is a short list.
const SearchCtx = createContext('');
// Settings in five groups, one shown at a time; searching looks through all of them.
const GROUPS: { k: string; label: string; icon: string; about: string }[] = [
  { k: 'you', label: 'You', icon: 'person', about: 'Your picture, your profile and your account.' },
  { k: 'look', label: 'Look and feel', icon: 'design', about: 'How ELT Suite looks and works for you.' },
  { k: 'teaching', label: 'Teaching', icon: 'classes', about: 'Spelling, your calendar, pictures and sounds.' },
  { k: 'messages', label: 'Notifications and tips', icon: 'message', about: 'Messages, notifications and feature tips.' },
];
// Learners have fewer settings, so two groups are named after what they have.
const LEARNER_GROUPS: typeof GROUPS = GROUPS.map((g) => (
  g.k === 'you' ? { ...g, about: 'Your picture and your account.' }
  : g.k === 'teaching' ? { ...g, label: 'Writing', icon: 'edit', about: 'Spelling.' }
  : g.k === 'messages' ? { ...g, label: 'Messages', about: 'Sounds and notifications.' }
  : g));
const useGroups = () => (useAuth().profile?.role === 'teacher' ? GROUPS : LEARNER_GROUPS);
const groupOf = (title: string) =>
  /^(Profile|Your profile|Sign-in|Account)/.test(title) ? 'you'
  : /^(Appearance|Home|Text|Keyboard)/.test(title) ? 'look'
  : /^(Messages|Feature tips)/.test(title) ? 'messages'
  : 'teaching';
const GroupCtx = createContext('');
function Section({ icon, title, id = slug(title), group: own = groupOf(title), children }: { icon: string; title: string; id?: string; group?: string; children: ReactNode }) {
  const [open0, setOpen] = useState(() => !narrow() || title === 'Profile' || window.location.hash === '#' + id);
  const q = useContext(SearchCtx);
  const group = useContext(GroupCtx);
  const open = open0 || !!q;
  return (
    <section className={'set-sec' + (open ? ' open' : '')} id={id} data-title={title} data-icon={icon} data-group={own} hidden={!q && !!group && own !== group}>
      <h2 className="set-h">
        <button type="button" className="set-h-btn" onClick={() => narrow() && setOpen((o) => !o)} aria-expanded={open}>
          <span className="set-h-ic" aria-hidden="true"><UiIcon name={icon} size={16} /></span>
          {title}
          <svg className="set-chev" aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
        </button>
      </h2>
      {open && <div className="set-card">{children}</div>}
    </section>
  );
}

// The groups down the left, with the parts of the open group under it. On a phone, a menu at the top.
function SettingsNav({ group, setGroup, q, setSearch, me }: { group: string; setGroup: (g: string) => void; q: string; setSearch: (q: string) => void; me: ReactNode }) {
  const [list, setList] = useState<{ id: string; title: string; icon: string; group: string }[]>([]);
  useEffect(() => {
    const read = () => setList([...document.querySelectorAll<HTMLElement>('.set-sec')].map((e) => ({ id: e.id, title: e.dataset.title ?? '', icon: e.dataset.icon ?? '', group: e.dataset.group ?? '' })));
    read();
    const t = window.setTimeout(read, 800);
    return () => window.clearTimeout(t);
  }, []);
  const groups = useGroups().filter((g) => list.some((x) => x.group === g.k));
  return (
    <aside className="set-rail">
      {me}
      <label className="set-search">
        <UiIcon name="search" size={15} />
        <input value={q} onChange={(e) => setSearch(e.target.value)} placeholder="Find a setting" aria-label="Find a setting" onKeyDown={(e) => e.key === 'Escape' && setSearch('')} />
        {q && (
          <button type="button" onClick={() => setSearch('')} aria-label="Clear the search">
            ×
          </button>
        )}
      </label>
      <nav className="set-nav set-groups" aria-label="Settings">
        {groups.map((g) => (
          <div key={g.k} className={'set-group' + (group === g.k && !q.trim() ? ' on' : '')}>
            <a href={'#set-group-' + g.k} className={'set-group-h' + (group === g.k && !q.trim() ? ' on' : '')} aria-current={group === g.k ? 'page' : undefined} onClick={(e) => { e.preventDefault(); setGroup(g.k); }}>
              <span className="set-group-ic" aria-hidden="true"><UiIcon name={g.icon} size={16} /></span>
              <span className="set-group-t"><b>{g.label}</b><span>{g.about}</span></span>
            </a>
            {group === g.k && !q.trim() && list.filter((x) => x.group === g.k).length > 1 && (
              <span className="set-group-parts">
                {list.filter((x) => x.group === g.k).map((x) => (
                  <a key={x.id} href={'#' + x.id} onClick={(e) => { e.preventDefault(); document.getElementById(x.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>{x.title}</a>
                ))}
              </span>
            )}
          </div>
        ))}
      </nav>
      <label className="set-groups-m"><span className="sr-only">Settings group</span>
        <NSelect aria-label="Settings group" value={group} onChange={(e) => setGroup(e.target.value)}>{groups.map((g) => <option key={g.k} value={g.k}>{g.label}</option>)}</NSelect>
      </label>
    </aside>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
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
  const [sounds, setS] = useState(soundsOn());
  const push = usePush();
  const [naming, setNaming] = useState(false);
  const [nameSaid, setNameSaid] = useState('');
  const mine = useGroups();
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
  const name = (learnerAcct ? (profile as { displayName?: string } | null)?.displayName : '') || user?.displayName || (learnerAcct ? 'Learner' : user?.email?.split('@')[0]) || '';
  // Searching: only the parts and rows that mention the words stay in view.
  const [q, setSearch] = useState('');
  // The open group: from the address (#set-…), or the first.
  const [group, setGroupState] = useState(() => {
    const h = window.location.hash.slice(1);
    const g = h.startsWith('set-group-') ? h.slice(10) : '';
    if (GROUPS.some((x) => x.k === g)) return g;
    const t = h ? document.getElementById(h)?.getAttribute('data-title') : null;
    return t ? groupOf(t) : 'you';
  });
  const setGroup = (g: string) => { setGroupState(g); setSearch(''); window.history.replaceState(null, '', '#set-group-' + g); scrollPageTo(0); };
  // A link to one part (#set-keyboard-shortcuts) opens its group and goes to it, also from Settings itself.
  const { key: arrived } = useLocation();
  useEffect(() => {
    const go = () => {
      const h = window.location.hash.slice(1);
      if (!h || h.startsWith('set-group-')) return;
      const el = document.getElementById(h);
      if (!el) return;
      setGroupState(el.getAttribute('data-group') || 'you');
      window.setTimeout(() => document.getElementById(h)?.scrollIntoView({ block: 'start' }), 60);
    };
    go();
    const t = window.setTimeout(go, 500);
    window.addEventListener('hashchange', go);
    return () => { window.clearTimeout(t); window.removeEventListener('hashchange', go); };
  }, [arrived]);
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
      <TopBar>{teacher ? <MainNav on="" /> : <LearnerNav on={null} phoneOnly />}</TopBar>
      <PageFrame as="div" kind="read">
      <div className="set-layout">
      <SettingsNav group={group} setGroup={setGroup} q={q} setSearch={setSearch} me={
        <div className="set-rail-me">
          <span className="set-rail-av">{profile?.avatar ? <Avatar k={profile.avatar} size={44} /> : <span className="set-av-i">{name.slice(0, 1).toUpperCase()}</span>}</span>
          <span><b>{name}</b><span>{learnerAcct ? 'Learner' : user?.email || 'Learner'}</span></span>
        </div>
      } />
      <GroupCtx.Provider value={group}>
      <SearchCtx.Provider value={q.trim()}>
      <main className="set-page">
        <h1 className="sr-only">Settings</h1>
        <header className="set-group-head">
          <span className="set-group-head-ic" aria-hidden="true"><UiIcon name={q.trim() ? 'search' : mine.find((g) => g.k === group)?.icon ?? 'settings'} size={22} /></span>
          <span>
            <h2>{q.trim() ? `Results for “${q.trim()}”` : mine.find((g) => g.k === group)?.label}</h2>
            <p className="hint">{q.trim() ? 'Settings from every group that mention these words.' : mine.find((g) => g.k === group)?.about}</p>
          </span>
        </header>
        {q.trim() && none && <p className="hint set-none">No setting matches “{q.trim()}”.</p>}

        <Section icon="person" title="Profile">
          <div className="set-me">
            <span className="set-av">{profile?.avatar ? <Avatar k={profile.avatar} size={56} /> : <span className="set-av-i">{name.slice(0, 1).toUpperCase()}</span>}</span>
            <span className="set-row-t">
              {naming ? <ChangeName name={name} onClose={(said) => { setNaming(false); setNameSaid(said ?? ''); }} /> : <b className="set-name">{name}</b>}
              {nameSaid && <span className="hint" role="status">{nameSaid}</span>}
              <span className="hint">{learnerAcct ? 'Learner' : user?.email || (teacher ? '' : 'Learner')}</span>
            </span>
            <span className="set-me-acts">
              {teacher && !naming && <button type="button" className="btn small-btn" onClick={() => { setNameSaid(''); setNaming(true); }}>Change name</button>}
              <button type="button" className="btn small-btn" onClick={() => setPicking(true)}>
                Change picture
              </button>
            </span>
          </div>
        </Section>

        <Section icon="design" title="Appearance and this device">
          <Row title="Appearance" hint="Light, dark, or the same as your device">
            <ThemeChoice />
          </Row>
          {!isStandalone() && <Row title="Add ELT Suite to your home screen" hint="Then it opens like an app">
            <button type="button" className="btn small-btn" onClick={() => setAppOpen(true)}>
              Show me how
            </button>
          </Row>}
        </Section>

        <Section icon="textSize" title="Text size and reading">
          <ReadingRows />
        </Section>

        {teacher && user?.email && !learnerAcct && <Section icon="lock" title="Sign-in and security"><TeacherPassword key={user.uid} user={user} /></Section>}

        {teacher && user && <OrgProfile uid={user.uid} />}

        {teacher && <Section icon="task" title="Editing">
          <Row title="Ways to start a blank lesson" hint="Ideas under task 1 of a new lesson: make it with AI, import it, or bring in a Resource Hub activity">
            <Toggle label="Ways to start a blank lesson" on={!lessonStartHidden} onChange={(v) => setLessonStartHidden(!v)} />
          </Row>
        </Section>}
        {/* Learners have no Teaching group: theirs is with how things look and work. */}
        {user&&<Section icon="edit" title="Spelling" group={teacher ? undefined : 'look'}><SpellingSettings uid={user.uid} learner={!teacher} /></Section>}
        <Section icon="message" title="Messages">
          <PushRow push={push} more={() => setAppOpen(true)} />
          <Row title="Enter to send" hint="Off: Enter starts a new line, and you send with the button">
            <Toggle label="Enter to send" on={enter} onChange={(v) => (saveEnterSend(v), setEnter(v))} />
          </Row>
          <Row title="Sounds" hint="A soft chime when a message comes in">
            <Toggle label="Sounds" on={sounds} onChange={(v) => (setSounds(v), setS(v), v && chime('in'))} />
          </Row>
          {teacher && user && (
            <>
              <Row title="Read receipts" hint={prefs.receipts !== false ? 'Others see when you’ve read their messages, and you see when they’ve read yours' : 'Off: nobody sees when you’ve read, and you don’t see when others have'}>
                <Toggle label="Read receipts" on={prefs.receipts !== false} onChange={(v) => saveMsgPrefs(user.uid, { ...prefs, receipts: v })} />
              </Row>
              <Row title="Email me about unread messages" hint="A short summary of what’s waiting">
                <Toggle label="Email me about unread messages" on={prefs.email} onChange={(v) => saveMsgPrefs(user.uid, { ...prefs, email: v })} />
              </Row>
              {prefs.email && (
                <Row title="When they stay unread for">
                  <NSelect aria-label="When unread messages are emailed" className="set-select" value={prefs.after} onChange={(e) => saveMsgPrefs(user.uid, { ...prefs, after: Number(e.target.value) })}>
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
        </Section>

        {teacher && user && (
          <Section icon="calendar" title="Calendar">
            <CalendarSettings uid={user.uid} owner={isOwner()} Row={Row} Toggle={Toggle} />
          </Section>
        )}

        {teacher && (
          <Section icon="settings" title="Keyboard shortcuts">
            <ShortcutSettings />
          </Section>
        )}
        {teacher && user && (
          <Section icon="home" title="Home">
            <StartSetting uid={user.uid} />
          </Section>
        )}
        {teacher && (
          <Section icon="help" title="Feature tips">
            <Row title="Tips about features" hint="Short ideas based on the tools you use. Choose how often, set quiet hours or pause them.">
              <button type="button" className="btn small-btn" onClick={() => window.dispatchEvent(new Event('elt-discovery-settings'))}>
                Choose…
              </button>
            </Row>
          </Section>
        )}
        {teacher && user && (
          <Section icon="picture" title="Pictures and storage">
            <Row title="Picture quality" hint={PIC_QUALITY.find((p) => p.k === quality)?.about}>
              <span className="seg small-seg">
                {PIC_QUALITY.map((p) => (
                  <button key={p.k} type="button" className={quality === p.k ? 'on' : ''} onClick={() => pickQ(p.k)}>
                    {p.label}
                  </button>
                ))}
              </span>
            </Row>
            <StorageCard uid={user.uid} />
          </Section>
        )}

        {teacher && <ToolbarSettings />}

        {teacher && !isOwner() && (
          <Section icon="music" title="Sound effects">
            <SfxSettings />
          </Section>
        )}

        {teacher && !isOwner() && (
          <Section icon="mic" title="Sound recordings">
            <SoundRecordings />
          </Section>
        )}

        {!teacher && user && profile?.role === 'learner' && <LearnerAccount uid={user.uid} classId={profile.classId} />}

        <Section icon="lock" title="Account">
          <Row title="Sign out" hint="On this device">
            <button type="button" className="btn small-btn" onClick={signOutNow}>
              Sign out
            </button>
          </Row>
          {teacher && (
            <Row title="Delete my account" hint="Your classes, lessons and learners’ work are removed">
              <button type="button" className="btn small-btn set-danger" onClick={() => setDeleting(true)}>
                Delete…
              </button>
            </Row>
          )}
        </Section>
      </main>
      </SearchCtx.Provider>
      </GroupCtx.Provider>
      </div>
      </PageFrame>
      {picking && <AvatarPicker classIds={classIds} onClose={() => setPicking(false)} />}
      {appOpen && <AppSetupDialog onClose={() => { setAppOpen(false); void push.look(); }} />}
      {deleting && <DeleteAccountDialog onClose={() => setDeleting(false)} />}
    </div>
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
    <span className="seg small-seg" role="radiogroup" aria-label={label}>
      {names.map((n, i) => <button key={n} type="button" role="radio" aria-checked={value === i} className={value === i ? 'on' : ''} onClick={() => set(i as 0 | 1 | 2)}>{n}</button>)}
    </span>
  );
  return (
    <>
      <Row title="Text size" hint="In tasks"><span className="set-sizes"><TextSizes /></span></Row>
      <Row title="Clearer font" hint="Dyslexia-friendly letters"><Toggle label="Clearer font" on={r.font === 'clear'} onChange={(v) => setReading({ font: v ? 'clear' : 'default' })} /></Row>
      <Row title="Line focus" hint="Dims everything but the paragraph you point at"><Toggle label="Line focus" on={!!r.focus} onChange={(v) => setReading({ focus: v })} /></Row>
      <Row title="High contrast" hint="Darker words and lines"><Toggle label="High contrast" on={!!r.contrast} onChange={(v) => setReading({ contrast: v })} /></Row>
      <Row title="Letter spacing">{seg('Letter spacing', ['Normal', 'Wide', 'Wider'], r.letter ?? 0, (i) => setReading({ letter: i }))}</Row>
      <Row title="Line spacing">{seg('Line spacing', ['Normal', 'Open', 'Wide'], r.line ?? 0, (i) => setReading({ line: i }))}</Row>
    </>
  );
}

// Which tools the text toolbar shows, which wait behind the › arrow, and which are hidden.
// The real toolbar, drawn with the real buttons: drag a tool between the bar, the › tray and the shelf.
function ToolbarSettings() {
  const place = useToolbarPrefs();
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
  return (
    <Section icon="settings" title="Text toolbar">
      <span className="hint set-tb-intro">Drag tools onto the toolbar, into the › tray, or onto the shelf to hide them. Everything stays in + Add and the / menu.</span>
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
            {more.length === 0 && <span className="tbs-empty">Tools you use now and then</span>}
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
      const { linkWithPopup } = await import('firebase/auth');
      const r = await linkWithPopup(auth.currentUser!, googleProvider);
      const g = r.user.providerData.find((p) => p.providerId === 'google.com')?.email ?? '';
      setGoogle(g);
      if (g && !saved) await saveEmail(g);
      setMsg('Linked. Next time you can sign in with Google.');
    } catch (e) {
      const code = (e as { code?: string }).code ?? '';
      setMsg(code.includes('credential-already-in-use') || code.includes('email-already-in-use') ? 'That Google account is already used by another ELT Suite account.' : code.includes('popup') ? 'The Google window was closed before it finished.' : 'We couldn’t link it. Try again.');
    }
  };
  const saveEmail = async (v = email) => {
    const e = v.trim();
    if (e && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) return setMsg('That email doesn’t look right.');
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
    setMsg(e ? 'Your email is added. Choose below when we write to you.' : 'Email removed.');
  };
  return (
    <Section icon="lock" title="Sign-in and email">
      {mode === 'required' && !google && !saved && <div className="set-must">Your teacher asks everyone to link an email. Link Google, or add your email below.</div>}
      {mode !== 'off' && <Row title="Sign in with Google" hint={google ? `Linked to ${google}` : 'Then you can sign in with your Google account instead of your class code and PIN'}>
        {google ? (
          <span className="set-done">Linked</span>
        ) : (
          <button type="button" className="btn small-btn" onClick={() => void linkGoogle()}>
            Link Google
          </button>
        )}
      </Row>}
      <Row title="Email for message summaries" hint="When messages are waiting, we’ll send you a short email">
        <span className="set-email">
          <input type="email" value={email} placeholder="you@example.com" onChange={(e) => setEmail(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void saveEmail()} aria-label="Email" />
          <button type="button" className="btn small-btn" disabled={email.trim() === saved} onClick={() => void saveEmail()}>
            Save
          </button>
        </span>
      </Row>
      {saved && <Row title="Email me about unread messages" hint="One summary for new messages after 15 minutes by default">
        <Toggle label="Email me about unread messages" on={prefs.email} onChange={(v) => void saveMsgPrefs(uid, { ...prefs, email: v })} />
      </Row>}
      {saved && prefs.email && <Row title="When they stay unread for">
        <NSelect aria-label="When unread messages are emailed" className="set-select" value={prefs.after} onChange={(e) => void saveMsgPrefs(uid, { ...prefs, after: Number(e.target.value) })}>
          {AFTER.map(([m, l]) => <option key={m} value={m}>{l}</option>)}
        </NSelect>
      </Row>}
      {msg && <span className="hint set-msg">{msg}</span>}
    </Section>
  );
}

// On a learner's home: a reminder when the class asks everyone to link an email.
export function AccountNudge({ uid, required }: { uid: string; required: boolean }) {
  const [need, setNeed] = useState(false);
  useEffect(() => {
    if (!required) return setNeed(false);
    const google = auth.currentUser?.providerData.some((p) => p.providerId === 'google.com');
    if (google) return setNeed(false);
    getDoc(doc(db, 'users', uid)).then((s) => setNeed(!s.data()?.contactEmail), () => {});
  }, [uid, required]);
  if (!need) return null;
  return (
    <Link to="/settings" className="lh-nudge">
      <UiIcon name="person" size={16} />
      <span>
        <b>Link your email</b>
        <span className="hint">Your teacher asks everyone to link Google or an email, so you can sign in easily and hear about new messages.</span>
      </span>
      <span className="lh-nudge-go">Link it ›</span>
    </Link>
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

// The Get started list on Home: hidden from Home, it can be shown again here.
function StartSetting({ uid }: { uid: string }) {
  const s = useStart(uid);
  const [busy, setBusy] = useState(false);
  const done = s ? STEPS.filter((x) => s.done[x.id]).length : 0;
  return (
    <Row title="Get started list" hint={s?.hidden ? `Hidden from Home. ${done} of ${STEPS.length} steps done.` : `On Home. ${done} of ${STEPS.length} steps done.`}>
      <button type="button" className="btn small-btn" disabled={!s || busy} onClick={async () => { setBusy(true); try { await setStartHidden(!s?.hidden); } finally { setBusy(false); } }}>
        {s?.hidden ? 'Show it on Home' : 'Hide it'}
      </button>
    </Row>
  );
}
