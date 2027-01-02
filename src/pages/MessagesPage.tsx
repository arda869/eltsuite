import { useSpokenChat } from '../messages/spoken';
import { GroupNote } from '../messages/GroupNote';
import { firstSaid } from '../lib/teacherName';
import { onPhone } from '../lib/useMedia';
import { endsFromRight } from '../lib/direction';
import { said } from '../lib/said';
import { Chevron } from '../components/Chevron';
import { lessMotion } from '../lib/motion';
import { addPictureFiles } from '../editor/Picture';
import { boxHas, boxSent } from '../messages/boxPhotos';
import { PictureCredits } from '../components/PictureCredits';
import { madeNow } from '../lib/motion';
import { BeforeChange, endOf, Rolling, useChanged, useMoves } from '../messages/motion/moves';
import { useFadeAway } from '../lib/leaving';
import { leaveTheGroup, renameTheGroup } from '../lib/groupActions';
import { nearDay } from '../lib/days';
import { classLine } from '../components/ClassPick';
import { DestinationPicker } from '../components/WorkWindows';
import { PeoplePicker, showToast, Window, type PersonOption } from '../components/Window';
import '../components/message-windows.css';
import './people/chat.css';
import { MicButton, VoiceAbove, VoiceBar, useVoiceNote } from '../messages/voice/VoiceBar';
import { VoiceNote } from '../messages/voice/VoiceNote';
import { forwardVoice, keepVoice, useMaySpeak, useOldWords, writeAgain } from '../messages/voice/voice';
import '../messages/classChat/lesson-chat.css';
import '../messages/chat-picture.css';
import { withoutEmptyEnd } from '../messages/pictureWords';
import { useTalk } from '../messages/classChat/useTalk';
import { ChatFileCard, FILE_ACCEPT, fileStop, sendFile } from '../messages/files/chatFile';
import { NotHere } from '../lib/uploadPlan';
import { isClassChat, kindsIn, teacherAndLearner, type Kind } from '../lib/classRules';
import { useVoiceList } from '../messages/voice/player';
import { CallButtons } from '../components/Rooms';
import { GifPicker } from '../components/GifPicker';
import { CallCard, FileCard, PlaceCard, callOf, fileOf, sentAsCopy } from '../components/MsgCards';
import { GameCard } from '../components/GameCard';
import { GamePicker } from '../components/GamePicker';
import { gameNode, keepCopy } from '../lib/chatGames';
import { ChatGame } from '../minigames/inChat';
import type { MiniGame } from '../minigames/model';
import { NSelect } from '../components/Select';
import { whoLine } from '../lib/directory';
import { changeLater, keepForLater, ONLY_WORDS, onlyWords, sendLaterNow, useLater, type Later } from '../messages/later/later';
import { LaterWindow } from '../messages/later/LaterWindow';
import { Waiting } from '../messages/later/Waiting';
import { closeUnlessTyped, tell } from '../lib/ask';
import { useBackCloses } from '../lib/touch';
import { MessageSwipe } from '../messages/MessageSwipe';
import { showUndo } from '../components/UndoToast';
import { FileIcon, type FileKind } from '../components/FileIcon';
import { startSessionWith } from './StudioSession';
import { Fragment, memo, startTransition, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { collection, getDocs, type DocumentData } from 'firebase/firestore';
import type { JSONContent } from '@tiptap/react';
import { auth, db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { emptyBox, hearSelection, messageBox, writeAtEnd } from '../lib/chatCursor';
import { chatDraft } from '../lib/drafts';
import { later } from '../components/later';
import { QuestionFoot } from '../messages/ask/QuestionFoot';
import { AnswerTally, answerAfter, askedIn, choicesIn, resultOf, sumUp, tallyOf } from '../messages/ask/tally';
import type { AskDraft } from '../messages/ask/ask';
import { handsIn } from '../lib/lessonEnd';
import { tickOf, type Tick } from '../lib/chat';
import { managesGroup, mixesClasses } from '../lib/groupMembers';
import { openMenu, openMenuAt, type MenuItem } from '../components/ContextMenu';
import { afterCheck, buzz } from '../lib/buzz';
import { withShownNames, chatError, isSelf, taskPartsOf, addToGroup, blocksIn, chatTitle, deleteWithUndo, undoDelete, editMsg, isEmptyContent, markRead, mentionsOf, openChat, plainOf, react, QUICK_REACTS, WORD_REACTS, sendMsg, setTyping, saveAnswer, useAnswers, enterSendOn, useChats, useMessageHistory, useTyping, chime, useMsgPrefs, type Chat, type Msg, type Person } from '../lib/chat';
import { useDirectory, type Directory } from '../lib/directory';
import { keyWithSame } from '../lib/keptPlaces';
import { mergeKey, questionIds, scoreTask, splitKey, withoutSealedBoxes, type AnswerKey } from '../lib/questions';
import type { Responses } from '../lib/tasks';
import { addTask, tasksCol } from '../lib/tasks';
import { mayAddTask } from '../lib/testChoice';
import { ownClassIds } from '../lib/clip';
import { ownDocuments } from '../lib/ownDocuments';
import { carryMedia, remap } from '../lib/fullcopy';
import { allTeacherClasses, canEdit } from '../lib/coteach';
import { useAppOn } from '../lib/admin';
import { ShareFiles } from './people/ShareFiles';
import { TaskEditor } from '../editor/TaskEditor';
import { TaskRenderer } from '../components/TaskRenderer';
import { ChatWords } from '../components/Coming';
import { Loader } from '../components/Loader';
import { PhoneBack, PhoneSheet, SheetRow, usePhone, usePhotos } from '../components/phone';
import { UiIcon } from '../components/UiIcon';
import { SharedWindow } from './SharedPage';
import { PersonFace } from '../components/avatars';
import { setClip, writeClip, type Clip } from '../lib/clip';
import { Icon } from '../editor/Icons';
import { Emoji } from '../emoji/Emoji';
import { EmojiWindow } from '../emoji/EmojiPicker';
import { insertEmoji } from '../emoji/EmojiText';
import { Glyph } from '../components/CommandIcons';
import type { Editor } from '@tiptap/react';
import { oldIcon, reactionKey } from '../emoji/icons';
import { isEmoji, onlyEmoji } from '../emoji/parse';
import type { ClassDoc } from '../lib/classes';
import { stopLine, useBlocked, useMyStop, whyRefused } from '../lib/safety';
import { askToBlock, openReport } from '../components/ReportWindow';

// The chat itself: what the People app (pages/people), the small chat windows (ChatDock) and Record
// together all show. Messages use the same tools as tasks (formatting, IPA, word stress, definitions,
// symbols, pictures and whole task elements), with @tags, replies and quick reactions.

const EMPTY: JSONContent = { type: 'doc', content: [{ type: 'paragraph' }] };
const clock = (at: number) => said(at, { hour: 'numeric', minute: '2-digit' });
const dayOf = (at: number) => {
  return nearDay(at) || said(at, { weekday: 'long', day: 'numeric', month: 'long' });
};

// Choosing people to write to: the shared people picker (board 08, rows 27 and 31), with each class
// as a group (Everyone or None beside its name) and the role and class under each name.
export function ChatPeople({ dir, picked, onToggle, exclude = [], single }: { dir: Directory; picked: Person[]; onToggle: (p: Person) => void; exclude?: string[]; single?: boolean }) {
  const phone = usePhone(); // the list first, not the keyboard
  const byKey = new Map<string, Person>();
  const options: PersonOption[] = [];
  // A learner is in each of their classes, so a whole class can be chosen; a teacher is there once.
  for (const g of dir.groups) for (const p of g.people) {
    if (exclude.includes(p.key) || (p.role === 'teacher' && byKey.has(p.key))) continue;
    byKey.set(p.key, p);
    const what = p.role === 'teacher' ? whoLine(dir, p.key, 'teacher').replace(/^Teacher · /, '') : '';
    options.push({ key: p.key, name: p.name, sub: what === 'Teacher' ? '' : what, face: <PersonFace id={p.key} name={p.name} size={36} />, group: g.label });
  }
  const chosen = picked.map((p) => ({ key: p.key, name: p.name, face: <PersonFace id={p.key} name={p.name} size={22} /> }));
  return (
    <>
      <PeoplePicker
        label="Search names"
        placeholder="Search a name or class…"
        options={options}
        picked={single ? [] : chosen}
        single={single}
        groupToggle={{ only: (o) => byKey.get(o.key)?.role === 'learner', label: 'All learners' }}
        autoFocus={!phone}
        loading={dir.loading}
        onPick={(o) => { const p = byKey.get(o.key); if (p && !picked.some((x) => x.key === p.key)) onToggle(p); }}
        onUnpick={(k) => { const p = picked.find((x) => x.key === k); if (p) onToggle(p); }}
        empty={dir.groups.every((g) => !g.people.length) ? 'There’s nobody to message yet.' : 'Everyone here is already in the chat.'}
      />
      {dir.loading && <span className="hint" role="status">Finding people from your classes…</span>}
      {dir.error && <span className="error" role="alert">{dir.error} <button type="button" className="btn link small" onClick={dir.retry}>Try again</button></span>}
    </>
  );
}

const ONE_CLASS = 'A group can only have learners from one class.';
// New chat: pressing a person opens the chat with them. New group: tick two or more, and name it.
export function NewChat({ dir, onClose, onOpen, group: asGroup = false }: { dir: Directory; onClose: () => void; onOpen: (id: string) => void; group?: boolean }) {
  const phone = usePhone();
  const [group, setGroup] = useState(asGroup);
  const [picked, setPicked] = useState<Person[]>([]);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const toggle = (p: Person) => setPicked((x) => (x.some((y) => y.key === p.key) ? x.filter((y) => y.key !== p.key) : [...x, p]));
  // Learners from one class only in a chat, so their teachers can look after it.
  const mixed = mixesClasses(picked);
  // Everyone in one class: the chat takes the class's name unless the teacher types another.
  const whole = dir.groups.find((g) => { const ls = g.people.filter((p) => p.role === 'learner'); return ls.length > 1 && ls.every((l) => picked.some((p) => p.key === l.key)); })?.label;
  const usual = whole ?? picked.map((p) => p.name.split(' ')[0]).join(', ');
  const go = async (people: Person[]) => {
    if (busy) return;
    setBusy(true);
    setErr('');
    try {
      onOpen(await openChat(dir.me, people, people.length > 1 ? title.trim() || whole || '' : ''));
    } catch (e) {
      console.error(e);
      setErr(chatError(e, 'We couldn’t start the chat. Check your connection and try again.'));
      setBusy(false);
    }
  };
  const heading = group ? 'New group' : 'New chat';
  return (
    <Window
      title={heading}
      label={heading}
      onClose={onClose}
      size="md"
      steady
      className="msg-new-win"
      initial={phone ? 'window' : undefined}
      note={busy ? <span role="status">Opening the chat…</span> : group ? (picked.length > 1 ? `${picked.length} people and you` : 'Choose at least two people') : undefined}
      actions={group ? <>
        <button type="button" className="btn" onClick={asGroup ? onClose : () => (setGroup(false), setPicked([]))}>{asGroup ? 'Cancel' : 'Back'}</button>
        <button type="button" className="btn primary" disabled={picked.length < 2 || busy || mixed} onClick={() => void go(picked)}>Make the group</button>
      </> : undefined}
    >
      {!group && (
        <div className="msg-starts">
          {dir.me.role === 'teacher' && <button type="button" className="msg-self-row" onClick={() => setGroup(true)}>
            <span className="msg-av self"><UiIcon name="groups" size={17} /></span>
            <span className="sh-pt"><b>New group</b><span className="hint">A chat for two people or more</span></span>
          </button>}
          <button type="button" className="msg-self-row" disabled={busy} onClick={() => void go([])}>
            <span className="msg-av self"><UiIcon name="pen" size={15} /></span>
            <span className="sh-pt"><b>Notes to self</b><span className="hint">Links and ideas for later</span></span>
          </button>
        </div>
      )}
      {group && (
        <label className="field msg-group-name">
          <span>Group name</span>
          <input aria-label="Group name" value={title} placeholder={usual || 'For example, B2 teachers'} onChange={(e) => setTitle(e.target.value)} />
        </label>
      )}
      <ChatPeople dir={dir} picked={picked} onToggle={group ? toggle : (p) => void go([p])} single={!group} />
      {mixed && <span className="error" role="alert">{ONE_CLASS}</span>}
      {err && <span className="error" role="alert">{err}</span>}
    </Window>
  );
}

// In the People app the chat has the whole of its bar: a line about the person (page.sub), the button
// for the person beside it (page.about) and what else you can do with the chat (page.more).
export type ChatPage = { /** Under the name: what else there is of this person. */ tabs?: ReactNode; /** Another tab's page, in place of the messages. */ instead?: ReactNode; face?: ReactNode; sub: ReactNode; more: MenuItem[]; about?: { label: string; open: boolean; toggle: () => void }; /** The pane beside the chat is there, so its menu needn’t repeat it. */ pane?: boolean };

// The question window and the list of answers are fetched when they are first opened.
// Its fields come with it, so an option can be typed in the moment the window shows.
const AskQuestion = later(() => Promise.all([import('../messages/ask/AskQuestion'), import('../communicative/CardEditor')]).then(([m]) => m.AskQuestion));
const EachAnswer = later(() => import('../messages/ask/EachAnswer').then((m) => m.EachAnswer));

const KIND_WORDS: Record<Kind, string> = { pictures: 'pictures', gifs: 'GIFs', voice: 'voice notes', questions: 'questions', files: 'files', links: 'links' };
/** How many messages fill a phone's screen, and more. */
const FEW = 24;
/** `lesson`: beside an online lesson. Its line at the top takes the place of the chat's own. */
export function ChatView({ c, me, dir, teacher, onBack, page, lesson }: { c: Chat; me: Person; dir: Directory; teacher: boolean; onBack: () => void; page?: ChatPage; lesson?: { top?: ReactNode } }) {
  const talk = useTalk(c), filePick = useRef<HTMLInputElement>(null);
  const phone = usePhone();
  const { msgs, hasOlder, loadOlder } = useMessageHistory(c.id);
  // From search: go to the message found, and show it for a moment.
  const found = useRef('');
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('m');
    if (!id || !msgs || found.current === c.id + id) return;
    if (!msgs.some((x) => x.id === id)) { if (hasOlder && msgs.length < 3000) loadOlder(); return; }
    found.current = c.id + id;
    window.setTimeout(() => { const el = boxRef.current?.closest('.chat')?.querySelector<HTMLElement>(`[data-mid="${CSS.escape(id)}"]`); if (!el) return; el.scrollIntoView({ block: 'center' }); el.classList.add('bub-found'); window.setTimeout(() => el.classList.remove('bub-found'), 2600); }, 120);
  }, [msgs, c.id, hasOlder]); // eslint-disable-line react-hooks/exhaustive-deps
  // Enter sends (Shift + Enter for a new line), unless the person turned that off.
  const [enterSends] = useState(enterSendOn);
  // Every message starts as plain text; Aa shows the writing tools for this one.
  const [rich, setRich] = useState(false);
  const [tall, setTall] = useState(false);
  const [gifOpen, setGifOpen] = useState(false);
  const [emojiOpen, setEmojiOpen] = useState(false), emojiBtn = useRef<HTMLButtonElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const [openShare, setOpenShare] = useState('');
  const [shareAns, setShareAns] = useState(true);
  // What was being typed is kept for this chat until it is sent: switching chats, minimising the
  // small window or leaving Messages loses nothing (kept for this browser tab).
  const [draft] = useState(() => chatDraft(c.id));
  const [content, setContent] = useState<JSONContent>(() => {
    try {
      const d = draft.read();
      return d ? (JSON.parse(d) as JSONContent) : EMPTY;
    } catch {
      return EMPTY;
    }
  });
  // The question window keeps its own draft for this chat, apart from the box: neither changes the other.
  const [askDraft] = useState(() => chatDraft('ask:' + c.id));
  const [asked, setAsked] = useState<AskDraft | null>(() => { try { return JSON.parse(askDraft.read() ?? 'null') as AskDraft | null; } catch { return null; } });
  const [asking, setAsking] = useState(false);
  const keepAsked = (d: AskDraft | null) => { setAsked(d); askDraft.write(d && JSON.stringify(d)); };
  const draftT = useRef(0);
  const keepDraft = (v: JSONContent | null) => {
    window.clearTimeout(draftT.current);
    const write = () => draft.write(!v || isEmptyContent(v) ? null : JSON.stringify(v));
    if (v) draftT.current = window.setTimeout(write, 250);
    else write();
  };
  const [edKey, setEdKey] = useState(0);
  const focusAfterSend = useRef(false); // and as an older message opens to edit: the box is a new one each time
  useEffect(() => {
    if (!focusAfterSend.current) return;
    let timer = 0;
    let tries = 0;
    const focus = () => {
      if (writeAtEnd(messageBox(boxRef.current))) focusAfterSend.current = false;
      else if (++tries < 20) timer = window.setTimeout(focus, 16);
    };
    // A timer, not an animation frame: those stop while the window is out of sight.
    timer = window.setTimeout(focus, 0);
    return () => window.clearTimeout(timer);
  }, [edKey]);
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [editing, setEditing] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false), [onWay, setOnWay] = useState(0); // busy: an edit or a file. Messages never wait for each other.
  const [addingTo, setAddingTo] = useState(false);
  const [sharing, setSharing] = useState<boolean | File[]>(false), [gaming, setGaming] = useState(false);
  const [copying, setCopying] = useState<Msg | null>(null);
  const end = useRef<HTMLDivElement>(null), moves = useMoves(() => end.current);
  const historyRestore = useRef<{ height: number; top: number; count: number } | null>(null);
  const previousMessages = useRef<{ chatId: string } | null>(null);
  const nearBottom = useRef(true), wasAt = useRef(0);
  // Reading further up: since when, for the button that goes back to the newest message.
  const [upSince, setUpSince] = useState(0);
  // On another tab the messages aren't on the page. Coming back is to the newest ones.
  const away = !!page?.instead;
  if (away) nearBottom.current = true;
  // Two people with the same name: what each wrote last tells them apart, or whether one is a teacher.
  const people = useMemo(() => {
    const all = c.members.filter((k) => k !== me.key).map((k) => ({ id: k, name: c.names[k] ?? 'Someone' }));
    return all.map((p) => {
      const twins = all.filter((x) => x.name.toLowerCase() === p.name.toLowerCase());
      if (twins.length < 2) return p;
      const said = msgs && [...msgs].reverse().find((m) => m.by === p.id && !m.deleted && m.text)?.text;
      return { ...p, note: twins.some((x) => c.roles[x.id] !== c.roles[p.id]) ? (c.roles[p.id] === 'teacher' ? 'Teacher' : 'Learner') : said ? `Wrote “${said.slice(0, 40)}”` : 'Hasn’t written here lately' };
    });
  }, [c.members, c.names, c.roles, me.key, msgs]);
  const colleaguesHere = c.members.filter((k) => k !== me.key && c.roles[k] === 'teacher');
  // The class teacher decides whether learners may send task elements.
  const elementsOk = teacher || talk.can('questions');
  const [err, setErr] = useState('');
  // Read receipts: a teacher can turn theirs off; then nobody sees when they've read, and they
  // don't see when others have (as in WhatsApp). Learners always share them.
  const prefs = useMsgPrefs(teacher ? me.key : undefined);
  const receipts = !teacher || prefs.receipts !== false;
  // Nobody is told before we know that this teacher has them on, or while the page is out of sight.
  const tells = !teacher || (!!prefs.ready && receipts);
  useEffect(() => {
    if (away) return; // on another tab nothing has been read
    // The page the chat is on: in a lesson it can be a window of its own, still in sight behind another tab.
    const page = end.current?.ownerDocument ?? document;
    const look = () => void (page.visibilityState === 'visible' && markRead(c, me.key, tells));
    look();
    page.addEventListener('visibilitychange', look);
    return () => page.removeEventListener('visibilitychange', look);
  }, [c.lastAt, tells, away]); // eslint-disable-line react-hooks/exhaustive-deps
  const [forwarding, setForwarding] = useState<Msg | null>(null);
  const [info, setInfo] = useState<Msg | null>(null);
  const barUp = !!(replyTo || editing);
  // On a phone a long chat opens with its newest messages, which are the ones on the screen, and the rest join above them
  // a moment later, when nothing moves. Not when a message further up is asked for.
  const [few, setFew] = useState(() => onPhone() && !new URLSearchParams(window.location.search).get('m')), long = few && (msgs?.length ?? 0) > FEW + 8;
  useEffect(() => {
    if (!long) return;
    const t = window.setTimeout(() => startTransition(() => setFew(false)), 450);
    return () => window.clearTimeout(t);
  }, [long]);
  useLayoutEffect(() => {
    const scroller = end.current?.closest<HTMLElement>('.chat-body');
    if (!scroller || !msgs) return;
    moves.settle();
    if (historyRestore.current && (msgs.length > historyRestore.current.count || !hasOlder)) {
      const { height, top } = historyRestore.current;
      scroller.scrollTop = top + scroller.scrollHeight - height;
      historyRestore.current = null;
    } else if (previousMessages.current?.chatId !== c.id || nearBottom.current) {
      scroller.scrollTop = endOf(scroller, end.current);
    }
    previousMessages.current = { chatId: c.id };
    moves.play(me.key, nearBottom.current);
  }, [c.id, msgs, hasOlder, away, barUp, long]); // eslint-disable-line react-hooks/exhaustive-deps
  const [sent, setSent] = useState(0);
  useLayoutEffect(() => moves.emptied(), [sent, moves]);
  // Less room (a smaller window, the video opened above): whoever was at the newest message stays there.
  useEffect(() => {
    const scroller = end.current?.closest<HTMLElement>('.chat-body');
    if (!scroller || away) return;
    const o = new ResizeObserver(() => { if (nearBottom.current) scroller.scrollTop = endOf(scroller, end.current); });
    o.observe(scroller);
    return () => o.disconnect();
  }, [c.id, away]);
  const showOlder = () => {
    const scroller = end.current?.closest<HTMLElement>('.chat-body');
    if (scroller) historyRestore.current = { height: scroller.scrollHeight, top: scroller.scrollTop, count: msgs?.length ?? 0 };
    loadOlder();
  };

  // What was being written before an older message was opened to edit: it comes back afterwards.
  const before = useRef<JSONContent | null>(null);
  const putBack = () => {
    const back = before.current ?? EMPTY;
    before.current = null;
    setEditing(null);
    setContent(back);
    setEdKey((k) => k + 1);
    setTyping(c.id, me.key, false);
  };
  // A phone's Back takes away the reply, or the message being changed, before it leaves the chat.
  const changed = !!editing && plainOf(content) !== plainOf(editing.content ? mergeKey(editing.content, editing.key ?? {}) : EMPTY);
  useBackCloses(!!(replyTo || editing), () => (editing ? void closeUnlessTyped(changed, putBack) : setReplyTo(null)));
  const written = useRef(content);
  written.current = content;
  const reset = () => (keepDraft(null), setContent(EMPTY), setRich(false), setTall(false), emptyBox(messageBox(boxRef.current)) || setEdKey((k) => k + 1), setSent((n) => n + 1), setReplyTo(null), setTyping(c.id, me.key, false));
  // Others see that I am typing (sent at most every few seconds).
  const typedAt = useRef(0);
  // One line until the words reach the buttons (or there is a second line); empty, one line again.
  const oneLine = useRef(0);
  useEffect(() => {
    const pm = boxRef.current?.querySelector<HTMLElement>('.ProseMirror');
    if (!pm) return;
    if (isEmptyContent(content)) {
      oneLine.current = oneLine.current || pm.offsetHeight;
      return setTall(false);
    }
    if (!tall && oneLine.current && pm.scrollHeight > oneLine.current + 6) setTall(true);
  }, [content, tall]);
  const onType = (v: JSONContent) => {
    setContent(v);
    if (!editing) keepDraft(v), boxHas('chat:' + c.id, v);
    const now = Date.now();
    if (isEmptyContent(v)) return setTyping(c.id, me.key, false);
    if (now - typedAt.current > 2500) (typedAt.current = now), setTyping(c.id, me.key, true);
  };
  useEffect(() => () => setTyping(c.id, me.key, false), [c.id, me.key]);
  // Someone they blocked: the two can't write to each other, and in a group what the other wrote is folded.
  const blocked = useBlocked(me.key), stopped = useMyStop(me.key);
  const other = c.kind === 'dm' ? c.members.find((k) => k !== me.key) : undefined, shut = !!other && !!blocked[other];
  const typing = useTyping(c.id, me.key).filter((k) => !blocked[k]);
  const spoken = useSpokenChat({ chat: c.id, msgs, typing, names: c.names, me: me.key, blocked, on: !away });
  const quote = () => (replyTo ? { id: replyTo.id, name: replyTo.name, text: (replyTo.text || (replyTo.blocks ? 'A task element' : replyTo.share ? replyTo.share.title : '')).slice(0, 120) } : null);
  // A voice note stands in the writing box while it is made (src/messages/voice).
  const maySpeak = useMaySpeak(teacher, dir) && (teacher || talk.can('voice'));
  const voice = useVoiceNote(c, me, quote, () => { setReplyTo(null); nearBottom.current = true; if (matchMedia('(hover: hover)').matches) write(); });
  useVoiceList(c.id, me.key, msgs);
  useLayoutEffect(() => { if (voice.state === 'working') moves.speaking(); }, [voice.state, moves]);
  // Why a message can't go, or '': the same for the box and the question window.
  const cantSend = (content: JSONContent): string => {
    const hasLiveActivity = (node: JSONContent): boolean => node.type === 'communicativeActivity' || !!node.content?.some(hasLiveActivity);
    if (hasLiveActivity(content)) return 'Live activities don’t work in messages. Add the activity to a class lesson instead. Your message is still here.';
    if (!teacher && gameIn(content)) return 'Only teachers can send a minigame. Remove the minigame to send your message.';
    if (!elementsOk && blocksIn(content) + questionIds(content).length) return 'Your teacher has turned off questions in messages. Remove them to send your message.';
    const no = teacher ? [] : kindsIn({ text: plainOf(content), content }).filter((k) => !talk.can(k));
    if (no.length) return `You can’t send ${no.map((k) => KIND_WORDS[k]).join(' or ')} in this class. Take ${no.length > 1 ? 'them' : `the ${KIND_WORDS[no[0]].replace(/s$/, '')}`} out, then send your message.`;
    return '';
  };
  const messageOf = (written: JSONContent, share: boolean, before?: JSONContent) => {
    const content = withoutEmptyEnd(written);
    const { content: whole, key } = splitKey(content, false, before), body = withoutSealedBoxes(whole);
    return { text: plainOf(content).trim(), content: body, key, blocks: blocksIn(content) + questionIds(content).length, mentions: [...new Set(mentionsOf(content))], ...(questionIds(content).length ? { shareAnswers: share } : {}) };
  };
  // A question goes by itself, straight from its window. What is in the box stays there, with the message it replies to.
  const sendAsked = async (question: JSONContent, share: boolean): Promise<string> => {
    const no = cantSend(question);
    if (no) return no;
    const reply = isEmptyContent(content) ? quote() : null, was = askDraft.read() ?? (asked && JSON.stringify(asked));
    try {
      nearBottom.current = true;
      await voice.flush(); // a voice note let go of a moment ago comes before it
      chime('out');
      await sendMsg(c, me, { ...messageOf(question, share), replyTo: reply }, (e) => {
        // Written without a connection and refused once it was back: the question waits in its window again.
        console.error(e);
        if (was && !askDraft.read()) { askDraft.write(was); setAsked(JSON.parse(was) as AskDraft); }
        void tell('We couldn’t send your question. The question is kept above the writing box.');
      });
      if (reply) setReplyTo(null);
      return '';
    } catch (e) {
      console.error(e);
      return 'We couldn’t send your question. Check your connection and try again. What you wrote is still here.';
    }
  };
  const send = async (keepFocus = false) => {
    if (isEmptyContent(content) || busy) return;
    const no = cantSend(content);
    if (no) return setErr(no);
    setErr('');
    if (editing) setBusy(true); else setOnWay((n) => n + 1);
    try {
      const m = messageOf(withShapes(content, boxRef.current), shareAns, editing?.content ?? undefined);
      // The box clears at once (the reply bar too); if sending fails, what was written comes back.
      const was = { content, replyTo, editing, before: before.current };
      const reply = quote();
      focusAfterSend.current = keepFocus;
      if (!editing) nearBottom.current = true, moves.sending(m.text); // back down to what was just sent
      if (editing) putBack();
      else boxSent('chat:' + c.id), voice.wait(), reset();
      // Not sent: the words return, above anything written since.
      const joined = (now: JSONContent | null): JSONContent => (!now || isEmptyContent(now) ? was.content : { type: 'doc', content: [...(was.content.content ?? []), ...(now.content ?? [])] });
      try {
        if (was.editing) await editMsg(c, was.editing, m);
        else await voice.flush(), chime('out'), await sendMsg(c, me, { ...m, replyTo: reply }, (e) => {
          // Written without a connection and refused once it was back.
          console.error(e);
          setContent(joined);
          draft.write(JSON.stringify(joined(JSON.parse(draft.read() ?? 'null')))); // also when another chat is open by now
          setEdKey((k) => k + 1);
          void whyRefused(e, m.text).then((why) => tell(why ? `${why.replace(' Your message is still here.', '')} It’s back in the writing box.` : 'We couldn’t send your message. It’s back in the writing box.'));
        });
      } catch (e) {
        console.error(e);
        moves.release();
        const back = was.editing ? was.content : joined(written.current);
        setContent(back);
        setEdKey((k) => k + 1);
        setReplyTo(was.replyTo);
        setEditing(was.editing);
        before.current = was.before;
        if (!was.editing) keepDraft(back);
        const usual = 'We couldn’t send your message. Check your connection and try again. What you wrote is still here.';
        const why = await whyRefused(e, m.text, other ? title.split(' ')[0] : '');
        setErr(why ?? usual);
      }
    } finally {
      if (editing) setBusy(false); else setOnWay((n) => n - 1);
    }
  };
  // Send later: what is in the box, or new words, waits where only its writer sees it (src/messages/later).
  const waiting = useLater(me.key).filter((l) => l.chat === c.id);
  const [putOff, setPutOff] = useState<Later | true | null>(null);
  const openLater = () => {
    if (editing) return;
    const no = isEmptyContent(content) ? '' : cantSend(content) || (onlyWords(content) ? '' : ONLY_WORDS);
    setErr(no);
    if (!no) setPutOff(true);
  };
  // Written without a connection and refused once it was back. A new one goes back to the box; a change leaves the message as it was.
  const notKept = (words: JSONContent, back = false) => (e: unknown) => {
    console.error(e);
    if (back) {
      const now = written.current, both = isEmptyContent(now) ? words : { type: 'doc', content: [...(words.content ?? []), ...(now.content ?? [])] };
      setContent(both); keepDraft(both); setEdKey((k) => k + 1);
    }
    void whyRefused(e, plainOf(words)).then((why) => tell(why ?? (back ? 'We couldn’t save your message to send later. Your words are back in the box.' : 'We couldn’t change your message. It goes as it was.')));
  };
  const keepLater = async (words: JSONContent, at: number): Promise<string> => {
    const was = putOff === true ? null : putOff, fromBox = !was && !isEmptyContent(content);
    try {
      if (was) await changeLater(me, was, words, at, notKept(words));
      else {
        await keepForLater(c, me, words, at, quote(), notKept(words, true)); // it shows at the foot of the chat, with Change and Delete
        if (fromBox) reset();
        else setReplyTo(null);
      }
      setPutOff(null);
      return '';
    } catch (e) {
      console.error(e);
      return (await whyRefused(e, plainOf(words), other ? title.split(' ')[0] : '')) ?? 'We couldn’t save your message. Check your connection and try again. Your words are still here.';
    }
  };
  const goNow = (l: Later) => {
    nearBottom.current = true;
    const failed = (e: unknown) => { console.error(e); void whyRefused(e, l.text).then((why) => tell(why ?? 'We couldn’t send your message. It still waits below the chat.')); };
    void sendLaterNow(c, me, l, failed).then(() => chime('out'), failed);
  };
  const sendOne = async (f: File) => {
    const stop = fileStop(f);
    if (stop) return setErr(stop);
    setErr('');
    setBusy(true);
    try { nearBottom.current = true; await sendFile(c, me, f, { replyTo: quote() }); setReplyTo(null); } catch (e) { if (e instanceof NotHere) return setErr(e.message); console.error(e); setErr('We couldn’t send the file. Check your connection and try again.'); } finally { setBusy(false); }
  };
  const startEdit = (m: Msg) => {
    if (!editing) before.current = content;
    focusAfterSend.current = true;
    setEditing(m);
    setReplyTo(null);
    setContent(m.content ? mergeKey(m.content, m.key ?? {}) : EMPTY);
    setEdKey((k) => k + 1);
  };

  // What a message can ask for: always the newest of these, so a message is drawn again only when it has changed, and not
  // with every letter that is typed under it.
  const acts = useRef<BubbleActs>(null!);
  acts.current = {
    onReply: (m) => (editing && putBack(), setReplyTo(m), boxRef.current?.querySelector<HTMLElement>('.ProseMirror')?.focus()),
    onForward: setForwarding, onInfo: setInfo, onEdit: startEdit, onCopy: setCopying, onOpenShare: (id) => setOpenShare(id),
  };
  const [bubActs] = useState<BubbleActs>(() => ({
    onReply: (m) => acts.current.onReply(m), onForward: (m) => acts.current.onForward(m), onInfo: (m) => acts.current.onInfo(m),
    onEdit: (m) => acts.current.onEdit(m), onCopy: (m) => acts.current.onCopy(m), onOpenShare: (id) => acts.current.onOpenShare(id),
  }));
  const days: [string, Msg[]][] = [];
  for (const m of (long ? msgs!.slice(-FEW) : msgs) ?? []) {
    if (m.at <= (c.hidden?.[me.key] ?? 0)) continue; // deleted from my side
    const d = dayOf(m.at);
    if (days[days.length - 1]?.[0] !== d) days.push([d, []]);
    days[days.length - 1][1].push(m);
  }
  const newer = upSince ? (msgs ?? []).filter((m) => m.by !== me.key && !m.deleted && !m.event && m.at > upSince).length : 0;
  const title = chatTitle(c, me.key);
  const ofClass = isClassChat(c), since = talk.lesson?.since ?? 0;
  const hint = isSelf(c) ? 'Write a note…' : ofClass ? 'Write to the class…' : c.kind === 'group' ? 'Write to the group…' : `Write to ${title === 'Your teacher' ? 'your teacher' : title.split(' ')[0]}…`;
  // A group with no pane beside it (a small window, a learner’s chat) is looked after from its menu.
  const groupRows: MenuItem[] = c.shut ? [] : [
    ...(me.role === 'teacher' && !ofClass ? [{ label: 'Rename the group', icon: 'rename', onClick: () => void renameTheGroup(c) }] satisfies MenuItem[] : []),
    ...(managesGroup(c, me.key) ? [{ label: 'Add people…', icon: 'plus', onClick: () => setAddingTo(true) }] satisfies MenuItem[] : []),
    ...(ofClass ? [] : [{ label: 'Leave the group…', icon: 'signOut', onClick: () => void leaveTheGroup(c, me.key).then((gone) => gone && onBack()) }] satisfies MenuItem[]),
  ];
  const pageRows: MenuItem[] = page ? [...(c.kind === 'group' && !page.pane ? groupRows : []), ...page.more] : [];
  // The + in the writing box: what else can go in a message. The same menu for everyone, with what their class allows.
  const plus = () => boxRef.current?.querySelector<HTMLElement>('.chat-plus')?.focus();
  // The writing box opens its own window for pictures, so the picture goes where the cursor is, with words round it.
  const inBox = () => {
    const editor = boxRef.current?.querySelector<HTMLElement & { editor?: unknown }>('.ProseMirror')?.editor;
    if (editor) window.dispatchEvent(new CustomEvent('ll:add-picture', { detail: editor }));
  };
  // Straight from the phone: they go in the box, ready to send, as a pasted picture does.
  const addPhotos = (files: File[]) => {
    const editor = boxRef.current?.querySelector<HTMLElement & { editor?: Editor }>('.ProseMirror')?.editor;
    if (editor && files.length) void addPictureFiles(editor, 'chat:' + c.id, files);
  };
  const photos = usePhotos(addPhotos, { title: 'Add a picture', many: true });
  const games = useAppOn()('minigames');
  const addGame = (g: MiniGame) => {
    setGaming(false);
    const editor = boxRef.current?.querySelector<HTMLElement & { editor?: Editor }>('.ProseMirror')?.editor;
    window.setTimeout(() => editor?.chain().focus().insertContent([gameNode(g), { type: 'paragraph' }]).run(), 60);
  };
  const write = () => window.setTimeout(() => boxRef.current?.querySelector<HTMLElement>('.ProseMirror')?.focus(), 60);
  // On a phone the camera is in the bar while the box is empty, where GIF is once there are words; GIF is then in the + menu.
  const camera = phone && !editing && (teacher || talk.can('pictures')) && isEmptyContent(content);
  const adds: MenuItem[] = [
    ...(!(teacher || talk.can('pictures')) ? [] : !phone ? [{ label: 'Picture…', icon: 'picture', onClick: () => inBox() }] : [
      ...photos.rows,
      teacher ? { label: 'More pictures…', icon: 'search', onClick: () => inBox() } : { label: 'Find a picture…', icon: 'search', onClick: () => inBox() },
    ]) as MenuItem[],
    ...(camera && (teacher || talk.can('gifs')) ? [{ label: 'GIF…', icon: 'play', onClick: () => (setEmojiOpen(false), setGifOpen(true)) } as MenuItem] : []),
    ...((teacher ? !isSelf(c) : talk.can('files')) ? [{ label: 'File from this device…', icon: 'folder', onClick: () => filePick.current?.click() } as MenuItem]
      : !teacher && talk.can('pictures') ? [{ label: 'Files are off. Ask your teacher.', icon: 'folder', disabled: true, onClick: () => {} } as MenuItem] : []),
    ...(teacher && !isSelf(c) ? [{ label: 'File from My Files…', icon: 'folder', onClick: () => (plus(), setSharing(true)) } as MenuItem] : []),
    ...(elementsOk ? [{ label: 'Question to answer…', icon: 'task', onClick: () => (plus(), setAsking(true)) } as MenuItem] : []),
    ...(teacher && games ? [{ label: 'Minigame…', icon: 'minigames', onClick: () => (plus(), setGaming(true)) } as MenuItem] : []),
    ...(teacher && colleaguesHere.length ? [{ label: 'Record together…', icon: 'mic', onClick: () => void startSessionWith(me, colleaguesHere.map((k) => ({ key: k, name: c.names[k] ?? 'Colleague', role: 'teacher' as const })), '', c) } as MenuItem] : []),
    ...(editing ? [] : [{ label: 'Send later…', icon: 'timer', onClick: () => (plus(), openLater()) } as MenuItem]),
    'sep',
    { label: 'Show formatting', icon: 'textSize', checked: rich, onClick: () => (setRich(!rich), write()) },
  ];
  const firstOfLesson = since > 0 ? msgs?.find((m) => m.at >= since && m.at > (c.hidden?.[me.key] ?? 0))?.id : undefined;
  const mic = maySpeak && !editing && !busy && isEmptyContent(content), swaps = useChanged(mic ? 'mic' : 'send');
  // On a phone the name at the top opens About, so nothing else there has to.
  const byName = phone && !!page?.about, Head = byName ? 'button' : 'span';
  return (
    <div className={'chat' + (c.kind === 'dm' ? ' is-dm' : '')}>
      <BeforeChange moves={moves} look={{ on: !away, msgs, chat: c.id, bar: barUp, typing }} />
      {lesson?.top ?? <header className="chat-head">
        {phone ? <PhoneBack label="all chats" onClick={onBack} /> : <button type="button" className="icon-btn chat-back" onClick={onBack} aria-label="All chats" data-tip="All chats">
          <UiIcon name="prev" size={18} />
        </button>}
        {page?.face ?? <span className={'msg-av' + (c.kind === 'group' ? ' group' : '') + (isSelf(c) ? ' self' : '')}>{c.kind === 'group' ? <UiIcon name="groups" size={16} /> : isSelf(c) ? <UiIcon name="pen" size={15} /> : <PersonFace id={c.members.find((k) => k !== me.key)} name={title} size={36} status />}</span>}
        <Head className="chat-head-t" {...(byName ? { type: 'button', onClick: page!.about!.toggle, 'aria-expanded': page!.about!.open, 'aria-label': `${title}. ${page!.about!.label}` } : {})}>
          <b data-tip={c.kind === 'dm' && !isSelf(c) ? whoLine(dir, c.members.find((k) => k !== me.key), c.roles[c.members.find((k) => k !== me.key) ?? ''] === 'teacher' ? 'teacher' : 'learner') : undefined}>{title}</b>
          <span className="hint">{page?.sub ? page.sub : isSelf(c) ? (teacher ? 'Only you can see this' : 'Notes for yourself. Your teacher can see class chats') : ofClass ? `Everyone in the class: ${c.members.length} people` : c.kind === 'group' ? `${c.members.length} people: ${c.members.map((k) => (k === me.key ? 'you' : (c.names[k] ?? '').split(' ')[0])).join(', ')}` : whoLine(dir, c.members.find((k) => k !== me.key), c.roles[c.members.find((k) => k !== me.key) ?? ''] === 'teacher' ? 'teacher' : 'learner')}</span>
        </Head>
        {page ? (
          <span className="chat-acts">
            {!isSelf(c) && !stopped && <CallButtons c={c} me={me} />}
            {page.about && !phone && (
              <button type="button" className={'icon-btn chat-about' + (page.about.open ? ' on' : '')} onClick={page.about.toggle} aria-expanded={page.about.open} aria-label={page.about.label} data-tip={page.about.label}>
                <UiIcon name="info" size={18} />
              </button>
            )}
            {pageRows.length > 0 && <button type="button" className="icon-btn" aria-label="More" data-tip="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, pageRows)}>
              <UiIcon name="more" size={18} />
            </button>}
          </span>
        ) : c.kind === 'group' && groupRows.length > 0 && (
          <button type="button" className="icon-btn" aria-label="More" data-tip="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, groupRows)}><UiIcon name="more" size={18} /></button>
        )}
      </header>}
      {page?.tabs}
      {page?.instead ?? <>
      <div className="chat-body" tabIndex={0} role="region" aria-label="Message history" onScroll={(event) => {
        const el = event.currentTarget;
        // Only going up leaves the end: a picture that loads late makes the chat longer without anyone moving.
        nearBottom.current = endOf(el, end.current) - el.scrollTop < 100 || (nearBottom.current && el.scrollTop >= wasAt.current);
        wasAt.current = el.scrollTop;
        setUpSince((t) => (nearBottom.current ? 0 : t || Date.now()));
      }} onLoadCapture={(event) => {
        // A picture or GIF takes its room once it has loaded: at the end of the chat, stay at the end.
        if (nearBottom.current) event.currentTarget.scrollTop = endOf(event.currentTarget, end.current);
        moves.loaded(event.target);
      }}>
        <MessageSwipe does={(id) => { const m = msgs?.find((x) => x.id === id); return !m || m.deleted || c.shut ? null : { reply: () => bubActs.onReply(m), info: m.by === me.key && !isSelf(c) ? () => bubActs.onInfo(m) : undefined }; }} />
        {msgs === null && (phone ? <ChatWords /> : <Loader label="Opening the chat" />)}
        {msgs && hasOlder && !long && <button type="button" className="btn small-btn chat-older" onClick={showOlder}>Load earlier messages</button>}
        {msgs && msgs.length === 0 && c.shut && <span className="hint chat-start">Nobody wrote in this chat.</span>}
        {msgs && msgs.length === 0 && !c.shut && !shut && !stopped && !talk.words && <span className="hint chat-start">{teacher ? 'Use @ to tag people and + to add pictures, files and questions.' : ofClass ? 'Say hello. Your messages go to everyone in the class.' : c.kind === 'group' ? 'Say hello. Your messages go to everyone in the group.' : isSelf(c) ? 'Write notes for yourself here.' : 'Say hello. Write your first message below.'}</span>}
        {days.map(([d, list]) => (
          <div key={d} className="chat-day">
            {list[0].id !== firstOfLesson && <span className="chat-day-h">{d}</span>}
            {list.map((m, i) => (
              <Fragment key={m.id}>
              {m.id === firstOfLesson && <span className="chat-day-h chat-today">Today’s lesson</span>}
              {m.event ? <GroupNote m={m} me={me.key} names={c.names} /> : <Bubble
                m={m}
                c={c}
                me={me}
                first={i === 0 || !!list[i - 1].event || list[i - 1].by !== m.by || m.at - list[i - 1].at > 5 * 60000}
                last={i === list.length - 1 || !!list[i + 1].event || list[i + 1].by !== m.by || list[i + 1].at - m.at > 5 * 60000}
                teacher={teacher}
                folded={!!blocked[m.by]}
                own={me.role === 'learner' && m.role === 'teacher'}
                receipts={receipts}
                {...bubActs}
              />}
              </Fragment>
            ))}
          </div>
        ))}
        {since > 0 && msgs && !firstOfLesson && <span className="chat-day-h chat-today">Today’s lesson</span>}
        <div ref={end} />
      </div>
      {upSince > 0 && !!msgs?.length && <div className="chat-down"><button type="button" aria-label={newer ? `Go to the newest message. ${newer} new` : 'Go to the newest message'} data-tip={newer ? undefined : 'Go to the newest message'} onClick={() => {
        const el = end.current?.closest<HTMLElement>('.chat-body');
        el?.scrollTo({ top: endOf(el, end.current), behavior: lessMotion(el) ? 'auto' : 'smooth' });
      }}><Chevron />{newer > 0 && <i aria-hidden="true">{newer > 99 ? '99+' : newer}</i>}</button></div>}
      <Waiting list={waiting} may={!c.shut && !shut && !talk.words && (!stopped || isSelf(c))} onChange={setPutOff} onNow={goNow} />
      {/* What comes while the chat is open is said here, once. The line under the messages is only to look at. */}
      <span className="sr-only" role="status" data-spoken="">{spoken.text && <span key={spoken.n}>{spoken.text}</span>}</span>
      <div className="chat-typing">
        {typing.length > 0 && (
          <Typing>
            <span className="typing-dots" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            {typing.length === 1 ? `${(c.names[typing[0]] ?? 'Someone').split(' ')[0]} is typing…` : typing.length === 2 ? `${typing.map((k) => (c.names[k] ?? '').split(' ')[0]).join(' and ')} are typing…` : 'Several people are typing…'}
          </Typing>
        )}
      </div>
      {(shut || (!!stopped && !isSelf(c))) && !c.shut ? (
        <div className="chat-shut">
          {shut ? <>
            <p>You blocked {title}. You can’t write to each other.</p>
            <button type="button" className="btn small-btn" onClick={() => void askToBlock({ key: other!, name: title }, false)}>Unblock</button>
          </> : <p role="status">{stopLine(stopped)}</p>}
        </div>
      ) : talk.words ? <p className="chat-shut" role="status">{talk.words}</p> : <div
        className="chat-compose"
        onKeyDownCapture={(e) => {
          // Escape stops changing a message, as Cancel does.
          if (e.key === 'Escape' && editing && e.currentTarget.contains(e.target as Node) && !e.currentTarget.ownerDocument.querySelector('.slash-float, .mention-menu')) { e.preventDefault(); e.stopPropagation(); return void closeUnlessTyped(changed, putBack); }
          // Not in a window opened from the box (a picture to add): its keys come through here too.
          if (e.key !== 'Enter' || e.nativeEvent.isComposing || !e.currentTarget.contains(e.target as Node)) return;
          const cmd = e.metaKey || e.ctrlKey;
          // Not while a menu (insert, tagging) is open: Enter picks from it.
          const menuOpen = !!e.currentTarget.ownerDocument.querySelector('.slash-float, .mention-menu');
          // With formatting on, Enter makes a new line; Ctrl or Cmd + Enter sends.
          if (cmd || (enterSends && !rich && !e.shiftKey && !menuOpen && (e.target as HTMLElement).classList.contains('ProseMirror'))) {
            e.preventDefault();
            e.stopPropagation();
            void send(true);
          }
        }}
      >
        {(replyTo || editing) && (
          <span className="chat-replying is-now">
            <span>
              <b><UiIcon name={editing ? 'edit' : 'reply'} size={13} /> {editing ? 'Editing your message' : `Replying to ${firstSaid(replyTo!.name)}`}</b>
              {editing && !phone && <span className="hint"> {editing.text.slice(0, 90)}</span>}
              {replyTo && <span className="hint"> {replyTo.text.slice(0, 90) || (replyTo.blocks ? 'A task element' : '')}</span>}
            </span>
            <button type="button" className={phone ? 'icon-btn' : 'btn link small'} aria-label={!phone ? undefined : editing ? 'Stop editing' : 'Don’t reply to this message'} onMouseDown={(e) => e.preventDefault() /* the cursor stays in the box */} onClick={() => (editing ? (putBack(), write()) : (setReplyTo(null), messageBox(boxRef.current)?.focus()))}>
              {phone ? <UiIcon name="close" size={18} /> : 'Cancel'}
            </button>
          </span>
        )}
        {asked && !asking && elementsOk && (
          <span className="chat-replying aq-waits">
            <span><b><UiIcon name="task" size={13} /> Your question isn’t sent yet</b></span>
            <button type="button" className="btn link small" onClick={() => (plus(), setAsking(true))}>Open the question</button>
            <button type="button" className="icon-btn" aria-label="Delete the question" data-tip="Delete the question" onClick={() => { const was = asked; keepAsked(null); plus(); showUndo('Question deleted.', () => keepAsked(was)); }}><UiIcon name="trash" size={16} /></button>
          </span>
        )}
        {err && <span className="error">{err}</span>}
        {(busy || onWay > 0) && <span className="hint chat-sending" role="status">Sending your message…</span>}
        <VoiceAbove v={voice} />
        {phone && photos.fields}
        {/* A teacher’s goes to My Files and is shared from there, so it opens here and stays theirs. */}
        {teacher ? <input ref={filePick} type="file" multiple hidden onChange={(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; if (l.length) setSharing(l); }} />
          : <input ref={filePick} type="file" accept={FILE_ACCEPT} hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void sendOne(f); }} />}
        {/* The writing box starts as one line, with its buttons at the right. When the words reach
            them, the box grows and the buttons move under the words, as in Teams. */}
        {gifOpen && <GifPicker space={'chat:' + c.id} onClose={() => setGifOpen(false)} onPick={(src, alt, shape) => (setGifOpen(false), (nearBottom.current = true), chime('out'), void sendMsg(c, me, { text: 'GIF', content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'picture', attrs: { src, alt, size: 'm', mark: '', ...shape } }] }] }, blocks: 0, mentions: [] }).catch(() => setErr('We couldn’t send the GIF. Try again.')))} />}
        <div className={'chat-box' + (voice.busy ? ' speaking' : tall || rich ? ' tall' : '')} ref={boxRef}>
          <div className={'chat-editor' + (elementsOk ? '' : ' text-only') + (rich ? '' : ' plain')} onKeyDownCapture={() => hearSelection(messageBox(boxRef.current))}>
            <TaskEditor handles={false} compact key={edKey} content={content} onChange={onType} label="Message" enterHint={enterSends && !rich ? 'send' : 'enter'} classmates={people} classId={'chat:' + c.id} placeholder={hint} />
          </div>
          <button type="button" className={'icon-btn chat-plus' + (rich ? ' on' : '')} aria-label="Add" data-tip="Add" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, adds)}>
            <UiIcon name="plus" size={18} />
          </button>
          <span className={'chat-in' + (swaps ? ' swaps' : '')}>
            <button ref={emojiBtn} type="button" className={'icon-btn chat-emoji' + (emojiOpen ? ' on' : '')} onMouseDown={(e) => emojiOpen && e.stopPropagation()} onClick={() => (setGifOpen(false), setEmojiOpen((v) => !v))} aria-label="Emoji" aria-haspopup="dialog" aria-expanded={emojiOpen} data-tip="Emoji">
              <Glyph icon="emoji" />
            </button>
            {emojiOpen && <EmojiWindow stay anchor={emojiBtn} onClose={() => setEmojiOpen(false)} onPick={(emoji) => { const ed = (boxRef.current?.querySelector('.ProseMirror') as (Element & { editor?: Editor }) | null)?.editor; if (ed) insertEmoji(ed, emoji, phone); if (!phone) write(); }} />}
            {camera ? <button type="button" className="icon-btn chat-camera" onClick={photos.take} aria-label="Take a photo"><UiIcon name="camera" size={22} /></button> : (teacher || talk.can('gifs')) && <button type="button" className={'icon-btn chat-gif' + (gifOpen ? ' on' : '')} onClick={() => (setEmojiOpen(false), setGifOpen((v) => !v))} aria-label="GIF" aria-expanded={gifOpen} data-tip="Send a GIF">
              GIF
            </button>}
            {mic ? <MicButton v={voice} /> : <button type="button" className="chat-send" disabled={busy || isEmptyContent(content)} onMouseDown={(e) => e.preventDefault() /* the cursor, and a phone’s keyboard, stay */} onClick={() => void send()} data-hold={editing ? undefined : ''} onContextMenu={editing ? undefined : (e) => (e.preventDefault(), openLater())} aria-label={editing ? 'Save' : 'Send'} data-tip={editing ? 'Save' : 'Send. Hold or right-click to send it later'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                {editing ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />}
              </svg>
            </button>}
          </span>
          {voice.busy && <VoiceBar v={voice} />}
        </div>
        {/* With two people there are no others to ask about. */}
        {c.members.length > 2 && questionIds(content).length > 0 && (
          <span className="chat-actions">
            <label className="chat-opt" data-tip="Each person sees the others’ answers after they send their own. You can always see everyone’s.">
              <input type="checkbox" checked={shareAns} onChange={(e) => setShareAns(e.target.checked)} />
              {questionIds(content).every((q) => q.type === 'miniGame') ? 'Others see scores after playing' : 'Others see the answers once they’ve answered'}
            </label>
          </span>
        )}
      </div>}
      </>}
      {asking && (
        <AskQuestion teacher={teacher} fromClass={c.classId ?? ''} draft={asked} onDraft={keepAsked} space={'chat:' + c.id} people={people} from={firstSaid(me.name)} onSend={sendAsked} onClose={() => setAsking(false)}
          sendLabel={isSelf(c) ? 'Add to your notes' : c.kind === 'group' ? 'Send to the group' : `Send to ${title === 'Your teacher' ? 'your teacher' : title.split(' ')[0]}`}
          group={c.members.length < 3 ? null : c.members.some((k) => k !== me.key && c.roles[k] === 'learner') ? 'learners' : 'people'} />
      )}
      {putOff && <LaterWindow words={putOff === true && !isEmptyContent(content) ? content : null} was={putOff === true ? undefined : putOff} people={people} space={'chat:' + c.id} onKeep={keepLater} onClose={() => setPutOff(null)} />}
      {addingTo && <AddToGroup c={c} dir={dir} onClose={() => setAddingTo(false)} />}
      {sharing && <ShareFiles c={c} me={me} from={Array.isArray(sharing) ? sharing : undefined} onClose={() => setSharing(false)} />}
      {gaming && <GamePicker uid={me.key} space={'chat:' + c.id} onClose={() => setGaming(false)} onPick={addGame} />}
      {forwarding && <ForwardDialog m={forwarding} from={c} me={me} onClose={() => setForwarding(null)} />}
      {info && <MsgInfo m={info} c={c} me={me} receipts={receipts} onClose={() => setInfo(null)} />}
      {openShare && <SharedWindow id={openShare} onClose={() => setOpenShare('')} />}
      {copying && <CopyElement c={c} m={copying} onClose={() => setCopying(null)} />}
    </div>
  );
}

