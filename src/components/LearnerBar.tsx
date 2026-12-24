import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { ask } from '../lib/ask';
import { leaveLessonSession } from '../lib/lessonSession';
import { isGuestTab, isProxyTab } from '../lib/proxy';
import { ThemeChoice } from '../lib/theme';
import { useDismiss } from '../lib/useDismiss';
import { AppSetupDialog } from './AppSetup';
import { AvatarPicker } from './AvatarPicker';
import { Avatar } from './avatars';
import { newsSlot } from './LearnerNews';
import { MySecretDialog } from './MySecretDialog';
import { TextSizePanel } from './TextSizeControl';
import { initials } from './TopBar';
import { IconBtn, UiIcon } from './UiIcon';
import { Mark } from './Wordmark';
import { useUnread } from '../lib/chat';
import { isUnread, readSeen, useThreads } from '../lib/discussion';
import { db } from '../lib/firebase';
import { theme } from '../lib/themes';
import { openSearch } from '../search/SearchLauncher';
import './learner-bar.css';

// The one bar on every learner's page: ELT Suite's mark, a small line above the page's name, their four places
// (Home, Messages, Notebook, Discussion) and them. It is in their class's colour. In a live lesson the small line
// says so (LiveLine). Someone who joined a lesson with its code has no other places: the mark, the name and them.
export type Place = 'home' | 'messages' | 'notebook' | 'discuss' | null;
export type InLesson = { open: boolean; there?: boolean; disabled?: string; toggle: () => void };
export function LearnerBar({ classId, c: given, title, on = null, note, notebook, noNotebook, print, children }: {
  classId: string; c?: ClassDoc | null; title: ReactNode; on?: Place;
  /** What the small line says in place of the class. */ note?: ReactNode;
  /** In a lesson the notebook opens beside it. */ notebook?: InLesson; noNotebook?: boolean;
  print?: () => void; children?: ReactNode;
}) {
  const guest = isGuestTab();
  const { user, profile } = useAuth();
  const c = useMyClass(classId, given);
  const me = profile?.role === 'learner' ? profile : null;
  const unread = useUnread(!guest && !isProxyTab() ? me?.learnerId : undefined);
  const threads = useThreads(guest ? '' : classId, !guest && user && me ? { uid: user.uid, name: me.displayName, learnerId: me.learnerId, teacher: false } : null);
  const fresh = useMemo(() => { const seen = readSeen(classId); return threads.filter((t) => t.approved && !t.hidden && t.by !== user?.uid && isUnread(t, seen)).length; }, [threads, classId, user?.uid]);
  const t = theme(c?.themeColor);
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
    <header className={'topbar learner-top' + (guest ? ' is-guest' : '')} style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }}>
      <div className="suite-mark">
        {guest ? <span className="suite-icon"><Mark size={28} /></span> : <Link to="/" className="suite-icon" aria-label="Home"><Mark size={28} /></Link>}
        {names}
      </div>
      {!guest && (
        <nav aria-label="Main" className="lb-places">
          {place('/', 'home', 'home', 'Home')}
          {place('/people', 'messages', 'message', 'Messages', unread)}
          {!noNotebook && (notebook ? (
            <button type="button" className={'lb-place cnb-open' + (notebook.open ? ' on' : '') + (notebook.there && !notebook.open ? ' cnb-there' : '')} aria-pressed={notebook.open} disabled={!!notebook.disabled} aria-label={notebook.there && !notebook.open ? 'Notebook. Your teacher has it open' : 'Notebook'} data-tip={notebook.disabled || (notebook.there && !notebook.open ? 'Your teacher has the notebook open' : 'Notebook')} onClick={notebook.toggle}>
              <UiIcon name="notebook" size={18} />
              <span className="lb-word">Notebook</span>
            </button>
          ) : place('/notebook', 'notebook', 'notebook', 'Notebook'))}
          {place('/discuss', 'discuss', 'discuss', 'Discussion', fresh)}
        </nav>
      )}
      <div className="right">
        {children}
        {print && <IconBtn icon="print" label="Print this lesson" className="lb-print" onClick={print} />}
        <LearnerMenu classId={classId} c={c} print={print} />
      </div>
    </header>
    <div className="news-slot" ref={newsSlot} style={{ ['--accent' as string]: t.accent, ['--accent-text' as string]: t.text }} />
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
function LearnerMenu({ classId, c, print }: { classId: string; c: ClassDoc | null | undefined; print?: () => void }) {
  const { user, profile, signOutNow } = useAuth();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
  const guest = isGuestTab();
  const [dialog, setDialog] = useState<'' | 'picture' | 'app' | 'secret'>('');
  const ref = useDismiss<HTMLDivElement>(open, () => setOpen(false));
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
        <div className="menu" role="menu">
          <div className="who">
            <strong>{name}</strong>
            {!guest && <span className="hint">{c?.name}</span>}
          </div>
          {!guest && row('search', 'Search', () => { setOpen(false); openSearch(); })}
          {print && <span className="lb-phone">{row('print', 'Print this lesson', () => { setOpen(false); print(); })}</span>}
          {row('person', 'Choose a profile picture', () => show('picture'))}
          {!guest && row('bell', 'App and notifications', () => show('app'))}
          {!isProxyTab() && !!learnerId && row('lock', 'Change my PIN or password', () => show('secret'))}
          <button type="button" role="menuitem" className="menu-link" aria-expanded={reading} onClick={() => setReading((v) => !v)}>
            <UiIcon name="textSize" size={16} />
            Text size and reading
          </button>
          {reading && <TextSizePanel inline />}
          <ThemeChoice inMenu />
          {guest
            ? row('signOut', 'Leave the lesson', () => { setOpen(false); void ask('Leave this lesson? Your answers stay with your teacher. To come back, you join again with the code.', { ok: 'Leave the lesson' }).then((ok) => { if (ok) void leaveLessonSession(); }); })
            : row('signOut', 'Sign out', () => void signOutNow())}
        </div>
      )}
      {dialog === 'secret' && c && learnerId && <MySecretDialog classId={classId} classCode={c.classCode} learnerId={learnerId} onClose={() => setDialog('')} />}
      {dialog === 'app' && <AppSetupDialog onClose={() => setDialog('')} />}
      {dialog === 'picture' && <AvatarPicker classIds={[classId]} onClose={() => setDialog('')} />}
    </div>
  );
}
