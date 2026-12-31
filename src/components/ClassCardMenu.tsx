import { siteOrigin } from '../lib/site';
import { hasTabs } from '../lib/useMedia';
import { useState, type MouseEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppOn } from '../lib/admin';
import { useAuth } from '../lib/auth';
import type { ClassDoc } from '../lib/classes';
import { keepsClass } from '../lib/coteach';
import { messageClass } from '../lib/messageClass';
import { messageRules } from '../lib/classRules';
import { copyLink } from '../lib/shareLink';
import { ClassSettingsDialog } from './ClassSettingsDialog';
import { openMenu } from './ContextMenu';

// A class's card, on Home and in Classes: a right-click, or a long press, opens this menu. `card` goes on the card
// and `window` on the page.
export function useClassCardMenu(classes: ClassDoc[]): { card: (c: ClassDoc) => { 'data-hold': string; onContextMenu: (e: MouseEvent) => void }; window: ReactNode } {
  const { user } = useAuth();
  const appOn = useAppOn();
  const navigate = useNavigate();
  const [settings, setSettings] = useState('');
  const c = classes.find((x) => x.id === settings);
  const card = (k: ClassDoc) => ({
    'data-hold': '',
    onContextMenu: (e: MouseEvent) => openMenu(e, [
      { label: 'Open', icon: 'fullscreen', onClick: () => navigate(`/class/${k.id}`) },
      ...(hasTabs() ? [{ label: 'Open in a new tab', icon: 'open', onClick: () => void window.open(`/class/${k.id}`, '_blank', 'noopener') }] : []),
      { label: 'Copy the link', icon: 'link', onClick: () => void copyLink(`${siteOrigin()}/class/${k.id}`) },
      'sep',
      ...(keepsClass(k, user?.uid) ? [{ label: 'Class settings', icon: 'settings', onClick: () => setSettings(k.id) }] : []),
      ...(user && appOn('messages') && k.learnerCount && messageRules(k).chat ? [{ label: 'Message the class', icon: 'message', onClick: () => void messageClass(user, k).then((to) => to && navigate(to)) }] : []),
    ]),
  });
  return { card, window: c ? <ClassSettingsDialog c={c} onClose={() => setSettings('')} /> : null };
}
