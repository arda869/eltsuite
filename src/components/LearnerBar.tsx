import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { isProxyTab } from '../lib/proxy';
import { ThemeChoice } from '../lib/theme';
import { useDismiss } from '../lib/useDismiss';
import { AppSetupDialog } from './AppSetup';
import { AvatarPicker } from './AvatarPicker';
import { Avatar } from './avatars';
import { MessagesButton } from './MessagesButton';
import { MySecretDialog } from './MySecretDialog';
import { TextSizePanel } from './TextSizeControl';
import { initials } from './TopBar';
import { UiIcon } from './UiIcon';
import { Wordmark } from './Wordmark';

// The bar on a learner's own pages: the mark, where they are, the page's own buttons, Messages and you.
// On the start page the places (Home, Messages, Discussion) are in the bar, so Messages isn't there twice.
export function LearnerBar({ classId, c, here, places, children }: { classId: string; c: ClassDoc | null | undefined; here?: ReactNode; places?: ReactNode; children?: ReactNode }) {
  return (
    <header className={'topbar learner-top' + (places ? ' learner-bar' : '')}>
      <Link to="/" style={{ textDecoration: 'none' }}>
        <Wordmark />
      </Link>
      {places ? (
        <>
          <span className="sub">{c?.name ?? ''}</span>
          {places}
        </>
      ) : (
        <nav aria-label="Breadcrumb" className="crumbs">
          <Link to="/">{c?.name ?? 'Home'}</Link>
          <span aria-hidden="true">·</span>
          <span className="here">{here}</span>
        </nav>
      )}
      <div className="right">
        {children}
        {!places && <MessagesButton />}
        <LearnerMenu classId={classId} c={c} />
      </div>
    </header>
  );
}

// You, for a learner: the same menu on every one of their pages.
function LearnerMenu({ classId, c }: { classId: string; c: ClassDoc | null | undefined }) {
  const { user, profile, signOutNow } = useAuth();
  const [open, setOpen] = useState(false);
  const [reading, setReading] = useState(false);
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
            <span className="hint">{c?.name}</span>
          </div>
          {row('person', 'Choose a profile picture', () => show('picture'))}
          {row('bell', 'App and notifications', () => show('app'))}
          {!isProxyTab() && !!learnerId && row('lock', 'Change my PIN or password', () => show('secret'))}
          <button type="button" role="menuitem" className="menu-link" aria-expanded={reading} onClick={() => setReading((v) => !v)}>
            <UiIcon name="textSize" size={16} />
            Text size and reading
          </button>
          {reading && <TextSizePanel inline />}
          <ThemeChoice inMenu />
          {row('signOut', 'Sign out', () => void signOutNow())}
        </div>
      )}
      {dialog === 'secret' && c && learnerId && <MySecretDialog classId={classId} classCode={c.classCode} learnerId={learnerId} onClose={() => setDialog('')} />}
      {dialog === 'app' && <AppSetupDialog onClose={() => setDialog('')} />}
      {dialog === 'picture' && <AvatarPicker classIds={[classId]} onClose={() => setDialog('')} />}
    </div>
  );
}
