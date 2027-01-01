import { coveringNow } from '../lib/cover';
import { serverNow } from '../lib/serverTime';
import { hasTeacher } from '../../functions/orgs/no-teacher.js';
import { copyText } from '../lib/copyText';
import { ShareOut } from './ShareOut';
import { onPhone, usePhone } from '../lib/useMedia';
import { useBackCloses } from '../lib/touch';
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { pressed, tipOf, useShortcutPlace } from '../lib/shortcuts';
import { createPortal } from 'react-dom';
import { ask, tell } from '../lib/ask';
import { callLinkUrl, leaveCall, moveToSpareRoom, outOfLesson, popOutCall, RING_MS, ringPerson, useOpenCall, type ChatCall, type OpenCall } from '../lib/calls';
import { collection, doc, getDoc, getDocs, onSnapshot } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { callMe, clearAsk, clearError, host, isOwn, isOwnClass, pictureAt, raiseHand, removeOther, setNoise, toggleCam, toggleMic, toggleShare, turnOn, useDevice, useEngine, type EngineState, type HostCmd, type Tile } from '../lib/callEngine';
import { Avatar } from './avatars';
import { Backgrounds } from './Backgrounds';
import { useDismiss } from '../lib/useDismiss';
import { RecordButton, RecordingNotice } from './LessonRecording';
import { DoorList } from './DoorList';
import { MoreSheet, PeopleSheet, type MoreRow } from './callPhone';
import { LessonFrame, PartButton, partNote, TeachButton, useCallPart, useTeach } from '../callLesson/CallLesson';
import { partOf, useCallTeaching, type CallTeaching } from '../lib/callLesson';
import './call.css';

// Calls: our own call screen. A window you can move and size anywhere, a small strip in the
// corner, the whole screen, or a page of its own. Video tiles, names and pictures as in ELT Suite,
// and the controls a class needs: hands, and for teachers, everyone's microphone and camera.

type Mode = 'float' | 'mini' | 'full';
type Rect = { x: number; y: number; w: number; h: number };
const RECT_KEY = 'll.callRect';
const MIN_W = 216; // under 320 its buttons are small (ks-slim)
const MIN_H = 240;
const clampRect = (r: Rect): Rect => {
  const w = Math.min(Math.max(MIN_W, r.w), window.innerWidth - 16);
  const h = Math.min(Math.max(MIN_H, r.h), window.innerHeight - 16);
  return { w, h, x: Math.min(Math.max(8, r.x), window.innerWidth - w - 8), y: Math.min(Math.max(8, r.y), window.innerHeight - h - 8) };
};
const within = (r: Rect) => { const c = clampRect(r); return { left: c.x, top: c.y, width: c.w, height: c.h }; };
const savedRect = (): Rect => {
  try {
    const r = JSON.parse(localStorage.getItem(RECT_KEY) || 'null') as Rect | null;
    if (r && r.w) return clampRect(r);
  } catch {
    /* first time */
  }
  const w = Math.min(460, window.innerWidth - 32);
  const h = Math.min(360, window.innerHeight - 120);
  return clampRect({ w, h, x: window.innerWidth - w - 24, y: window.innerHeight - h - 24 });
};

// Icons for the call, drawn in the app's line style.
const P: Record<string, ReactNode> = {
  mic: <><rect x="9" y="3.5" width="6" height="11" rx="3" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v2.5" /></>,
  micOff: <><path d="M15 10V6.5a3 3 0 0 0-5.6-1.5M9 9v2.5a3 3 0 0 0 4.6 2.5M5.5 11.5a6.5 6.5 0 0 0 10.4 5.2M18.5 11.5a6.4 6.4 0 0 1-.5 2.4M12 18v2.5M4 4l16 16" /></>,
  cam: <><rect x="3.5" y="6.5" width="12.5" height="11" rx="2.2" /><path d="M16 10.5l4.5-3v9l-4.5-3" /></>,
  camOff: <><path d="M9 6.5h4.8a2.2 2.2 0 0 1 2.2 2.2v4M16 10.5l4.5-3v9l-3.2-2.1M16 16a2.2 2.2 0 0 1-2.2 1.5H5.7a2.2 2.2 0 0 1-2.2-2.2V8.7c0-.8.4-1.5 1-1.9M4 4l16 16" /></>,
  share: <><rect x="3" y="4.5" width="18" height="12.5" rx="2" /><path d="M8.5 20.5h7M12 13.5v-6M9 10l3-3 3 3" /></>,
  hand: <><path d="M8 12.5V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7.5c0 3.9-2.7 7-6.3 7-2.6 0-4-1.3-5.4-3.4L3.8 14a1.5 1.5 0 0 1 2.4-1.8L8 14.5" /></>,
  people: <><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.6a3.2 3.2 0 0 1 0 5.8M18 14.6c1.8.6 2.8 2.2 3 4.9" /></>,
  more: <><circle cx="5.5" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" /><circle cx="18.5" cy="12" r="1.4" fill="currentColor" stroke="none" /></>,
  leave: <path d="M3.6 13.6c4.6-4.4 12.2-4.4 16.8 0 .5.5.5 1.3 0 1.8l-1.8 1.7a1 1 0 0 1-1.3.1l-2.3-1.6a1 1 0 0 1-.4-.9l.1-1.6c-2.2-.8-4.6-.8-6.8 0l.1 1.6a1 1 0 0 1-.4.9l-2.3 1.6a1 1 0 0 1-1.3-.1l-1.8-1.7a1.3 1.3 0 0 1 0-1.8z" />,
  float: <><rect x="3.5" y="5" width="17" height="14" rx="2" /><rect x="11.5" y="11" width="7" height="6" rx="1" /></>,
  full: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  mini: <path d="M5 12.5h14" />,
  tab: <><path d="M14 4h6v6M20 4l-8 8M10 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-4" /></>,
  link: <><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></>,
  chev: <path d="M7 10l5 5 5-5" />,
  blur: <><circle cx="12" cy="9" r="3.5" /><path d="M5.5 20c.8-3.4 3.4-5.5 6.5-5.5s5.7 2.1 6.5 5.5" /><path d="M2.5 6v2M2.5 12v2M21.5 6v2M21.5 12v2" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  turn: <><path d="M4 8.500h3l1.500-2.500h7L17 8.500h3a1 1 0 0 1 1 1V18a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9.500a1 1 0 0 1 1-1z" /><path d="M8.500 13.500a3.500 3.500 0 0 1 6-2.300M15.500 13.500a3.500 3.500 0 0 1-6 2.300M14.700 9.500v1.900h-1.900M9.300 17.500v-1.900h1.900" /></>,
  noise: <path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 10.500v3" />,
  teach: <><path d="M4 5h16v10.500H4zM12 15.500v2M8.500 20.500l3.500-3 3.500 3" /><path d="M10.500 8l3.800 2.250-3.800 2.250z" /></>,
  stop: <rect x="6.500" y="6.500" width="11" height="11" rx="2" />,
  grid: <><rect x="4" y="5" width="7" height="6" rx="1.5" /><rect x="13" y="5" width="7" height="6" rx="1.5" /><rect x="4" y="13" width="7" height="6" rx="1.5" /><rect x="13" y="13" width="7" height="6" rx="1.5" /></>,
};
export const I = ({ n, s = 20 }: { n: string; s?: number }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {P[n]}
  </svg>
);

