import { useStaysAwake } from '../lib/stayAwake';
import { teacherSaid } from '../lib/teacherName';
import { usePhone } from '../lib/useMedia';
import { useBlocked, useMyStop } from '../lib/safety';
import { useMayCall, useMayJoin } from '../messages/classChat/useTalk';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useAuth } from '../lib/auth';
import { chatTitle, useChats, type Chat, type Person } from '../lib/chat';
import { openReport } from './ReportWindow';
import { showDone } from './UndoToast';
import { callElsewhere, callOn, clearRing, leaveCall, declineCall, openCall, RING_MS, ringing, startChatCall, useCallElsewhere, useDocked, useMyRing, useOpenCall, type CallKind, type CallRing, type ChatCall } from '../lib/calls';
import { setCallMe } from '../lib/callEngine';
import { CallScreen } from './CallScreen';
import { Doorkeeper } from './DoorList';
import { useLocation, useNavigate } from 'react-router-dom';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { isLive, liveRef, type LiveState } from '../lib/live';
import type { ClassDoc } from '../lib/classes';
import { OwnBackground } from './Backgrounds';
import { JoinVideo } from './JoinPreview';
import { askToJoin, joinLiveLesson, previewClassVideo, useJoinAsk } from './VideoCall';
import { quietNow } from '../lib/status';
import { callFailed } from '../lib/callFailed';
import { isSupportTab } from '../lib/proxy';
import { useTeacherSessions } from '../lib/sessions';
import { UiIcon } from './UiIcon';
import type { MenuItem } from './ContextMenu';
import { PersonFace } from './avatars';

// Calls: the call window (beside the work, or the whole screen), the ringing card for a call
// coming in, and the call buttons in a chat.

