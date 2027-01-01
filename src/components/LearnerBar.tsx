import { useLeaving } from '../lib/leaving';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState, type ReactNode, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { ask } from '../lib/ask';
import { mayLeave } from '../lib/askToLeave';
import { maySignOut } from '../lib/unsentAnswers';
import { leaveLessonSession } from '../lib/lessonSession';
import { isGuestTab, isProxyTab } from '../lib/proxy';
import { inCallLesson } from '../lib/callSeat';
import { isLearningTab } from '../lib/learningTab';
import { backToMyClasses } from '../lib/learning';
import { ThemeChoice } from '../lib/theme';
import { useDismiss } from '../lib/useDismiss';
import { AppSetupDialog } from './AppSetup';
import { AvatarPicker } from './AvatarPicker';
import { Avatar } from './avatars';
import { newsSlot } from './LearnerNews';
import { NewPinLine } from './NewPinLine';
import { MySecretDialog } from './MySecretDialog';
import { TextSizePanel } from './TextSizeControl';
import { initials } from './TopBar';
import { IconBtn, UiIcon } from './UiIcon';
import { Mark } from './Wordmark';
import { useUnread } from '../lib/chat';
import { discussionIsOn, useThreads, useUnreadThreads } from '../lib/discussion';
import { useOrgShown } from '../lib/classRules';
import { db } from '../lib/firebase';
import { theme } from '../lib/themes';
import { openSearch } from '../search/SearchLauncher';
import { AccountPanel, PhoneBack, PhoneBar, usePhone } from './phone';
import './learner-bar.css';
import '../notebook/inLesson.css';

