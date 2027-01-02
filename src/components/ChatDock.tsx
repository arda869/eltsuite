import { plural } from '../lib/count';
import { listLine } from '../lib/chatLine';
import { ReportLine } from './ReportNews';
import { pinItem, usePins } from '../messages/pins';
import { lineOf } from '../lib/chatLast';
import { leaveHere, useLeaving } from '../lib/leaving';
import { E, T } from '../lib/motion';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { messageBox, writeAtEnd, writeSoon } from '../lib/chatCursor';
import { autoFocusOk, typingIn } from '../lib/keys';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { withShownNames, chatError, isSelf, chatTitle, chime, isQuiet, markGot, unreadIn, useChats, useEveryChat, openChat, type Chat, type Person } from '../lib/chat';
import { useTeacherClasses } from '../lib/coteach';
import { useDirectory, whoLine } from '../lib/directory';
import { strongAccent } from '../lib/lessonStyle';
import { statusOf, useStatus } from '../lib/status';
import { isProxyTab } from '../lib/proxy';
import { isLearningTab } from '../lib/learningTab';
import { renewPush } from '../lib/push';
import { usePhone } from '../lib/useMedia';
import { publishFace } from '../lib/faces';
import { useAppOn, useOrgColleagues } from '../lib/admin';
import { rowTime, useNewCounts } from '../pages/people/lists';
import { Face, GroupFace } from '../pages/people/parts';
import { PeopleList, type Row, type Section } from '../pages/people/PeopleList';
import '../pages/people/people.css';
import { FromChat } from './Window';
import { UiIcon } from './UiIcon';
import { APP_COLOURS } from './suiteIcons';
import { CallButtons } from './Rooms';
import { openMenuAt } from './ContextMenu';
import { getListAt, onPeople, setListAt, useListAt, useMessagesHidden } from './messagesList';
import { later } from './later';
import { fetchChats, fetchNextPage } from '../lib/fetchAhead';
import { isBesideLesson } from '../messages/classChat/beside';
// The dock is on every screen, so a chat itself (it can hold any task, so it needs the editor) comes when one opens.
const ChatView = later(() => import('../pages/MessagesPage').then((m) => m.ChatView), true);
const NewChat = later(() => import('../pages/MessagesPage').then((m) => m.NewChat));

// Messages on every screen. The Messages button in the top bar (next to Search) shows how
// many chats are new and opens a short list. A chat opens in a window that floats at the bottom
// right without taking any room from the page; minimised, it becomes a small round face on the right
// edge. Windows can be minimised, closed, or all minimised or closed at once (in the list's menu).
// They stay as you move between apps. They are People in small: its list, rows, faces, bubbles and
// colour (src/pages/people), whichever app is behind them.
const PEOPLE_COLOUR = { '--app-c': APP_COLOURS.people, '--app-deep': strongAccent(APP_COLOURS.people) } as React.CSSProperties;

// Whoever a chat is with: their picture, or the group's square, as in People.
function useFaces(chats: Chat[], me: string) {
  const { user, profile } = useAuth();
  const teacher = profile?.role === 'teacher';
  const groups = teacher && chats.some((c) => c.classId && c.kind === 'group');
  const { classes } = useTeacherClasses(groups ? user?.uid : undefined);
  const otherIn = (c: Chat) => (c.kind !== 'group' && !isSelf(c) ? c.members.find((k) => k !== me) : undefined);
  const st = useStatus(teacher ? chats.flatMap((c) => { const o = otherIn(c); return o && c.roles[o] === 'teacher' ? [o] : []; }) : []);
  const face = (c: Chat, size: number) => {
    const o = otherIn(c);
    return o ? <Face m={{ id: o, name: c.names[o] ?? '?' }} size={size} st={st[o]} /> : <GroupFace c={c} cls={c.classId ? classes?.find((x) => x.id === c.classId) : undefined} me={me} size={size} />;
  };
  return { face, st, otherIn };
}