// Everywhere in the app: the call you have open, and calls coming in to you.
export function CallHost() {
  return isSupportTab() ? null : <Calls />;
}
function Calls() {
  const { user, profile } = useAuth();
  const loc = useLocation();
  const me = profile?.role === 'learner' ? profile.learnerId : user?.uid;
  // In a call, everyone shows by their name and picture as they are in ELT Suite.
  useEffect(() => {
    if (!user) return;
    setCallMe({ name: learner ? profile?.displayName || 'Learner' : profile ? teacherSaid(user, profile) : user.displayName || 'Guest', key: me, role: learner ? 'learner' : 'teacher', avatar: profile?.avatar, photo: user.photoURL ?? undefined });
  }, [user, profile, me]);
  const chats = useChats(me);
  const open = useOpenCall();
  const joining = useJoinAsk();
  const navigate = useNavigate();
  const learner = profile?.role === 'learner';
  // The lesson's video ends when the lesson does, on every screen that is in it: whoever ended it, from any
  // tab, in the main room or a group's, and as soon as a page that was offline hears of it.
  useLessonEnds(open?.classId ?? (learner ? joining?.call.classId : undefined), user?.uid, () => (askToJoin(null), leaveCall()), learner ? (live) => navigate(`/learn/${encodeURIComponent(live.itemId)}`) : undefined);
  const docked = useDocked();
  useStaysAwake(usePhone() && !!open);
  // A call in a chat has just ended here (not one that moved to another tab): a way to report it, for ten seconds.
  const was = useRef(open);
  useEffect(() => {
    const over = was.current;
    was.current = open;
    const c = over?.chatId && !open && !callElsewhere() ? (chats ?? []).find((x) => x.id === over.chatId) : null;
    const others = c && me ? c.members.filter((k) => k !== me).map((k) => ({ key: k, name: c.names[k] ?? 'Someone' })) : [];
    if (!c || !others.length || profile?.role !== 'learner') return;
    showDone('You left the call.', 'Report it…', () => openReport({ of: { kind: 'call', chatId: c.id, key: others[0].key, at: (c as Chat & { call?: ChatCall }).call?.at }, name: others[0].name, learner: true, block: others.length === 1 && c.roles[others[0].key] !== 'teacher' ? others[0] : null, ...(others.length > 1 ? { who: others } : {}) }));
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 5000);
    return () => window.clearInterval(t);
  }, []);
  const mayJoin = useMayJoin();
  const incoming = me ? (chats ?? []).filter((c) => ringing(c, me) && open?.chatId !== c.id && mayJoin(c)) : [];
  // Meetings in the timetable: when someone starts one, the others invited are called.
  const sessions = useTeacherSessions(profile?.role === 'teacher' ? user?.uid : undefined);
  const [waved, setWaved] = useState<string[]>([]);
  const meetings = sessions.filter((x) => x.live && x.live.by !== user?.uid && Date.now() - x.live.at < 60_000 && open?.sessionId !== x.id && !waved.includes(x.id + x.live.at));
  // Called into a class's video room by a teacher. A learner goes to the lesson that is on there, and sees
  // themselves before joining (JoinVideo).
  const ring = useMyRing(me);
  const rung = ring && Date.now() - ring.at < RING_MS && open?.url !== ring.url ? ring : null;
  const joinRung = async (r: CallRing) => {
    void clearRing(me!);
    if (learner && r.classId) {
      const [c, l] = await Promise.all([getDoc(doc(db, 'classes', r.classId)), getDoc(liveRef(r.classId))].map((x) => x.catch(() => null)));
      const live = l?.data() as LiveState | undefined;
      const cls = c?.data()?.video?.url ? { ...(c.data() as ClassDoc), id: r.classId } : null;
      if (cls && isLive(live) && !loc.pathname.startsWith('/learn/' + live!.itemId)) return joinLiveLesson(cls, { ...live!, video: true }, true, navigate);
      if (cls) return void previewClassVideo(cls);
    }
    openCall({ url: r.url, title: r.title, kind: r.kind, classId: r.classId ?? undefined, code: r.code ?? undefined, sub: r.classId ? 'Class video room' : undefined });
  };
  useRing(incoming.length > 0 || meetings.length > 0 || !!rung);
  // A call for a chat that has ended closes for everyone still in it.
  const openChat = open?.chatId ? chats?.find((c) => c.id === open.chatId) : undefined;
  useEffect(() => {
    if (open?.chatId && openChat && !callOn(openChat)) openCall(null);
  }, [open?.chatId, openChat]);
  // Seen from another tab or with the app in the background: a notification, if allowed.
  const first = incoming[0];
  useEffect(() => {
    if (!first || !document.hidden || !('Notification' in window) || Notification.permission !== 'granted' || quietNow()) return;
    const k = callOn(first)!;
    try {
      const n = new Notification(`${k.byName} is calling`, { body: k.kind === 'video' ? 'Video call' : 'Audio call', tag: 'call-' + first.id });
      n.onclick = () => (window.focus(), n.close());
    } catch {
      /* not allowed here */
    }
  }, [first?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {open && !loc.pathname.startsWith('/call/') && !(docked && open.classId === docked) && <CallScreen />}
      {open?.classId && !open.group && !learner && <Doorkeeper classId={open.classId} />}
      {!open && <CallElsewhere />}
      {joining && <JoinVideo key={joining.call.url} ask={joining} onClose={() => askToJoin(null)} />}
      <OwnBackground />
      {rung && me && <Ring by={rung.by} name={rung.byName} about={rung.title} kind={rung.kind} yes="Join" no="Not now" onYes={() => void joinRung(rung)} onNo={() => void clearRing(me)} />}
      {meetings.slice(0, 1).map((x) => (
        <Ring key={x.id} by={x.live!.by} name={x.live!.byName} about={x.title} kind="video" yes="Join" no="Not now" onNo={() => setWaved((w) => [...w, x.id + x.live!.at])}
          onYes={() => openCall({ url: x.live!.url, title: x.title, kind: 'video', sessionId: x.id, sub: 'Meeting', code: (x.live as { code?: string }).code })} />
      ))}
      {me &&
        incoming.slice(0, 2).map((c) => {
          const k = callOn(c)!, group = c.kind === 'group';
          return (
            <Ring key={c.id} by={k.by} name={k.byName} about={group ? chatTitle(c, me) : k.kind === 'video' ? 'Video call' : 'Audio call'} kind={k.kind} yes={group ? 'Join' : 'Answer'} no={group ? 'Not now' : 'Decline'} onNo={() => void declineCall(c, me)}
              onYes={() => openCall({ url: k.url, title: chatTitle(c, me), kind: k.kind, chatId: c.id, code: k.code })} />
          );
        })}
    </>
  );
}

// A call coming in: who it is, what it is about, and two buttons that say what they do.
function Ring({ by, name, about, kind, yes, no, onYes, onNo }: { by: string; name: string; about: ReactNode; kind: CallKind; yes: string; no: string; onYes: () => void; onNo: () => void }) {
  return createPortal(
    <div className="ring" role="alertdialog" aria-label={`${name} is calling`}>
      <span className="ring-face">
        <PersonFace id={by} name={name} size={44} />
        <i />
      </span>
      <span className="ring-t">
        <b>{name} is calling</b>
        <span className="hint">{about}</span>
      </span>
      <span className="ring-acts">
        <button type="button" className="ring-no" onClick={onNo}><UiIcon name="phone" size={17} /> {no}</button>
        <button type="button" className="ring-yes" onClick={onYes}><UiIcon name={kind === 'video' ? 'video' : 'phone'} size={17} /> {yes}</button>
      </span>
    </div>,
    document.body,
  );
}

// Runs `end` when the lesson being taught in this class ends: by its teacher or a co-teacher, or because
// another lesson starts. A teacher who goes on to the next lesson keeps their call. A teacher whose
// connection went has not ended anything.
// One chosen from inside the call (`stay`) is part of it: the call goes on after it, and learners in the call are taken to it.
function useLessonEnds(classId: string | undefined, uid: string | undefined, end: () => void, open?: (live: LiveState) => void) {
  const fn = useRef(end), go = useRef(open), taken = useRef('');
  fn.current = end;
  go.current = open;
  useEffect(() => {
    if (!classId) return;
    let on = '';
    return onSnapshot(liveRef(classId), (s) => {
      const live = s.data() as LiveState | undefined, now = live?.teaching ? live.itemId : '';
      if (live?.stay && now && isLive(live)) {
        const which = `${now} ${live.startedAt?.toMillis?.() ?? ''}`;
        if (live.startedAt && taken.current !== which && go.current) { taken.current = which; go.current(live); }
      }
      if (on && now !== on && !live?.stay && !(now && live?.teacherUid === uid)) fn.current();
      on = now && (on === now || isLive(live)) ? now : '';
    }, () => {});
  }, [classId, uid]);
}

