import { useMyClass } from '../../messages/classChat/useTalk';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Avatar } from '../../components/avatars';
import { CallButtons } from '../../components/Rooms';
import { FileIcon, FolderIcon } from '../../components/FileIcon';
import { UiIcon } from '../../components/UiIcon';
import { ask, tell } from '../../lib/ask';
import { chatTitle, isSelf, openChat, type Chat, type Person } from '../../lib/chat';
import { isClassChat } from '../../lib/classRules';
import { callFailed } from '../../lib/callFailed';
import type { ClassDoc } from '../../lib/classes';
import { useFace } from '../../lib/faces';
import { strongAccent } from '../../lib/lessonStyle';
import { StatusDot, type Status } from '../../lib/status';
import { theme } from '../../lib/themes';
import { isAround, when, type Mate, type Thing } from './book';

// Someone's picture, with the dot for online, away, in class or on a call when they are around.
export function Face({ m, size, st }: { m: Pick<Mate, 'id' | 'name'> & { pic?: string }; size: number; st?: Status }) {
  const face = useFace(m.pic ? undefined : m.id);
  return (
    <span className={'pz-host pp-face' + (size >= 64 ? ' big' : '')}>
      <span aria-hidden="true" className="pp-face-pic">
        <Avatar k={m.pic || face || undefined} name={m.name} size={size} />
      </span>
      {isAround(st) && <StatusDot p={st} />}
    </span>
  );
}

// A group's square: the class's level and colour for a group from a class, or its initials.
const initials = (t: string) => t.split(/\s+/).filter((w) => /^[\p{L}\p{N}]/u.test(w)).map((w) => w[0]).slice(0, 2).join('').toUpperCase() || '?';
/** A group's tile. A class's own is its level in its colour, the same for teachers and learners. */
export function GroupFace({ c, cls: known, me, size }: { c: Chat; cls?: ClassDoc; me: string; size: number }) {
  // The class's colour and level are for the class's own chat: a group a teacher made has its first letters.
  const mine = useMyClass(), cls = !isClassChat(c) ? undefined : known ?? (mine && mine.id === c.classId ? mine : undefined);
  return (
    <span className="pp-group-face" aria-hidden="true" style={{ width: size, height: size, fontSize: Math.round(size * 0.34), ...(cls ? { background: strongAccent(theme(cls.themeColor).accent) } : {}) }}>
      {isSelf(c) ? <UiIcon name="pen" size={Math.round(size * 0.44)} /> : cls?.level && cls.level.length <= 3 ? cls.level : initials(chatTitle(c, me))}
    </span>
  );
}

// Reaching someone, one click each. Calling needs the chat with them, so the first call makes the
// chat and then presses the call button for it. A card has a message button too.
export function Reach({ them, me, chat, onMessage }: { them: Person; me: Person; chat?: Chat; onMessage?: () => void }) {
  const [pending, setPending] = useState<'audio' | 'video' | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const call = async (kind: 'audio' | 'video') => {
    if (pending) return;
    setPending(kind);
    try {
      await openChat(me, [them]);
    } catch (e) {
      setPending(null);
      void callFailed(e, () => call(kind));
    }
  };
  useEffect(() => {
    if (!chat || !pending) return;
    const label = pending === 'audio' ? 'Audio call' : 'Video call';
    const b = box.current?.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`) ?? box.current?.querySelectorAll('button')[pending === 'audio' ? 0 : 1];
    setPending(null);
    b?.click();
  }, [chat, pending]);
  // If the chat does not come, the buttons do not stay waiting.
  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => setPending(null), 10_000);
    return () => window.clearTimeout(t);
  }, [pending]);
  return (
    <span className={'pp-reach' + (onMessage ? ' is-card' : '')}>
      {onMessage && (
        <button type="button" className="icon-btn call-ic" onClick={onMessage} aria-label={`Message ${them.name}`} data-tip="Message">
          <UiIcon name="message" size={17} />
        </button>
      )}
      <span ref={box} className="pp-calls">
        {chat ? (
          <CallButtons c={chat} me={me} />
        ) : (
          <>
            <button type="button" className="icon-btn call-ic" disabled={!!pending} onClick={() => void call('audio')} aria-label="Audio call" data-tip="Audio call">
              <UiIcon name="phone" size={16} />
            </button>
            <button type="button" className="icon-btn call-ic" disabled={!!pending} onClick={() => void call('video')} aria-label="Video call" data-tip="Video call">
              <UiIcon name="video" size={17} />
            </button>
          </>
        )}
      </span>
    </span>
  );
}

// A thing shared, or a class taught together: its icon, title, what it is and when.
export function ThingIcon({ t }: { t: Thing }) {
  if ('folder' in t.icon) return <FolderIcon size={24} />;
  if ('cls' in t.icon)
    return (
      <span className="pp-cls" style={{ ['--cc' as string]: theme(t.icon.cls).accent }} aria-hidden="true">
        <UiIcon name="classes" size={16} />
      </span>
    );
  return <FileIcon kind={t.icon.file} sub={t.icon.sub} size={26} />;
}
export function ThingRow({ t }: { t: Thing }) {
  const [gone, setGone] = useState(false);
  const stop = async () => {
    if (!t.stop || !(await ask(`Stop sharing “${t.title}”? They won’t see it any more.`, { ok: 'Stop sharing' }))) return;
    setGone(true);
    try {
      await t.stop();
    } catch {
      setGone(false);
      void tell('We couldn’t stop sharing. Try again.');
    }
  };
  if (gone) return null;
  return (
    <li className="pp-thing">
      <Link to={t.to} className="pp-thing-main">
        <span className="pp-thing-ic">
          <ThingIcon t={t} />
        </span>
        <span className="pp-thing-t">
          <b>{t.title}</b>
          <span className="pp-thing-meta">
            {t.meta}
            {t.at ? ` · ${when(t.at)}` : ''}
          </span>
        </span>
      </Link>
      {t.stop && (
        <button type="button" className="btn link small pp-thing-stop" onClick={() => void stop()}>
          Stop sharing
        </button>
      )}
    </li>
  );
}

// The words someone searched for, marked.
export function Marked({ text, q }: { text: string; q: string }) {
  const words = q.trim().split(/\s+/).filter(Boolean).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!words.length) return <>{text}</>;
  const parts = text.split(new RegExp(`(${words.join('|')})`, 'gi'));
  return <>{parts.map((p, i) => (i % 2 ? <mark key={i} className="pp-mark">{p}</mark> : p))}</>;
}