// The one bar on every learner's page: ELT Suite's mark, a small line above the page's name, their four places
// (Home, Messages, Notebook, Discussion) and them. It is in their class's colour. In a live lesson the small line
// says so (LiveLine). Someone who joined a lesson with its code has no other places: the mark, the name and them.
// On a phone the places are along the bottom: Home, Lessons, Notebook and Messages. Discussion is on Home there, and in the sheet behind their picture. A
// lesson, a set of cards, an open chat (`inside`) has the whole screen, and the way back at the top left.
export type Place = 'home' | 'lessons' | 'messages' | 'notebook' | 'discuss' | null;
export type InLesson = { open: boolean; there?: boolean; disabled?: string; toggle: () => void };
export function LearnerBar({ classId, c: given, title, on = null, note, notebook, noNotebook, chat, quiet, inside, back, more, print, children }: {
  classId: string; c?: ClassDoc | null; title: ReactNode; on?: Place;
  /** What the small line says in place of the class. */ note?: ReactNode;
  /** In a lesson the notebook opens beside it. */ notebook?: InLesson; noNotebook?: boolean;
  /** In an online lesson: the class chat beside it, from the Messages button. */ chat?: { open: boolean; count: number; /** Something from someone else waits in Messages. */ others: number; toggle: () => void };
  /** During an exam nothing says that something new has come. */ quiet?: boolean;
  /** On a phone: no bar along the bottom. */ inside?: boolean;
  /** On a phone: the arrow in place of the mark, and where it goes. */ back?: { label: string; to?: string; onClick?: () => void };
  /** On a phone, at the right in place of everything there. */ more?: ReactNode;
  print?: () => void; children?: ReactNode;
}) {
  const guest = isGuestTab();
  const { user, profile } = useAuth();
  const c = useMyClass(classId, given);
  const me = profile?.role === 'learner' ? profile : null;
  const talks = discussionIsOn(c, useOrgShown(guest ? '' : c?.org));
  const waiting = useUnread(!guest && !isProxyTab() ? me?.learnerId : undefined);
  const unread = quiet ? 0 : waiting;
  const threads = useThreads(guest || !talks ? '' : classId, !guest && user && me ? { uid: user.uid, name: me.displayName, learnerId: me.learnerId, teacher: false } : null);
  const freshThreads = useUnreadThreads(classId, threads, user?.uid), fresh = quiet ? 0 : freshThreads;
  const t = theme(c?.themeColor);
  const phone = usePhone(), { pathname, search } = useLocation(), inChat = pathname === '/people' && new URLSearchParams(search).has('c');
  const colours = { ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text };
  const nb = notebook && !noNotebook ? notebook : null, nbThere = !!nb?.there && !nb.open;
  const names = (
    <span className="suite-names">
      <span className="suite-path">{note ?? <span className="suite-k">{c?.name ?? 'ELT Suite'}</span>}</span>
      <b className="suite-title">{title}</b>
    </span>
  );
  const place = (to: string, key: Place, icon: string, label: string, badge = 0) => (
    <Link to={to} className={'lb-place' + (on === key ? ' on' : '')} aria-current={on === key ? 'page' : undefined} aria-label={badge ? `${label}, ${badge} new` : label} data-tip={label}>
      <UiIcon name={icon} size={18} />
      <span className="lb-word">{label}</span>
      {badge > 0 && <span className="nav-badge">{badge}</span>}
    </Link>
  );
  return (<>
    <header className={'topbar learner-top' + (guest ? ' is-guest' : '')} style={colours}>
      <div className="suite-mark">
        {phone && back && !guest ? <PhoneBack {...back} /> : guest ? <span className="suite-icon"><Mark size={28} /></span> : <Link to="/" className="suite-icon" aria-label="Home"><Mark size={28} /></Link>}
        {names}
      </div>
      {!guest && !phone && (
        <nav aria-label="Main" className="lb-places">
          {place('/', 'home', 'home', 'Home')}
          {chat ? <button type="button" className={'lb-place' + (chat.open ? ' on' : '')} aria-pressed={chat.open} aria-label={chat.count ? `Class chat, ${chat.count} new` : 'Class chat'} data-tip="Class chat" onClick={chat.toggle}><UiIcon name="message" size={18} /><span className="lb-word">Class chat</span>{chat.count > 0 && <span className="nav-badge">{chat.count}</span>}</button>
            : place('/people', 'messages', 'message', 'Messages', unread)}
          {/* The class chat has the place of Messages here. Something else that waits there has one of its own until it is read. */}
          {!!chat?.others && place('/people', 'messages', 'message', 'Messages', chat.others)}
          {!noNotebook && (notebook ? (
            <button type="button" className={'lb-place cnb-open' + (notebook.open ? ' on' : '') + (notebook.there && !notebook.open ? ' cnb-there' : '')} aria-pressed={notebook.open} disabled={!!notebook.disabled} aria-label={notebook.there && !notebook.open ? 'Notebook. Your teacher has it open' : 'Notebook'} data-tip={notebook.disabled || (notebook.there && !notebook.open ? 'Your teacher has the notebook open' : 'Notebook')} onClick={notebook.toggle}>
              <UiIcon name="notebook" size={18} />
              <span className="lb-word">Notebook</span>
            </button>
          ) : place('/notebook', 'notebook', 'notebook', 'Notebook'))}
          {talks && place('/discuss', 'discuss', 'discuss', 'Discussion', fresh)}
        </nav>
      )}
      <div className="right">
        {phone && more ? more : <>
        {children}
        {phone && inside && nb && <button type="button" className={'lb-in' + (nb.open ? ' on' : '')} aria-pressed={nb.open} disabled={!!nb.disabled} aria-label={nbThere ? 'Notebook. Your teacher has it open' : 'Notebook'} onClick={nb.toggle}><UiIcon name="notebook" size={22} />{nbThere && <i aria-hidden="true" />}</button>}
        {phone && inside && chat && <button type="button" className={'lb-in' + (chat.open ? ' on' : '')} aria-haspopup="dialog" aria-label={chat.count ? `Class chat, ${chat.count} new` : 'Class chat'} onClick={chat.toggle}><UiIcon name="message" size={22} />{chat.count > 0 && <i aria-hidden="true" />}</button>}
        {phone && inside && !guest && !chat && <Link className="lb-in" to="/people" aria-label={unread ? `Messages, ${unread} new` : 'Messages'}><UiIcon name="message" size={22} />{unread > 0 && <i aria-hidden="true" />}</Link>}
        {phone && inside && !guest && !!chat?.others && <Link className="lb-in" to="/people" aria-label={`Messages, ${chat.others} new`}><UiIcon name="bell" size={22} /><i aria-hidden="true" /></Link>}
        {print && <IconBtn icon="print" label="Print this lesson" className="lb-print" onClick={print} />}
        <LearnerMenu classId={classId} c={c} print={print} talks={!guest && phone && talks ? fresh : null} />
        </>}
      </div>
    </header>
    {!guest && !inside && !inChat && <PhoneBar on={on} style={colours} places={[
      { k: 'home', label: 'Home', icon: 'home', to: '/', count: fresh }, { k: 'lessons', label: 'Lessons', icon: 'classes', to: '/?show=lessons' },
      { k: 'notebook', label: 'Notebook', icon: 'notebook', to: '/notebook' }, { k: 'messages', label: 'Messages', icon: 'message', to: '/people', count: unread },
    ]} />}
    {!inside && !guest && !isProxyTab() && !isLearningTab() && user && profile?.role === 'learner' && <NewPinLine uid={user.uid} classId={classId} classCode={c?.classCode} learnerId={profile.learnerId} />}
    <div className="news-slot" ref={newsSlot} style={colours} />
  </>);
}

