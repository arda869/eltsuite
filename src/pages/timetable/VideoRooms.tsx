import { dayDiff } from '../../lib/days';
import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { UiIcon } from '../../components/UiIcon';
import { joinClassVideo } from '../../components/VideoCall';
import { noVideoUntil, startsAgain, VIDEO_USED } from '../../lib/videoStop';
import { chatTitle } from '../../lib/chat';
import { callOn, useOpenCall } from '../../lib/calls';
import type { ClassDoc } from '../../lib/classes';
import { strongAccent } from '../../lib/lessonStyle';
import { external, joinText, joinUrl } from '../../lib/meetings';
import type { Presence } from '../../lib/presence';
import { isNow, type Occurrence } from '../../lib/sessions';
import { theme } from '../../lib/themes';
import { clock, shortDay } from './dates';
import type { Calls } from './useCalls';

// The timetable's video rooms: calls and meetings on now or today, then each class's own room,
// with who is waiting in it. The ones to open now come first.

export type Room = { key: string; name: string; line: string; color: string; icon: 'video' | 'phone'; hot: boolean; button?: string; label?: string; off?: boolean; go?: () => void };

const when = (t: number) => (['today', 'tomorrow'][dayDiff(Date.now(), t)] ?? shortDay(t)) + ', ' + clock(t);

export function useRooms({ classes, coming, waiting, calls, teachesOnline, onStart }: { classes: ClassDoc[]; coming: Occurrence[]; waiting: Record<string, Presence[]>; calls: Calls; teachesOnline: (o: Occurrence) => boolean; onStart: (o: Occurrence) => void }): Room[] {
  const open = useOpenCall();
  const now = Date.now();
  const ink = '#4b4640';
  const talking: Room[] = (calls.chats ?? [])
    .filter((c) => callOn(c))
    .sort((a, b) => callOn(b)!.at - callOn(a)!.at)
    .map((c) => {
      const k = callOn(c)!;
      const inIt = open?.chatId === c.id;
      const name = chatTitle(c, calls.uid);
      return { key: c.id, name, line: `${k.byName.split(' ')[0]} called at ${clock(k.at)}`, color: ink, icon: k.kind === 'video' ? 'video' : 'phone', hot: !inIt, button: inIt ? 'In it' : 'Join', label: inIt ? `You’re in the call with ${name}` : `Join the call with ${name}`, off: inIt, go: () => calls.join(c) };
    });
  const meetings: Room[] = coming
    .filter((o) => o.s.kind === 'meeting' && o.s.online && (o.s.live || o.start < now + 864e5))
    .slice(0, 3)
    .map((o) => {
      const on = !!o.s.live && now - o.s.live.at < 8 * 3600e3;
      const inIt = open?.sessionId === o.s.id;
      const link = joinUrl(o.s);
      const button = inIt ? 'In it' : link ? 'Join' : on ? 'Join' : 'Start';
      return { key: o.s.id + ':' + o.week, name: o.s.title || 'Meeting', line: on ? `${o.s.live!.byName.split(' ')[0]} started it` : now >= o.start ? 'On now' : `Starts ${when(o.start)}`, color: ink, icon: 'video', hot: !inIt && (on || isNow(o)), button: external(o.s) && !link ? undefined : button, label: inIt ? `You’re in ${o.s.title}` : link ? `${joinText(o.s)}: ${o.s.title}` : `${button} ${o.s.title}`, off: inIt, go: () => onStart(o) };
    });
  const rooms: (Room & { at: number })[] = classes.map((c) => {
    const nx = coming.find((o) => o.s.classId === c.id);
    const online = !!nx && teachesOnline(nx);
    const n = (waiting[c.id] ?? []).length;
    const inIt = open?.classId === c.id;
    const soon = !!nx && isNow(nx);
    const base = { key: 'c:' + c.id, name: c.name, color: strongAccent(theme(c.themeColor).accent), icon: 'video' as const, at: nx?.start ?? Infinity };
    if (!c.video?.url) return { ...base, line: 'Ready in a few minutes', hot: false };
    const until = noVideoUntil(c);
    if (until && !inIt) return { ...base, line: `${VIDEO_USED}. ${startsAgain(until)}.`, hot: false };
    if (c.video.paused) return { ...base, line: 'Paused until next month', hot: false };
    // A lesson in the classroom has no video, so its room stays shut while it is on.
    if (soon && !online) return { ...base, line: now >= nx!.start ? 'In person now' : `In person at ${clock(nx!.start)}`, hot: false };
    const learners = `${c.learnerCount ?? 0} ${c.learnerCount === 1 ? 'learner' : 'learners'}`;
    const next = !nx ? learners : soon ? (now >= nx.start ? 'on now' : `starts ${clock(nx.start)}`) : online ? `next ${when(nx.start)}` : `in person ${when(nx.start).split(',')[0]}`;
    const line = n && !inIt ? `${n} waiting${nx && online && nx.start < now + 864e5 ? ` · ${now >= nx.start ? 'on now' : `starts ${clock(nx.start)}`}` : ''}` : next[0].toUpperCase() + next.slice(1);
    return { ...base, line, hot: !inIt && (n > 0 || soon), button: inIt ? 'In it' : 'Open', label: inIt ? `You’re in ${c.name}’s room` : `Open ${c.name}’s room`, off: inIt, go: () => void joinClassVideo(c, true) };
  });
  rooms.sort((a, b) => Number(b.hot) - Number(a.hot) || Number(!!b.off) - Number(!!a.off) || a.at - b.at || a.name.localeCompare(b.name));
  return [...talking, ...meetings.filter((m) => m.hot || m.off), ...rooms.filter((r) => r.hot || r.off), ...meetings.filter((m) => !m.hot && !m.off), ...rooms.filter((r) => !r.hot && !r.off)];
}

