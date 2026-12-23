import { Link } from 'react-router-dom';
import { UiIcon } from '../components/UiIcon';

// The main navigation for teachers and learners, which many pages use. The page people had here is
// part of People now (pages/people).

// No tab bar: the apps button in the top bar leads everywhere, on a phone too. Pages still say
// which place they are, for later.
export function MainNav(_: { on: 'home' | 'classes' | 'colleagues' | 'archive' | 'messages' | '' }) {
  void _;
  return null;
}

// The learner's main places, the same way: in the top bar on a computer, at the bottom on a phone.
export function LearnerNav({ on, unreadMsgs = 0, unreadThreads = 0, phoneOnly }: { on: 'home' | 'notebook' | 'messages' | 'discuss' | null; unreadMsgs?: number; unreadThreads?: number; phoneOnly?: boolean }) {
  const tab = (to: string, key: typeof on, icon: string, label: string, badge?: number) => (
    <Link to={to} className={'mn-tab' + (on === key ? ' on' : '')} aria-current={on === key ? 'page' : undefined} aria-label={badge ? `${label}, ${badge} new` : label}>
      <span className="mn-ic">
        <UiIcon name={icon} size={18} />
        {!!badge && <span className="nav-badge">{badge}</span>}
      </span>
      <span className="mn-l">{label}</span>
      <span className="mn-s">{label}</span>
    </Link>
  );
  return (
    <nav aria-label="Main" className={'main-nav' + (phoneOnly ? ' mn-phone' : '')}>
      {tab('/', 'home', 'home', 'Home')}
      {tab('/people', 'messages', 'message', 'Messages', unreadMsgs)}
      {tab('/notebook', 'notebook', 'notebook', 'Notebook')}
      {tab('/discuss', 'discuss', 'discuss', 'Discussion', unreadThreads)}
    </nav>
  );
}