const clock = (ms: number) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return `${h ? h + ':' + String(m).padStart(2, '0') : m}:${String(s % 60).padStart(2, '0')}`;
};

// A video track, drawn. Our own camera is mirrored, as in a mirror; a shared screen, or a phone's camera turned to the room, is not.
export function Video({ track, mirror, fit = 'cover' }: { track?: MediaStreamTrack; mirror?: boolean; fit?: 'cover' | 'contain' }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    v.srcObject = track ? new MediaStream([track]) : null;
    if (track) void v.play().catch(() => {});
  }, [track]);
  return <video ref={ref} className={'ks-v' + (mirror && track?.getSettings?.().facingMode !== 'environment' ? ' mirror' : '')} style={{ objectFit: fit }} autoPlay playsInline muted />;
}
// Where someone's tile is, so the call sends their picture in the size it is drawn here, or not at all when it isn't.
export function useSeen<T extends HTMLElement>(t: Tile) {
  const ref = useRef<T>(null);
  useEffect(() => (!t.local && ref.current ? pictureAt(t.id, ref.current) : undefined), [t.id, t.local]);
  return ref;
}
// The others' voices: a call object leaves playing them to us.
export function Voices({ tiles }: { tiles: Tile[] }) {
  return (
    <>
      {tiles
        .filter((t) => !t.local)
        .flatMap((t) => [t.audioTrack && <Voice key={t.id + 'a'} track={t.audioTrack} />, t.screenAudioTrack && <Voice key={t.id + 's'} track={t.screenAudioTrack} />])}
    </>
  );
}
function Voice({ track }: { track: MediaStreamTrack }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const a = ref.current;
    if (!a) return;
    a.srcObject = new MediaStream([track]);
    void a.play().catch(() => {});
  }, [track]);
  return <audio ref={ref} autoPlay />;
}

