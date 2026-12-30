import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../lib/auth';
import { useUnread } from '../../lib/chat';
import { isProxyTab } from '../../lib/proxy';
import { usePhone } from '../../lib/useMedia';
import { AppLogo, useSuiteApps } from '../AppGrid';
import { pathApp } from '../routeApp';
import { PhoneBar, type PhonePlace } from './PhoneBar';
import { PhoneSheet } from './PhoneSheet';

// A teacher's places along the bottom of a phone: Home, Classes, Calendar, People, and every other app in a sheet.
// An app that is off for them is left out, as everywhere. TopBar shows it on every start page and place.
const PLACES: [k: string, icon: string][] = [['home', 'home'], ['classes', 'classes'], ['timetable', 'calendar'], ['people', 'message']];
/** `none`: this page belongs to no place (Page not found), so none is lit. */
export function TeacherPlaces({ none }: { none?: boolean }) { return usePhone() ? <Places none={none} /> : null; }
function Places({ none }: { none?: boolean }) {
  const { user } = useAuth(), { pathname, search } = useLocation(), apps = useSuiteApps(), [open, setOpen] = useState(false);
  const unread = useUnread(!isProxyTab() && apps.some((a) => a.k === 'people') ? user?.uid : undefined);
  const bar = PLACES.flatMap(([k, icon]): PhonePlace[] => { const a = apps.find((x) => x.k === k); return a ? [{ k, icon, label: a.name, to: a.to!, count: k === 'people' ? unread : 0 }] : []; });
  const here = none ? '' : pathApp(pathname).k ?? '', others = apps.filter((a) => !bar.some((p) => p.k === a.k));
  const tiles = (list: typeof apps, size: number) => list.map((a) => <Link key={a.k} to={a.to!} aria-current={a.k === here ? 'page' : undefined} onClick={() => setOpen(false)}><AppLogo k={a.k} size={size} /><span>{a.name}</span></Link>);
  const tools = others.filter((a) => a.group === 'tools');
  // An open chat has the whole screen, and its own way back.
  if (here === 'people' && /[?&][cp]=/.test(search)) return null;
  return <>
    <PhoneBar on={bar.some((p) => p.k === here) ? here : others.some((a) => a.k === here) ? 'apps' : null} places={[...bar, { k: 'apps', label: 'Apps', icon: 'viewGrid', open, onClick: () => setOpen(true) }]} />
    {open && <PhoneSheet title="Apps" onClose={() => setOpen(false)}>
      <nav className="pho-apps" aria-label="Apps">{tiles(others.filter((a) => a.group !== 'tools'), 52)}</nav>
      {tools.length > 0 && <><h3 className="pho-apps-h">Extra tools</h3><nav className="pho-apps is-tools" aria-label="Extra tools">{tiles(tools, 44)}</nav></>}
    </PhoneSheet>}
  </>;
}
