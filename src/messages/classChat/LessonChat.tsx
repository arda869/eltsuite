import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { doc, getDoc } from 'firebase/firestore';
import { useAuth } from '../../lib/auth';
import { db } from '../../lib/firebase';
import { unreadIn, useChats, type Chat, type Msg } from '../../lib/chat';
import type { ClassDoc } from '../../lib/classes';
import { isClassChat, messageRules, type LessonChat as Writes, type Shown } from '../../lib/classRules';
import { useDirectory } from '../../lib/directory';
import { setLive, type LiveState } from '../../lib/live';
import { isGuestTab, isProxyTab } from '../../lib/proxy';
import { tell } from '../../lib/ask';
import { tr } from '../../lib/terms';
import { useMedia, usePhone } from '../../lib/useMedia';
import { useNewCounts } from '../../pages/people/lists';
import { later } from '../../components/later';
import { Loader } from '../../components/Loader';
import { PhoneSheet } from '../../components/phone';
import { Select } from '../../components/Select';
import { WinCloseIcon } from '../../components/Window';
import { besideLesson } from './beside';
import { useClassChats } from './useClassChats';
import '../../pages/people/people.css';
import './lesson-chat.css';

// The class chat beside an online lesson: a tab in the teacher's pane, a pane for learners on a computer and a sheet on
// a phone. It is the chat in Messages itself (ChatView), with one line of its own at the top. `live.chat` says who can
// write in it during this lesson; nothing there means there is no chat beside this lesson.
const ChatView = later(() => import('../../pages/MessagesPage').then((m) => m.ChatView), true);

/** Who can write as an online lesson starts, from Class settings and the organisation. Null: this class has no chat. */
export async function chatForLesson(c: ClassDoc | null | undefined): Promise<Writes | null> {
  if (!c) return null;
  const org = c.org ? ((await getDoc(doc(db, 'orgs', c.org, 'shown', 'messages')).catch(() => null))?.data() as Shown | undefined) : undefined;
  const r = messageRules(c, org);
  return r.chat ? r.lesson : null;
}

/** The chat for the lesson being taught here, and how many messages are waiting. Null when this lesson has none. */
function useLessonChatNow(classId: string, live: LiveState | null | undefined, here: boolean) {
  const { user, profile } = useAuth(), on = here && !!live?.chat && live.chat !== 'off' && !isGuestTab() && !isProxyTab();
  const me = profile?.role === 'learner' ? profile.learnerId : user?.uid, chats = useChats(on ? me : undefined);
  const chat = chats?.find((c) => c.classId === classId && isClassChat(c)), fresh = useNewCounts(chat ? [chat] : null, me);
  useClassChats(on ? chats : null, on ? [classId] : []);
  // No sound or banner for this chat while the lesson has it beside it: the count on its tab is enough.
  useEffect(() => (on && chat ? besideLesson(chat.id) : undefined), [on, chat?.id]);
  const others = (chats ?? []).filter((c) => c.id !== chat?.id && !!me && unreadIn(c, me)).length;
  return on ? { chat, others, count: chat && me && (chat.last?.by ?? me) !== me ? fresh[chat.id] ?? 0 : 0 } : null;
}

function Inside({ chat, top }: { chat?: Chat; top: ReactNode }) {
  const dir = useDirectory();
  return <div className={'lc-chat pp-mini pp dock-chat' + (dir?.me.role === 'learner' ? ' is-learner' : '')}>{chat && dir ? <ChatView key={chat.id} c={chat} me={dir.me} dir={dir} teacher={dir.me.role === 'teacher'} onBack={() => {}} lesson={{ top }} /> : <>{top}<Loader label="Opening the chat" /></>}</div>;
}

// A phone teaches without the pane that holds the tab, so its Tools open the same chat (PhoneTeach.tsx).
type Tab = { count: number; node: ReactNode };
let onPhoneNow: Tab | null = null;
const hear = new Set<() => void>(), sayOnPhone = (t: Tab | null) => { onPhoneNow = t; hear.forEach((f) => f()); };
export const usePhoneLessonChat = () => useSyncExternalStore((f) => (hear.add(f), () => void hear.delete(f)), () => onPhoneNow);