const KEY = 'll.dock2';
export type DockWin = { id: string; min?: boolean; max?: boolean; at?: number; size?: { w: number; h: number } }; // id: a chat, or 'list'
type DockState = { wins: DockWin[] };
// The small chat being used: opened or pressed last, or holding the cursor. `wantsCursor` is one just opened,
// until the cursor is in its message box (not one put back when the page loads).
let inUse = '', wantsCursor = '';
const boxOf = (id: string) => messageBox(document.querySelector(`.dock-win[data-win="${CSS.escape(id)}"]`));
const takeCursor = (id: string) => { inUse = wantsCursor = id; };
// Letters typed while a small chat is in use go in its message box, wherever the cursor was left. No page behind
// it takes them as its shortcuts.
function useChatKeys() {
  useEffect(() => {
    const at = (e: Event) => {
      const win = (e.target as Element | null)?.closest?.<HTMLElement>('.dock-win:not(.dock-list-win)');
      inUse = win?.dataset.win ?? '';
      if (!win) wantsCursor = '';
    };
    const key = (e: KeyboardEvent) => {
      if (!inUse || e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1 || e.key === ' ' || typingIn(e.target)) return;
      if (!document.querySelector(`.dock-win[data-win="${CSS.escape(inUse)}"]`) || document.querySelector('.wn-back:not(.wn-hidden), [role="menu"], [role="listbox"]')) return;
      e.stopImmediatePropagation();
      writeAtEnd(boxOf(inUse));
    };
    document.addEventListener('pointerdown', at, true);
    document.addEventListener('focusin', at, true);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', at, true);
      document.removeEventListener('focusin', at, true);
      window.removeEventListener('keydown', key, true);
    };
  }, []);
}
const read = (): DockState => {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) || '{}') as DockState;
    return { wins: Array.isArray(v.wins) ? v.wins : [] };
  } catch {
    return { wins: [] };
  }
};
function save(v: DockState) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(v));
  } catch {
    /* fine */
  }
  window.dispatchEvent(new Event('ll-dock'));
}
// As many windows side by side as fit on the screen, never on top of
// each other; the oldest fold into tabs.
const WIN_W = 372;
const maxOpen = () => Math.max(1, Math.min(3, Math.floor(((typeof window === 'undefined' ? 1400 : window.innerWidth) - 300) / WIN_W)));
export function fitDock() {
  const st = read();
  const open = st.wins.filter((w) => !w.min && !w.max);
  const extra = open.length - maxOpen();
  if (extra <= 0) return;
  const fold = open.slice(0, extra).map((w) => w.id);
  save({ wins: st.wins.map((w) => (fold.includes(w.id) ? { ...w, min: true } : w)) });
}
// Open a chat (or the list) in a window; `min` puts it straight in a tab.
export function dockOpen(id: string, min = false) {
  if (id === 'list') return setListAt(getListAt() ?? { top: 64, right: 16 });
  const st = read();
  const prev = st.wins.find((w) => w.id === id);
  const size = prev?.size;
  if (!min) takeCursor(id);
  const rest = st.wins.filter((w) => w.id !== id).map((w) => (min || w.min ? w : { ...w, max: false }));
  // At most a few open side by side: older ones fold into tabs.
  const open = rest.filter((w) => !w.min);
  const fold = min ? [] : open.slice(0, Math.max(0, open.length - (maxOpen() - 1))).map((w) => w.id);
  save({ wins: [...rest.map((w) => (fold.includes(w.id) ? { ...w, min: true } : w)), { ...prev, id, min, max: false, size, at: Date.now() }] });
}
// Kept for older callers: open the window with this chat.
export function setDock(v: { open?: boolean; chat?: string; min?: boolean }) {
  if (v.open) dockOpen(v.chat || 'list', !!v.min);
}
// A window shows another chat in its place (picking from the list, or starting a new chat).
const replaceWin = (from: string, to: string) => {
  const wins = read().wins.filter((w) => w.id !== to);
  const at = wins.findIndex((w) => w.id === from);
  if (at < 0) return dockOpen(to);
  wins[at] = { ...wins[at], id: to, min: false, at: Date.now() };
  takeCursor(to);
  save({ wins });
};
// Larger and smaller: the window moves from where it was to where it goes (no pop-in).
const flipFrom: Record<string, DOMRect> = {};
const toggleMax = (id: string, max: boolean) => {
  const el = document.querySelector<HTMLElement>(`.dock-win[data-win="${CSS.escape(id)}"]`);
  if (el) flipFrom[id] = el.getBoundingClientRect();
  patch(id, { max });
};
const patch = (id: string, p: Partial<DockWin>) => save({ wins: read().wins.map((w) => (w.id === id ? { ...w, ...p } : p.max ? { ...w, max: false } : w)) });
const closeWin = (id: string) => save({ wins: read().wins.filter((w) => w.id !== id) });
const minimiseAll = () => save({ wins: read().wins.map((w) => ({ ...w, min: true, max: false })) });