function Row({ r }: { r: Room }) {
  return (
    <li className="ttb-room">
      <span className="ttb-room-ic" style={{ ['--ev' as string]: r.color } as CSSProperties} aria-hidden="true">
        <UiIcon name={r.icon} size={16} />
      </span>
      <span className="ttb-room-t">
        <b>{r.name}</b>
        <span>{r.line}</span>
      </span>
      {r.button && (
        <button type="button" className={'btn small-btn' + (r.hot ? ' primary' : '')} disabled={r.off} onClick={r.go} aria-label={r.label}>
          {r.button}
        </button>
      )}
    </li>
  );
}

const FEW = 5;
export function VideoRooms({ rooms, hasClasses }: { rooms: Room[]; hasClasses: boolean }) {
  const [all, setAll] = useState(false);
  const shown = all ? rooms : rooms.slice(0, Math.max(FEW, rooms.filter((r) => r.hot || r.off).length));
  return (
    <section className="ttb-sec" aria-labelledby="ttb-rooms-h">
      <h2 className="ttb-side-h" id="ttb-rooms-h">
        Video rooms
      </h2>
      {rooms.length > 0 && (
        <ul className="ttb-rooms">
          {shown.map((r) => (
            <Row key={r.key} r={r} />
          ))}
        </ul>
      )}
      {!hasClasses && (
        <p className="hint ttb-rooms-none">
          No classes yet. <Link to="/classes">Make a class</Link> and it gets its own room.
        </p>
      )}
      {(all || shown.length < rooms.length) && (
        <button type="button" className="ttb-side-more" aria-expanded={all} onClick={() => setAll((x) => !x)}>
          {all ? 'Show fewer' : `Show all ${rooms.length}`}
        </button>
      )}
    </section>
  );
}

// A phone keeps the side in a drawer, so the one thing to open now sits above the days.
export function OnNow({ room }: { room: Room }) {
  return (
    <ul className="ttb-onnow" aria-label="On now">
      <Row r={room} />
    </ul>
  );
}