// In another tab of ELT Suite while the call is open here or there: a handle at the right edge
// brings the call over (it leaves the other tab and joins here).
function CallElsewhere() {
  const r = useCallElsewhere();
  if (!r) return null;
  return createPortal(
    <button type="button" className="ks-edge" onClick={() => openCall(r)} aria-label={`Bring the call “${r.title}” to this tab`}>
      <span className="ks-live" aria-hidden="true" />
      <UiIcon name={r.kind === 'video' ? 'video' : 'phone'} size={17} />
      <span className="ks-edge-t">
        <b>{r.title}</b>
        <span>Bring the call here</span>
      </span>
    </button>,
    document.body,
  );
}

// A soft two-note ring while a call comes in; silent while teaching or not to be disturbed.
function useRing(on: boolean) {
  useEffect(() => {
    if (!on || quietNow()) return;
    let ctx: AudioContext | null = null;
    const ring = () => {
      try {
        ctx ??= new AudioContext();
        const t = ctx.currentTime;
        [0, 0.22].forEach((d, i) => {
          const o = ctx!.createOscillator();
          const g = ctx!.createGain();
          o.frequency.value = i ? 660 : 880;
          g.gain.setValueAtTime(0.0001, t + d);
          g.gain.exponentialRampToValueAtTime(0.12, t + d + 0.02);
          g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.2);
          o.connect(g).connect(ctx!.destination);
          o.start(t + d);
          o.stop(t + d + 0.22);
        });
      } catch {
        /* no sound here */
      }
    };
    ring();
    const id = window.setInterval(ring, 2400);
    return () => (window.clearInterval(id), void ctx?.close());
  }, [on]);
}

async function callChat(c: Chat, me: Person, kind: CallKind) {
  try {
    const k = await startChatCall(c, me, kind);
    openCall({ url: k.url, title: chatTitle(c, me.key), kind: k.kind, chatId: c.id, code: k.code });
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission().catch(() => {});
  } catch (e) {
    void callFailed(e, () => callChat(c, me, kind));
  }
}
const joinCall = (c: Chat, me: Person) => { const on = callOn(c); if (on) openCall({ url: on.url, title: chatTitle(c, me.key), kind: on.kind, chatId: c.id, code: on.code }); };

/** The same calls as rows of a person's or a chat's menu. chat: the chat with them, made if there isn't one yet. */
export function callRows(c: Chat | undefined, me: Person, open: string | undefined, chat: () => Promise<Chat>): MenuItem[] {
  if (callOn(c)) return open === c!.id ? [] : [{ label: 'Join the call', icon: 'phone', onClick: () => joinCall(c!, me) }];
  const go = (kind: CallKind) => (): void => void chat().then((x) => callChat(x, me, kind), (e) => callFailed(e, go(kind)));
  return [{ label: 'Audio call', icon: 'phone', onClick: go('audio') }, { label: 'Video call', icon: 'video', onClick: go('video') }];
}

// Audio and video call buttons, for a chat's header.
export function CallButtons({ c, me, compact }: { c: Chat; me: Person; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const open = useOpenCall(), blocked = useBlocked(me.key);
  const on = callOn(c), may = useMayCall(c), mayJoin = useMayJoin(), stopped = useMyStop(me.key);
  const go = async (kind: CallKind) => {
    if (busy) return;
    setBusy(true);
    try {
      await callChat(c, me, kind);
    } finally {
      setBusy(false);
    }
  };
  // Two people who can't write to each other can't ring each other either.
  if (c.kind === 'dm' && c.members.some((k) => blocked[k])) return null;
  if (on && open?.chatId !== c.id && mayJoin(c))
    return (
      <button type="button" className={'btn small-btn call-join' + (compact ? ' compact' : '')} onClick={() => joinCall(c, me)} data-tip={`${on.byName} started a call`}>
        <span className="vc-live" aria-hidden="true" /> Join
      </button>
    );
  if (on || !may || stopped) return null;
  const cls = compact ? 'icon-btn dock-ic' : 'icon-btn call-ic';
  return (
    <>
      <button type="button" className={cls} disabled={busy} onClick={() => void go('audio')} aria-label="Audio call" data-tip="Audio call">
        <UiIcon name="phone" size={compact ? 14 : 16} />
      </button>
      <button type="button" className={cls} disabled={busy} onClick={() => void go('video')} aria-label="Video call" data-tip="Video call">
        <UiIcon name="video" size={compact ? 15 : 17} />
      </button>
    </>
  );
}