function useDock() {
  const [st, setSt] = useState(read);
  useEffect(() => {
    const on = () => setSt(read());
    window.addEventListener('ll-dock', on);
    return () => window.removeEventListener('ll-dock', on);
  }, []);
  return st;
}

// Chats that were in the list on this page: one that leaves it (its class was archived) takes its window along at once.
const known = new Set<string>();

export function ChatDock() {
  const [gameExpanded,setGameExpanded]=useState(()=>!!document.querySelector('.game-expanded'));
  useEffect(()=>{const changed=()=>setGameExpanded(!!document.querySelector('.game-expanded'));window.addEventListener('elt-game-view',changed);changed();return()=>window.removeEventListener('elt-game-view',changed);},[]);
  const { user, profile } = useAuth();
  const loc = useLocation();
  const phone = usePhone();
  const me = profile?.role === 'learner' ? profile.learnerId : profile?.role === 'teacher' ? user?.uid : undefined;
  const off = !useAppOn()('messages') && profile?.role === 'teacher';
  const rawChats = useChats(isProxyTab() || off ? undefined : me);
  const dirAll = useDirectory();
  const chats = useMemo(() => withShownNames(rawChats, dirAll?.nameFor), [rawChats, dirAll]);
  const st = useDock();
  // Chats this person isn't in any more leave this device's search too.
  const every = useEveryChat(isProxyTab() || off ? undefined : me), ids = every?.map((c) => c.id).sort().join() ?? null;
  useEffect(() => {
    if (!me || ids === null) return;
    const t = window.setTimeout(() => void import('../search/chatWords').then((m) => m.forgetChats(me, ids.split(','))).catch(() => {}), 1500);
    return () => window.clearTimeout(t);
  }, [me, ids]);
  useChatKeys();
  useOrgColleagues();
  useEffect(() => {
    fitDock();
    window.addEventListener('resize', fitDock);
    return () => window.removeEventListener('resize', fitDock);
  }, []);
  const [creating, setCreating] = useState<string | false>(false); // the window it was started from
  const [grouping, setGrouping] = useState(false);
  const at = useListAt();
  // Fetched once the page has long been still, or as the list opens: there before a chat is chosen.
  const chatting = !!me && !off && !isProxyTab();
  useEffect(() => { if (chatting && at) fetchChats(); }, [chatting, !!at]);
  useEffect(() => (chatting ? fetchNextPage(fetchChats, 8000) : undefined), [chatting]);
  const quiet = useQuietFaces();
  const pop = useRef<HTMLDivElement>(null);
  useLeaving(pop, at);
  // A dialog opening folds the chat windows into faces, so nothing covers its buttons. One opened from a
  // chat (a picture to send, message info) belongs to the chat, which stays: folding would close them both.
  const creatingRef = useRef(creating);
  creatingRef.current = creating;
  useEffect(() => {
    let had = false;
    const check = () => {
      const has = !!document.querySelector('.wn-back:not(.wn-hidden, .from-chat)');
      if (has && !had && creatingRef.current === false && read().wins.some((w) => !w.min)) minimiseAll();
      had = has;
    };
    const mo = new MutationObserver(check);
    mo.observe(document.body, { childList: true, subtree: true });
    return () => mo.disconnect();
  }, []);
  // The list closes on a click outside it (or on the Messages button, which toggles it) and on Escape.
  useEffect(() => {
    if (!at) return;
    const out = (e: MouseEvent) => {
      const t = e.target as Element;
      if (!t.closest?.('.dock-pop, .msgs-btn, .ctx-menu, .menu-pop')) setListAt(null);
    };
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setListAt(null);
    document.addEventListener('mousedown', out);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('mousedown', out);
      document.removeEventListener('keydown', esc);
    };
  }, [at]);

  // Everyone's picture where others can see it.
  useEffect(() => {
    if (me && user && profile?.avatar) publishFace(me, user.uid, profile.avatar);
  }, [me, user, profile?.avatar]);

  // Notifications on this device: renewed once a visit, so they keep arriving.
  useEffect(() => {
    if (!user || !me || isProxyTab() || isLearningTab()) return; // this device's notifications are the teacher's
    void renewPush(user.uid, me, profile?.role ?? 'teacher', profile?.role === 'learner' ? profile.classId ?? '' : '');
  }, [user, me]); // eslint-disable-line react-hooks/exhaustive-deps
  // Delivered: this app has the new messages (two grey ticks for the sender).
  useEffect(() => {
    if (chats && me && !isProxyTab()) markGot(chats, me);
  }, [chats, me]);
  // A chime for each new message from someone else (not for the ones already there).
  const seen = useRef<Record<string, number> | null>(null);
  useEffect(() => {
    if (!chats || !me) return;
    const prev = seen.current;
    seen.current = Object.fromEntries(chats.map((c) => [c.id, c.lastAt]));
    if (!prev) return;
    const fresh = chats.filter((c) => c.last && c.last.by !== me && !c.fromBlocked && c.lastAt > (prev[c.id] ?? 0) && !isBesideLesson(c.id));
    if (!fresh.length || isQuiet()) return;
    chime('in');
    // On a phone, away from Messages: a banner at the top with the message.
    const c = fresh.sort((a, b) => b.lastAt - a.lastAt)[0];
    if (phoneRef.current && !onPeople(location.pathname) && !isProxyTab()) setBanner({ id: c.id, at: c.lastAt, title: chatTitle(c, me), name: c.kind === 'group' ? (c.last?.name ?? '').split(' ')[0] : '', text: lineOf(c.last) });
  }, [chats, me]);
  const [banner, setBanner] = useState<Banner | null>(null);
  const phoneRef = useRef(phone);
  phoneRef.current = phone;
  const bannerEl = banner && phone && !onPeople(loc.pathname) ? <MsgBanner key={banner.at} b={banner} onDone={() => setBanner(null)} /> : null;

  // Teaching live: only chats opened here since the lesson began show.
  const away = useMessagesHidden();
  const [openedLive, setOpenedLive] = useState<string[]>([]);
  useEffect(() => { if (!away) setOpenedLive([]); }, [away]);
  const hidden = !me || off || isProxyTab() || (phone && !gameExpanded) || onPeople(loc.pathname) || /^\/(quiz|game)(\/|-host\/|$)/.test(loc.pathname) || loc.pathname.startsWith('/play/') || loc.pathname.startsWith('/r/') || loc.pathname.startsWith('/studio') || loc.pathname.startsWith('/call/');
  if (hidden) return bannerEl;
  const list = chats ?? [];
  const unread = list.filter((c) => unreadIn(c, me!)).length;
  for (const c of list) known.add(c.id);
  const wins = st.wins.filter((w) => w.id !== 'list' && (!away || openedLive.includes(w.id))).filter((w) => list.some((c) => c.id === w.id) || !chats || (!known.has(w.id) && Date.now() - (w.at ?? 0) < 20000));
  const big = wins.find((w) => w.max && !w.min);
  const faces = wins.filter((w) => w.min);
  const listWin: DockWin = { id: 'list' };
  // From the list: a chat opens in its own window and the list closes.
  const openFromList = (id: string) => {
    setListAt(null);
    setOpenedLive((o) => [...o, id]);
    dockOpen(id);
  };
  const more = (el: HTMLElement) =>
    openMenuAt(el, [
      { label: 'Minimise all', disabled: !wins.some((w) => !w.min), onClick: () => minimiseAll() },
      { label: 'Close all', disabled: !wins.length, onClick: () => save({ wins: [] }) },
    ]);
  void unread;
  return (
    <>
      {at && (
        <div ref={pop} className="dock-pop" style={{ top: at.top, right: at.right }}>
          <DockWindow me={me!} w={listWin} chats={list} onNew={(group) => (setListAt(null), setGrouping(!!group), setCreating(''))} onPick={openFromList} onMore={more} onClose={() => setListAt(null)} />
        </div>
      )}
      <div className={'dock-bar' + (faces.length ? ' with-faces' : '')} role="region" aria-label="Chats">
        {[...wins].reverse().map((w) =>
          w.min || w.max ? null : <DockWindow key={w.id} me={me!} w={w} chats={list} />,
        )}
      </div>
      {faces.length > 0 && (
        <div className={'dock-faces' + (quiet ? ' quiet' : '')} role="region" aria-label="Minimised chats">
          {faces.map((w) => (
            <DockFace key={w.id} me={me!} c={list.find((c) => c.id === w.id)} id={w.id} />
          ))}
        </div>
      )}
      {big && (
        <div className="dock-max-scrim" onMouseDown={(e) => e.target === e.currentTarget && toggleMax(big.id, false)}>
          <DockWindow me={me!} w={big} chats={list} />
        </div>
      )}
      {creating !== false && dirAll && <NewChat dir={dirAll} group={grouping} onClose={() => (setCreating(false), setGrouping(false))} onOpen={(id) => (setCreating(false), setGrouping(false), setOpenedLive((o) => [...o, id]), creating ? replaceWin(creating, id) : dockOpen(id))} />}
    </>
  );
}