/** The pictures in the writing box have loaded, so their shape goes with them: the chat keeps their place. */
function withShapes(doc: JSONContent, box: HTMLElement | null): JSONContent {
  const shown = [...(box?.querySelectorAll('.ProseMirror .pic-node') ?? [])].map((x) => x.querySelector('img'));
  let n = 0;
  const go = (x: JSONContent): JSONContent => {
    if (x.type === 'picture') { const i = shown[n++]; return i?.naturalHeight && !x.attrs?.crop && !x.attrs?.ar ? { ...x, attrs: { ...x.attrs, ar: Math.round((i.naturalWidth / i.naturalHeight) * 1000) / 1000 } } : x; }
    return x.content ? { ...x, content: x.content.map(go) } : x;
  };
  return shown.length ? go(doc) : doc;
}

/** Who is writing: it goes with a short fade, as their message takes its place. */
function Typing({ children }: { children: ReactNode }) {
  const it = useRef<HTMLSpanElement>(null);
  useFadeAway(it);
  return <span ref={it} className="chat-types">{children}</span>;
}

/** A minigame in it: it is played in a card, and its scores are kept apart from the answers. */
const gameIn = (n?: JSONContent | null) => !!n && questionIds(n).some((q) => q.type === 'miniGame');

type BubbleActs = { onReply: (m: Msg) => void; onEdit: (m: Msg) => void; onCopy: (m: Msg) => void; onOpenShare: (id: string) => void; onForward: (m: Msg) => void; onInfo: (m: Msg) => void };
const Bubble = memo(function Bubble({ m, c, me, first, last, teacher, folded, own, onOpenShare, receipts, ...acts }: { m: Msg; c: Chat; me: Person; first: boolean; last?: boolean; teacher: boolean; /** From someone they blocked. */ folded: boolean; /** From a learner's teacher, who can't be blocked. */ own: boolean; receipts: boolean } & BubbleActs) {
  const onReply = () => acts.onReply(m), onEdit = () => acts.onEdit(m), onCopy = () => acts.onCopy(m), onForward = () => acts.onForward(m), onInfo = () => acts.onInfo(m);
  const mine = m.by === me.key, past = !!c.shut; // only to read
  const who = c.names[m.by] ?? m.name; // as the class shows it
  const [responses, setResponses] = useState<Responses>({});
  const [checked, setChecked] = useState<AnswerKey | null>(null);
  const qs = useMemo(() => (m.content ? questionIds(m.content).filter((q) => q.type !== 'miniGame') : []), [m.content]), hasGame = useMemo(() => gameIn(m.content), [m.content]);
  // Answers are saved: the sender sees everyone's, the others see theirs (and everyone's once
  // they have answered, if the sender allowed it).
  const ans = useAnswers(c.id, m, me.key, qs.length > 0 && !m.deleted);
  // An answer given before short and long forms counted the same keeps its result.
  const key = useMemo(() => { const now = keyWithSame(m.content, m.key ?? {}); return ans.mine && scoreTask(qs, now, ans.mine.responses as Responses).score !== ans.mine.score ? m.key ?? {} : now; }, [m.content, m.key, ans.mine, qs]);
  const score = checked ? scoreTask(qs, key, responses) : null;
  const [listing, setListing] = useState(false);
  // With others in the chat, a question is theirs to answer: its sender sees how it was answered. In your own notes you answer it yourself.
  const sender = mine && !isSelf(c), two = c.members.length < 3;
  const answers = ans.all ?? [], people = useMemo(() => askedIn(c, m.by, ans.all ?? []), [c, m.by, ans.all]);
  const choiceIds = useMemo(() => (sender ? choicesIn(m.content).map((q) => q.id) : []), [sender, m.content]);
  // Something other than a choice, with an answer to show (writing has none).
  const hasKey = sender && scoreTask(qs.filter((q) => !choiceIds.includes(q.id)), m.key ?? {}, {}).total > 0;
  const tally = useMemo(() => (ans.all && (sender || checked) ? tallyOf(m.content, ans.all, sender && two ? (ans.all[0]?.name ?? '').split(' ')[0] : undefined) : null), [ans.all, sender, checked, m.content, two]);
  const [showKey, setShowKey] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (ans.mine && !checked) setResponses((ans.mine.again ?? ans.mine).responses as Responses), setChecked(key);
  }, [ans.mine]); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = async () => {
    const sc = scoreTask(qs, key, responses);
    setSaving(true);
    try {
      await saveAnswer(c.id, m.id, answerAfter(ans.mine, { by: me.key, name: me.name, at: Date.now(), responses: responses as Record<string, unknown>, score: sc.score, total: sc.total }));
      setChecked(key); // the marks show once the sender has the answers, never before
      buzz(afterCheck({ score: sc.score, total: sc.total })!);
    } catch (e) {
      console.error(e);
      setChecked(null);
      void tell('We couldn’t send your answers. Check your connection and try again. Your answers are still here.');
    } finally {
      setSaving(false);
    }
  };
  const first1 = (n: string) => n.split(' ')[0];
  const tagged = m.mentions?.includes(me.key);
  // The reactions that were there when the message was first shown: any other one pops in.
  const before = useRef(new Set(Object.keys(m.reactions ?? {})));
  // On a phone there is no hover: a tap on the message shows Reply, reactions and the rest.
  const [sel, setSelRaw] = useState(false);
  // One message's menu at a time; a tap anywhere else closes it.
  const setSel = (v: boolean | ((x: boolean) => boolean)) =>
    setSelRaw((x) => {
      const n = typeof v === 'function' ? v(x) : v;
      if (n) window.dispatchEvent(new CustomEvent('bub-sel', { detail: m.id }));
      return n;
    });
  useEffect(() => {
    if (!sel) return;
    const other = (e: Event) => (e as CustomEvent).detail !== m.id && setSelRaw(false);
    const away = (e: PointerEvent) => !(e.target as HTMLElement).closest?.(`#m-${CSS.escape(m.id)}`) && setSelRaw(false);
    window.addEventListener('bub-sel', other);
    document.addEventListener('pointerdown', away);
    return () => (window.removeEventListener('bub-sel', other), document.removeEventListener('pointerdown', away));
  }, [sel, m.id]);
  // Copy the message (its text and task elements, with answers) to paste into a task or another chat.
  const clip = (): Clip => ({ v: 1, space: 'chat:' + c.id, content: (m.content ? mergeKey(m.content, m.key ?? {}) : { type: 'doc', content: [] }).content ?? [] });
  // The copy button takes only the task in a message, to paste into a lesson or another message.
  const taskOnly = (): Clip => ({ v: 1, space: 'chat:' + c.id, content: m.content ? taskPartsOf(mergeKey(m.content, m.key ?? {}), (x) => questionIds({ type: 'doc', content: [x] }).length > 0) : [] });
  const hasTask = !!m.blocks && taskOnly().content.length > 0;
  const gifAlone = m.text === 'GIF' && !m.blocks && !m.deleted && !m.replyTo && !m.fwd && !m.share;
  // One emoji by itself is large, and two or three nearly so.
  const faces = !gifAlone && !m.blocks && !m.deleted && !m.replyTo && !m.fwd && !m.share && !fileOf(m) && !callOf(m) ? onlyEmoji(m.text ?? '') : 0;
  const [facing, setFacing] = useState(false), [unfolded, setUnfolded] = useState(false);
  // What else can be done with a message: the same menu from its … and from a right-click.
  // With a teacher and a learner in the chat, a deleted message can still be reported (functions/messaging/kept.js).
  const kept = teacherAndLearner(c, teacher), gone = !!m.deleted, reportGone = gone && !!m.kept && kept && !mine && !m.takenDown;
  const remove = () => void deleteWithUndo(c, m).then(() => showUndo(kept ? 'Message deleted. We keep a hidden copy for 30 days. Nobody reads the copy unless there is a report.' : 'Message deleted.', () => undoDelete(c, m)), () => void tell('We couldn’t delete the message. Check your connection and try again.'));
  const keep = (game: MiniGame) => void keepCopy(c.id, game, { uid: me.key, name: me.name }).then(() => showToast('Your copy is in My Files'), (e) => { console.error(e); void tell('We couldn’t keep a copy. Check your connection and try again.'); });
  const saveVoice = () => void keepVoice(auth.currentUser!.uid, c.id, m, mine ? 'me' : who).then(() => showToast('The voice note is in My Files'), (e) => { console.error(e); void tell('We couldn’t save the voice note. Check your connection and the space left in My Files, then try again.'); });
  const playable = (attrs: JSONContent['attrs']) => <GameCard attrs={attrs} m={m} chatId={c.id} me={me} past={past} sender={who.split(' ')[0]} two={c.members.length < 3} onKeep={teacher && !mine ? keep : undefined} onLesson={teacher && !mine ? onCopy : undefined}
    openFile={m.file && teacher && !mine ? <Link className="btn link small" to={`/doc/${m.file.id}`}>Open the file</Link> : undefined} />;
  const words = m.text && !gifAlone && !m.att && !fileOf(m) && !m.place && !callOf(m) && !m.voice ? m.text : '';
  const oldWords = useOldWords(c.id, m.id);
  const report: MenuItem = { label: callOf(m) ? 'Report this call…' : 'Report this message…', icon: 'flag', onClick: () => openReport({
    of: callOf(m) ? { kind: 'call', chatId: c.id, key: m.by, at: m.at } : { kind: 'message', chatId: c.id, msgId: m.id },
    name: who, learner: !teacher, block: own || folded ? null : { key: m.by, name: who },
    ...(callOf(m) && c.members.length > 2 ? { who: c.members.filter((k) => k !== me.key).map((k) => ({ key: k, name: c.names[k] ?? 'Someone' })) } : {}),
  }) };
  const rows: MenuItem[] = gone ? (reportGone ? [report] : []) : [
    ...(!past && !callOf(m) && !m.att && (teacher || !hasGame) ? [{ label: 'Forward…', drawn: <ForwardIcon />, onClick: onForward } as MenuItem] : []),
    ...(hasTask ? [{ label: 'Copy the task', icon: 'copyall', onClick: () => { const t = taskOnly(); void writeClip(t, plainOf({ type: 'doc', content: t.content })); } } as MenuItem]
      : words ? [{ label: 'Copy', icon: 'copyall', onClick: () => void navigator.clipboard?.writeText(words).catch(() => {}) } as MenuItem] : []),
    ...(teacher && m.blocks ? [{ label: 'Add to a lesson…', icon: 'plus', onClick: onCopy } as MenuItem] : []),
    ...(teacher && m.voice && !m.waiting ? [{ label: 'Save to My Files', icon: 'archive', onClick: saveVoice } as MenuItem] : []),
    ...(!past && m.voice && oldWords ? [{ label: 'Write the words again', icon: 'sync', onClick: () => void writeAgain(c.id, m.id).then((why) => { if (why) void tell(why); }) } as MenuItem] : []),
    ...(!past && mine && !isSelf(c) ? [{ label: 'Message info', icon: 'info', onClick: onInfo } as MenuItem] : []),
    ...(!mine ? ['sep', report] as MenuItem[] : []),
    ...(!past && mine ? ['sep', ...(m.fwd || m.voice || m.att ? [] : [{ label: 'Edit', icon: 'edit', onClick: onEdit }]), { label: 'Delete', icon: 'trash', danger: true, onClick: remove }] as MenuItem[] : []),
  ];
  // On a phone all of it is in a sheet from below, by holding the message or tapping it.
  const phone = usePhone(), [acting, setActing] = useState(false), done = (f: () => void) => () => (setActing(false), f());
  const reacted = gone ? [] : Object.entries(m.reactions ?? {}).filter(([, l]) => l.length);
  const act = () => { if ((past || gone) && !rows.length && !reacted.length) return; buzz('tick'); setActing(true); }; // in a past class there may be nothing to do with it
  if (folded && !unfolded && !m.deleted) return (
    <div data-mid={m.id} id={'m-' + m.id} className={'bub theirs' + (first ? ' first' : '') + (last ? ' last' : '')}>
      <span className="bub-av-space" />
      <div className="bub-col"><div className="bub-box"><span className="bub-fold">A message from someone you blocked. <button type="button" className="btn link small" onClick={() => setUnfolded(true)}>Show</button></span></div></div>
    </div>
  );
  return (
    <div
      data-mid={m.id}
      data-hold={gone && !reportGone ? undefined : ''}
      className={'bub' + (mine ? ' mine' : ' theirs') + (first ? ' first' : '') + (last ? ' last' : '') + (tagged ? ' tagged' : '') + (sel ? ' picked' : '')}
      id={'m-' + m.id}
      onMouseLeave={() => setFacing(false)}
      onContextMenu={(e) => { if (phone && (!gone || reportGone) && !(e.target as HTMLElement).closest('a, input, textarea')) { e.preventDefault(); window.getSelection()?.removeAllRanges(); return act(); } if ((gone && !reportGone) || (e.target as HTMLElement).closest('a, input, textarea') || window.getSelection()?.toString()) return; const all = [...(past || gone ? [] : [{ label: 'Reply', icon: 'reply', onClick: onReply } as MenuItem]), ...rows]; if (all.length) openMenu(e, all); }}
    >
      {/* Like a messaging app: the picture by the last message of a run, the name over the first (in groups), the time inside the bubble. */}
      {!mine && (last ? <span className="bub-av" aria-hidden="true"><PersonFace id={m.by} name={who} size={28} /></span> : <span className="bub-av-space" />)}
      <div className="bub-col">
        {first && !mine && c.kind === 'group' && (
          <span className="bub-who">
            <b>{who.split(' ')[0]}</b>
            {m.role === 'teacher' && Object.values(c.roles).includes('learner') && <span className="ld-tag">Teacher</span>}
          </span>
        )}
        <div className={'bub-box' + (m.fwd ? ' fwd' : '') + (gifAlone ? ' is-gif' : '') + (faces ? ` is-emoji of-${faces}` : '') + (m.edited && !m.deleted ? ' is-edited' : '') + (!m.deleted && !m.blocks && endsFromRight(m.text ?? '') ? ' is-from-right' : '')} onClick={(e) => (!gone || (phone && reportGone)) && !(e.target as HTMLElement).closest('button, a, input, textarea, select, label, .ProseMirror [contenteditable], [role=button]') && (phone ? !document.documentElement.hasAttribute('data-keyboard') && act() : setSel((v) => !v))}>
          {m.replyTo && !m.deleted && (
            <button type="button" className="bub-quote" onClick={(e) => e.currentTarget.closest('.chat')?.querySelector(`[data-mid="${CSS.escape(m.replyTo!.id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })}>
              <b>{firstSaid(m.replyTo.name)}</b> {m.replyTo.text}
            </button>
          )}
          {m.deleted ? (
            <span className="hint bub-del">
              {m.takenDown ? 'This message was taken down' : 'Message deleted'}
            </span>
          ) : (
            <>
              {m.fwd && (
                <span className="bub-fwd-h">
                  <ForwardIcon /> Forwarded · {firstSaid(m.fwd.name)}, {dayText(m.fwd.at)} {clock(m.fwd.at)}
                </span>
              )}
              {m.att && <ChatFileCard att={m.att} chatId={c.id} />}
              {m.voice && <VoiceNote m={m} chatId={c.id} me={me.key} />}
              {callOf(m) && <CallCard m={m} c={c} me={me} mine={mine} />}
              {m.content && !isEmptyContent(m.content) && !(fileOf(m) && !m.file && /^I shared .* with you/.test(m.text)) && (
                <div className={'bub-doc doc' + (m.blocks ? ' has-blocks' : '') + (qs.length ? ' aq-card' : '') + (sender ? ' is-asker' : '')} onCopy={(e) => setClip(e, clip(), window.getSelection()?.toString() || m.text)}>
                  <ChatGame.Provider value={playable}><AnswerTally.Provider value={tally}>
                    <TaskRenderer content={m.content} responses={responses} onChange={(id, r) => !sender && !past && setResponses((x) => ({ ...x, [id]: r }))} results={sender ? m.key ?? {} : checked} checkedQuestionIds={sender ? choiceIds : undefined} disabled={sender || saving} revealed={showKey ? m.key ?? {} : null} classId={'chat:' + c.id} classmates={c.members.map((k) => ({ id: k, name: c.names[k] ?? '' }))} selfId={me.key} />
                  </AnswerTally.Provider></ChatGame.Provider>
                  <PictureCredits contents={[m.content]} />
                </div>
              )}
              {qs.length > 0 && !sender && (!past || !!checked) && (
                <QuestionFoot score={score} ready={Object.keys(responses).length > 0} busy={saving} handIn={!mine && handsIn(m.content, qs)} sentTo={first1(who)}
                  onCheck={() => (mine ? setChecked(key) : void submit())} onAgain={past ? undefined : () => (setChecked(null), setResponses({}))}>
                  {!mine && !two && checked && answers.length > 0 && <button type="button" className="btn small-btn" onClick={() => setListing(true)}>See everyone’s answers</button>}
                </QuestionFoot>
              )}
              {qs.length > 0 && !mine && !checked && !past && <span className="hint aq-who-sees">{m.shareAnswers && !two ? 'Answer to see everyone’s answers.' : `Only ${first1(who)} sees your answers.`}</span>}
              {qs.length > 0 && sender && (
                <div className="aq-foot">
                  <span className="aq-sum">{!two ? sumUp(people.length, answers) : answers[0] ? `${first1(answers[0].name)} answered${answers[0].total ? ' · ' + resultOf(answers[0]).toLowerCase() : ''}` : `${first1(c.names[people[0]] ?? 'Nobody')} hasn’t answered yet`}</span>
                  {/* The right option is marked already; the other kinds say their answers when asked. */}
                  {hasKey && <button type="button" className={'btn small-btn' + (showKey ? ' on' : '')} onClick={() => setShowKey((v) => !v)} aria-pressed={showKey}>{showKey ? 'Hide the answers' : 'Show the answers'}</button>}
                  {answers.length > 0 && !(two && qs.length === 1 && choiceIds.length === 1) && <button type="button" className="btn small-btn" onClick={() => setListing(true)}>{two ? `See ${first1(answers[0].name)}’s answers` : people.every((k) => c.roles[k] === 'learner') ? 'See each learner' : 'See each person'}</button>}
                </div>
              )}
              {listing && <EachAnswer m={m} c={c} me={me.key} asked={people} answers={answers} title={people.every((k) => c.roles[k] === 'learner') && sender ? 'Each learner’s answers' : 'Everyone’s answers'} onClose={() => setListing(false)} />}
              {fileOf(m) && !hasGame && <FileCard id={fileOf(m)!} hint={m.file} names={c.names} copy={!mine && sentAsCopy(m)} />}
              {m.place && <PlaceCard place={m.place} />}
              {m.share && (
                <button type="button" className="bub-share" onClick={() => onOpenShare(m.share!.id)}>
                  <FileIcon kind={(m.share.kind as FileKind) || 'lesson'} size={36} />
                  <span className="sh-pt">
                    <b>{m.share.title}</b>
                    <span className="hint">
                      {m.share.kind === 'lesson' ? 'Lesson' : m.share.kind === 'task' ? 'Task' : m.share.kind === 'doc' ? 'Shared document' : 'Media'} from {m.share.ownerName}{me.role === 'learner' ? '' : ' · open, then make your own copy'}
                    </span>
                  </span>
                </button>
              )}
            </>
          )}
          <span className="bub-meta">
            {m.edited && !m.deleted && <span>edited · </span>}
            {clock(m.at)}
            {mine && !m.deleted && !isSelf(c) && <Ticks t={tickOf(c, m, me.key, receipts)} />}
          </span>
        </div>
        {!m.deleted && reacted.length > 0 && (
          <span className="bub-reacts">
            {reacted.map(([k, l]) => (
              <button key={k} type="button" disabled={past} className={'bub-react' + (l.includes(me.key) ? ' on' : '') + (before.current.has(k) ? madeNow(m.id + k) : ' is-new')} onClick={() => react(c, m, k, me.key)} title={l.map((x) => (x === me.key ? 'You' : c.names[x] ?? '')).join(', ')}>
                <ReactFace k={k} size="17" /> <Rolling n={l.length} />
              </button>
            ))}
          </span>
        )}
        {phone && (!gone || reportGone) && (!past || rows.length > 0 || reacted.length > 0) && <button type="button" className="sr-only" aria-haspopup="dialog" onClick={act}>More for this message</button>}
        {!phone && reportGone && <span className="bub-tools is-few"><button type="button" className="bt-i" aria-label="More" data-tip="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, rows)}><UiIcon name="more" size={17} /></button></span>}
        {!phone && !m.deleted && !past && (
          <span className={'bub-tools is-few' + (facing ? ' is-open' : '')}>
            {facing ? (
              <span className="bub-emo" role="group" aria-label="React">
                {QUICK_REACTS.map((k, i) => (
                  <button key={k} type="button" autoFocus={!i} className={(m.reactions?.[k] ?? []).includes(me.key) ? 'on' : ''} onClick={() => (react(c, m, k, me.key), setFacing(false))} aria-label={oldIcon(k)?.[1]} data-tip={oldIcon(k)?.[1]}>
                    <Icon name={k} size="19" />
                  </button>
                ))}
                <MoreReacts onPick={(k) => (react(c, m, k, me.key), setFacing(false))} />
              </span>
            ) : (
              <>
                <button type="button" className="bt-i" onClick={onReply} aria-label="Reply" data-tip="Reply"><UiIcon name="reply" size={17} /></button>
                <button type="button" className="bt-i" onClick={() => setFacing(true)} aria-label="React" data-tip="React" aria-expanded={false}><UiIcon name="react" size={17} /></button>
                <button type="button" className="bt-i" aria-label="More" data-tip="More" aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, rows)}><UiIcon name="more" size={17} /></button>
              </>
            )}
          </span>
        )}
      </div>
      {acting && (
        <PhoneSheet title={mine ? 'Your message' : `Message from ${who.split(' ')[0]}`} sub={gone ? 'Message deleted' : (m.text ?? '').slice(0, 80) || undefined} onClose={() => setActing(false)} className="bub-sheet">
          {!past && !gone && <span className="bub-emo" role="group" aria-label="React">
            {QUICK_REACTS.map((k) => <button key={k} type="button" className={(m.reactions?.[k] ?? []).includes(me.key) ? 'on' : ''} aria-pressed={(m.reactions?.[k] ?? []).includes(me.key)} onClick={done(() => react(c, m, k, me.key))} aria-label={oldIcon(k)?.[1]}><Icon name={k} size="26" /></button>)}
            <MoreReacts onPick={(k) => done(() => react(c, m, k, me.key))()} />
          </span>}
          {reacted.length > 0 && <ul className="bub-by" aria-label="Reactions">{reacted.map(([k, l]) => <li key={k}><ReactFace k={k} size="22" /><span>{l.map((x) => (x === me.key ? 'You' : c.names[x] ?? 'Someone')).join(', ')}</span></li>)}</ul>}
          {!past && !gone && <SheetRow icon="reply" label="Reply" onClick={done(onReply)} />}
          {rows.map((r) => r !== 'sep' && <SheetRow key={r.label} icon={r.drawn ?? r.icon} label={r.label} danger={r.danger} disabled={r.disabled} onClick={done(r.onClick)} />)}
        </PhoneSheet>
      )}
    </div>
  );
});

export function AddToGroup({ c, dir, onClose }: { c: Chat; dir: Directory; onClose: () => void }) {
  const phone = usePhone();
  const [picked, setPicked] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // The same rule as a new group: learners from one class only, with those already in it.
  const mixed = mixesClasses(picked, c, (k) => dir.groups.flatMap((g) => g.people).find((p) => p.key === k && p.classId)?.classId);
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      await addToGroup(c, picked);
      onClose();
    } catch (e) {
      console.error(e);
      setErr(chatError(e, 'We couldn’t add these people. Check your connection and try again.'));
      setBusy(false);
    }
  };
  return (
    <Window title="Add people" sub={chatTitle(c, '')} size="md" steady className="msg-new-win" initial={phone ? 'window' : undefined} onClose={onClose} closeDisabled={busy} note={err || mixed ? <span className="error" role="alert">{err || ONE_CLASS}</span> : 'They’ll see all earlier messages'}
      actions={<>
        <button type="button" className="btn" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={!picked.length || busy || mixed} onClick={() => void go()}>{picked.length > 1 ? `Add ${picked.length} people` : 'Add'}</button>
      </>}>
      <ChatPeople dir={dir} picked={picked} exclude={c.members} onToggle={(p) => setPicked((x) => (x.some((y) => y.key === p.key) ? x.filter((y) => y.key !== p.key) : [...x, p]))} />
    </Window>
  );
}

// Teachers: a task element from a message, copied into one of their lessons as a new task.
function CopyElement({ c, m, onClose }: { c: Chat; m: Msg; onClose: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassDoc[]>([]);
  const [toClass, setToClass] = useState('');
  const [stage,setStage] = useState<'class'|'lesson'>('class');
  const [position,setPosition] = useState<'start'|'end'>('end');
  const [error,setError] = useState('');
  const [lessons, setLessons] = useState<{ id: string; title: string }[]>([]);
  const [toItem, setToItem] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!user) return;
    allTeacherClasses(user.uid).then((all) => {
      const l = all.filter((x) => x.status === 'active' && canEdit(x, user.uid)).sort((a, b) => a.name.localeCompare(b.name));
      setClasses(l);
      setToClass(l[0]?.id ?? '');
    });
  }, [user]);
  useEffect(() => {
    if (!toClass) return;
    getDocs(collection(db, 'classes', toClass, 'items')).then((s) => {
      const l = s.docs.map((d) => ({ id: d.id, title: String(d.data().title ?? 'Untitled'), order: Number(d.data().order ?? 0) })).sort((a, b) => a.order - b.order);
      setLessons(l);
      setToItem(l[0]?.id ?? '');
    });
  }, [toClass]);
  const go = async () => {
    if (!m.content || !toClass || !toItem || !(await mayAddTask(toClass, toItem))) return;
    setBusy(true);setError('');
    try {
      const [full] = await ownDocuments([mergeKey(m.content, m.key ?? {})]);
      const map = await carryMedia('chat:' + c.id, toClass, [full]);
      const ex = await getDocs(tasksCol(toClass, toItem));
      const order = position === 'start' ? Math.min(0,...ex.docs.map(d => Number((d.data() as DocumentData).order ?? 0))) - 1 : ex.docs.reduce((x,d) => Math.max(x,Number((d.data() as DocumentData).order ?? 0)),-1) + 1;
      const id = await addTask(toClass, toItem, order, 'task', { title: `From ${m.name.split(' ')[0]}`, instructions: '', content: ownClassIds(remap(full, map) as JSONContent) });
      navigate(`/class/${toClass}/lesson/${toItem}?task=${id}`);
    } catch (e) {
      console.error(e);setError('We couldn’t make the copy. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <Window title="Copy to a lesson" label="Copy to a lesson" onClose={onClose} closeDisabled={busy} size="md" steady className="wn-dest"
      actions={<>
        <button type="button" className="btn" onClick={onClose} disabled={busy}>Cancel</button>
        <button type="button" className="btn primary" disabled={busy || !toItem} onClick={go}>{busy ? 'Copying…' : 'Copy'}</button>
      </>}>
        <span className="hint">The message becomes a new task in your lesson, with its answers.</span>
        <DestinationPicker opens={stage === 'class'} label={stage === 'class' ? 'Classes' : 'Lessons'} items={stage === 'class' ? classes.map(item => ({id:item.id,label:item.name,detail:classLine(item),cls:item})) : lessons.map(item => ({id:item.id,label:item.title,detail:classes.find(cls => cls.id === toClass)?.name,icon:'lessonDevices'}))} selected={stage === 'class' ? toClass : toItem} onSelect={id => {if(stage === 'class'){setToClass(id);setStage('lesson');}else setToItem(id);}} breadcrumbs={stage === 'class' ? 'Your classes' : <>Your classes / {classes.find(item => item.id === toClass)?.name}</>} onBack={stage === 'lesson' ? () => setStage('class') : undefined}/>
        <label className="field"><span>Position in lesson</span><NSelect value={position} onChange={event => setPosition(event.target.value as 'start'|'end')} aria-label="Position in lesson"><option value="end">At the end</option><option value="start">At the start</option></NSelect></label>
        <div className="destination-summary">{classes.find(item => item.id === toClass)?.name || 'Choose a class'} / {lessons.find(item => item.id === toItem)?.title || 'Choose a lesson'} · {position === 'start' ? 'First task' : 'Last task'}</div>
        {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}

const ReactFace = ({ k, size }: { k: string; size: string }) => (oldIcon(k) ? <Icon name={k} size={size} /> : isEmoji(k) ? <Emoji char={k} label={k} size={size} /> : <>{WORD_REACTS[k] ?? k}</>);
function MoreReacts({ onPick }: { onPick: (k: string) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  return (
    <span className="bub-more">
      <button ref={button} type="button" aria-label="More emoji" data-tip="More emoji" aria-haspopup="dialog" aria-expanded={open} onMouseDown={(e) => open && e.stopPropagation()} onClick={() => setOpen((o) => !o)}>
        <UiIcon name="plus" size={14} />
      </button>
      {open && <EmojiWindow anchor={button} onClose={() => setOpen(false)} onPick={(emoji) => onPick(reactionKey(emoji))} />}
    </span>
  );
}

const ForwardIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14 5l7 7-7 7M21 12H10a6 6 0 0 0-6 6v1" />
  </svg>
);
const dayText = (t: number) => {
  return nearDay(t).toLowerCase() || said(t, { day: 'numeric', month: 'short' });
};

// Waiting for a connection (a clock), sent (one grey tick), delivered (two grey), read (two in colour).
function Ticks({ t }: { t: Tick }) {
  const label = t === 'read' ? 'Read' : t === 'got' ? 'Delivered' : t === 'waiting' ? 'Waiting to send' : 'Sent';
  const moved = useChanged(t) ? ' is-moved' : '';
  if (t === 'waiting') return <span className={'bub-ticks t-waiting' + moved} role="img" aria-label={label} title={label}><svg key="waiting" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" aria-hidden="true"><circle cx="6" cy="6" r="4.8" /><path d="M6 3.4V6l1.8 1.2" /></svg></span>;
  return (
    <span className={'bub-ticks t-' + t + moved} role="img" aria-label={label} title={label}>
      <svg key={t === 'sent' ? 'sent' : 'got'} width={t === 'sent' ? 12 : 16} height="10" viewBox={t === 'sent' ? '0 0 12 10' : '0 0 16 10'} fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M1 5.5 4 8.5 10.5 1.5" />
        {t !== 'sent' && <path d="M7.5 8 8 8.5 14.5 1.5" />}
      </svg>
    </span>
  );
}

// Your message: when it was sent, and when each person got it and read it.
function MsgInfo({ m, c, me, receipts, onClose }: { m: Msg; c: Chat; me: Person; receipts: boolean; onClose: () => void }) {
  const others = c.members.filter((k) => k !== me.key), phone = usePhone();
  const when = (t: number) => `${dayText(t)}, ${clock(t)}`;
  const row = (k: string) => {
    const read = receipts && (c.read?.[k] ?? 0) >= m.at ? c.read![k] : 0;
    const got = Math.max(c.got?.[k] ?? 0, c.read?.[k] ?? 0, c.seen?.[k] ?? 0) >= m.at;
    return (
      <li key={k}>
        <PersonFace id={k} name={c.names[k] ?? ''} size={30} />
        <span className="mi-who">
          <b>{c.names[k] ?? 'Someone'}</b>
          <span className="hint">{read ? `Read ${when(read).replace(/^(Today|Yesterday)/, (x) => x.toLowerCase())}` : got ? 'Delivered, not read yet' : m.waiting ? 'Waiting to send: you’re offline' : 'Not delivered yet: they don’t have ELT Suite open'}</span>
        </span>
        <Ticks t={read ? 'read' : got ? 'got' : m.waiting ? 'waiting' : 'sent'} />
      </li>
    );
  };
  const all = (
    <>
      <p className="mi-text">{m.text || (m.file ? m.file.title : m.share ? m.share.title : 'A task element')}</p>
        <p className="hint">Sent {when(m.at)}</p>
        <ul className="mi-list">{others.map(row)}</ul>
        {!receipts && <p className="hint">Your read receipts are off, so you don’t see when others read your messages. Turn them on in Message settings, under the bell.</p>}
    </>
  );
  return phone ? <PhoneSheet title="Message info" className="mi-sheet" onClose={onClose}>{all}</PhoneSheet> : <Window steady title="Message info" label="Message info" size="sm" className="mi-dialog" onClose={onClose} contained>{all}</Window>;
}

// Forward a message to other chats: it arrives in a frame saying who sent it first, and when.
function ForwardDialog({ m, from, me, onClose }: { m: Msg; from: Chat; me: Person; onClose: () => void }) {
  const chats = useChats(me.key), phone = usePhone();
  const dirAll = useDirectory();
  const list = useMemo(() => withShownNames(chats, dirAll?.nameFor) ?? [], [chats, dirAll]);
  const [note,setNote] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // Every other chat; the people picker searches them.
  const shown = list.filter((x) => x.id !== from.id && !x.off);
  const go = async () => {
    setBusy(true);
    setErr('');
    try {
      for (const id of picked) {
        const to = list.find((x) => x.id === id);
        if (!to) continue;
        let content = m.content ?? null;
        // Pictures in it come along, so the people there can see them.
        if (content) {
          const map = await carryMedia('chat:' + from.id, 'chat:' + to.id, [content]).catch(() => ({}) as Record<string, string>);
          content = remap(content, map) as JSONContent;
        }
        const fwd = m.fwd ?? { name: from.names[m.by] ?? m.name, at: m.at };
        if (m.voice) await forwardVoice(from, m, to, me, fwd);
        else await sendMsg(to, me, {
          text: m.text,
          content,
          ...(m.key ? { key: m.key } : {}),
          blocks: m.blocks ?? 0,
          mentions: [],
          share: m.share ?? null,
          file: m.file ?? null,
          place: m.place ?? null,
          fwd,
        });
        if (note.trim()) await sendMsg(to,me,{text:note.trim(),content:null});
        setPicked(current => current.filter(chatId => chatId !== id));
      }
      onClose();
    } catch (e) {
      console.error(e);
      setErr('We couldn’t forward the message. Check your connection and try again.');
      setBusy(false);
    }
  };
  return (
    <Window title="Forward to…" label="Forward" onClose={onClose} closeDisabled={busy} size="md" steady className="fw-win" initial={phone ? 'window' : undefined}
      note={picked.length ? `${picked.length} chosen` : 'Choose one or more chats'}
      actions={<>
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
        <button type="button" className="btn primary" disabled={!picked.length || busy} onClick={() => void go()}>{busy ? 'Forwarding…' : picked.length > 1 ? `Forward to ${picked.length} chats` : 'Forward'}</button>
      </>}>
      <PeoplePicker
        label="Find a chat"
        placeholder="Find a chat…"
        autoFocus={!phone}
        options={shown.map((x) => {
          const other = x.kind === 'dm' ? x.members.find((k) => k !== me.key) : undefined;
          return { key: x.id, name: chatTitle(x, me.key), sub: x.kind === 'dm' ? 'Chat' : 'Group chat', kind: other ? 'person' : 'chat', face: other ? <PersonFace id={other} name={chatTitle(x, me.key)} size={28} /> : undefined } satisfies PersonOption;
        })}
        picked={picked.map((id) => { const x = list.find((c) => c.id === id); return { key: id, name: x ? chatTitle(x, me.key) : 'Chat' }; })}
        onPick={(o) => setPicked((p) => (p.includes(o.key) ? p : [...p, o.key]))}
        onUnpick={(k) => setPicked((p) => p.filter((y) => y !== k))}
        empty="No other chats yet. Start one first, then forward the message."
      />
      <label className="field"><span>Add a note · optional</span><textarea rows={2} maxLength={2000} value={note} disabled={busy} onChange={event => setNote(event.target.value)} placeholder="A short note to send with the message"/></label>
      <section className="fw-see" aria-label="How it will look">
        <h3 className="wn-label">How it will look</h3>
        <blockquote className="forward-preview"><small>Originally from {m.fwd?.name || from.names[m.by] || m.name}</small><p>{(m.text || plainOf(m.content) || m.share?.title || 'Shared attachment').slice(0,500)}</p></blockquote>
        {note.trim() && <p className="fw-see-note">{note.trim()}</p>}
      </section>
      {err && <span className="error" role="alert">{err}</span>}
    </Window>
  );
}