// One person: their video, or their picture; their name as it is in ELT Suite.
function TileView({ t, s, big, teacher, small }: { t: Tile; s: EngineState; big?: boolean; teacher: boolean; small?: boolean }) {
  const [menu, setMenu] = useState(false);
  const menuRef = useDismiss<HTMLSpanElement>(menu, () => setMenu(false));
  const box = useSeen<HTMLDivElement>(t), phone = usePhone(); // on a phone these are in People
  const hand = !!s.hands[t.id];
  const speaking = s.speaker === t.id && t.audio && !t.local;
  return (
    <div ref={box} className={'ks-tile' + (speaking ? ' speaking' : '') + (big ? ' big' : '') + (t.video ? '' : ' novideo')}>
      {t.video && t.videoTrack ? <Video track={t.videoTrack} mirror={t.local} /> : <Face t={t} big={big} />}
      <span className="ks-name">
        {!t.audio && (
          <span className="ks-muted" role="img" aria-label="Microphone off">
            <I n="micOff" s={13} />
          </span>
        )}
        <b>{t.local ? (small ? 'You' : `${t.name} (you)`) : t.name}</b>
        {teachesNow(t) && !small && <i className="ks-role">Teacher</i>}
        {t.role === 'guest' && <i className="ks-role">{partsNow ? partOf(partsNow, t) : 'Guest'}</i>}
      </span>
      {hand && (
        <span className="ks-hand" role="img" aria-label="Hand raised">
          <I n="hand" s={15} />
        </span>
      )}
      {t.network === 'bad' && <span className="ks-net">Weak connection</span>}
      {teacher && !t.local && !phone && (
        <span className="ks-tmenu" ref={menuRef}>
          <button type="button" className="ks-tbtn" aria-label={`Options for ${t.name}`} onClick={() => setMenu((m) => !m)}>
            <I n="more" s={16} />
          </button>
          {menu && <HostMenu t={t} close={() => setMenu(false)} />}
        </span>
      )}
    </div>
  );
}
// One person's microphone or camera, in a list of people: how it is now, and for a teacher the button that
// turns it off or asks for it. The same in a call's window and in a lesson (rooms/LessonCall).
export function PersonSwitch({ what, on, name, id }: { what: 'mic' | 'cam'; on: boolean; name: string; /** Who to turn off or ask; without it, it only shows. */ id?: string }) {
  const word = what === 'mic' ? 'microphone' : 'camera', icon = <I n={on ? what : `${what}Off`} s={18} />;
  if (!id) return <span className={'person-sw' + (on ? '' : ' off')} role="img" aria-label={`${what === 'mic' ? 'Microphone' : 'Camera'} ${on ? 'on' : 'off'}`}>{icon}</span>;
  const label = on ? `Turn off ${name}’s ${word}` : `Ask ${name} to turn on their ${word}`;
  return <button type="button" className={'person-sw' + (on ? '' : ' off')} aria-label={label} data-tip={label} onClick={() => host(on ? (what === 'mic' ? 'mute' : 'camOff') : what === 'mic' ? 'askMic' : 'askCam', id)}>{icon}</button>;
}
function Face({ t, big }: { t: Tile; big?: boolean }) {
  const size = big ? 96 : 64;
  return (
    <span className="ks-face">
      {t.photo && !t.avatar ? <img src={t.photo} alt="" referrerPolicy="no-referrer" width={size} height={size} /> : <Avatar k={t.avatar} name={t.name} size={size} />}
    </span>
  );
}
/** What a teacher can do with one person: a menu on their picture, and on a phone a sheet from People. */
export function hostRows(t: Tile): { icon: string; label: string; danger?: boolean; go: () => void }[] {
  const go = (cmd: HostCmd) => () => host(cmd, t.id);
  return [
    t.audio ? { icon: 'micOff', label: 'Turn off their microphone', go: go('mute') } : { icon: 'mic', label: 'Ask them to turn on their microphone', go: go('askMic') },
    t.video ? { icon: 'camOff', label: 'Turn off their camera', go: go('camOff') } : { icon: 'cam', label: 'Ask them to turn on their camera', go: go('askCam') },
    ...(callMeIsOwner() ? [{ icon: 'leave', label: 'Remove from the call', danger: true, go: () => void removeOther(t.id) }] : []),
  ];
}
function HostMenu({ t, close }: { t: Tile; close: () => void }) {
  return (
    <span className="ks-menu" role="menu">
      {hostRows(t).map((r) => <button key={r.label} role="menuitem" onClick={() => (r.go(), close())}><I n={r.icon} s={16} /> {r.label}</button>)}
    </span>
  );
}
let ownerNow = false;
// The label on a picture says what the person is in this call, as the list of people does.
let partsNow: CallTeaching | null = null;
const teachesNow = (x: Tile) => (partsNow?.way === 'call' ? ['Organiser', 'Teacher'].includes(partOf(partsNow, x)) : x.role === 'teacher');
const callMeIsOwner = () => ownerNow;

// The tiles, laid out for the space: a shared screen large with the cameras beside it; two people
// with yourself small in the corner; more in the grid that fits them best.
function Stage({ s, teacher, compact, waiting, voice, side }: { /** Beside a lesson: everybody one under another. */ side?: boolean; s: EngineState; teacher: boolean; compact?: boolean; waiting?: string; /** A voice call: whose it is and what is happening, or for how long. */ voice?: { name: string; line: string } }) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 600, h: 400 });
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const tiles = s.tiles;
  const sharer = tiles.find((t) => t.screen && t.screenTrack);
  const remote = tiles.filter((t) => !t.local);
  const me = tiles.find((t) => t.local);
  let body: ReactNode;
  if (!tiles.length) body = <div className="ks-wait">{s.status === 'error' ? s.error : 'Joining…'}</div>;
  else if (side) {
    body = <div className="ks-side">{[...remote, ...(me ? [me] : [])].map((t) => <TileView key={t.id} t={t} s={s} teacher={teacher} small />)}</div>;
  } else if (sharer) {
    const wide = size.w > size.h * 1.2;
    body = (
      <div className={'ks-share' + (wide ? ' wide' : '')}>
        <div className="ks-screen">
          <Video track={sharer.screenTrack} fit="contain" />
          <span className="ks-name">
            <b>{sharer.local ? 'You’re sharing your screen' : `${sharer.name}’s screen`}</b>
          </span>
        </div>
        {!compact && (
          <div className="ks-strip">
            {tiles.map((t) => (
              <TileView key={t.id} t={t} s={s} teacher={teacher} />
            ))}
          </div>
        )}
      </div>
    );
  } else if (remote.length === 0 && me) {
    body = (
      <div className="ks-solo">
        <TileView t={me} s={s} big teacher={teacher} />
        <div className="ks-alone" role="status">{waiting ?? 'Waiting for others to join'}</div>
      </div>
    );
  } else if (remote.length === 1 && me) {
    body = (
      <div className="ks-pair">
        <TileView t={remote[0]} s={s} big teacher={teacher} />
        <div className="ks-pip">
          <TileView t={me} s={s} teacher={teacher} small />
        </div>
      </div>
    );
  } else {
    // The number of columns that gives each tile the most room at 16:9.
    const n = tiles.length;
    let best = { cols: 1, area: 0 };
    for (let cols = 1; cols <= n; cols++) {
      const rows = Math.ceil(n / cols);
      const w = Math.min(size.w / cols, ((size.h / rows) * 16) / 9);
      if (w * w > best.area) best = { cols, area: w * w };
    }
    // On a phone held upright: two beside each other, from a portrait down to a low picture, so everybody is seen whole. More than ten scroll.
    const tall = size.w < 600 && size.h > size.w, w = (size.w - 8) / 2, rows = Math.ceil(n / 2);
    const h = Math.min(w * 1.3, Math.max(w * 0.7, (size.h - (rows - 1) * 8) / rows));
    if (tall) best = { cols: 2, area: 0 };
    body = (
      <div className={'ks-grid' + (tall && h * rows + (rows - 1) * 8 > size.h ? ' scrolls' : '')} style={{ ['--cols' as string]: best.cols, ['--rows' as string]: Math.ceil(n / best.cols), ...(tall && { ['--tile-h' as string]: `${h}px` }) }}>
        {tiles.map((t) => (
          <TileView key={t.id} t={t} s={s} teacher={teacher} />
        ))}
      </div>
    );
  }
  // A voice call between two people: the other person, quietly, until somebody turns a camera on.
  const them = tiles.find((t) => !t.local), face = size.h < 320 ? 80 : 128;
  if (voice && !side && tiles.length <= 2 && !tiles.some((t) => t.video || t.screenTrack)) body = (
    <div className={'ks-voice' + (them && s.speaker === them.id ? ' speaking' : '')}>
      <span className="ks-voice-face">{them?.photo && !them.avatar ? <img src={them.photo} alt="" referrerPolicy="no-referrer" width={face} height={face} /> : <Avatar k={them?.avatar} name={them?.name ?? voice.name} size={face} />}</span>
      <b>{them?.name ?? voice.name}</b>
      <span role="status">{voice.line}</span>
      {them && !them.audio && <span className="ks-voice-note"><I n="micOff" s={15} />{them.name.split(' ')[0]}’s microphone is off</span>}
      {them?.network === 'bad' && <span className="ks-voice-note">Weak connection</span>}
    </div>
  );
  return (
    <div className="ks-stage" ref={box}>
      {body}
    </div>
  );
}