// A minimised chat: a small round face on the right edge. A click opens it again. A new message
// lights it up.
function DockFace({ me, c, id }: { me: string; c?: Chat; id: string }) {
  const title = c ? chatTitle(c, me) : 'Chat';
  const un = c ? unreadIn(c, me) : false;
  const { face } = useFaces(c ? [c] : [], me);
  return (
    <span className={'dock-face-btn' + (un ? ' has-new' : '')} style={PEOPLE_COLOUR}>
      <button type="button" className="dock-face-main" onClick={() => dockOpen(id)} aria-label={un ? `Open ${title}, new message` : `Open ${title}`} data-tip={title}>
        {c ? face(c, 40) : <UiIcon name="message" size={18} />}
        {un && <i className="pp-new is-dot" />}
      </button>
      <button type="button" className="dock-face-x" aria-label={`Close ${title}`} onClick={() => closeWin(id)}>
        <WinIcon d="M6 6l12 12M18 6L6 18" size={10} />
      </button>
    </span>
  );
}

// The faces fade to half strength while you type, and come back when the pointer comes near.
function useQuietFaces() {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t?.closest?.('.dock-win, .dock-pop')) return;
      if (t?.isContentEditable || /^(INPUT|TEXTAREA)$/.test(t?.tagName ?? '')) setQuiet(true);
    };
    const move = (e: PointerEvent) => {
      if (e.clientX > window.innerWidth - 120) setQuiet(false);
    };
    document.addEventListener('keydown', key, true);
    document.addEventListener('pointermove', move, { passive: true });
    return () => {
      document.removeEventListener('keydown', key, true);
      document.removeEventListener('pointermove', move);
    };
  }, []);
  return quiet;
}

