import { serverNow } from '../../lib/serverTime';
import { RecordingNotice } from '../LessonRecording';
import { useEffect, useRef, useState } from 'react';
import { openCall, leaveCall, useDockCall, useOpenCall } from '../../lib/calls';
import { checkMic, clearAsk, clearError, isOwnClass, retryMic, setMic, startEngine, turnOn, useEngine } from '../../lib/callEngine';
import type { ClassDoc } from '../../lib/classes';
import { useMyRoom, useSayReady, type MyRoom } from '../../lib/groupRooms';
import type { LiveState } from '../../lib/live';
import { clockText, nameList, type Voice } from '../../lib/roomPlan';
import { setSignal, useMySignal } from '../../lib/session';
import { Avatar } from '../avatars';
import { useCallKeys, Video, Voices } from '../CallScreen';
import { classRoomUrl, joinClassVideo } from '../VideoCall';
import { UiIcon } from '../UiIcon';
import { FoldPictures, useVideoFolded } from './ClassVideo';
import { CompareCards } from './LessonCall';
import { Btn, CallControls, Ic, RTile } from './parts';

// The call inside an online lesson, for a learner: a narrow strip over the task, so the task stays on
// the screen. With groups, the learner's own record (lib/groupRooms) says which room to be in; when it
// goes, they are back with their teacher. If a group's room won't open, they stay with the teacher.

type Props = { c: ClassDoc; live: LiveState | null; itemId: string; uid?: string; learnerId: string; name: string; openTask: (id: string) => void; onStrip: (on: boolean) => void };

