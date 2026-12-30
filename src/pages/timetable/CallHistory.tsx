import { said } from '../../lib/said';
import { localDay, nearDay } from '../../lib/days';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { PageFrame } from '../../components/PageFrame';
import { TopBar } from '../../components/TopBar';
import { scrollPageTo } from '../../lib/pageScroll';
import { chatTitle, isSelf } from '../../lib/chat';
import { useTeacherClasses } from '../../lib/coteach';
import type { ChatCall } from '../../lib/calls';
import { callOn } from '../../lib/calls';
import type { Chat } from '../../lib/chat';
import type { CallKind } from '../../lib/calls';
import type { ClassDoc } from '../../lib/classes';
import type { Directory } from '../../lib/directory';
import { dayKey, timeText, whenText } from '../../lib/sessions';
import { theme } from '../../lib/themes';
import { UiIcon } from '../../components/UiIcon';
import { attendanceCsv, downloadCsv, durText, endOf, isLive, minsOf, summarise, useCallLog, useCallLogs, type LogDoc, type PersonSummary } from '../../lib/callHistory';
import { CallPair, Face } from './CallParts';
import { useCalls } from './useCalls';
import './calls.css';

// Call history, opened from the timetable: every call (/timetable?history), and one call in detail
// (/timetable?call=…): who came, when, for how long, and with microphone and camera on.

type Ctx = { uid: string; chats: Chat[] | null; classes: ClassDoc[]; dir: Directory | null; calling: string; onCall: (key: string, kind: CallKind, c?: Chat) => void };

// The page for both. The timetable shows it in place of the week.
export function CallHistoryPage({ callId }: { callId: string | null }) {
  const calls = useCalls();
  const { classes } = useTeacherClasses(calls.uid);
  const logs = useCallLogs(calls.uid, 100);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 30000);
    return () => window.clearInterval(t);
  }, []);
  const [name, setName] = useState('');
  useEffect(() => scrollPageTo(0), [callId]);
  const ctx: Ctx = { uid: calls.uid, chats: calls.chats, classes: classes ?? [], dir: calls.dir, calling: calls.calling, onCall: (key, kind, c) => void calls.call(key, kind, c) };
  return (
    <div className="shell ttc-shell">
      <TopBar title={callId ? name || 'A call' : 'Call history'} path={[{ label: 'Calendar', to: '/timetable' }, ...(callId ? [{ label: 'Call history', to: '/timetable?history' }] : [])]} />
      <PageFrame kind="plain" className="ttc ttc-sub">{callId ? <CallDetail id={callId} onName={setName} logs={logs} ctx={ctx} now={now} /> : <HistoryView logs={logs} ctx={ctx} now={now} />}</PageFrame>
    </div>
  );
}

const KIND: Record<LogDoc['kind'], { label: string; icon: string }> = {
  class: { label: 'Class', icon: 'classes' },
  meeting: { label: 'Meeting', icon: 'calendar' },
  chat: { label: 'Call', icon: 'phone' },
  link: { label: 'From a call link', icon: 'link' },
};
const callOf = (c: Chat) => (c as Chat & { call?: ChatCall }).call ?? null;
const learnersIn = (l: LogDoc) => Object.values(l.people ?? {}).filter((p) => p.role === 'learner').length;
const peopleIn = (l: LogDoc) => Object.keys(l.people ?? {}).length;
const dayLabel = (t: number, now: number) => (nearDay(t, now) || said(t, { weekday: 'long', day: 'numeric', month: 'long' }));

// One line: what the call was, when, how long, who came.
function lineOf(l: LogDoc, cls: ClassDoc | undefined, now: number) {
  const live = isLive(l, now);
  const who = l.kind === 'class' && cls?.learnerCount ? `${learnersIn(l)} of ${cls.learnerCount} learners` : `${peopleIn(l)} ${peopleIn(l) === 1 ? 'person' : 'people'}`;
  return [KIND[l.kind].label, live ? 'on now' : durText(endOf(l, now) - l.startedAt), who].join(' · ');
}

function LogIcon({ l, ctx }: { l: LogDoc; ctx: Ctx }) {
  const chat = l.chatId ? ctx.chats?.find((c) => c.id === l.chatId) : undefined;
  if (chat) return <Face c={chat} me={ctx.uid} />;
  const cls = l.classId ? ctx.classes.find((c) => c.id === l.classId) : undefined;
  return (
    <span className={'ttc-face ttc-kind' + (cls ? ' is-class' : '')} style={cls ? ({ ['--ev' as string]: theme(cls.themeColor).accent } as CSSProperties) : undefined} aria-hidden="true">
      <UiIcon name={KIND[l.kind].icon} size={17} />
    </span>
  );
}