// Keep each chat window's size with that window, including while it is minimised.
function sizeWins(e: React.PointerEvent) {
  e.preventDefault();
  const win = (e.currentTarget as HTMLElement).closest('.dock-win') as HTMLElement | null;
  if (!win) return;
  const r = win.getBoundingClientRect();
  const x0 = e.clientX;
  const y0 = e.clientY;
  let size = { w: r.width, h: r.height };
  const move = (ev: PointerEvent) => {
    size = { w: Math.round(Math.max(300, Math.min(window.innerWidth - 40, r.width + (x0 - ev.clientX)))), h: Math.round(Math.max(320, Math.min(window.innerHeight - 90, r.height + (y0 - ev.clientY)))) };
    win.style.setProperty('--dock-w', size.w + 'px');
    win.style.setProperty('--dock-h', size.h + 'px');
  };
  const up = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    patch(win.dataset.win || '', { size });
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
}

function DockWindow({ me, w, chats, onNew, onPick, onMore, onClose }: { me: string; w: DockWin; chats: Chat[]; onNew?: (group?: boolean) => void; onPick?: (id: string) => void; onMore?: (el: HTMLElement) => void; onClose?: () => void }) {
  const isList = !!onPick;
  const dir = useDirectory();
  const { profile } = useAuth();
  const cur = chats.find((c) => c.id === w.id);
  const title = cur ? chatTitle(cur, me) : 'Messages';
  // The window goes at once; what fades where it stood is a picture of it.
  const go = (what: 'min' | 'close') => {
    if (onClose) return onClose();
    leaveHere(winRef.current, w.max ? document.body : undefined);
    if (what === 'min') patch(w.id, { min: true, max: false });
    else closeWin(w.id);
  };
  const teacher = profile?.role === 'teacher';
  const { face, st, otherIn } = useFaces(cur ? [cur] : [], me);
  const other = cur && otherIn(cur);
  // Under the name, as in People: a colleague's status while they are around, or who they are.
  const about = !cur ? '' : other
    ? cur.roles[other] === 'teacher' ? (st[other] && statusOf(st[other]).dot !== 'off' ? statusOf(st[other]).label : whoLine(dir, other, 'teacher')) : whoLine(dir, other, 'learner')
    : isSelf(cur) ? '' : plural(cur.members.length, 'person', 'people');
  const winRef = useRef<HTMLDivElement>(null);
  // A chat just opened takes the cursor, as soon as its message box is there.
  useEffect(() => {
    if (isList || w.min || wantsCursor !== w.id) return;
    return writeSoon(() => boxOf(w.id), () => wantsCursor === w.id, () => { wantsCursor = ''; });
  }, [isList, w.id, w.at, w.min]);
  const [flipping, setFlipping] = useState(() => !!flipFrom[w.id]);
  useLayoutEffect(() => {
    const from = flipFrom[w.id];
    const el = winRef.current;
    delete flipFrom[w.id];
    if (!from || !el) return;
    const to = el.getBoundingClientRect();
    const a = el.animate(
      [
        { transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: 'top left' },
        { transform: 'none', transformOrigin: 'top left' },
      ],
      { duration: T.pane, easing: E.out },
    );
    a.onfinish = () => setFlipping(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w.max]);
  return (
    <div ref={winRef} onKeyDown={(e) => e.key === 'Escape' && e.currentTarget.contains(e.target as Node) && !(e.target as HTMLElement).closest('[role=menu]') && go('min')} data-win={w.id} className={'dock-win pp-mini pp' + (teacher ? '' : ' is-learner') + (isList ? ' dock-list-win' : '') + (w.max ? ' max' : '') + (flipping ? ' flipping' : '')} role="dialog" aria-label={title} style={{ ...PEOPLE_COLOUR, ...(w.size ? { '--dock-w': w.size.w + 'px', '--dock-h': w.size.h + 'px' } : {}) } as React.CSSProperties}>
      {!w.max && !isList && <span className="dock-size" onPointerDown={sizeWins} title="Drag to make the windows larger or smaller" aria-hidden="true" />}
      <div className="dock-head">
        {cur && face(cur, 36)}
        <span className="dock-title">
          <b>{title}</b>
          {about && <span className="dock-who">{about}</span>}
        </span>
        {cur && dir && !isSelf(cur) && <CallButtons c={cur} me={dir.me} compact />}
        {onMore && (
          <button type="button" className="icon-btn dock-ic" onClick={(e) => onMore(e.currentTarget)} aria-label="More" aria-haspopup="menu" data-tip="More">
            <UiIcon name="more" size={17} />
          </button>
        )}
        {cur && !isSelf(cur) && <span className="dock-sep" aria-hidden="true" />}
        {!isList && (
          <button type="button" className="icon-btn dock-ic" onClick={() => go('min')} aria-label="Minimise" data-tip="Minimise">
            <WinIcon d="M5 12h14" />
          </button>
        )}
        {/* No "larger": the full page in People (next) is the big view. A window
            left large from before can still go back. */}
        {w.max && (
          <button type="button" className="icon-btn dock-ic" onClick={() => toggleMax(w.id, false)} aria-label="Smaller" data-tip="Smaller">
            <WinIcon d="M4 9h5V4M20 9h-5V4M4 15h5v5M20 15h-5v5" />
          </button>
        )}
        <Link to={cur ? `/people?c=${cur.id}` : '/people'} className="icon-btn dock-ic" aria-label={`Open in ${dir?.me.role === 'learner' ? 'Messages' : 'People'}`} data-tip={`Open in ${dir?.me.role === 'learner' ? 'Messages' : 'People'}`} onClick={() => (onClose ? onClose() : closeWin(w.id))}>
          <WinIcon d="M14 4h6v6M20 4l-8 8M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" />
        </Link>
        <button type="button" className="icon-btn dock-ic" onClick={() => go('close')} aria-label="Close" data-tip="Close">
          <WinIcon d="M6 6l12 12M18 6L6 18" />
        </button>
      </div>
      {cur && dir ? (
        <div className="dock-chat">
          <FromChat.Provider value><ChatView key={cur.id} c={cur} me={dir.me} dir={dir} teacher={profile?.role === 'teacher'} onBack={() => closeWin(w.id)} /></FromChat.Provider>
        </div>
      ) : (
        <DockList me={me} chats={chats} onOpen={(id) => onPick?.(id)} onNew={onNew} />
      )}
    </div>
  );
}

export { MessagesButton, PhoneMessagesLink } from './MessagesButton';

const WinIcon = ({ d, size = 16 }: { d: string; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
);

// The list under the Messages button: the list in People, for finding a person or a group and for
// starting a chat. Choosing someone opens their chat in its own window.
function DockList({ me, chats, onOpen, onNew }: { me: string; chats: Chat[]; onOpen: (id: string) => void; onNew?: (group?: boolean) => void }) {
  const dir = useDirectory();
  const teacher = useAuth().profile?.role === 'teacher';
  const { face } = useFaces(chats, me);
  const fresh = useNewCounts(chats, me);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const words = q.trim().toLowerCase();
  const pins = usePins(me);
  const row = (c: Chat): Row => ({
    key: c.id,
    name: chatTitle(c, me),
    tag: unreadIn(c, me) && c.last?.mentions?.includes(me) ? '@you' : undefined,
    sub: listLine(c, me),
    time: c.last ? rowTime(c.lastAt) : undefined,
    face: face(c, 40),
    fresh: unreadIn(c, me) ? fresh[c.id] || true : undefined,
    pinned: pins.includes(c.id),
    open: () => onOpen(c.id),
    menu: () => pinItem(c, me, pins, chats),
  });
  const start = async (p: Person) => {
    if (!dir || busy) return;
    setBusy(p.key);
    setError('');
    try {
      onOpen(await openChat(dir.me, [p]));
    } catch (e) {
      setError(chatError(e, 'We couldn’t open this chat. Check your connection and try again.'));
    } finally {
      setBusy('');
    }
  };
  const sections: Section[] = [];
  const add = (id: string, label: string, rows: Row[]) => void (rows.length && sections.push({ id, label, rows }));
  if (words) {
    const hits = chats.filter((c) => chatTitle(c, me).toLowerCase().includes(words));
    const seen = new Set([me, ...chats.filter((c) => c.kind === 'dm' && c.members.length === 2).flatMap((c) => c.members)]);
    const people = (dir?.groups ?? []).flatMap((g) => g.people.map((p) => ({ p, g }))).filter(({ p }) => p.name.toLowerCase().includes(words) && !seen.has(p.key) && seen.add(p.key)).slice(0, 12);
    add('chats', 'Chats', hits.map(row));
    add('people', 'Start a chat', people.map(({ p, g }) => ({ key: 'p' + p.key, name: p.name, sub: busy === p.key ? 'Opening the chat…' : p.role === 'teacher' ? 'Teacher' : g.label, face: <Face m={{ id: p.key, name: p.name }} size={40} />, busy: busy === p.key, open: () => void start(p) })));
  } else {
    const rest = chats.filter((c) => !pins.includes(c.id));
    add('pinned', 'Pinned', chats.filter((c) => pins.includes(c.id)).map(row));
    add('wait', teacher ? 'Waiting for you' : 'New', rest.filter((c) => unreadIn(c, me)).map(row));
    add('recent', teacher ? 'Recent' : 'Chats', rest.filter((c) => !unreadIn(c, me)).map(row));
  }
  return (
    <div className="dock-list">
      <div className="pp-find">
        <label className="pp-search">
          <UiIcon name="search" size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a person or a group" aria-label="Find a person or a group" type="search" enterKeyHint="go" autoComplete="off" autoFocus={autoFocusOk} onKeyDown={(e) => {
            if (e.key === 'Enter') sections[0]?.rows[0]?.open();
            if (e.key === 'ArrowDown') (e.preventDefault(), e.currentTarget.closest('.dock-list')?.querySelector<HTMLElement>('.pp-row')?.focus());
          }} />
        </label>
        {dir && onNew && (
          <button type="button" className="pp-plus" aria-label={dir.me.role === 'teacher' ? 'New' : 'New chat'} data-tip={dir.me.role === 'teacher' ? 'New chat or group' : 'New chat'} aria-haspopup={dir.me.role === 'teacher' ? 'menu' : undefined} onClick={(e) => (dir.me.role !== 'teacher' ? onNew() : openMenuAt(e.currentTarget, [{ label: 'New chat', icon: 'message', onClick: () => onNew() }, { label: 'New group', icon: 'groups', onClick: () => onNew(true) }]))}>
            <UiIcon name="plus" size={18} />
          </button>
        )}
      </div>
      {teacher && !words && <ReportLine me={me} />}
      {error && <p className="error pp-none" role="alert">{error}</p>}
      {sections.length ? <PeopleList sections={sections} q={q} label="Chats" id="dk" /> : <p className="pp-none">{words ? (dir?.loading ? 'Looking…' : 'Nothing found. Try part of a name.') : 'No chats yet. Start one with +.'}</p>}
    </div>
  );
}

