import { useInRouterContext, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useAppOn } from '../lib/admin';
import { useUnread } from '../lib/chat';
import { useOpenReports } from '../pages/admin/openReports';
import { isProxyTab } from '../lib/proxy';
import { usePhone } from '../lib/useMedia';
import { onPeople, toggleMessagesList, useListAt } from './messagesList';
import { IconBtn, IconLink } from './UiIcon';

// Messages in the top bar, next to Search, with the number of new chats. On a computer it
// opens the list under it; on a phone it opens People (for learners, Messages).
export function MessagesButton() {
  // Some editors (the Sound editor on its own page) render outside the router.
  return useInRouterContext() ? <RoutedMessagesButton /> : <MessagesButtonAt path={location.pathname} routed={false} />;
}
function RoutedMessagesButton() {
  return <MessagesButtonAt path={useLocation().pathname} />;
}
function MessagesButtonAt({ path, routed = true }: { path: string; routed?: boolean }) {
  const { user, profile } = useAuth();
  const phone = usePhone();
  const me = profile?.role === 'learner' ? profile.learnerId : profile?.role === 'teacher' ? user?.uid : undefined;
  // With Messages off for a teacher there is no button and no count.
  const off = !useAppOn()('messages') && profile?.role === 'teacher';
  const reports = useOpenReports(undefined, profile?.role === 'teacher' && !isProxyTab() && !off ? me : null);
  const unread = useUnread(!isProxyTab() && !off ? me : undefined) + reports;
  const open = !!useListAt();
  const here = onPeople(path);
  if (!me || off || isProxyTab()) return null;
  // On a learner's Messages page the tab in the bar already says where they are.
  if (here && profile?.role === 'learner') return null;
  const label = unread ? `Messages · ${unread} new` : 'Messages';
  const badge = unread ? <span className="icon-badge">{unread}</span> : null;
  return (
    <span className="pml">
      {/* In People itself, the button shows where you are. */}
      {here ? (
        <IconLink icon="message" label={label} {...(routed ? { to: '/people' } : { href: '/people' })} badge={badge} active current />
      ) : phone ? (
        <IconLink icon="message" label={label} {...(routed ? { to: '/people' } : { href: '/people' })} badge={badge} />
      ) : (
        <IconBtn icon="message" label={label} badge={badge} className="msgs-btn" aria-expanded={open} aria-haspopup="dialog" onClick={(e) => toggleMessagesList(e.currentTarget)} />
      )}
    </span>
  );
}
export const PhoneMessagesLink = MessagesButton;