// A call in a list: opens its detail; a chat's call can be made again.
function HistoryRow({ l, ctx, now, when = 'day' }: { l: LogDoc; ctx: Ctx; now: number; when?: 'day' | 'time' }) {
  const chat = l.chatId ? ctx.chats?.find((c) => c.id === l.chatId) : undefined;
  const cls = l.classId ? ctx.classes.find((c) => c.id === l.classId) : undefined;
  const live = isLive(l, now);
  return (
    <li className="ttc-row ttc-hrow">
      <Link className="ttc-hrow-main" to={`/timetable?call=${encodeURIComponent(l.id)}`}>
        <LogIcon l={l} ctx={ctx} />
        <span className="ttc-row-t">
          <b>{l.title || KIND[l.kind].label}</b>
          <span className="hint">
            {live && <span className="vc-live" aria-hidden="true" />} {when === 'time' ? timeText(l.startedAt) : whenText(l.startedAt)} · {lineOf(l, cls, now)}
          </span>
        </span>
      </Link>
      {chat && !live && <CallPair name={l.title} busy={!!ctx.calling} onCall={(kind) => ctx.onCall(chat.id, kind, chat)} again />}
    </li>
  );
}

// Every call, by day, with a filter by kind.
function HistoryView({ logs, ctx, now }: { logs: LogDoc[] | null; ctx: Ctx; now: number }) {
  const [kind, setKind] = useState<LogDoc['kind'] | 'all'>('all');
  const shown = (logs ?? []).filter((l) => kind === 'all' || l.kind === kind);
  const days = useMemo(() => {
    const m = new Map<string, LogDoc[]>();
    for (const l of shown) m.set(dayKey(l.startedAt), [...(m.get(dayKey(l.startedAt)) ?? []), l]);
    return [...m.values()];
  }, [shown]);
  // Calls from before records were kept are only in their chats.
  const old = logs && !logs.length ? (ctx.chats ?? []).filter((c) => !isSelf(c) && !callOn(c) && (callOf(c)?.at ?? 0) > now - 30 * 864e5).sort((a, b) => callOf(b)!.at - callOf(a)!.at).slice(0, 5) : [];
  const kinds: (LogDoc['kind'] | 'all')[] = ['all', 'class', 'meeting', 'chat', 'link'];
  return (
    <>
      <header className="ttc-head">
        <span className="ttc-head-t">
          <h1 className="ttc-title">Call history</h1>
          <span className="ttc-date">Attendance for your classes, meetings and calls.</span>
        </span>
        <span className="seg ttc-seg" role="group" aria-label="Show">
          {kinds.map((k) => (
            <button key={k} type="button" className={kind === k ? 'on' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {k === 'all' ? 'All' : k === 'class' ? 'Classes' : k === 'meeting' ? 'Meetings' : k === 'chat' ? 'Calls' : 'Links'}
            </button>
          ))}
        </span>
      </header>
      {logs === null ? (
        <p className="ttc-none">Loading your calls…</p>
      ) : old.length && kind !== 'class' && kind !== 'meeting' && kind !== 'link' ? (
        <section className="ttc-card" aria-label="Calls in your chats">
          <ul className="ttc-list">
            {old.map((c) => {
              const k = callOf(c)!;
              const title = chatTitle(c, ctx.uid);
              return (
                <li key={c.id} className="ttc-row">
                  <Face c={c} me={ctx.uid} />
                  <span className="ttc-row-t">
                    <b>{title}</b>
                    <span className="hint">
                      {k.kind === 'video' ? 'Video' : 'Audio'} · {whenText(k.at)}
                      {k.by === ctx.uid ? '' : ` · from ${k.byName.split(' ')[0]}`}
                    </span>
                  </span>
                  <CallPair name={title} busy={!!ctx.calling} onCall={(kind) => ctx.onCall(c.id, kind, c)} again />
                </li>
              );
            })}
          </ul>
        </section>
      ) : !shown.length ? (
        <section className="ttc-card ttc-hempty">
          <h2>{kind === 'all' ? 'No calls yet' : 'None of these yet'}</h2>
          <p className="ttc-none">Every class, meeting and call you’re in is listed here, with who came, when they joined and how long they stayed.</p>
        </section>
      ) : (
        days.map((list) => (
          <section key={dayKey(list[0].startedAt)} className="ttc-card ttc-hday" aria-labelledby={'ttc-d-' + dayKey(list[0].startedAt).replace(/\W/g, '')}>
            <div className="ttc-card-h">
              <h2 id={'ttc-d-' + dayKey(list[0].startedAt).replace(/\W/g, '')}>{dayLabel(list[0].startedAt, now)}</h2>
              <span className="hint">
                {list.length} {list.length === 1 ? 'call' : 'calls'}
              </span>
            </div>
            <ul className="ttc-list">
              {list.map((l) => (
                <HistoryRow key={l.id} l={l} ctx={ctx} now={now} when="time" />
              ))}
            </ul>
          </section>
        ))
      )}
      {logs && logs.length >= 100 && <p className="ttc-none">Showing your latest 100 calls.</p>}
    </>
  );
}

const pct = (part: number | null, whole: number) => (part == null || !whole ? null : Math.round((100 * part) / whole));

// One call: when, who came and for how long, microphone and camera, and who did not come.
function CallDetail({ id, onName, logs, ctx, now }: { id: string; onName: (name: string) => void; logs: LogDoc[] | null; ctx: Ctx; now: number }) {
  const listed = logs?.find((l) => l.id === id);
  const fetched = useCallLog(listed ? null : id);
  const l = listed ?? fetched;
  const name = l ? l.title || KIND[l.kind].label : '';
  useEffect(() => onName(name), [name]); // eslint-disable-line react-hooks/exhaustive-deps
  if (l === undefined) return <p className="ttc-none">Loading the call…</p>;
  if (l === null)
    return (
      <section className="ttc-card ttc-hempty">
        <h2>We couldn’t find the record of this call</h2>
        <p className="ttc-none">The record may have been removed, or the call may not be one of yours.</p>
      </section>
    );
  const cls = l.classId ? ctx.classes.find((c) => c.id === l.classId) : undefined;
  const chat = l.chatId ? ctx.chats?.find((c) => c.id === l.chatId) : undefined;
  const { start, end, live, people } = summarise(l, now);
  const span = Math.max(60000, end - start);
  const learners = people.filter((p) => p.role === 'learner');
  const roster = l.classId ? (ctx.dir?.groups.find((g) => g.id === l.classId)?.people ?? []).filter((p) => p.role === 'learner') : [];
  const absent = roster.filter((p) => !l.people?.[p.key]);
  const avgIn = people.length ? people.reduce((t, p) => t + p.inMs, 0) / people.length : 0;
  const totalIn = people.reduce((t, p) => t + p.inMs, 0);
  const camAll = l.media ? pct(people.reduce((t, p) => t + (p.camMs ?? 0), 0), totalIn) : null;
  const micAll = l.media ? pct(people.reduce((t, p) => t + (p.micMs ?? 0), 0), totalIn) : null;
  const cutOff = !live && people.some((p) => (l.people[p.key]?.spans ?? []).some((s) => s.out == null));
  const pos = (t: number) => `${(100 * (t - start)) / span}%`;
  const wid = (a: number, b: number) => `${(100 * Math.max(0, b - a)) / span}%`;
  const color = cls ? theme(cls.themeColor).accent : undefined;
  const ticks = [start, start + span / 2, start + span];

  return (
    <div className="ttc-detail" style={color ? ({ ['--ev' as string]: color } as CSSProperties) : undefined}>
      <header className="ttc-head">
        <span className="ttc-head-t">
          <span className="ttc-kicker ttc-dk">
            {live && <span className="vc-live" aria-hidden="true" />} {KIND[l.kind].label} · {dayLabel(start, now)}
          </span>
          <h1 className="ttc-title">{l.title || KIND[l.kind].label}</h1>
          <span className="ttc-date">
            {timeText(start)} to {live ? 'now' : timeText(end)} · {durText(end - start)}
            {cls ? ` · ${cls.name}` : ''} · started by {l.startedByName}
          </span>
        </span>
        <span className="ttc-acts">
          {chat && !live && (
            <button type="button" className="btn" disabled={!!ctx.calling} onClick={() => ctx.onCall(chat.id, 'video', chat)}>
              <UiIcon name="video" size={16} /> Call again
            </button>
          )}
          <button type="button" className="btn primary" onClick={() => downloadCsv(`${l.title || 'Call'} ${localDay(start)}`, attendanceCsv(l, now))}>
            <UiIcon name="import" size={16} /> Download attendance
          </button>
        </span>
      </header>

      <div className="ttc-stats">
        <Stat k={l.kind === 'class' && cls?.learnerCount ? 'Learners came' : 'People'} v={l.kind === 'class' && cls?.learnerCount ? `${learners.length} of ${cls.learnerCount}` : String(people.length)} />
        <Stat k="Average time in the call" v={durText(avgIn)} />
        {l.media ? (
          <>
            <Stat k="Camera on" v={camAll == null ? 'None' : `${camAll}%`} sub="of the time in the call" />
            <Stat k="Microphone on" v={micAll == null ? 'None' : `${micAll}%`} sub="of the time in the call" />
          </>
        ) : (
          <Stat k="Microphone and camera" v="Not kept" sub="Your organisation turned this off" />
        )}
      </div>

      <section className="ttc-card ttc-tl" aria-labelledby="ttc-tl-h">
        <div className="ttc-card-h">
          <h2 id="ttc-tl-h">Who was there, and when</h2>
          <span className="ttc-legend" aria-hidden="true">
            <i className="lg-in" /> In the call
            {l.media && (
              <>
                <i className="lg-cam" /> Camera on <i className="lg-mic" /> Microphone on
              </>
            )}
          </span>
        </div>
        <div className="ttc-tl-axis" aria-hidden="true">
          <span />
          <span className="ttc-tl-ticks">
            {ticks.map((t, i) => (
              <span key={i} style={{ left: pos(t) }}>
                {timeText(t)}
              </span>
            ))}
          </span>
        </div>
        <ul className="ttc-tl-rows">
          {people.map((p) => (
            <li key={p.key} className="ttc-tl-row">
              <span className="ttc-tl-who">
                <b>{p.name}</b>
                <span className="hint">{roleText(p)}</span>
              </span>
              <span className="ttc-tl-track" role="img" aria-label={trackText(p, l.media)}>
                {p.spans.map(([a, b], i) => (
                  <i key={'s' + i} className="tl-in" style={{ left: pos(a), width: wid(a, b) }} />
                ))}
                {p.cam.map(([a, b], i) => (
                  <i key={'c' + i} className="tl-cam" style={{ left: pos(a), width: wid(a, b) }} />
                ))}
                {p.mic.map(([a, b], i) => (
                  <i key={'m' + i} className="tl-mic" style={{ left: pos(a), width: wid(a, b) }} />
                ))}
              </span>
            </li>
          ))}
        </ul>
        {!people.length && <p className="ttc-none">Nobody was recorded in this call.</p>}
      </section>

      <section className="ttc-card" aria-labelledby="ttc-att-h">
        <div className="ttc-card-h">
          <h2 id="ttc-att-h">Attendance</h2>
        </div>
        <div className="ttc-table-wrap" role="region" aria-labelledby="ttc-att-h" tabIndex={0}>
          <table className="ttc-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Joined</th>
                <th scope="col">Left</th>
                <th scope="col">Time in the call</th>
                <th scope="col">Times joined</th>
                {l.media && <th scope="col">Microphone on</th>}
                {l.media && <th scope="col">Camera on</th>}
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.key}>
                  <th scope="row">
                    <b>{p.name}</b>
                    <span className="hint">{roleText(p)}</span>
                  </th>
                  <td>{timeText(p.first)}</td>
                  <td>{p.open ? 'Still in' : timeText(p.last)}</td>
                  <td>{durText(p.inMs)}</td>
                  <td>{p.joins}</td>
                  {l.media && <td>{durText(p.micMs ?? 0)}</td>}
                  {l.media && <td>{durText(p.camMs ?? 0)}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {absent.length > 0 && (
          <div className="ttc-absent">
            <b>Didn’t join</b>
            <span className="ttc-chips">
              {absent.map((p) => (
                <span key={p.key} className="ttc-chip">
                  {p.name}
                </span>
              ))}
            </span>
          </div>
        )}
        {cutOff && <p className="ttc-note">Someone’s browser closed before the end time was saved, so we show the last save, {timeText(l.savedAt)}.</p>}
      </section>
    </div>
  );
}

const roleText = (p: PersonSummary) => (p.role === 'teacher' ? 'Teacher' : p.role === 'learner' ? 'Learner' : 'Guest') + (p.open ? ' · in the call now' : '');
function trackText(p: PersonSummary, media: boolean) {
  const parts = [`${p.name}: in the call ${durText(p.inMs)}, joined ${p.joins === 1 ? 'once' : `${p.joins} times`}, from ${timeText(p.first)} to ${p.open ? 'now' : timeText(p.last)}`];
  if (media) parts.push(`camera on ${minsOf(p.camMs ?? 0)} min, microphone on ${minsOf(p.micMs ?? 0)} min`);
  return parts.join('; ');
}

function Stat({ k, v, sub }: { k: string; v: string; sub?: string }) {
  return (
    <div className="ttc-stat">
      <span className="ttc-stat-k">{k}</span>
      <b>{v}</b>
      {sub && <span className="hint">{sub}</span>}
    </div>
  );
}