// A new message on a phone, away from Messages: a banner at the top with who and what. A tap opens
// the chat; a swipe to the right (or a few seconds) sends it away.
type Banner = { id: string; at: number; title: string; name: string; text: string };
function MsgBanner({ b, onDone }: { b: Banner; onDone: () => void }) {
  const navigate = useNavigate();
  const [dx, setDx] = useState(0);
  const [gone, setGone] = useState(false);
  const start = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const leave = () => (setGone(true), window.setTimeout(onDone, 220));
  useEffect(() => {
    const t = window.setTimeout(leave, 6000);
    return () => window.clearTimeout(t);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div
      className={'msg-banner' + (gone ? ' gone' : '') + (start.current?.moved ? ' dragging' : '')}
      role="status"
      aria-live="polite"
      style={dx ? { transform: `translateX(${dx}px)`, opacity: Math.max(0.2, 1 - dx / 260) } : undefined}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY, moved: false };
        (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const s0 = start.current;
        if (!s0) return;
        const d = e.clientX - s0.x;
        if (Math.abs(d) > 6) s0.moved = true;
        setDx(Math.max(0, d));
      }}
      onPointerUp={() => {
        const s0 = start.current;
        start.current = null;
        if (s0?.moved) return dx > 70 ? leave() : setDx(0);
        onDone();
        navigate(`/people?c=${b.id}`);
      }}
      onPointerCancel={() => ((start.current = null), setDx(0))}
    >
      <span className="msg-banner-ic" aria-hidden="true">
        <UiIcon name="message" size={18} />
      </span>
      <span className="msg-banner-t">
        <b>{b.title}</b>
        <span>
          {b.name ? `${b.name}: ` : ''}
          {b.text}
        </span>
      </span>
      <span className="msg-banner-hint" aria-hidden="true">
        now
      </span>
    </div>
  );
}
