import { listLine } from '../../lib/chatLine';
import { teacherSaid } from '../../lib/teacherName';
import { ReportNews } from '../../components/ReportNews';
import { useOpenReports } from '../admin/openReports';
import { pinItem, usePins } from '../../messages/pins';
import { LaterLeft } from '../../messages/later/Waiting';
import { safetyRows } from '../../components/ReportWindow';
import { useBlocked } from '../../lib/safety';
import { useClassChats } from '../../messages/classChat/useClassChats';
import { bothKeep, isClassChat, mayCall, mayJoin, messageRules } from '../../lib/classRules';
import { lineOf } from '../../lib/chatLast';
import { useShortcutPlace } from '../../lib/shortcuts';
import { useBackCloses } from '../../lib/touch';
import { useEffect, useMemo, useRef, useState, type UIEvent } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { Navigate, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';
import { dockOpen } from '../../components/ChatDock';
import { openMenuAt, type MenuItem } from '../../components/ContextMenu';
import { ChatWords } from '../../components/Coming';
import { Loader } from '../../components/Loader';
import { CLASS_OVER } from '../../lib/classes';
import { callRows } from '../../components/Rooms';
import { useOpenCall } from '../../lib/calls';
import { db } from '../../lib/firebase';
import { TopBar } from '../../components/TopBar';
import { PaneResizer, usePaneWidths } from '../../components/PaneResizer';
import { PanelToggle, usePanels } from '../../components/PanelToggles';
import { PhoneBack, PhoneMain, usePhone } from '../../components/phone';
import { UiIcon } from '../../components/UiIcon';
import { useAppOn, useOrgColleagues, useTeacherProfile } from '../../lib/admin';
import { ask, tell } from '../../lib/ask';
import { useAuth } from '../../lib/auth';
import { messageBox, writeSoon } from '../../lib/chatCursor';
import { chatDraft } from '../../lib/drafts';
import { canMarkUnread, chatError, chatTitle, deleteChat, deleteForGood, deletesForAll, isSelf, markRead, markUnread, openChat, unreadIn, useEveryChat, useMsgPrefs, withShownNames, type Chat, type Person, plainOf } from '../../lib/chat';
import { keepsClass, useTeacherClasses } from '../../lib/coteach';
import { useDirectory } from '../../lib/directory';
import { isProxyTab } from '../../lib/proxy';
import { useZones } from '../../lib/sessions';
import { localZone } from '../../lib/tz';
import { unshare, useFolders, useMyDocs } from '../../lib/sharedDocs';
import { setShareAccess, useColleagues, useMyLinks, useMyShares, useSharedWithMe } from '../../lib/sharing';
import { statusOf, useStatus } from '../../lib/status';
import { PHONE, useMedia } from '../../lib/useMedia';
import { useKeptVoices } from '../../messages/voice/keptVoices';
import { MsgSettings, PrivateMessages } from './MsgSettings';
import '../../components/message-windows.css';
import './chat.css';
import { answersOf, between, firstOf, isOnline, lately, matchOf, shortStatus, since, useBook, useOrgProfiles, AROUND_ORDER, type Mate, type Sources } from './book';
import { InvitePane } from './Invite';
import { around as aroundWords, rowTime, useMessagesFound, useNewCounts } from './lists';
import { ShareFiles } from './ShareFiles';
import { PersonTabs, SharedMaterials, type PersonTab } from './SharedMaterials';
import { Face, GroupFace, Reach } from './parts';
import { PeopleHome } from './PeopleHome';
import { PeopleList, type Row, type Section } from './PeopleList';
import { ColleaguePane, GroupPane, LearnerPane } from './PersonPane';
import './people.css';
import { later } from '../../components/later';
import { fetchChats, fetchNextPage } from '../../lib/fetchAhead';
const ChatView = later(() => import('../MessagesPage').then((m) => m.ChatView), true, ({ c, me, onBack, page }) => (document.documentElement.hasAttribute('data-phone') ? (
  // On a phone, whose chat it is stands there at once.
  <div className={'chat' + (c.kind === 'dm' ? ' is-dm' : '')}>
    <header className="chat-head"><PhoneBack label="all chats" onClick={onBack} />{page?.face}<span className="chat-head-t"><b>{chatTitle(c, me.key)}</b><span className="hint">{page?.sub || '\u00a0'}</span></span></header>
    <div className="chat-body"><ChatWords /></div>
  </div>
) : null));
const NewChat = later(() => import('../MessagesPage').then((m) => m.NewChat));

// People: everyone you work and learn with, and your chats with them. The list is on the left, the
// chat in the middle and the person on the right; with nobody chosen, a home. Learners see the same
// list and chat, without the rest, and still know it as Messages.
//
// Addresses: /people?c=<chat>, &m=<message> (from search), ?p=<person>, ?invite, ?home (a phone's way
// to the home page), &tab=shared (what is shared with them, beside the chat) and ?show=colleagues, learners or groups. /messages and /colleagues lead here
// with everything they were given.

const ONE_PANE = '(max-width: 820px), ' + PHONE, ON_SIDE = '(max-width: 950px) and (max-height: 500px) and (pointer: coarse)';
const THREE_PANES = '(min-width: 1180px)';
const SHOWS = ['all', 'colleagues', 'learners', 'groups'] as const;
type Show = (typeof SHOWS)[number];
const SHOW_LABEL: Record<Show, string> = { all: 'All', colleagues: 'Colleagues', learners: 'Learners', groups: 'Groups' };

// The two addresses People took over, kept for links in emails, notifications and bookmarks.
/** A teacher and a learner each keep their own side of their chat. */
const KEEPS = (name: string) => `${name} keeps the chat, so its messages can still be reported.`;

export function OldPeopleAddress({ show }: { show?: Show }) {
  const { search, hash, state } = useLocation();
  const p = new URLSearchParams(search);
  if (show && !p.has('show')) p.set('show', show);
  const q = p.toString();
  return <Navigate to={'/people' + (q ? '?' + q : '') + hash} state={state} replace />;
}

export default function PeoplePage() {
  // A teacher looking at the app as a learner does not see that learner's messages.
  const { user } = useAuth();
  return isProxyTab() ? <PrivateMessages /> : <People key={user?.uid ?? ''} />;
}

const WIDTHS = { left: 332, right: 304 }, LEAST = { left: 260, right: 240 };
const NONE: Mate[] = [];
const NO_CHATS: Chat[] = [];
function People() {
  useEffect(() => fetchNextPage(fetchChats, 500), []); // the list shows first, then a chat is there when it is chosen
  const { user, profile } = useAuth();
  const teacher = profile?.role === 'teacher';
  const uid = teacher ? user?.uid : undefined;
  const dir = useDirectory();
  const onCall = useOpenCall();
  const blocked = useBlocked(teacher ? user?.uid : profile?.role === 'learner' ? profile.learnerId : undefined);
  const me = dir?.me;
  const appOn = useAppOn();
  const withColleagues = teacher && appOn('colleagues');
  // With Messages off for a teacher, People is their colleagues only: no chats, and nobody to write to.
  const withChats = !teacher || appOn('messages');
  const raw = useEveryChat(withChats ? me?.key : undefined);
  const every = useMemo(() => (withChats ? withShownNames(raw, dir?.nameFor) : NO_CHATS), [raw, dir, withChats]);
  // Those of archived and deleted classes are apart: only to read, at the end of the list.
  const chats = useMemo(() => every && every.filter((c) => !c.shut), [every]), past = useMemo(() => (every ?? NO_CHATS).filter((c) => c.shut), [every]);
  const [pastOpen, setPastOpen] = useState(false);

  // Colleagues, who is around and what is between you: teachers only.
  const org = useOrgColleagues();
  const profiles = useOrgProfiles(teacher ? org : null, uid ?? '');
  const colleagues = useColleagues(uid);
  const book = useBook(uid ?? '', teacher ? colleagues : null, org, profiles);
  const st = useStatus(useMemo(() => (book ?? []).map((m) => m.id), [book]));
  const src: Sources = {
    mine: useMyShares(uid),
    withMe: useSharedWithMe(uid),
    docs: useMyDocs(uid),
    folders: useFolders(uid),
    classes: useTeacherClasses(uid).classes,
  };
  const learnerClass = profile?.role === 'learner' ? profile.classId : '';
  useClassChats(raw, learnerClass ? [learnerClass] : (src.classes ?? []).filter((c) => c.status === 'active' && !c.session && messageRules(c).chat).map((c) => c.id));
  const links = useMyLinks(uid);
  const myProfile = useTeacherProfile(teacher && org?.policy?.profiles ? uid : undefined);
  const nudge = !!org?.policy?.profiles && myProfile !== undefined && !answersOf(org, myProfile).length;
  const canInvite = withColleagues && org?.outside !== 'org';
  const admin = !!org && !!user?.email && org.adminEmails.includes(user.email.toLowerCase());

  // What is open, from the address.
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const loc = useLocation();
  const onePane = useMedia(ONE_PANE), phone = usePhone();
  const wide = useMedia(THREE_PANES);
  // The list and the person fold away with the handles on the dividers, as beside a lesson. Remembered for each person on this device.
  const panels = usePanels(`ll.people.${user?.uid ?? ''}`), panes = usePaneWidths(WIDTHS, 'll.peopleWidths');
  const width = (side: 'left' | 'right') => Math.max(LEAST[side], panes.widths[side]);
  const asked = params.get('show') as Show;
  const show: Show = !withChats ? 'colleagues' : teacher && SHOWS.includes(asked) && (asked !== 'colleagues' || withColleagues) ? asked : 'all';
  const goto = (p: Record<string, string>, s: Show = show, replace = false) => setParams({ ...(s === 'all' ? {} : { show: s }), ...p }, { replace, state: { people: true } });
  const back = () => ((loc.state as { people?: boolean } | null)?.people && onePane ? navigate(-1) : goto({}, show, true));

  const byId = useMemo(() => new Map((book ?? []).map((m) => [m.id, m])), [book]);
  const everyone = useMemo(() => new Map((dir?.groups ?? []).flatMap((g) => g.people).filter((p) => p.key !== me?.key).map((p) => [p.key, p] as const)), [dir, me?.key]);
  const dms = useMemo(() => new Map((chats ?? []).filter((c) => c.kind === 'dm' && !isSelf(c)).map((c) => [c.members.find((k) => k !== me?.key) ?? '', c])), [chats, me?.key]);
  const classOf = (id?: string | null) => (id ? src.classes?.find((c) => c.id === id) : undefined);

  const pid = params.get('p') ?? '';
  const cid = params.get('c') ?? '';
  const cur = cid ? every?.find((c) => c.id === cid) : pid ? dms.get(pid) : undefined;
  useEffect(() => { if (cur?.shut) setPastOpen(true); }, [cur?.id, !!cur?.shut]); // eslint-disable-line react-hooks/exhaustive-deps
  const person: Person | undefined = useMemo(() => {
    const id = cur ? (cur.kind === 'dm' && !isSelf(cur) ? cur.members.find((k) => k !== me?.key) : undefined) : pid;
    if (!id) return undefined;
    const m = byId.get(id), d = everyone.get(id);
    if (m) return { key: m.id, name: m.name, role: 'teacher' };
    if (d) return d;
    return cur ? { key: id, name: cur.names[id] ?? 'Someone', role: cur.roles[id] === 'teacher' ? 'teacher' : 'learner', classId: cur.classId ?? undefined } : undefined;
  }, [cur, pid, byId, everyone, me?.key]);
  const mate: Mate | undefined = person?.role === 'teacher' ? byId.get(person.key) ?? { id: person.key, name: person.name, first: firstOf(person.name), title: '', inOrg: false } : undefined;
  // What else there is of them, beside the chat. A link to a message is always the chat.
  // Learners have the same two tabs in a chat they are in, without Share.
  // A phone on its side has no room for their line: Shared materials is in More there.
  const onSide = useMedia(ON_SIDE);
  const tabbed = !!(cur ? !isSelf(cur) : teacher && person);
  const tab: PersonTab = tabbed && params.get('tab') === 'shared' && !params.has('m') ? 'shared' : 'chat';
  const onTab = (t: PersonTab) => goto({ ...(cur ? { c: cur.id } : { p: pid }), ...(t === 'shared' ? { tab: 'shared' } : {}) }, show, true);
  const tabsInMore = onSide && tab === 'chat';
  // A phone's Back from the second tab is the chat, then the list.
  useBackCloses(onePane && tab === 'shared', () => onTab('chat'));
  const inviting = canInvite && params.has('invite');
  const home = params.has('home');
  const starting = !cur && !!person; // someone chosen, with no chat yet

  // Leaving with something half written (on a computer): the chat comes along as a face, so it isn’t forgotten.
  const openRef = useRef('');
  openRef.current = cur?.id ?? (chats === null ? cid : '');
  const kept = useRef(false); // “Keep in a small window” has already opened it
  useEffect(() => () => void (openRef.current && !kept.current && chatDraft(openRef.current).read() && !window.matchMedia('(max-width: 640px)').matches && dockOpen(openRef.current, true)), []);

  // The person's pane, opened by its button where there is no room for three.
  const [pane, setPane] = useState(false);
  useEffect(() => setPane(false), [cur?.id, person?.key, wide]);
  const panRef = useRef<HTMLElement>(null);
  const closePane = () => (setPane(false), document.querySelector<HTMLElement>('.chat-about, button.chat-head-t')?.focus());
  useBackCloses(pane, () => closePane());
  useEffect(() => {
    if (!pane) return;
    panRef.current?.querySelector<HTMLElement>('.pp-pan-x')?.focus();
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.wn-back, .ctx-menu') && closePane();
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [pane]);

  const [creating, setCreating] = useState<false | 'chat' | 'group'>(false);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const find = useRef<HTMLInputElement>(null);
  useShortcutPlace(['chats', 'start']);
  const mainRef = useRef<HTMLElement>(null);
  useEffect(() => void mainRef.current?.scrollTo?.({ top: 0 }), [inviting, home]);

  // A chat they open themselves, here or from another page, takes the cursor. One that was there as the page loaded, or
  // that Back brought back, doesn't.
  const came = useNavigationType();
  useEffect(() => (cid && came === 'PUSH' ? writeSoon(() => messageBox(mainRef.current)) : undefined), [loc.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const openC = (id: string) => goto({ c: id });
  // Someone chosen from the list: their chat, or the page that starts one.
  const openP = (id: string) => (dms.has(id) ? openC(dms.get(id)!.id) : goto({ p: id }));
  // Writing to someone: the chat with them, made if there isn't one.
  const write = async (p: Person) => {
    if (!me || busy) return;
    const has = dms.get(p.key);
    if (has) return (setQ(''), openC(has.id));
    setBusy(p.key);
    setError('');
    try {
      const id = await openChat(me, [p]);
      setQ('');
      openC(id);
    } catch (e) {
      setError(chatError(e, 'We couldn’t open this chat. Check your connection and try again.'));
    } finally {
      setBusy('');
    }
  };

  // Share, on their Shared materials. Without a chat yet, it is made first: what is shared goes in it.
  const [giving, setGiving] = useState('');
  const give = async () => {
    if (cur) return setGiving(cur.id);
    if (!me || !person || busy) return;
    setBusy(person.key);
    try {
      const id = await openChat(me, [person]);
      goto({ c: id, tab: 'shared' }, show, true);
      setGiving(id);
    } catch (e) {
      void tell(chatError(e, 'We couldn’t open this chat. Check your connection and try again.'));
    } finally {
      setBusy('');
    }
  };

  // A past class's group is its teacher's to delete for everyone. Anyone else, and both sides of a teacher and learner's chat, take it out of their own list.
  const forGood = (c: Chat) => { const k = classOf(c.classId); return teacher && !bothKeep(c) && (k ? keepsClass(k, uid) : c.shut?.why === 'gone'); };
  // A chat's menu. Deleting asks first.
  const drop = async (c: Chat) => {
    if (!me) return;
    const all = deletesForAll(c, me.key) && !isSelf(c), good = c.shut && forGood(c);
    const name = chatTitle(c, me.key);
    const which = c.kind === 'dm' ? `the chat with ${name}` : `the chat “${name}”`;
    const ok = await ask(good ? `Delete ${which} for good? ${c.kind === 'dm' ? `You and ${name}` : `All ${c.members.length} people`} lose the chat’s messages, voice notes and files.${c.shut?.why === 'archived' ? ' The class stays.' : ''} You can’t undo this.` : c.shut ? `Delete ${which}? The chat goes from your list, and you can’t open it again. ${bothKeep(c) ? KEEPS(name) : 'Other people in it keep the chat.'} You can’t undo this.`
      : bothKeep(c) ? `Delete ${which}? The chat goes from your list, with its messages. ${KEEPS(name)} If one of you writes again, you’ll see the chat again, with only the new messages. You can’t undo this.` : all ? `Delete ${which}? It will be deleted for everyone in it, with all its messages. You can’t undo this.` : isSelf(c) ? 'Delete your notes to self? You can’t undo this.' : `Delete ${which}? Its messages will be deleted for you, but not for the others. If someone writes again, you’ll see the chat again.`, { ok: good ? 'Delete for good' : 'Delete chat', cancel: isSelf(c) ? 'Keep the notes' : 'Keep the chat' });
    if (!ok) return;
    try {
      await (good ? deleteForGood(c) : deleteChat(c, me.key));
      if (c.id === cur?.id) goto({}, show, true);
    } catch {
      void tell('We couldn’t delete the chat. Try again.');
    }
  };
  const dropItem = (c: Chat): MenuItem => ({ label: c.shut && forGood(c) ? 'Delete for good…' : deletesForAll(c, me?.key ?? '') && !isSelf(c) ? 'Delete chat for everyone' : 'Delete chat', icon: 'trash', swipe: 'Delete', danger: true, onClick: () => void drop(c) });
  const prefs = useMsgPrefs(teacher ? me?.key : undefined);
  // Someone in the list: writing to them, and calling them, as the buttons beside them do.
  const callsIn = (c: Chat | undefined, like: Parameters<typeof mayCall>[1], chat: () => Promise<Chat>): MenuItem[] => {
    const r = dir?.rules, rows = callRows(c, me!, onCall?.chatId, chat);
    return !r ? rows : rows.filter((x) => x !== 'sep' && (x.label === 'Join the call' ? mayJoin(r, like) : mayCall(r, like)));
  };
  const callsTo = (p: Person): MenuItem[] => {
    const c = dms.get(p.key), roles = { [me!.key]: me!.role, [p.key]: p.role };
    return callsIn(c, c ?? { members: [me!.key, p.key], kind: 'dm', roles }, async () => {
      if (c) return c;
      const id = await openChat(me!, [p]);
      return { ...(await getDoc(doc(db, 'chats', id))).data(), id } as Chat;
    });
  };
  // Blocking and reporting one person. A learner's own teacher can be reported, not blocked.
  const safety = (p: { key: string; name: string; role?: string }, chatId?: string): MenuItem[] => (!me || p.key === me.key ? [] : safetyRows(p, { blocked: !!blocked[p.key], own: !teacher && p.role === 'teacher', learner: !teacher, at: chatId ? { chatId } : p.role === 'learner' && cls ? { classId: cls.id } : {} }));
  const dmSafety = (c: Chat) => { const k = c.kind === 'dm' ? c.members.find((x) => x !== me?.key) : undefined; return k ? ['sep' as const, ...safety({ key: k, name: chatTitle(c, me!.key), role: c.roles[k] }, c.id)] : []; };
  // A class’s own chat stays in the list while the class is taught.
  const lose = (c: Chat): MenuItem[] => (isClassChat(c) && !c.shut ? [] : ['sep', dropItem(c)]);
  const personMenu = (p: Person) => (withChats && me ? () => [{ label: 'Message', icon: 'message', onClick: () => void write(p) }, ...(blocked[p.key] ? [] : callsTo(p))] : undefined);
  // In the chat's menu, and what the row does under a finger.
  const readOr = (c: Chat): { does: string; short: string; run: () => void } | undefined => !me || c.shut ? undefined
    : unreadIn(c, me.key) ? { does: 'Mark as read', short: 'Read', run: () => void markRead(c, me.key, !teacher || (!!prefs.ready && prefs.receipts !== false)) }
    : canMarkUnread(c, me.key) && c.id !== cur?.id ? { does: 'Mark as unread', short: 'Unread', run: () => void markUnread(c, me.key) } : undefined;
  const pins = usePins(withChats ? me?.key : undefined), pinned = (c: Chat) => pins.includes(c.id);
  const pin = (c: Chat) => pinItem(c, me!.key, pins, chats ?? []);
  const rowMenu = (c: Chat): MenuItem[] => [
    { label: 'Open', icon: 'fullscreen', onClick: () => openC(c.id) },
    ...(c.kind === 'dm' && !isSelf(c) && !c.shut && !c.members.some((k) => blocked[k]) ? callsIn(c, c, async () => c) : []),
    ...(readOr(c) ? [{ label: readOr(c)!.does, swipe: readOr(c)!.short, icon: unreadIn(c, me!.key) ? 'check' : 'message', onClick: readOr(c)!.run } as MenuItem] : []),
    // A class’s chat can’t be deleted, so a swipe shows this instead.
    ...pin(c).map((x) => (x !== 'sep' && isClassChat(c) && !c.shut ? { ...x, swipe: x.label } : x)),
    ...dmSafety(c),
    ...lose(c),
  ];

  // ------------------------------------------------------------------ the list
  const fresh = useNewCounts(chats, me?.key);
  const isNew = (c: Chat) => !!me && unreadIn(c, me.key);
  // The chat you open stays under “Waiting for you” until you choose another, so the list doesn't jump.
  const stay = useRef('');
  if (cur && !cur.shut && isNew(cur)) stay.current = cur.id;
  else if (chats && stay.current && cur?.id !== stay.current) stay.current = '';
  const faceOf = (c: Chat) => {
    const other = c.kind === 'dm' ? c.members.find((k) => k !== me?.key) : undefined;
    const m = other ? byId.get(other) : undefined;
    return other ? <Face m={m ?? { id: other, name: c.names[other] ?? '?' }} size={40} st={m && st[other]} /> : <GroupFace c={c} cls={classOf(c.classId)} me={me?.key ?? ''} size={40} />;
  };
  const freshOf = (c?: Chat) => (c && isNew(c) && c.id !== cur?.id ? fresh[c.id] || true : undefined);
  // What was written and not sent. It is kept a moment after the chat closes, so the list looks once more then.
  const [, lookAgain] = useState(0);
  useEffect(() => { const t = window.setTimeout(() => lookAgain((n) => n + 1), 300); return () => window.clearTimeout(t); }, [cur?.id]);
  const spoken = useKeptVoices(withChats ? me?.key : undefined);
  const unsent = (c?: Chat) => {
    const kept = c && c.id !== cur?.id && chatDraft(c.id).read();
    if (!kept) return c && c.id !== cur?.id && spoken.has(c.id) ? { tag: undefined, sub: 'Voice note not sent' } : undefined;
    try { return { tag: 'Not sent:', sub: plainOf(JSON.parse(kept)).trim().slice(0, 90) || 'a message' }; } catch { return undefined; }
  };
  const chatRow = (c: Chat): Row => ({
    key: c.id,
    name: chatTitle(c, me!.key),
    tag: isNew(c) && c.last?.mentions?.includes(me!.key) ? '@you' : undefined,
    sub: listLine(c, me!.key),
    ...unsent(c),
    time: c.last ? rowTime(c.lastAt) : undefined,
    face: faceOf(c),
    fresh: freshOf(c),
    pinned: pinned(c),
    on: c.id === cur?.id,
    open: () => (setQ(''), openC(c.id)),
    menu: () => rowMenu(c),
  });
  const pastRow = (c: Chat): Row => ({ key: c.id, name: chatTitle(c, me!.key), sub: isClassChat(c) ? 'Class chat' : c.shut!.why === 'removed' ? `Has left ${c.shut!.name || 'the class'}` : c.shut!.name || classOf(c.classId)?.name || 'Class', time: c.last ? rowTime(c.lastAt) : undefined, face: faceOf(c), on: c.id === cur?.id, open: () => (setQ(''), openC(c.id)), menu: () => rowMenu(c) });
  const mateRow = (m: Mate, note?: { label: string; text: string }): Row => {
    const s = shortStatus(st[m.id]);
    const what = m.title || (m.inOrg || !m.since ? 'Teacher' : `Colleague since ${since(m.since)}`);
    return { key: 'p' + m.id, name: m.name, sub: note ? `${note.label}: ${note.text.slice(0, 90)}` : [what, s].filter(Boolean).join(' · '), face: <Face m={m} size={40} st={st[m.id]} />, fresh: freshOf(dms.get(m.id)), on: person?.key === m.id, open: () => openP(m.id), menu: personMenu({ key: m.id, name: m.name, role: 'teacher' }) };
  };
  const learnerRow = (p: Person, label: string, start?: boolean): Row => {
    const c = dms.get(p.key);
    return { key: 'l' + p.key, name: p.name, sub: busy === p.key ? 'Opening the chat…' : c?.last ? (c.last.by === me!.key ? `You: ${lineOf(c.last)}` : lineOf(c.last)) : label, ...(busy === p.key ? {} : unsent(c)), time: c?.last ? rowTime(c.lastAt) : undefined, face: <Face m={{ id: p.key, name: p.name }} size={40} />, fresh: freshOf(c), on: person?.key === p.key, busy: busy === p.key, open: () => (start ? void write(p) : openP(p.key)), menu: personMenu(p) };
  };

  const looking = q.trim().toLowerCase();
  const { found, looking: stillLooking } = useMessagesFound(q, every, me?.key);
  const sections: Section[] = [];
  const add = (id: string, label: string, rows: Row[]) => void (rows.length && sections.push({ id, label, rows }));
  const learnersOf = (dir?.groups ?? []).filter((g) => g.id !== 'colleagues').map((g) => ({ ...g, people: g.people.filter((p) => p.role === 'learner') }));
  if (me && chats && looking) {
    const says = (c: Chat) => chatTitle(c, me.key).toLowerCase().includes(looking) || Object.entries(c.names).some(([k, n]) => k !== me.key && n.toLowerCase().includes(looking));
    const hits = chats.filter(says);
    const mates = withColleagues ? (book ?? []).map((m) => ({ m, r: matchOf(m, q, org, profiles[m.id]) })).filter((x) => x.r.hit && !hits.some((c) => c.id === dms.get(x.m.id)?.id)) : [];
    add('chats', 'Chats', hits.map(chatRow));
    if (teacher) {
      add('mates', 'Colleagues', mates.map(({ m, r }) => mateRow(m, r.note)));
      const seen = new Set<string>();
      add('learners', 'Learners', learnersOf.flatMap((g) => g.people.filter((p) => p.name.toLowerCase().includes(looking) && !dms.has(p.key) && !seen.has(p.key) && seen.add(p.key)).map((p) => learnerRow(p, `Learner in ${g.label}`, true))));
    } else {
      for (const g of dir?.groups ?? []) add(g.id, g.id === 'teachers' ? 'Teachers' : 'Classmates', g.people.filter((p) => p.key !== me.key && p.name.toLowerCase().includes(looking) && !dms.has(p.key)).map((p) => learnerRow(p, 'Start a chat', true)));
    }
    add('past', 'Past classes', past.filter((c) => says(c) || (c.shut!.name || '').toLowerCase().includes(looking)).map(pastRow));
    add('messages', 'Messages', found.map(({ c, r }) => ({ key: 'm' + r.id, tag: c.shut ? 'Past class' : undefined, name: [r.name && r.name === c.names[me.key] ? 'You' : c.kind === 'group' ? r.name : '', chatTitle(c, me.key)].filter(Boolean).join(' · '), sub: aroundWords(r.text, q), time: rowTime(r.at), face: faceOf(c), open: () => goto({ c: c.id, m: r.id }) })));
  } else if (me && chats) {
    if (show === 'colleagues') {
      const near = (book ?? []).filter((m) => isOnline(st[m.id])).sort((a, b) => AROUND_ORDER.indexOf(statusOf(st[a.id]).dot) - AROUND_ORDER.indexOf(statusOf(st[b.id]).dot) || a.name.localeCompare(b.name));
      const rest = (book ?? []).filter((m) => !near.includes(m));
      const count = (inOrg: boolean) => (book ?? []).filter((m) => m.inOrg === inOrg).length;
      add('around', 'Online now', near.map((m) => mateRow(m)));
      if (org) add('org', `${org.name} · ${count(true)}`, rest.filter((m) => m.inOrg).map((m) => mateRow(m)));
      add('others', org ? `Elsewhere · ${count(false)}` : `Your colleagues · ${count(false)}`, rest.filter((m) => !m.inOrg).map((m) => mateRow(m)));
      if (canInvite && links.length) add('links', `Invitations · ${links.length}`, [{ key: 'links', name: links.length === 1 ? 'An invitation link is open' : `${links.length} invitation links are open`, sub: 'Anyone who opens the link can become your colleague', face: <span className="pp-add-ic is-row" aria-hidden="true"><UiIcon name="link" size={18} /></span>, on: inviting, open: () => goto({ invite: '' }) }]);
    } else {
      const mine = chats.filter((c) => show === 'all' || (show === 'groups' ? c.kind === 'group' : c.kind === 'dm' && c.members.some((k) => k !== me.key && c.roles[k] === 'learner')));
      add('pinned', 'Pinned', mine.filter(pinned).map(chatRow));
      const wait = mine.filter((c) => !pinned(c) && (isNew(c) || c.id === stay.current));
      add('wait', teacher ? 'Waiting for you' : 'New', wait.map(chatRow));
      add('recent', teacher ? 'Recent' : 'Chats', mine.filter((c) => !pinned(c) && !wait.includes(c)).map(chatRow));
      const talked = new Set(mine.flatMap((c) => (c.kind === 'dm' ? c.members : [])));
      if (show === 'learners') for (const g of learnersOf) add('g-' + g.id, g.label, g.people.filter((p) => !talked.has(p.key)).map((p) => learnerRow(p, 'No messages yet')));
      if (!teacher) add('teachers', 'Your teachers', (dir?.groups.find((g) => g.id === 'teachers')?.people ?? []).filter((p) => !talked.has(p.key)).map((p) => learnerRow(p, 'Start a chat', true)));
    }
  }
  const pastRows = me && !looking && show !== 'colleagues' ? past.filter((c) => show === 'all' || (show === 'groups') === (c.kind === 'group')).map(pastRow) : [];
  const folded = pastRows.length ? { label: 'Past classes', rows: pastRows, open: pastOpen, toggle: () => setPastOpen((o) => !o) } : undefined;
  const nobody = !me || chats === null ? 'Opening your chats…'
    : looking ? (dir?.loading || stillLooking ? 'Looking…' : 'Nothing found. Try part of a name or one word from the message.')
      : show === 'colleagues' ? (book === null ? 'One moment…' : canInvite ? 'No colleagues yet. Send a teacher your link to add one.' : 'No colleagues yet. Teachers your organisation adds will be here.')
        : show === 'learners' ? (dir?.loading ? 'One moment…' : 'No learners yet. Add learners to a class to see them here.')
          : show === 'groups' ? `No groups yet. Start one with ${phone ? 'New' : '+'}.`
            : teacher ? `No chats yet. Start one with ${phone ? 'New' : '+'}.`
              : dir?.over ? `${CLASS_OVER}.${past.length ? ' You can still read your messages. They are under Past classes.' : ''}` : dir?.mode === 'off' ? 'You can’t write to anyone now.' : dir?.mode === 'teacher' ? 'No messages yet. Write to your teacher.' : 'No messages yet. Write to a classmate or your teacher.';

  const first1 = (l: MenuItem[]) => (l[0] as Exclude<MenuItem, 'sep'>).onClick;
  const plusRef = useRef<HTMLButtonElement>(null); // a window opened from the menu gives the focus back here
  const plus: MenuItem[] = [
    ...(withChats && (teacher || dir?.mode !== 'off') ? [{ label: 'New chat', icon: 'message', onClick: () => (plusRef.current?.focus(), setCreating('chat')) }, ...(teacher ? [{ label: 'New group', icon: 'groups', onClick: () => (plusRef.current?.focus(), setCreating('group')) }] : [])] : []),
    ...(canInvite ? [...(withChats ? ['sep' as const] : []), { label: 'Invite a colleague…', icon: 'link', onClick: () => goto({ invite: '' }) }] : []),
  ];

  // ------------------------------------------------------------------ the person
  const zone = useZones(mate && byId.has(mate.id) ? [mate.id] : [])[mate?.id ?? ''];
  const theirTime = zone && zone !== localZone() ? new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: zone }) : '';
  const sameTime = theirTime === new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  const cls = person?.role === 'learner' && !cur?.shut ? classOf(person.classId ?? cur?.classId) : undefined;
  const about = !person ? '' : person.role === 'learner' ? (cls ? `Learner in ${cls.name}` : cur?.shut?.why === 'removed' ? `Has left ${cur.shut.name || 'the class'}` : cur?.shut?.name ? `Learner in ${cur.shut.name}` : 'Learner')
    : !teacher ? 'Teacher'
      : [byId.has(person.key) ? statusOf(st[person.key]).label : 'Teacher', theirTime && !sameTime ? `${theirTime} where they are` : ''].filter(Boolean).join(' · ');
  const hasPane = teacher && !cur?.shut && ((!!person && (person.role === 'teacher' || !!cls)) || cur?.kind === 'group');
  const paneName = cur?.kind === 'group' ? 'About this group' : `About ${firstOf(person?.name ?? '')}`;
  const betweenUs = person && uid && tabbed ? between(src, uid, mate ?? { id: person.key, name: person.name, first: firstOf(person.name), title: '', inOrg: false }, (s) => setShareAccess(s.id, s.mode, (s.people ?? []).filter((x) => x !== person.key)), (d) => unshare(d, person.key)) : undefined;
  const tabs = tabbed && !tabsInMore ? <PersonTabs tab={tab} label={person ? firstOf(person.name) : 'This group'} onTab={onTab} /> : undefined;
  const shared = tab === 'shared' ? <SharedMaterials c={cur} me={me!} first={person && firstOf(person.name)} them={person?.key} between={betweenUs} onMessage={(m) => cur && goto({ c: cur.id, m })} onShare={teacher && withChats && !cur?.shut ? () => void give() : undefined} learner={!teacher && (person?.role === 'teacher' ? 'teacher' : 'others')} /> : undefined;
  const aside = !hasPane ? null : cur?.kind === 'group' ? (
    <GroupPane key={cur.id} c={cur} me={me!.key} dir={dir!} cls={classOf(cur.classId)} st={st} onPerson={openP} onLeft={back} onClose={closePane} />
  ) : mate ? (
    <ColleaguePane key={mate.id} m={mate} st={st[mate.id]} known={byId.has(mate.id)} org={org} uid={uid!} classes={betweenUs?.classes ?? []} onGone={() => goto({}, show, true)} safety={withChats ? safety({ key: mate.id, name: mate.name, role: 'teacher' }, dms.get(mate.id)?.id) : []} onClose={closePane} />
  ) : (
    <LearnerPane key={person!.key} p={person!} cls={cls} safety={withChats ? safety(person!, dms.get(person!.key)?.id) : []} onClose={closePane} />
  );
  const more = (c: Chat): MenuItem[] => ([
    ...(hasPane && !wide ? [{ label: paneName, icon: 'info', onClick: () => setPane(true) } as MenuItem] : []),
    ...(tabsInMore && tabbed ? [{ label: 'Shared materials', icon: 'folder', onClick: () => onTab('shared') } as MenuItem] : []),
    ...(!onePane ? [{ label: 'Keep in a small window', icon: 'smallWindow', onClick: () => (dockOpen(c.id), (kept.current = true), window.history.length > 1 ? navigate(-1) : navigate('/')) } as MenuItem] : []),
    ...pin(c),
    ...dmSafety(c),
    ...lose(c),
  ] as MenuItem[]).filter((x, i) => i || x !== 'sep');
  const paneButton = hasPane && !wide ? { label: paneName, open: pane, toggle: () => setPane((x) => !x) } : undefined;

  const name = teacherSaid(user, profile);
  const mid = cur || starting ? 'chat' : inviting ? 'invite' : 'home';
  const waiting = (chats ?? []).filter(isNew).length, reports = useOpenReports(undefined, teacher && uid ? uid : null);
  const colleaguesNow = withColleagues ? book : NONE;
  // On a phone the list goes out of sight behind a chat, and Back finds it where it was.
  const side = useRef<HTMLElement>(null), stood = useRef(0), listing = phone && mid === 'home' && !home;
  useEffect(() => {
    const el = side.current, at = stood.current;
    if (!listing || !el || !at) return;
    // The page takes its height a moment after the bar at the foot is back, and only then does the list scroll.
    const size = new ResizeObserver(() => { el.scrollTop = at; }), done = setTimeout(() => size.disconnect(), 600);
    size.observe(el);
    return () => (clearTimeout(done), size.disconnect());
  }, [listing]);
  // On a phone the list is the whole page, so it is the page's main part.
  const Side = onePane ? 'main' : 'aside';
  return (
    <div className={'shell pp-shell' + (teacher ? '' : ' is-learner')}>
      <TopBar {...(teacher ? {} : { title: 'Messages' })} />
      {!user || !me ? (
        <Loader label={teacher ? 'Opening People' : 'Opening your messages'} />
      ) : !teacher && dir?.mode === 'off' && !past.length && !(dir.over && chats?.length) ? (
        <div className="msg-empty msg-off">
          <UiIcon name="message" size={30} />
          <strong>{dir.over ? CLASS_OVER : 'Messages are off for your class'}</strong>
          <span className="hint">{dir.over ? 'You can’t write messages any more.' : 'Your teacher has turned off messages. You can still use the discussion board.'}</span>
        </div>
      ) : (
        <div className={'msg pp' + (mid === 'chat' ? ' has-chat' : (mid === 'invite' || home) ? ' has-main' : '') + (aside ? ' has-pane' : '') + (onePane ? '' : panels.cls)} style={onePane ? undefined : panes.style}>
          <Side className="msg-side pp-side" aria-label={teacher ? 'People' : 'Messages'} ref={side} onScroll={phone ? (e: UIEvent<HTMLElement>) => { if (e.currentTarget.clientHeight) stood.current = e.currentTarget.scrollTop; } : undefined} {...(onePane || panels.left ? {} : { inert: '' })}>
            <h1 className="sr-only">{teacher ? 'People' : 'Messages'}</h1>
            <div className="pp-find">
              <label className="pp-search">
                <UiIcon name="search" size={16} />
                <input ref={find} type="search" value={q} aria-label={!withChats ? 'Find a colleague' : teacher ? 'Find a person, group or message' : 'Find a chat or a person'} placeholder={!withChats ? 'Find a colleague' : teacher ? (onePane ? 'Find a person or message' : 'Find a person, group or message') : 'Find a chat or a person'} onChange={(e) => (setQ(e.target.value), setError(''))} onKeyDown={(e) => {
                  if (e.key === 'Escape') setQ('');
                  if (e.key === 'ArrowDown') (e.preventDefault(), document.querySelector<HTMLElement>('.pp-list .pp-row')?.focus());
                }} />
              </label>
              {!teacher && <MsgSettings uid="" />}
              {!phone && plus.length > 0 && <button ref={plusRef} type="button" className="pp-plus" aria-label={plus.length > 1 ? 'New' : withChats ? 'New chat' : 'Invite a colleague'} data-tip={!withChats ? 'Invite a colleague' : canInvite ? 'New chat, group or colleague' : teacher ? 'New chat or group' : 'New chat'} aria-haspopup={plus.length > 1 ? 'menu' : undefined} onClick={(e) => (plus.length > 1 ? openMenuAt(e.currentTarget, plus) : first1(plus)())}><UiIcon name="plus" size={18} /></button>}
            </div>
            {teacher && (
              <div className="pp-bar">
                <span className="pp-chips" role="group" aria-label="Show">
                  {SHOWS.filter((s) => (s === 'colleagues' ? withColleagues : withChats)).map((s) => (
                    <button key={s} type="button" aria-pressed={show === s} className={show === s ? 'on' : ''} onClick={() => (setQ(''), goto(Object.fromEntries([...params].filter(([k]) => ['c', 'p'].includes(k))), s, true))}>{SHOW_LABEL[s]}</button>
                  ))}
                </span>
                <MsgSettings uid={user.uid} />
              </div>
            )}
            {onePane && teacher && !looking && show === 'all' && (
              <button type="button" className="pp-tohome" onClick={() => goto({ home: '' })}><UiIcon name="home" size={18} /><span>Who’s online, and shared files</span><UiIcon name="next" size={16} /></button>
            )}
            {me && <ReportNews me={me.key} />}
            {me && <LaterLeft me={me.key} chats={every} />}
            {sections.length || folded ? <PeopleList sections={sections} q={looking} label={teacher ? 'People and chats' : 'Chats and people'} folded={folded} empty={<p className="pp-none" role="status">{nobody}</p>} /> : <p className="pp-none" role="status">{nobody}</p>}
            {error && <p className="error pp-none" role="alert">{error}</p>}
            {listing && plus.length > 0 && <PhoneMain label={plus.length > 1 ? 'New' : withChats ? 'New chat' : 'Invite'} onClick={(e) => (plus.length > 1 ? openMenuAt(e.currentTarget, plus) : first1(plus)())} />}
          </Side>

          {!onePane && panels.left && <PaneResizer side="left" label="Resize the list" width={width('left')} onWidth={(w) => panes.set('left', Math.max(LEAST.left, w))} onReset={() => panes.reset('left')} />}
          {!onePane && (
            <div className="panel-toggles">
              <PanelToggle side="left" open={panels.left} onClick={panels.toggleLeft} label="the list" />
              {wide && aside && <PanelToggle side="right" open={panels.right} onClick={panels.toggleRight} label="the details" />}
            </div>
          )}
          <main className={'msg-main pp-main is-' + mid} ref={mainRef} data-own-keys={withChats ? '' : undefined /* a letter here is a message that missed its box */} aria-label={cur ? `Chat: ${chatTitle(cur, me.key)}` : undefined}>
            {chats === null && cid ? <Loader label="Opening your chats" /> : cur ? (
              <ChatView key={cur.id + (params.get('m') ?? '')} c={cur} me={me} dir={dir!} teacher={teacher} onBack={back} page={{ face: faceOf(cur), sub: person && teacher ? about : undefined, more: more(cur), about: paneButton, pane: !!hasPane, tabs, instead: shared }} />
            ) : starting ? (
              <div className="chat">
                <header className="chat-head">
                  {phone ? <PhoneBack label="all chats" onClick={back} /> : <button type="button" className="icon-btn chat-back" onClick={back} aria-label="All chats"><UiIcon name="prev" size={18} /></button>}
                  <Face m={mate ?? { id: person!.key, name: person!.name }} size={40} st={mate && st[mate.id]} />
                  {phone && paneButton ? <button type="button" className="chat-head-t" onClick={paneButton.toggle} aria-expanded={pane} aria-label={`${person!.name}. ${paneName}`}><b>{person!.name}</b><span className="hint">{about}</span></button> : <span className="chat-head-t"><b>{person!.name}</b><span className="hint">{about}</span></span>}
                  <span className="chat-acts">
                    {withChats && <Reach them={person!} me={me} />}
                    {paneButton && !phone && <button type="button" className={'icon-btn chat-about' + (pane ? ' on' : '')} onClick={paneButton.toggle} aria-expanded={pane} aria-label={paneName} data-tip={paneName}><UiIcon name="info" size={18} /></button>}
                  </span>
                </header>
                {tabs}
                {shared ?? <div className="msg-empty">
                  <strong>{withChats ? `You haven’t written to ${firstOf(person!.name)} yet` : 'Messages are off for you'}</strong>
                  <span className="hint">{!withChats ? 'Your chats are safe. If you need them, ask the person who runs your account or your organisation.' : person!.role === 'teacher' ? 'Send a message, a file or a lesson to copy.' : 'Send a message, or a question they can answer in the chat.'}</span>
                  {withChats && <button type="button" className="btn primary" disabled={!!busy} onClick={() => void write(person!)}>{busy ? 'Opening the chat…' : `Write to ${firstOf(person!.name)}`}</button>}
                </div>}
              </div>
            ) : inviting ? (
              <InvitePane uid={user.uid} me={{ name, email: user.email ?? '' }} org={org} links={links} admin={admin} onBack={back} />
            ) : teacher ? (
              <PeopleHome reports={reports} first={firstOf(name)} waiting={waiting} mates={colleaguesNow} st={st} me={me} chatOf={(id) => dms.get(id)} lately={withColleagues ? lately(src, uid!, byId) : []} groups={(chats ?? []).filter((c) => c.kind === 'group').slice(0, 8)} classOf={classOf} org={org} nudge={nudge && withColleagues} canInvite={canInvite} onOpen={openP} onWrite={withChats ? (p) => void write(p) : undefined} onChat={openC} onInvite={() => goto({ invite: '' })} onBack={back} />
            ) : (
              <div className="msg-empty">
                <UiIcon name="message" size={30} />
                <strong>{dir?.mode === 'off' ? 'Choose a chat' : 'Choose a chat, or start a new one'}</strong>
                <span className="hint">{dir?.over ? `${CLASS_OVER}. You can still read your messages.` : dir?.mode === 'teacher' ? 'Write to your teacher.' : 'Write to a classmate, a group or your teacher.'}</span>
                {dir?.mode !== 'off' && <button type="button" className="btn" onClick={() => setCreating('chat')}>New chat</button>}
              </div>
            )}
          </main>

          {wide && aside && panels.right && <PaneResizer side="right" label="Resize the details" width={width('right')} onWidth={(w) => panes.set('right', Math.max(LEAST.right, w))} onReset={() => panes.reset('right')} />}
          {aside && (wide || pane) && <aside ref={panRef} className={'pp-pan' + (wide ? '' : ' is-over')} aria-label={paneName} {...(wide && !panels.right ? { inert: '' } : {})}>{aside}</aside>}
        </div>
      )}
      {giving && giving === cur?.id && me && <ShareFiles c={cur} me={me} onClose={() => setGiving('')} />}
      {creating && dir && <NewChat dir={dir} group={creating === 'group'} onClose={() => setCreating(false)} onOpen={(id) => (setCreating(false), openC(id))} />}
    </div>
  );
}