/** The teacher's tab: what is in it, and the count beside its name. */
export function useTeacherLessonChat(classId: string, live: LiveState | null | undefined, here: boolean): Tab | undefined {
  const now = useLessonChatNow(classId, live, here), phone = usePhone();
  const write = (chat: string) => void setLive(classId, { chat: chat as Writes }).catch(() => tell('We couldn’t change who can write. Check your connection and try again.'));
  const tab = now ? { count: now.count, node: (
    <Inside chat={now.chat} top={<header className="lc-top"><b>Class chat</b><Select label="Who can write in this lesson" value={live!.chat!} listWidth={220} options={[{ v: 'all', label: 'Everyone can write' }, { v: 'teachers', label: 'Only teachers can write' }]} onChange={write} /></header>} />
  ) } : undefined;
  useEffect(() => { if (phone) sayOnPhone(tab ?? null); }, [phone, !now, now?.count, now?.chat, live?.chat]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => sayOnPhone(null), []);
  return tab;
}

type SharedNow = { msg: string; id: string; title: string; by: string };
/** The teacher shared a file while the lesson is on: it is said in the lesson, with a button that opens it beside the
 *  lesson, in a new tab. Files from before the learner came are only in the chat. */
function useSharedNow(chat: Chat | undefined, on: boolean) {
  const [now, setNow] = useState<SharedNow | null>(null), seen = useRef<{ chat: string; last: string } | null>(null), last = chat?.last, id = last?.id ?? '';
  useEffect(() => {
    if (!on || !chat) return;
    const first = seen.current?.chat !== chat.id, same = seen.current?.last === id; seen.current = { chat: chat.id, last: id };
    if (first || same || !id || chat.roles?.[last!.by] !== 'teacher') return;
    getDoc(doc(db, 'chats', chat.id, 'msgs', id)).then((s) => {
      const m = s.data() as Pick<Msg, 'file' | 'name'> | undefined;
      if (m?.file && !m.file.copy) setNow({ msg: id, id: m.file.id, title: m.file.title ?? '', by: (m.name ?? '').split(' ')[0] });
    }).catch(() => {});
  }, [on, chat?.id, id]); // eslint-disable-line react-hooks/exhaustive-deps
  return [on ? now : null, () => setNow(null)] as const;
}

/** A learner's: `bar` for their Messages button, `side` the pane or the sheet. */
export function useLearnerLessonChat(classId: string, live: LiveState | null | undefined, here: boolean) {
  const now = useLessonChatNow(classId, live, here), [open, setOpen] = useState(false), narrow = useMedia('(max-width: 900px)');
  const [file, closeFile] = useSharedNow(now?.chat, !!now);
  useEffect(() => { if (!now) setOpen(false); }, [!now]);
  if (!now) return { bar: undefined, side: null, sheet: () => null };
  const close = () => setOpen(false), title = tr('Class chat');
  return {
    bar: { open, count: open ? 0 : now.count, others: now.others, toggle: () => setOpen((o) => !o) },
    side: open && !narrow ? <aside className="lc-side" aria-label={title}><Inside chat={now.chat} top={<header className="lc-top"><b>{title}</b><button type="button" className="lc-x" aria-label="Close the class chat" onClick={close}><WinCloseIcon /></button></header>} /></aside> : null,
    /** `look`: the class's colours, because a sheet is drawn outside the page. */
    sheet: (look: CSSProperties) => <>{file && createPortal(<div className="lc-file" role="status" style={look}>
      <span><b>{file.by || tr('Your teacher')} shared a file</b><span>{file.title}</span></span>
      <a className="btn primary" href={`/doc/${file.id}`} target="_blank" rel="noopener" onClick={closeFile}>Open</a>
      <button type="button" className="lc-x" aria-label="Close" onClick={closeFile}><WinCloseIcon /></button>
    </div>, document.body)}{open && narrow ? <PhoneSheet title={title} className="lc-sheet" style={look} onClose={close}><Inside chat={now.chat} top={null} /></PhoneSheet> : null}</>,
  };
}
