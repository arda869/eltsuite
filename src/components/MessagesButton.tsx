import { useInRouterContext, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { useUnread } from '../lib/chat';
import { isProxyTab } from '../lib/proxy';
import { usePhone } from '../lib/useMedia';
import { toggleMessagesList, useListAt, useMessagesHidden } from './messagesList';
import { IconBtn, IconLink } from './UiIcon';

// Messages in the top bar, next to Search and Help, with the number of new chats. On a computer it
// opens the list under it; on a phone it opens the Messages page.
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
  const unread = useUnread(!isProxyTab() ? me : undefined);
  const open = !!useListAt();
  const away = useMessagesHidden();
  const here = path.startsWith('/messages');
  if (!me || (away && !here) || isProxyTab()) return null;
  const label = unread ? `Messages · ${unread} new` : 'Messages';
  const badge = unread ? <span className="icon-badge">{unread}</span> : null;
  return (
    <span className="pml">
      {/* On the Messages page itself, the button shows where you are. */}
      {here ? (
        <IconLink icon="message" label={label} {...(routed ? { to: '/messages' } : { href: '/messages' })} badge={badge} active current />
      ) : phone ? (
        <IconLink icon="message" label={label} {...(routed ? { to: '/messages' } : { href: '/messages' })} badge={badge} />
      ) : (
        <IconBtn icon="message" label={label} badge={badge} className="msgs-btn" aria-expanded={open} aria-haspopup="dialog" onClick={(e) => toggleMessagesList(e.currentTarget)} />
      )}
    </span>
  );
}
export const PhoneMessagesLink = MessagesButton;