// The people in the call, hands first; for teachers, everyone's microphone and camera.
// A class's people who are not in the call yet, for teachers: call them in (their device rings).
type Member = { key: string; name: string; role: 'teacher' | 'learner' };
function useClassMembers(classId?: string, on = true) {
  const [list, setList] = useState<Member[]>([]);
  useEffect(() => {
    if (!classId || !on) return;
    let dead = false;
    void (async () => {
      const c = (await getDoc(doc(db, 'classes', classId)).catch(() => null))?.data() ?? {};
      const ls = await getDocs(collection(db, 'classes', classId, 'learners')).catch(() => null);
      const teachers: Member[] = [
        ...(hasTeacher(c) ? [{ key: String(c.teacherId), name: String(c.teacherName ?? 'Class teacher'), role: 'teacher' as const }] : []),
        ...Object.entries((c.coTeachers ?? {}) as Record<string, { name?: string; role?: string }>).filter(([, t]) => t.role === 'co').map(([k, t]) => ({ key: k, name: t.name || 'Co-teacher', role: 'teacher' as const })),
        ...coveringNow(c, serverNow()).map(([k, t]) => ({ key: k, name: t.name, role: 'teacher' as const })),
      ];
      const learners: Member[] = (ls?.docs ?? []).map((d) => ({ key: d.id, name: String(d.data().displayName ?? 'Learner'), role: 'learner' as const })).sort((a, b) => a.name.localeCompare(b.name));
      if (!dead) setList([...teachers, ...learners]);
    })();
    return () => void (dead = true);
  }, [classId, on]);
  return list;
}
export function NotHere({ s, call }: { s: EngineState; call: OpenCall }) {
  const members = useClassMembers(call.classId);
  const [rang, setRang] = useState<Record<string, number>>({});
  const [, tick] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => tick((n) => n + 1), 5000);
    return () => window.clearInterval(t);
  }, []);
  const here = new Set(s.tiles.map((t) => t.key).filter(Boolean));
  const missing = members.filter((m) => !here.has(m.key) && m.key !== callMe().key);
  if (!missing.length) return null;
  const ring = (list: Member[]) => {
    const at = Date.now();
    setRang((r) => ({ ...r, ...Object.fromEntries(list.map((m) => [m.key, at])) }));
    list.forEach((m) => void ringPerson(m.key, { url: call.url, title: call.title, kind: call.kind, classId: call.classId ?? null, code: call.code ?? null, byName: callMe().name }).catch(() => {}));
  };
  const calling = (k: string) => Date.now() - (rang[k] ?? 0) < 45_000;
  return (
    <div className="ks-nothere">
      <span className="ks-nh-h">
        <span className="ks-k">Not here yet · {missing.length}</span>
        <button type="button" className="ks-nh-all" onClick={() => ring(missing.filter((m) => !calling(m.key)))}>
          Call everyone
        </button>
      </span>
      <ul>
        {missing.map((m) => (
          <li key={m.key}>
            <span className="ks-p-face">
              <Avatar name={m.name} size={32} />
            </span>
            <span className="ks-p-t">
              <b>{m.name}</b>
              <span className="hint">{m.role === 'teacher' ? 'Teacher' : 'Learner'}</span>
            </span>
            <button type="button" className={'ks-nh-call' + (calling(m.key) ? ' on' : '')} onClick={() => ring([m])} aria-label={`Call ${m.name}`}>
              {calling(m.key) ? 'Calling…' : 'Call'}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function People({ s, teacher, onClose, call, t: part }: { t: CallTeaching; s: EngineState; teacher: boolean; onClose: () => void; call: OpenCall }) {
  const list = [...s.tiles].sort((a, b) => (s.hands[b.id] ? 1 : 0) - (s.hands[a.id] ? 1 : 0) || Number(b.local) - Number(a.local));
  return (
    <aside className="ks-people" aria-label="People in the call">
      <header>
        <b>People</b>
        <span className="ks-count">{s.tiles.length}</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="ks-x" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>
      {teacher && s.tiles.length > 1 && (
        <div className="ks-everyone">
          <span className="ks-k">Everyone</span>
          <span className="ks-ev-row">
            <button type="button" onClick={() => host('mute')}>
              <I n="micOff" s={15} /> Microphones off
            </button>
            <button type="button" onClick={() => host('camOff')}>
              <I n="camOff" s={15} /> Cameras off
            </button>
          </span>
          <span className="ks-ev-row">
            <button type="button" onClick={() => host('askMic')}>
              <I n="mic" s={15} /> Ask to turn on microphones
            </button>
            <button type="button" onClick={() => host('askCam')}>
              <I n="cam" s={15} /> Ask to turn on cameras
            </button>
          </span>
        </div>
      )}
      {teacher && call.classId && !call.group && <DoorList classId={call.classId} dark />}
      <ul>
        {list.map((t) => (
          <li key={t.id}>
            <span className="ks-p-face">{t.photo && !t.avatar ? <img src={t.photo} alt="" referrerPolicy="no-referrer" width={32} height={32} /> : <Avatar k={t.avatar} name={t.name} size={32} />}</span>
            <span className="ks-p-t">
              <b>{t.local ? `${t.name} (you)` : t.name}</b>
              <span className="hint">{partOf(part, t)}{t.network === 'bad' && ' · Weak connection'}</span>
              <PartButton call={call} t={part} x={t} />
            </span>
            {s.hands[t.id] && (
              <span className="ks-p-hand" aria-label="Hand raised">
                <I n="hand" s={16} />
              </span>
            )}
            {(['mic', 'cam'] as const).map((what) => <PersonSwitch key={what} what={what} on={what === 'mic' ? t.audio : t.video} name={t.name} id={teacher && !t.local ? t.id : undefined} />)}
          </li>
        ))}
      </ul>
      {partNote(part, s.tiles) && <p className="ks-partnote">{partNote(part, s.tiles)}</p>}
      {teacher && call.classId && <NotHere s={s} call={call} />}
    </aside>
  );
}

// Devices, noise, backgrounds and the call's link: the same menu in the call window and inside a lesson.
// The teacher's way out when the class's call on our own tool is bad: its Daily room is always ready beside it.
export async function moveClass() {
  if (!(await ask('Move everyone to the class’s other video room? The call stops for a moment and starts again by itself. Your lesson and its answers stay open. The class uses the other room for the rest of this lesson.', { ok: 'Move the class' }))) return;
  await moveToSpareRoom().catch(() => tell('We couldn’t move the class just now. Check your connection and try again. Your lesson is safe.'));
}
export function MoreMenu({ s, call, close, children, dark, rows }: { s: EngineState; call: OpenCall; close: () => void; children?: ReactNode; /** On a phone: over the call itself, and what the screen adds. */ dark?: boolean; rows?: MoreRow[] }) {
  if (usePhone()) return <MoreSheet s={s} call={call} close={close} dark={dark} rows={rows} />;
  const mics = s.devices.filter((d) => d.kind === 'audioinput');
  const cams = s.devices.filter((d) => d.kind === 'videoinput');
  return (
    <span className="ks-menu up" role="menu">
      {children}
      {mics.length > 0 && <span className="ks-k">Microphone</span>}
      {mics.map((d) => (
        <button key={d.id} role="menuitemradio" aria-checked={s.mics === d.id} onClick={() => void useDevice('audioinput', d.id)}>
          <span className="ks-tick">{s.mics === d.id && <I n="check" s={14} />}</span>
          {d.label}
        </button>
      ))}
      {cams.length > 0 && <span className="ks-k">Camera</span>}
      {cams.map((d) => (
        <button key={d.id} role="menuitemradio" aria-checked={s.cams === d.id} onClick={() => void useDevice('videoinput', d.id)}>
          <span className="ks-tick">{s.cams === d.id && <I n="check" s={14} />}</span>
          {d.label}
        </button>
      ))}
      <span className="ks-k">Sound</span>
      <button role="menuitemcheckbox" aria-checked={s.noise} onClick={() => void setNoise(!s.noise)}>
        <span className="ks-tick">{s.noise && <I n="check" s={14} />}</span>
        Reduce background noise
      </button>
      {!isOwn(call.url) && <Backgrounds s={s} call={call} close={close} />}
      {isOwnClass(call.url) && !call.group && s.tiles.some((t) => t.local && t.owner) && (
        <>
          <span className="ks-k">If the call isn’t working well</span>
          <button role="menuitem" onClick={() => (close(), void moveClass())}>
            <span className="ks-tick" />
            Move the class to its other room
          </button>
        </>
      )}
      {call.code && (
        <>
          <span className="ks-k">Link</span>
          <button role="menuitem" onClick={() => (void copyText(callLinkUrl(call.code!)), close())}>
            <span className="ks-tick">
              <I n="link" s={14} />
            </span>
            Copy the call’s link
          </button>
          <ShareOut link={callLinkUrl(call.code)} title={call.title} role="menuitem" className="ks-sendlink" />
        </>
      )}
    </span>
  );
}

function Controls({ s, call, people, setPeople, compact, page, t, teach }: { t: CallTeaching; teach: ReturnType<typeof useTeach>; page?: boolean; s: EngineState; call: OpenCall; people: boolean; setPeople: (v: boolean) => void; compact?: boolean }) {
  const [more, setMore] = useState(false), phone = usePhone();
  const moreRef = useDismiss<HTMLSpanElement>(more && !phone, () => setMore(false));
  const me = s.tiles.find((t) => t.local);
  const hand = !!(me && s.hands[me.id]); // while something is taught in the call, the lesson has the one way to put a hand up
  const canShare = !!navigator.mediaDevices?.getDisplayMedia && !phone;
  return (
    <div className="ks-ctrl" role="toolbar" aria-label="Call controls">
      <button type="button" className={'ks-b' + (s.mic ? '' : ' off')} onClick={toggleMic} aria-label={s.mic ? 'Turn off your microphone' : 'Turn on your microphone'} data-tip={s.mic ? tipOf('Microphone off', 'mute') : 'Microphone on'}>
        <I n={s.mic ? 'mic' : 'micOff'} />
      </button>
      <button type="button" className={'ks-b' + (s.cam ? '' : ' off')} onClick={toggleCam} aria-label={s.cam ? 'Turn off your camera' : 'Turn on your camera'} data-tip={tipOf(s.cam ? 'Camera off' : 'Camera on', 'camera')}>
        <I n={s.cam ? 'cam' : 'camOff'} />
      </button>
      {!compact && canShare && (
        <button type="button" className={'ks-b' + (s.sharing ? ' on' : '')} onClick={toggleShare} aria-pressed={s.sharing} aria-label={s.sharing ? 'Stop sharing your screen' : 'Share your screen'} data-tip={s.sharing ? 'Stop sharing' : 'Share your screen'}>
          <I n="share" />
        </button>
      )}
      {!compact && !(t.way === 'call' && t.on) && (hand || !!call.classId || s.tiles.length > 2) && (
        <button type="button" className={'ks-b' + (hand ? ' on' : '')} onClick={() => raiseHand(!hand)} aria-pressed={hand} aria-label={hand ? 'Lower your hand' : 'Raise your hand'} data-tip={hand ? 'Lower your hand' : 'Raise your hand'}>
          <I n="hand" />
        </button>
      )}
      {!compact && (
        <button type="button" className={'ks-b' + (people ? ' on' : '')} onClick={() => setPeople(!people)} aria-pressed={people} aria-label="People" data-tip="People">
          <I n="people" />
          {Object.keys(s.hands).length > 0 && <i className="ks-dot" />}
        </button>
      )}
      {!compact && (
        <span className="ks-moreanchor" ref={moreRef}>
          <button type="button" className={'ks-b' + (more ? ' on' : '')} onClick={() => setMore((m) => !m)} aria-haspopup="menu" aria-expanded={more} aria-label="More" data-tip="More">
            <I n="more" />
          </button>
          {more && (
            <MoreMenu s={s} call={call} close={() => setMore(false)} dark rows={t.lead ? [...(t.on ? [{ icon: 'tab', label: 'Go to what’s on', go: teach.open }] : []), { icon: 'teach', label: t.on ? 'Teach something else' : 'Teach live', go: teach.pick }, ...(t.on ? [{ icon: 'stop', label: 'Stop teaching', go: teach.stop }] : [])] : undefined}>
              {!page && <button type="button" role="menuitem" onClick={() => (setMore(false), popOutCall())}><span className="ks-tick"><I n="tab" s={14} /></span>Open in a separate tab</button>}
            </MoreMenu>
          )}
        </span>
      )}
      {!phone && <TeachButton t={t} teach={teach} compact={compact} />}
      <RecordButton call={call} compact={compact} />
      <button type="button" className="ks-b ks-leave" onClick={() => leaveCall()} aria-label="Leave the call" data-tip="Leave the call">
        <I n="leave" />
        {!compact && <span>Leave</span>}
      </button>
    </div>
  );
}

// Shared by the call window and a lesson that shows its call inside the page.
export function useCallKeys(call: OpenCall | null, s: EngineState) {
  // Teachers' own keys. The microphone's only turns it off, so a key never lets the class hear you.
  useShortcutPlace(call ? ['calls'] : null, true);
  const mic = useRef(s.mic);
  mic.current = s.mic;
  useEffect(() => {
    if (!call) return;
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (pressed(e, 'mute')) { e.preventDefault(); if (mic.current) toggleMic(); }
      else if (pressed(e, 'camera')) { e.preventDefault(); toggleCam(); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [call]);
  const note = s.note;
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => clearAsk(), 4500);
    return () => window.clearTimeout(t);
  }, [note]);
  return note;
}

// Calling one person: what is happening until they are here, in words, and since when they are.
function useCalling(call: OpenCall | null, s: EngineState, now: number): { waiting?: string; since?: number; left?: string } {
  const [chat, setChat] = useState<{ kind?: string; members?: string[]; names?: Record<string, string>; call?: ChatCall } | null>(null);
  const id = call?.chatId;
  useEffect(() => {
    setChat(null);
    if (id) return onSnapshot(doc(db, 'chats', id), (x) => setChat(x.data() ?? null), () => {});
  }, [id]);
  const other = s.tiles.find((t) => !t.local);
  const [met, setMet] = useState<{ id?: string; at: number } | null>(null);
  useEffect(() => { if (other && met?.id !== id) setMet({ id, at: Date.now() }); }, [!!other, id]); // eslint-disable-line react-hooks/exhaustive-deps
  const since = met && met.id === id ? met.at : undefined;
  const mine = callMe().key, them = chat?.kind === 'dm' ? chat.members?.find((k) => k !== mine) : undefined;
  if (!them) return { since: s.startedAt };
  const first = (chat?.names?.[them] ?? call!.title).split(' ')[0], k = chat?.call;
  if (since || k?.by !== mine) return { since, waiting: since ? `${first} has left the call` : undefined, left: since && k && !other && s.status === 'joined' && !s.lost && s.tiles.length ? first : undefined };
  return { waiting: k?.declined?.includes(them) ? `${first} can’t talk now` : now - k!.at > RING_MS ? `${first} didn’t answer` : `Calling ${first}…` };
}

const ALONE_MS = 15_000; // how long a call between two people stays open after one of them leaves

// The whole call screen. In the app it floats; on its own page (mode 'page') it fills the page.
export function CallScreen({ page, recorded }: { page?: boolean; /** A visitor's page: the server says whether the lesson is being recorded. */ recorded?: boolean }) {
  const call = useOpenCall();
  const s = useEngine();
  const teacher = callMe().role === 'teacher';
  const t = useCallTeaching(call), teach = useTeach(call, t), { show } = useCallPart(call, s, t);
  partsNow = t;
  ownerNow = !!s.tiles.find((t) => t.local)?.owner;
  const [mode, setMode] = useState<Mode>(() => (!onPhone() ? 'float' : outOfLesson() ? 'mini' : 'full'));
  const [rect, setRect] = useState<Rect>(savedRect);
  // On a phone the call is the whole screen, or a strip along the top that the page under it makes room for.
  // The list of people needs room: a narrow window grows for it, and goes back.
  const phone = usePhone(), strip = !!call && !page && phone && mode === 'mini', bar = useRef<HTMLDivElement>(null);
  if (phone && !page && mode === 'float') setMode('full');
  // Something is on for this person: the call and the lesson have the whole screen. They can make them small again.
  useEffect(() => { if (show) setMode('full'); }, [show?.classId]); // eslint-disable-line react-hooks/exhaustive-deps
  // The teacher has the lesson to lead: the call is a small window over the list of tasks, and goes back to its place afterwards.
  const teaching = t.way === 'call' && t.lead && !page ? t.on?.classId : undefined, placed = useRef<Rect | null>(null);
  useEffect(() => {
    if (phone) return void (teaching && setMode('mini'));
    if (teaching) { placed.current ??= rect; setPeople(false); setMode('float'); setRect(clampRect({ x: 8, y: window.innerHeight, w: MIN_W, h: 280 })); }
    else if (placed.current) { setRect(clampRect(placed.current)); placed.current = null; }
  }, [teaching]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const el = bar.current, root = document.documentElement;
    if (!strip || !el) return;
    const under = root.style.getPropertyValue('--proxy-h');
    const fit = () => root.style.setProperty('--proxy-h', `${(parseFloat(under) || 0) + el.offsetHeight}px`);
    const ro = new ResizeObserver(fit);
    root.setAttribute('data-call-strip', '');
    fit(); ro.observe(el);
    return () => { ro.disconnect(); root.removeAttribute('data-call-strip'); if (under) root.style.setProperty('--proxy-h', under); else root.style.removeProperty('--proxy-h'); };
  }, [strip]);
  // Back never ends a call. Over the app it makes it small; on a page of its own it asks for a second press.
  useBackCloses(!!call && !page && mode === 'full', () => setMode('mini'));
  const [backAgain, setBackAgain] = useState(false);
  useBackCloses(!!call && !!page, () => setBackAgain(true), 3000);
  useEffect(() => {
    if (!backAgain) return;
    const t = window.setTimeout(() => setBackAgain(false), 3000);
    return () => window.clearTimeout(t);
  }, [backAgain]);
  // A teacher opening a class's room sees who is not there yet, to call them in.
  const [people, setPeople] = useState(() => teacher && !!call?.classId && !onPhone());
  const [now, setNow] = useState(Date.now());
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(RECT_KEY, JSON.stringify(placed.current ?? rect));
    } catch {
      /* fine */
    }
  }, [rect]);
  useEffect(() => {
    const fit = () => setRect((r) => clampRect(r));
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const note = useCallKeys(call, s);
  const dragFrom = (e: React.PointerEvent, how: string) => {
    if (mode !== 'float' || e.button !== 0) return;
    if (how === 'move' && (e.target as HTMLElement).closest('button, a, input')) return;
    e.preventDefault();
    const x0 = e.clientX;
    const y0 = e.clientY;
    const r0 = rect;
    const mv = (ev: PointerEvent) => {
      const dx = ev.clientX - x0;
      const dy = ev.clientY - y0;
      if (how === 'move') return setRect(clampRect({ ...r0, x: r0.x + dx, y: r0.y + dy }));
      let { x, y, w, h } = r0;
      if (how.includes('e')) w = r0.w + dx;
      if (how.includes('s')) h = r0.h + dy;
      if (how.includes('w')) (w = r0.w - dx), (x = r0.x + Math.min(dx, r0.w - MIN_W));
      if (how.includes('n')) (h = r0.h - dy), (y = r0.y + Math.min(dy, r0.h - MIN_H));
      setRect(clampRect({ x, y, w, h }));
    };
    const up = () => {
      window.removeEventListener('pointermove', mv);
      window.removeEventListener('pointerup', up);
      document.body.classList.remove('ks-dragging');
    };
    document.body.classList.add('ks-dragging');
    window.addEventListener('pointermove', mv);
    window.addEventListener('pointerup', up);
  };
  const people_ = useMemo(() => s.tiles.length, [s.tiles.length]);
  const calling = useCalling(call, s, now);
  // One person called another, who has left: the call says so and closes, unless they come back or this person stays.
  const [stay, setStay] = useState(false);
  useEffect(() => {
    if (!calling.left) return setStay(false);
    if (stay) return;
    const t = window.setTimeout(leaveCall, ALONE_MS);
    return () => window.clearTimeout(t);
  }, [calling.left, stay]);
  if (!call) return null;
  const sub = s.status === 'joining' ? 'Joining…' : s.status === 'error' ? 'Not connected' : people_ < 2 && calling.waiting ? calling.waiting : `${people_} ${people_ === 1 ? 'person' : 'people'}${calling.since ? ' · ' + clock(now - calling.since) : ''}`;
  const copy = () => {
    if (!call.code) return;
    void copyText(callLinkUrl(call.code));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };
  const m: Mode | 'page' = page ? 'page' : mode;
  const style = m === 'float' ? (people && rect.w < 320 ? { ...within({ ...rect, w: 340, h: Math.max(rect.h, 460) }) } : within(rect)) : undefined;
  const speaker = s.tiles.find((t) => t.id === s.speaker && !t.local);
  const ui = (
    <div ref={bar} className={'ks ks-' + m + (people && m !== 'mini' ? ' with-people' : '') + (show ? ' has-lesson' : '') + (m === 'float' && rect.w < 320 && !people ? ' ks-slim' : m === 'float' && rect.w < 560 ? ' ks-narrow' : '')} style={style} role="dialog" aria-label={`Call: ${call.title}`}>
      <Voices tiles={s.tiles} />
      <RecordingNotice call={call} recorded={recorded} />
      {show && <LessonFrame key={show.classId} on={show} />}
      {teach.window}
      {m === 'mini' ? (
        <div className="ks-minibar" onDoubleClick={() => setMode('float')}>
          <span className="ks-live" aria-hidden="true" />
          <button type="button" className="ks-mini-t" onClick={() => setMode(phone ? 'full' : 'float')} aria-label={`Open the call: ${call.title}`}>
            <b>{call.title}</b>
            <span>{speaker ? `${speaker.name} is speaking` : sub}</span>
          </button>
          <Controls s={s} call={call} people={false} setPeople={() => {}} compact t={t} teach={teach} />
          {!phone && <button type="button" className="ks-h" onClick={() => setMode('float')} aria-label="Larger" data-tip="Larger">
            <I n="float" s={17} />
          </button>}
        </div>
      ) : (
        <>
          <header className="ks-head" onPointerDown={(e) => dragFrom(e, 'move')} onDoubleClick={(e) => !page && !(e.target as HTMLElement).closest('button') && setMode(mode === 'full' ? 'float' : 'full')}>
            <span className="ks-live" aria-hidden="true" />
            <span className="ks-title">
              <b>{call.title}</b>
              <span>
                {call.sub ? `${call.sub} · ` : ''}
                {(people_ < 2 && calling.waiting) || (call.kind === 'audio' && people_ < 3) ? (call.kind === 'audio' ? 'Audio call' : 'Video call') : sub}
              </span>
            </span>
            <span style={{ flex: 1 }} />
            {call.code && !phone && (
              <button type="button" className="ks-h" onClick={copy} aria-label="Copy the call’s link" data-tip={copied ? 'Copied' : 'Copy the call’s link'}>
                <I n={copied ? 'check' : 'link'} s={17} />
              </button>
            )}
            {!page && (
              <>
                {!phone && <button type="button" className="ks-h" onClick={() => setMode(mode === 'full' ? 'float' : 'full')} aria-label={mode === 'full' ? 'Smaller window' : 'Whole screen'} data-tip={mode === 'full' ? 'Smaller window' : 'Whole screen'}>
                  <I n={mode === 'full' ? 'float' : 'full'} s={17} />
                </button>}
                <button type="button" className="ks-h" onClick={() => setMode('mini')} aria-label={phone ? 'Make the call small' : 'Shrink to the corner'} data-tip="Shrink to the corner">
                  <I n="mini" s={17} />
                </button>
              </>
            )}
          </header>
          <div className="ks-body">
            <Stage s={s} side={!!show} teacher={teacher} waiting={calling.waiting} voice={call.kind === 'audio' ? { name: call.title, line: people_ < 2 ? calling.waiting ?? 'Waiting for others to join' : calling.since ? clock(now - calling.since) : '' } : undefined} />
            {people && phone && <PeopleSheet t={t} s={s} teacher={teacher} call={call} onClose={() => setPeople(false)} />}
            {people && !phone && <People t={t} s={s} teacher={teacher} call={call} onClose={() => setPeople(false)} />}
          </div>
          {s.ask && (
            <div className="ks-ask" role="alertdialog" aria-label="A request from your teacher">
              <span>
                <b>{s.ask.by}</b> asks you to turn on your {s.ask.what === 'mic' ? 'microphone' : 'camera'}
              </span>
              <button type="button" className="ks-pill" onClick={() => clearAsk()}>
                Not now
              </button>
              <button type="button" className="ks-pill primary" onClick={() => turnOn(s.ask!.what)}>
                Turn it on
              </button>
            </div>
          )}
          {calling.left && !stay && (
            <div className="ks-ask" role="status">
              <span><b>{calling.left} has left the call.</b> The call closes in 15 seconds.</span>
              <button type="button" className="ks-pill primary" onClick={() => setStay(true)}>Stay</button>
            </div>
          )}
          {backAgain && <div className="ks-note" role="status">Press Back again to leave this page.</div>}
          {!backAgain && (note || (s.error && s.status === 'joined')) && (
            <div className="ks-note" role="status" onClick={() => (clearAsk(), clearError())}>
              {note || s.error}
            </div>
          )}
          <Controls s={s} call={call} people={people} setPeople={setPeople} page={page} t={t} teach={teach} />
          <span className="ks-rec">This call keeps a record of who was there.</span>
          {m === 'float' && ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'].map((d) => <span key={d} className={'ks-rz ks-rz-' + d} onPointerDown={(e) => dragFrom(e, d)} aria-hidden="true" />)}
        </>
      )}
    </div>
  );
  return page ? ui : createPortal(ui, document.body);
}