// The learner's class, for pages that don't read it themselves.
function useMyClass(classId: string, given?: ClassDoc | null) {
  const [mine, setMine] = useState<ClassDoc | null>(null);
  const has = given !== undefined;
  useEffect(() => {
    if (has || !classId) return;
    return onSnapshot(doc(db, 'classes', classId), (s) => { if (s.exists()) setMine({ id: s.id, ...(s.data() as Omit<ClassDoc, 'id'>) }); }, () => {});
  }, [classId, has]);
  return has ? given : mine;
}

// You, for a learner: the same menu on every one of their pages.
function LearnerMenu({ classId, c, print, talks }: { classId: string; c: ClassDoc | null | undefined; print?: () => void; /** On a phone: Discussion is here, with how much is new. */ talks: number | null }) {
  const { user, profile, signOutNow } = useAuth();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const guest = isGuestTab(), learning = isLearningTab(); // a teacher who is a learner here
  const [dialog, setDialog] = useState<'' | 'picture' | 'app' | 'secret'>('');
  const phone = usePhone(), ref = useDismiss<HTMLDivElement>(open && !phone, () => setOpen(false)), menu = useRef<HTMLDivElement>(null);
  useLeaving(menu, open && !phone);
  if (!user) return null;
  const name = profile?.displayName ?? '';
  const learnerId = profile?.role === 'learner' ? profile.learnerId : '';
  const show = (d: typeof dialog) => (setDialog(d), setOpen(false));
  const row = (icon: string, label: string, onClick: () => void) => (
    <button type="button" role="menuitem" className="menu-link" onClick={onClick}>
      <UiIcon name={icon} size={16} />
      {label}
    </button>
  );
  return (
    <div className="account-anchor" ref={ref}>
      <button type="button" className="avatar" style={{ background: 'var(--tint)', color: 'var(--accent-text)' }} aria-label="Account" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        {profile?.avatar ? <Avatar k={profile.avatar} size={36} /> : initials(name)}
      </button>
      {open && (
        <AccountPanel box={menu} onClose={() => setOpen(false)}>
          <div className="who">
            <strong>{name}</strong>
            {!guest && <span className="hint">{c?.name}</span>}
          </div>
          {!guest && row('search', 'Search', () => { setOpen(false); openSearch(); })}
          {talks !== null && <Link role="menuitem" className="menu-link" to="/discuss" onClick={() => setOpen(false)}><UiIcon name="discuss" size={16} />Discussion{talks > 0 && <span className="menu-now">{talks} new</span>}</Link>}
          {print && <span className="lb-phone">{row('print', 'Print this lesson', () => { setOpen(false); print(); })}</span>}
          {row('person', 'Choose a profile picture', () => show('picture'))}
          {!guest && !learning && row('bell', 'App and notifications', () => show('app'))}
          {!isProxyTab() && !learning && !!learnerId && row('lock', 'Change my PIN or password', () => show('secret'))}
          <button type="button" role="menuitem" className="menu-link" aria-expanded={reading} onClick={() => setReading((v) => !v)}>
            <UiIcon name="textSize" size={16} />
            Text size and reading
          </button>
          {reading && <TextSizePanel inline />}
          <ThemeChoice inMenu />
          {!guest && !learning && !isProxyTab() && <Link role="menuitem" className="menu-link" to="/settings" onClick={() => setOpen(false)}><UiIcon name="settings" size={16} />Settings</Link>}
          {inCallLesson ? null : guest
            ? row('signOut', 'Leave the lesson', () => { setOpen(false); void ask('Leave this lesson? Your teacher keeps your answers. To come back, join again with the code.', { ok: 'Leave the lesson' }).then((ok) => { if (ok) void leaveLessonSession(); }); })
            : learning ? row('classes', 'Back to my classes', () => { setOpen(false); void mayLeave().then((ok) => { if (ok) void backToMyClasses(); }); })
            : row('signOut', 'Sign out', () => void maySignOut(user.uid).then((ok) => { if (ok) void signOutNow(); }))}
        </AccountPanel>
      )}
      {dialog === 'secret' && c && learnerId && <MySecretDialog classId={classId} classCode={c.classCode} learnerId={learnerId} onClose={() => setDialog('')} />}
      {dialog === 'app' && <AppSetupDialog onClose={() => setDialog('')} />}
      {dialog === 'picture' && <AvatarPicker classIds={[classId]} onClose={() => setDialog('')} />}
    </div>
  );
}
