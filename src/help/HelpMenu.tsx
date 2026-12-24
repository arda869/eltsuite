import { useEffect, useState } from 'react';
import { useAuth } from '../lib/auth';
import { isProxyTab } from '../lib/proxy';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { UiIcon } from '../components/UiIcon';
import './help.css';

export function HelpMenu() {
  const { user, profile } = useAuth();
  if (!user || profile?.role !== 'teacher' || isProxyTab()) return null;
  return <Menu key={user.uid} uid={user.uid} />;
}
function Menu({ uid }: { uid: string }) {
  const [open, setOpen] = useState(false);
  const [unread, setUnread] = useState(false);
  useEffect(() => onSnapshot(doc(db, 'featureDiscovery', uid), snap => {
    const data = snap.data();
    setUnread(!!(data?.settings?.enabled && data.settings.tracking && data.settings.pausedUntil <= Date.now() && data.delivery?.read === false));
  }, () => setUnread(false)), [uid]);
  // The pane says when it opens and closes.
  useEffect(() => {
    const said = (e: Event) => setOpen(!!(e as CustomEvent).detail);
    window.addEventListener('elt-help-shown', said);
    return () => window.removeEventListener('elt-help-shown', said);
  }, []);
  return <div className="help-menu">
    <button className="help-menu-trigger" type="button" data-help-trigger aria-label="Help" aria-description={unread ? 'There’s a new tip for you' : undefined} data-tip="Help" aria-expanded={open} aria-controls={open ? 'elt-help-panel' : undefined} onClick={() => window.dispatchEvent(new CustomEvent('elt-open-help', { detail: { toggle: true, tips: unread } }))}><UiIcon name="help" size={21} />{unread && <span className="help-menu-dot" aria-hidden="true" />}</button>
  </div>;
}