export function LearnerCall({ c, live, itemId, uid, learnerId, name, openTask, onStrip }: Props) {
  const open = useOpenCall();
  const s = useEngine();
  const on = !!live?.video && !!c.video?.url;
  const here = open?.classId === c.id;
  useDockCall(c.id, here);
  const note = useCallKeys(here ? open : null, s);
  const room = useMyRoom(c.id, learnerId, on || here);
  const mine: MyRoom | null = room && live?.groupsOn && room.itemId === itemId ? room : null;
  const [listenOnly, setListenOnly] = useState(false);
  const [broken, setBroken] = useState(''); // a group room that wouldn't open on this device
  const micsOff = (live?.mics ?? ((c.learnerCount ?? 0) > 3 ? 'off' : 'on')) === 'off';
  useEffect(() => {
    onStrip(here);
    return () => onStrip(false);
  }, [here]); // eslint-disable-line react-hooks/exhaustive-deps

  // Where to be: the group's room while there is one, and the class's room otherwise.
  const target = mine && mine.url !== broken ? mine : null;
  const quiet = listenOnly || !!s.micBlocked;
  useEffect(() => {
    if (!here || !on || !open) return;
    const want = target?.url ?? classRoomUrl(c);
    if (open.url === want) return;
    if (target) openCall({ url: target.url, title: target.name, sub: c.name, kind: 'audio', classId: c.id, group: target.group, micOff: quiet, camOff: true });
    else void joinClassVideo(c, false, undefined, open.group ? { micOff: micsOff || quiet } : { micOff: !s.mic, camOff: !s.cam }); // the class moved to its other room
  }, [target?.url, on, here, open?.url, c.video?.own]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (here && open?.group && s.status === 'error') setBroken(open.url);
  }, [here, open?.group, s.status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!mine) setBroken('');
  }, [mine?.url]); // eslint-disable-line react-hooks/exhaustive-deps
  // The group starts on their own sheet.
  useEffect(() => {
    if (mine) openTask(mine.taskId);
  }, [mine?.group, mine?.taskId, mine?.sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  // Before there are groups: can this learner be heard? Asked once, here, not alone in a group.
  const asked = useRef(false);
  useEffect(() => {
    if (!here || s.status !== 'joined' || asked.current) return;
    asked.current = true;
    if (s.mic) return; // already heard
    void checkMic();
  }, [here, s.status]); // eslint-disable-line react-hooks/exhaustive-deps
  const [trying, setTrying] = useState(false);
  const help = here && !!s.micBlocked && !listenOnly;

  // Somebody in the group has dropped out: this learner is told, and so is the teacher.
  const missing = mine && open?.group === mine.group && s.status === 'joined' ? mine.mates.filter((m) => !s.tiles.some((t) => t.key === m.id)).map((m) => m.id).join('|') : '';
  const [away, setAway] = useState<string[]>([]);
  useEffect(() => {
    if (!missing) return setAway([]);
    const t = window.setTimeout(() => setAway(missing.split('|')), 8000);
    return () => window.clearTimeout(t);
  }, [missing, mine?.group]);

  const net = s.tiles.find((t) => t.local)?.network;
  const voice: Voice = listenOnly ? 'listening' : s.micBlocked ? 'blocked' : s.micBlocked === false || s.mic ? 'ok' : 'unknown';
  useSayReady(c.id, uid, here ? { learnerId, voice, mic: s.mic, net: s.lost ? 'lost' : net === 'bad' ? 'weak' : 'good', inCall: true, away } : null);

  const signal = useMySignal(c.id, uid);
  // On our own tool the whole class is there from the start, except on a phone. What a learner chooses is kept.
  const wholeClass = isOwnClass(open?.url ?? '') && !open?.group;
  const [chose, setChose] = useState<boolean | null>(() => { try { const v = localStorage.getItem('ll.seeEveryone'); return v ? v === '1' : null; } catch { return null; } });
  const [once, setOnce] = useState(false);
  const all = wholeClass ? chose ?? window.innerWidth > 700 : once;
  const setAll = () => {
    if (!wholeClass) return setOnce((v) => !v);
    setChose(!all);
    try { localStorage.setItem('ll.seeEveryone', all ? '0' : '1'); } catch { /* this time only */ }
  };
  const [folded, setFolded] = useVideoFolded();
  const [now, setNow] = useState(serverNow());
  useEffect(() => {
    const t = window.setInterval(() => setNow(serverNow()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const card = live?.compare && (
    <section className="rm-class" aria-label="Two answers">
      <b className="rm-h">{live.compare.title}</b>
      <p className="rm-soft">Look at the two answers. Which one is right?</p>
      <CompareCards compare={live.compare} />
    </section>
  );
  if (!here)
    return (
      <>
        {on && (
          <div className="lv-bar" role="status">
            <span className="vc-live" aria-hidden="true" />
            <span><b>{live?.teacherName ?? 'Your teacher'} is in the video room</b>{mine && <span className="hint"> · your group: {mine.name}</span>}</span>
            <button type="button" className="btn small-btn primary" onClick={() => void joinClassVideo(c, false, undefined, { micOff: micsOff })}><UiIcon name="video" size={14} /> Join the video</button>
          </div>
        )}
        {card}
      </>
    );

  const others = s.tiles.filter((t) => !t.local);
  const teacher = others.find((t) => t.role === 'teacher');
  const me = s.tiles.find((t) => t.local);
  const talking = others.find((t) => t.id === s.speaker);
  const mates = mine?.mates ?? [];
  const lead = mine ? talking ?? others.find((t) => t.role !== 'teacher') : talking?.role === 'teacher' ? talking : teacher ?? talking ?? others[0];
  const lost = mates.filter((m) => away.includes(m.id));
  const gone = !lead && lost[0];
  const left = mine && live?.timer && !live.timer.up ? live.timer.endsAt - now : null;
  const first = (n: string) => n.trim().split(/\s+/)[0];
  const screen = s.tiles.find((t) => t.screen && !t.local && t.screenTrack);
  const watch = !mine && live?.show === 'teacher' && teacher?.video ? teacher : null;
  const row = [gone ? null : lead ?? me, ...(me && lead ? [me] : []), ...others.filter((t) => t !== lead)].filter((t): t is NonNullable<typeof t> => !!t);
  const hand = !!signal?.hand;
  const send = (up: boolean) => uid && setSignal(c.id, uid, { name, learnerId, hand: up, handAt: serverNow() });
  const again = async () => {
    setTrying(true);
    if ((await retryMic()) && micsOff && !mine) setMic(false); // it works; it stays off while the teacher explains
    setTrying(false);
  };
  return (
    <>
      <Voices tiles={s.tiles} />
      <div className={'rm-strip' + (folded ? ' is-folded' : '')} role="region" aria-label="The call">
        <RecordingNotice call={open} />
        <div className="rm-strip-top">
          {!(wholeClass && all) && <div className="rm-faces" hidden={folded}>
          {gone && <span className="rm-tile"><span className="rm-off"><Avatar name={gone.name} size={40} /></span><span className="rm-name">{gone.name}</span><span className="rm-over"><Ic n="plug" s={13} />Coming back…</span></span>}
          {row.slice(0, 4).map((t) => <RTile key={t.id} t={t} s={s} name={t.local ? 'You' : first(t.name)} face={40} />)}
          </div>}
          <div className="rm-st">
            <span className="t">{mine ? <><b>{mine.name}</b>{mates.length > 0 && ` · you and ${nameList(mates.map((m) => m.name))}`}</> : <><b>{c.name}</b>{` · ${s.tiles.length} here`}</>}</span>
            <span className={'rm-soft' + (left !== null && left <= 60_000 ? ' last' : left === null && !s.lost && s.status !== 'joining' ? ' idle' : '')} role={left !== null && left <= 60_000 ? 'status' : undefined}>
              {s.lost ? 'You’ve lost your connection. Wait here…' : s.status === 'joining' ? 'One moment…' : left !== null ? (left > 60_000 ? `${clockText(left)} left` : left > 0 ? '1 minute left' : 'Time is up. Wait for your teacher.') : mine ? 'Talk with your group' : live?.show === 'teacher' || micsOff ? 'Your teacher is explaining' : 'You are with your class'}
            </span>
            <CallControls s={s} call={open} small onLeave={leaveCall}
              extra={<>{wholeClass && !folded && <button type="button" className={all ? 'on' : ''} aria-pressed={all} aria-label="See everyone" data-tip={all ? 'See fewer' : 'See everyone'} onClick={setAll}><Ic n="grid" s={17} /></button>}<button type="button" className={hand ? 'on' : ''} aria-pressed={hand} aria-label={hand ? 'Lower your hand' : 'Raise your hand'} data-tip={hand ? 'Lower your hand' : 'Raise your hand'} onClick={() => send(!hand)}><Ic n="hand" s={17} /></button></>}
              more={<>
                <button type="button" role="menuitemcheckbox" aria-checked={all} onClick={setAll}><span className="ks-tick">{all && <Ic n="check" s={14} />}</span>See everyone</button>
                <button type="button" role="menuitem" onClick={leaveCall}><span className="ks-tick" />Leave the call</button>
              </>} />
          </div>
          <FoldPictures folded={folded} onFold={setFolded} />
        </div>
        {mine?.listening && <div className="rm-note green" role="status"><span><Ic n={mine.listening.mode === 'join' ? 'talk' : 'ear'} s={18} /><span>{mine.listening.mode === 'join' ? <><b>{mine.listening.name} is here.</b> You can talk to your teacher.</> : <><b>{mine.listening.name} is listening.</b> Keep talking.</>}</span></span></div>}
        {mine?.third && <div className="rm-note blue"><span><Ic n="eye" s={18} /><span>There are three of you. <b>You check the answer.</b> Listen to the other two, then tell the class.</span></span></div>}
        {lost.length > 0 && <div className="rm-note" role="status"><span><Ic n="plug" s={18} /><span><b>{nameList(lost.map((m) => m.name))} lost the connection.</b> Wait here. Your answers are safe, and your teacher knows.</span></span></div>}
        {mine && broken === mine.url && <div className="rm-note" role="alert"><span><Ic n="warn" s={18} /><span><b>We couldn’t open your group’s room.</b> You are with your teacher now.</span></span><span className="rm-acts"><Btn size="sm" primary onClick={() => setBroken('')}>Try again</Btn></span></div>}
        {s.status === 'error' && !open.group && <div className="rm-note" role="alert"><span><Ic n="warn" s={18} /><span><b>The call stopped.</b> Your answers are safe.</span></span><span className="rm-acts"><Btn size="sm" primary onClick={() => void startEngine(open)}>Join again</Btn></span></div>}
        {s.ask && <div className="rm-note blue" role="alertdialog" aria-label="Your teacher asks"><span><span className="g"><b>{first(s.ask.by)}</b> asks you to turn on your {s.ask.what === 'mic' ? 'microphone' : 'camera'}.</span></span><span className="rm-acts"><Btn size="sm" primary onClick={() => turnOn(s.ask!.what)}>Turn on</Btn><Btn size="sm" onClick={clearAsk}>Not now</Btn></span></div>}
        {!help && (note || (s.error && s.status === 'joined' && !s.micBlocked)) && <div className="rm-note" role="status"><span><span className="g">{note || s.error}</span>{!note && <button type="button" className="rm-link" onClick={clearError}>Close</button>}</span></div>}
        {listenOnly && s.micBlocked && <div className="rm-row rm-muted"><span className="g rm-soft">You can listen. Your group can’t hear you.</span><Btn size="sm" onClick={() => setListenOnly(false)}>Turn on my microphone</Btn></div>}
        {screen && <div className="rm-shared"><Video track={screen.screenTrack} fit="contain" /><span className="rm-name">{first(screen.name)}’s screen</span></div>}
        {!screen && watch && <div className="rm-shared" hidden={folded}><RTile t={watch} s={s} name={first(watch.name)} face={72} /></div>}
        {all && <div className="rm-grid all" hidden={folded}>{s.tiles.map((t) => <RTile key={t.id} t={t} s={s} name={t.local ? 'You' : first(t.name)} />)}</div>}
      </div>
      {card}
      {help && (
        <div className="rm-help" role="dialog" aria-label="Can your group hear you?">
          <b className="rm-h">{mine || micsOff ? 'Can your group hear you?' : 'Can your class hear you?'}</b>
          <p>{mates.length ? `You will talk to ${nameList(mates.map((m) => m.name))}. ` : 'You will talk to other learners soon. '}Your microphone is blocked.</p>
          <ol><li>{phoneSettings()}</li><li>Turn on the microphone.</li><li>Come back here.</li></ol>
          <Btn primary size="big" disabled={trying} onClick={() => void again()}>{trying ? 'One moment…' : 'Try again'}</Btn>
          <Btn size="big" onClick={() => setListenOnly(true)}>I can only listen today</Btn>
        </div>
      )}
    </>
  );
}
// Safari on a phone keeps the setting in a different place.
const phoneSettings = () => (/iPhone|iPad/.test(navigator.userAgent) ? 'Tap the button on the left of the web address. Then tap Website Settings.' : 'Tap the lock next to the web address.');
