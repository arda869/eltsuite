import { saidOr } from '../lib/saidOr';
import { VideoStage } from './VideoStage';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {app} from '../lib/firebase';
import { tr } from '../lib/terms';
import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, Fragment, type ReactNode, type RefObject } from 'react';
import { isClassSpace, loadTeacherManifest, soundUrl, useManifest, youTubeId, type Manifest, type ScriptLine } from '../lib/archive';
import { expandSavedSongScript } from '../lib/songScript';
import { useMySupport } from '../lib/support';
import { decodeSound, fmtTime, peaks as peaksOf, toMono } from '../lib/sound';
import { inside, linesIn, placeKey, within, type Span } from '../lib/recordingPart';
import { againFrom, saidAt, saidLines, sentencesOf, wordsOf } from '../lib/sentenceTimes';
import { FloatBy } from '../components/FloatBy';
import { MoreMenu, PlayButton, SlimRow, TimeNow, playerKeys, spokenTime, type RowTools } from './SlimRow';
import { classMedia as mediaInClass, classNow, onClassMedia, onClassTime, useLiveAudio } from '../lib/liveAudio';
import { useEngine, type Engine } from './engine';
import { AnswersIn, HearAlike, KeepPlays, OwnScreen, SoundTask } from './HearAlike';
import { useCaught } from './caught';
import { CatchNote, CaughtDots, CaughtReview, MissedNow } from './CaughtUi';
import { NotUpYet, SoundComing } from './SoundComing';
import { usePlays } from './plays';
import { useReplays } from './replays';
import { ClassReady, GetReady, useBigPlay } from './soundReady';
import { PauseCard, PauseTicks, usePausePoints, type PauseUse } from './PausePoints';

// Playing sound and video: a stored recording, a sound or video file on the web, or YouTube.
// One engine (engine.ts) drives all three, so the script can follow any of them.

export { canSetVolume, isVideoUrl, mediaIsVideo, useEngine, type Engine } from './engine';

// ------------------------------------------------------------------ the sound wave

// The shape of the sound, for seeing where each line starts. YouTube does not share its sound,
// so YouTube videos get a plain timeline.
// Decoded at a low rate: its shape is all that is wanted, and a long recording at full rate is a lot of memory for a phone.
const lightDecode = async (b: Blob) => { try { return await new OfflineAudioContext(1, 1, 8000).decodeAudioData(await b.arrayBuffer()); } catch { return decodeSound(b); } };
const waveCache = new Map<string, Promise<Float32Array | null>>();
export function useWave(classId: string, mediaId: string, given: Manifest | null | undefined, on = true): Float32Array | null | false {
  const m = on ? given : null; // not looked for until somebody will see it
  const [w, setW] = useState<Float32Array | null | false>(null);
  const url = m?.kind === 'link' ? m.url ?? '' : '';
  const yt = !!youTubeId(url);
  useEffect(() => {
    if (!m) return setW(null);
    if (yt) return setW(false);
    const key = m.kind === 'audio' ? `${classId}/${mediaId}/${m.parts}/${m.v ?? 0}` : url;
    if (!waveCache.has(key))
      waveCache.set(
        key,
        (m.kind === 'audio' ? soundUrl(classId, mediaId, m) : Promise.resolve(url))
          .then((u) => fetch(u))
          .then((r) => {
            const len = Number(r.headers.get('content-length') ?? 0);
            if (!r.ok || len > 80 * 1024 * 1024) throw new Error('skip');
            return r.blob();
          })
          .then(lightDecode)
          .then((b) => {
            const p = peaksOf(toMono(b), Math.min(6000, Math.max(900, Math.round(b.duration * 8)))); // fine enough to look at a part
            const top = p.reduce((a, v) => Math.max(a, v), 0.001);
            return p.map((v) => Math.min(1, v / top));
          })
          .catch(() => { waveCache.delete(key); return null; }),
      );
    let live = true;
    setW(null);
    waveCache.get(key)!.then((p) => live && setW(p ?? false));
    return () => {
      live = false;
    };
  }, [m, classId, mediaId, url, yt]);
  return w;
}

function drawWave(c: HTMLCanvasElement, p: Float32Array, color: string) {
  const dpr = window.devicePixelRatio || 1;
  const w = c.clientWidth;
  const h = c.clientHeight;
  if (!w || !h) return;
  c.width = Math.round(w * dpr);
  c.height = Math.round(h * dpr);
  const g = c.getContext('2d')!;
  g.scale(dpr, dpr);
  g.clearRect(0, 0, w, h);
  g.fillStyle = color;
  const bar = 2;
  const gap = 1;
  const n = Math.floor(w / (bar + gap));
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i / n) * p.length);
    const b = Math.max(a + 1, Math.floor(((i + 1) / n) * p.length));
    let v = 0;
    for (let k = a; k < b; k++) v = Math.max(v, p[k]);
    const bh = Math.max(1.5, v * (h - 4));
    g.beginPath();
    g.roundRect?.(i * (bar + gap), (h - bh) / 2, bar, bh, 1);
    if (!g.roundRect) g.rect(i * (bar + gap), (h - bh) / 2, bar, bh);
    g.fill();
  }
}

/** The wave of one part. */
export const partWave = (w: Float32Array | null | false, a: number, b: number, whole: number) => (w && whole && (a > 0 || b < whole) ? w.subarray(Math.floor((a / whole) * w.length), Math.max(Math.floor((a / whole) * w.length) + 1, Math.ceil((b / whole) * w.length))) : w);

// The wave (or a timeline) with a numbered mark where each line starts. Marks can be dragged.
/** follow: an engine it moves with by itself, without being drawn again. from: the time it starts at, when it shows only a
 *  part (duration is then the part’s length). still: it can’t be moved. */
export function Wave({ wave, duration, time, lines, onSeek, onMove, height = 54, range, onRange, follow, from = 0, still, label = 'Position' }: { follow?: Pick<Engine, 'on' | 'now'>; from?: number; still?: boolean; label?: string; wave: Float32Array | null | false; duration: number; time: number; lines?: ScriptLine[]; onSeek?: (t: number) => void; onMove?: (i: number, t: number) => void; height?: number; range?: { a: number; b: number } | null; onRange?: (r: { a: number; b: number } | null) => void }) {
  const sel0 = useRef<{ x: number; t: number; moved: boolean } | null>(null);
  const box = useRef<HTMLSpanElement>(null);
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const drag = useRef<number | null>(null);
  const scrubbing = useRef(false);
  useLayoutEffect(() => {
    if (!wave || !box.current) return;
    const paint = () => {
      const accent = getComputedStyle(box.current!).getPropertyValue('--accent').trim() || '#d98f63';
      // The part not yet played: the app's line colour, so it shows in dark mode too.
      const rest = getComputedStyle(box.current!).getPropertyValue('--hair-strong').trim() || 'rgba(51, 48, 44, 0.22)';
      if (back.current) drawWave(back.current, wave, document.documentElement.dataset.theme === 'dark' ? 'rgba(236, 231, 223, 0.3)' : rest);
      if (front.current) drawWave(front.current, wave, accent);
    };
    paint();
    const ro = new ResizeObserver(paint);
    ro.observe(box.current);
    const mo = new MutationObserver(paint);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'style'] });
    return () => (ro.disconnect(), mo.disconnect());
  }, [wave]);
  const share = (t: number) => (duration ? Math.min(1, Math.max(0, (t - from) / duration)) : 0), p = share(follow ? follow.now() : time), shown = Math.max(0, (follow ? follow.now() : time) - from);
  const say = (t: number) => `${spokenTime(Math.min(t, duration))} of ${spokenTime(duration)}`;
  useLayoutEffect(() => {
    if (!follow) return;
    // It is drawn when it has moved by half a pixel, which in a long recording is a few times a second.
    let sec = -1, half = -1, width = 0;
    const size = new ResizeObserver(() => { width = box.current?.clientWidth ?? 0; half = -1; });
    if (box.current) { width = box.current.clientWidth; size.observe(box.current); }
    const off = follow.on((t) => {
      const b = box.current; if (!b) return;
      const h = Math.round(share(t) * width * 2);
      if (h === half && width) return;
      half = h;
      const x = share(t), pc = `${x * 100}%`, n = Math.round(Math.max(0, t - from));
      if (front.current) front.current.style.clipPath = `inset(0 ${100 - x * 100}% 0 0)`;
      const track = b.querySelector<HTMLElement>('.wv-track span'), head = b.querySelector<HTMLElement>('.wv-head');
      if (track) track.style.width = pc;
      if (head) head.style.left = pc;
      if (n !== sec) { sec = n; b.setAttribute('aria-valuenow', String(n)); b.setAttribute('aria-valuetext', say(n)); }
    });
    return () => { off(); size.disconnect(); };
  }, [follow?.on, wave, duration, from]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return from + Math.max(0, Math.min(duration, ((clientX - r.left) / r.width) * duration));
  };
  return (
    <span
      className={'wv' + (wave ? '' : ' plain') + (wave === null ? ' loading' : '') + (still ? ' still' : '')}
      ref={box}
      style={{ height: wave ? height : 18 }}
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(shown)}
      aria-valuetext={say(shown)}
      aria-disabled={still || undefined}
      onKeyDown={(ev) => {
        const step = ev.key === 'ArrowLeft' ? -5 : ev.key === 'ArrowRight' ? 5 : 0;
        if (!step || !duration) return;
        ev.preventDefault();
        ev.stopPropagation();
        onSeek?.(Math.max(from, Math.min(from + duration, (follow ? follow.now() : time) + step)));
      }}
      onPointerDown={(ev) => {
        if (!duration || !onSeek) return;
        (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
        // Teachers drag across the wave to select a part; a click moves the playhead.
        if (onRange) return void (sel0.current = { x: ev.clientX, t: at(ev.clientX), moved: false });
        scrubbing.current = true;
        onSeek(at(ev.clientX));
      }}
      onPointerMove={(ev) => {
        if (drag.current !== null && duration) onMove?.(drag.current, +at(ev.clientX).toFixed(2));
        else if (sel0.current && duration) {
          if (!sel0.current.moved && Math.abs(ev.clientX - sel0.current.x) < 5) return;
          sel0.current.moved = true;
          const t = at(ev.clientX);
          onRange?.({ a: Math.min(sel0.current.t, t), b: Math.max(sel0.current.t, t) });
        } else if (scrubbing.current && duration) onSeek?.(at(ev.clientX));
      }}
      onPointerUp={(ev) => {
        if (sel0.current) {
          if (!sel0.current.moved) {
            const t = at(ev.clientX);
            if (range && t >= range.a && t <= range.b) onSeek?.(t);
            else onRange?.(null), onSeek?.(t);
          } else onSeek?.(Math.min(sel0.current.t, at(ev.clientX)));
          sel0.current = null;
        }
        drag.current = null;
        scrubbing.current = false;
      }}
      onPointerCancel={() => ((drag.current = null), (scrubbing.current = false))}
    >
      {wave ? (
        <>
          <canvas ref={back} className="wv-c" />
          <canvas ref={front} className="wv-c" style={{ clipPath: `inset(0 ${100 - p * 100}% 0 0)` }} />
        </>
      ) : (
        <span className="wv-track">
          <span style={{ width: `${p * 100}%` }} />
        </span>
      )}
      {range && duration > 0 && <span className="wv-range" style={{ left: `${((range.a - from) / duration) * 100}%`, width: `${((range.b - range.a) / duration) * 100}%` }} />}
      <span className="wv-head" style={{ left: `${p * 100}%` }} />
      {duration > 0 &&
        (lines ?? []).map((l, i) =>
          l.t === null || l.t < from || l.t > from + duration ? null : (
            <span
              key={i}
              className={'wv-mark' + (onMove ? ' movable' : '')}
              style={{ left: `${((l.t - from) / duration) * 100}%` }}
              title={l.text}
              onPointerDown={(ev) => {
                if (!onMove) return;
                ev.stopPropagation();
                (ev.currentTarget.parentElement as HTMLElement).setPointerCapture(ev.pointerId);
                drag.current = i;
              }}
            >
              <span className="wv-flag">{i + 1}</span>
            </span>
          ),
        )}
    </span>
  );
}

// ------------------------------------------------------------------ karaoke

// Each line lights up while it is spoken, and the box keeps it in view.
/** The script. With onSeek, a press on a word plays from that word; with the keyboard, the arrow keys choose a word and
 *  Enter plays from there. */
export function Karaoke({ lines, time, duration, onSeek, big }: { lines: ScriptLine[]; time: number; duration: number; onSeek?: (t: number) => void; big?: boolean }) {
  const box = useRef<HTMLSpanElement>(null);
  const timed = lines.some((l) => l.t !== null);
  const cast = [...new Set(lines.map((l) => l.who).filter(Boolean) as string[])];
  // A listener’s “mm” inside somebody else’s line lights up beside it: the line goes on.
  const said = useMemo(() => saidLines(lines, duration), [lines, duration]), k = saidAt(said, time), now = k < 0 ? -1 : said[k].i;
  const words = useMemo(() => (onSeek ? wordsOf(lines, duration) : null), [!onSeek, lines, duration]), [at, setAt] = useState<[line: number, word: number] | null>(null), can = !!words?.some((w) => w.some((x) => x.t !== null));
  const picked = at ? words?.[at[0]]?.[at[1]] : undefined;
  const keys = (ev: React.KeyboardEvent) => {
    if (!can || !words || ev.target !== ev.currentTarget || ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey) return;
    if ((ev.key === 'Enter' || ev.key === ' ') && picked?.t != null) { ev.preventDefault(); ev.stopPropagation(); onSeek!(picked.t); return; }
    const across = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0, down = ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowUp' ? -1 : 0;
    if (!across && !down) return;
    ev.preventDefault(); ev.stopPropagation();
    const all = words.flatMap((l, i) => l.flatMap((w, k) => (w.t === null ? [] : [[i, k] as [number, number]]))), here = at ? all.findIndex(([i, k]) => i === at[0] && k === at[1]) : -1;
    // The first press chooses a word in the line being said.
    if (here < 0) { setAt(all.find(([i]) => i === now) ?? all[0]); return; }
    if (across) { setAt(all[Math.max(0, Math.min(all.length - 1, here + across))]); return; }
    const rows = [...new Set(all.map(([i]) => i))], row = rows[rows.indexOf(at![0]) + down];
    if (row !== undefined) setAt([row, Math.min(at![1], words[row].length - 1)]);
  };
  useLayoutEffect(() => { box.current?.querySelector('.kl-w.at')?.scrollIntoView({ block: 'nearest' }); }, [at]);
  const press = (ev: React.MouseEvent, l: ScriptLine, i: number) => {
    // Words that were just selected, to copy them, aren’t a press.
    if (!onSeek || l.t === null || (window.getSelection()?.toString() ?? '') !== '') return;
    const k = (ev.target as HTMLElement).closest<HTMLElement>('[data-w]')?.dataset.w;
    onSeek((k !== undefined ? words?.[i]?.[Number(k)]?.t : null) ?? l.t);
  };
  const inside = new Set(said.filter((x) => x.inside && x.a <= time + 0.05 && x.b > time).map((x) => x.i));
  useLayoutEffect(() => {
    const b = box.current;
    const row = b?.querySelector<HTMLElement>('.kl-line.now');
    if (!b || !row) return;
    const top = row.offsetTop - b.clientHeight * 0.35;
    if (Math.abs(b.scrollTop - top) > 4) b.scrollTo({ top, behavior: 'smooth' });
  }, [now]);
  return (
    <span className={'kl' + (big ? ' big' : '') + (timed ? ' timed' : '')} ref={box} role="group" aria-label="Script" aria-description={can ? 'Use the arrow keys to choose a word, then press Enter to hear from that word.' : undefined} tabIndex={big && !can ? undefined : 0} onKeyDown={keys} onBlur={() => setAt(null)}>
      {can && <span className="sr-only" aria-live="polite">{picked?.text ?? ''}</span>}
      {lines.map((l, i) => {
        const state = !timed ? '' : i === now || inside.has(i) ? ' now' : i < now ? ' past' : '';
        return (
          // Not a <p>: a lesson's own paragraph spacing would open the lines up again, and in a line of text a <div> isn’t allowed.
          <span key={i} className={'kl-line' + state + (onSeek && l.t !== null ? ' seekable' : '') + (l.who ? ' has-who' : '')} onClick={(ev) => press(ev, l, i)}>
            {l.who && <b className={'kl-who sp' + (cast.indexOf(l.who) % 4)}>{l.who}</b>}
            {/* The line lights up as a whole: when a word is said is only a guess, good enough to play from. */}
            {words && l.t !== null ? <span className="kl-ws">{words[i].map((w, k) => <Fragment key={k}>{k > 0 && ' '}<span data-w={k} className={'kl-w' + (at?.[0] === i && at[1] === k ? ' at' : '')}>{w.text}</span></Fragment>)}</span> : l.text}
          </span>
        );
      })}
    </span>
  );
}

// ------------------------------------------------------------------ the player

export type ScriptMode = 'karaoke' | 'after' | 'button' | 'none';
export const SCRIPT_MODES: { k: ScriptMode; label: string; about: string }[] = [
  { k: 'karaoke', label: 'While it plays', about: 'Words light up as they’re spoken' },
  { k: 'after', label: 'After listening', about: tr('Learners see the script after they’ve listened to the end') },
  { k: 'button', label: 'On a button', about: tr('Learners can open the script at any time') },
  { k: 'none', label: 'Hidden', about: tr('Learners never see the script') },
];

// The player of the script window in the Media Editor: Play, a tall wave to put the lines on, the time and •••.
export function Transport({ e, locked, children }: { e: Engine; locked?: boolean; children?: ReactNode }) {
  return (
    <div className="mp-bar">
      <PlayButton e={e} name={e.m?.title || 'the recording'} locked={locked} />
      <span className="mp-wave">{children}</span>
      <span className="mp-time"><TimeNow e={e} /><span> / {fmtTime(e.duration || e.m?.duration || 0)}</span></span>
      <MoreMenu e={e} tools={{}} />
    </div>
  );
}
export const SPEEDS = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2];

function RowWave({ e, classId, mediaId, lines, locked, range, onRange, children }: { e: Engine; classId: string; mediaId: string; lines?: ScriptLine[]; locked?: boolean; range?: { a: number; b: number } | null; onRange?: (r: { a: number; b: number } | null) => void; children?: ReactNode }) {
  const all = useWave(classId, mediaId, e.m), whole = e.duration || e.m?.duration || 0, to = e.to ?? whole, long = to - e.from;
  const wave = useMemo(() => partWave(all, e.from, to, whole), [all, e.from, to, whole]);
  return <span className="mp-wave"><Wave wave={wave || false} follow={e} from={e.from} duration={long} time={0} lines={lines} onSeek={locked ? undefined : e.seek} still={locked} height={30} range={range} onRange={onRange} label="Place in the recording" />{children}</span>;
}
/** The script, followed line by line: it is drawn again only when the line changes. */
function useSaidNow(e: Engine, lines: ScriptLine[]) {
  const said = useMemo(() => saidLines(lines, e.duration || e.m?.duration || 0), [lines, e.duration, e.m?.duration]), [t, setT] = useState(0);
  useEffect(() => {
    const edges = [...said.flatMap((x) => (x.inside ? [x.a, x.b] : [x.a]))];
    let was = -1;
    return e.on((time) => { const n = edges.reduce((k, x) => k + (x <= time + 0.05 ? 1 : 0), 0); if (n !== was) { was = n; setT(time); } });
  }, [e.on, said]);
  return { said, t };
}
function Follow({ e, lines, onSeek }: { e: Engine; lines: ScriptLine[]; onSeek?: (t: number) => void }) {
  const { t } = useSaidNow(e, lines);
  return <Karaoke lines={lines} time={t} duration={e.duration || e.m?.duration || 0} onSeek={onSeek} />;
}
/** “While it plays”: only the line being said, under the row from the first press on, also while it is paused, so the page
 *  moves once. A long line goes up as it is said. */
function LineNow({ e, lines, open, onOpen, canPress }: { /** A press on a word of the open script plays from there. */ canPress?: boolean; e: Engine; lines: ScriptLine[]; open?: boolean; onOpen?: () => void }) {
  const { said, t } = useSaidNow(e, lines), line = said[saidAt(said, t)], words = useRef<HTMLSpanElement>(null), cast = [...new Set(lines.map((l) => l.who).filter(Boolean) as string[])];
  useEffect(() => {
    const w = words.current;
    if (!w || !line || line.b === Infinity) return;
    // Measured once for each line, and when the player changes its width: not with every frame.
    const box = w.parentElement!;
    let row = -1, step = 20, rows = 1, seen = 1;
    const size = new ResizeObserver(() => { step = parseFloat(getComputedStyle(w).lineHeight) || 20; rows = Math.round(w.scrollHeight / step); seen = Math.max(1, Math.round(box.clientHeight / step)); });
    size.observe(box);
    const off = e.on((time) => {
      if (rows <= seen && row <= 0) return void (row = 0);
      const n = rows <= seen ? 0 : Math.min(rows - seen, Math.max(0, Math.floor(((time - line.a) / (line.b - line.a)) * rows) - (seen - 1)));
      if (n !== row) { row = n; w.style.transform = `translateY(${-n * step}px)`; }
    });
    return () => { off(); size.disconnect(); w.style.transform = ''; };
  }, [e.on, line]);
  return (
    <span className="mp-line">
      {open ? <span className="mp-hint">Script{canPress && <small>Press a word to hear from there</small>}</span> : line && <span className="kl kl-one"><span className="kl-line now">{line.who && <b className={'kl-who sp' + (cast.indexOf(line.who) % 4)}>{line.who}</b>}<span className="mp-words"><span ref={words}>{line.text}</span></span></span></span>}
      {onOpen && <button type="button" className="mp-b" aria-expanded={open} aria-label={open ? 'Hide the script' : 'Show the script'} data-tip={open ? 'Hide the script' : 'Show the script'} onClick={onOpen}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={open ? 'm6 15 6-6 6 6' : 'm6 9 6 6 6-6'} /></svg></button>}
    </span>
  );
}
/** What stands under the player and moves with the time (comments at a moment), told four times a second. */
function Below({ e, children }: { e: Engine; children: (e: Engine) => ReactNode }) {
  const [t, setT] = useState(e.now());
  useEffect(() => { let was = -1; return e.on((x) => { const n = Math.floor(x * 4); if (n !== was) { was = n; setT(x); } }); }, [e.on]);
  return <>{children({ ...e, time: e.video ? e.time : t })}</>;
}

const NO_LINES: ScriptLine[] = [];
/** A sound is fetched when its player is on the screen, or nearly, so a press plays it at once. Not every sound of a lesson.
 *  Out of sight, the bar at the foot of the task takes over. */
function useNear(root: RefObject<HTMLElement | null>, e: Engine) {
  const { prepare, sound } = e, here = !!e.m;
  useEffect(() => {
    const el = root.current;
    if (!here || !el) return;
    const near = new IntersectionObserver((x) => { if (x.some((y) => y.isIntersecting)) { near.disconnect(); prepare(); } }, { rootMargin: '200px' });
    near.observe(el);
    const row = el.querySelector('.mp-row') ?? el, seen = sound && new IntersectionObserver((x) => sound.view(el, x[x.length - 1].isIntersecting), { rootMargin: '0px 0px -56px 0px', threshold: 0.5 });
    seen?.observe(row);
    return () => { near.disconnect(); seen?.disconnect(); sound?.view(el, false); };
  }, [root, here, prepare, sound]);
}

// teacher: the lesson editor (everything shows). teaching: the teaching screen, which the class may
// see, so the script follows the setting and the teacher opens it with a button.
export function MediaPlayer({ classId, mediaId, itemId, taskId, qrGrant, title, bare, scriptMode: asSet = 'karaoke', plays: allowed = 0, teacher: editing, teaching, manifest, part: asked, extra, mute: preset, onMute, below, inline, active = true, pauses, caught, press = 0, begin, onPlay }: { /** Only this part of the recording. */ part?: Span | null; /** Opened by a tap on it: it plays by itself where the browser lets it. */ begin?: boolean; /** Learners can mark what they didn’t catch: only the player in a task. */ caught?: boolean; /** Counts up each time something outside it asks it to play. */ press?: number; /** It has started to play. */ onPlay?: () => void; /** Stop at the pause points: only the player in a task. */ pauses?: PauseUse; classId: string; mediaId: string; itemId?: string; taskId?: string; qrGrant?: string; title?: string; scriptMode?: ScriptMode; plays?: number; teacher?: boolean; teaching?: boolean; manifest?: Manifest | null; extra?: ReactNode; /** Its name is on the page above it. */ bare?: boolean; mute?: string[]; onMute?: (m: string[]) => void; below?: (e: Engine) => ReactNode; inline?:boolean; active?:boolean }) {
  // In a test nobody has the script (the server gives it to nobody): the recording’s own setting is for after the results are out.
  const alike = useContext(HearAlike), chosen: ScriptMode = alike && !editing && !teaching ? 'none' : asSet;
  // A learner whose teacher keeps the script on for them can open it at once, also where the task has it hidden or after
  // listening. The server says whether they can here: not in a test, unless its teacher allows it.
  // A lesson a teacher shared keeps no answers, so its tasks don’t say where they are: the page does.
  const at = useContext(SoundTask), scriptItem = itemId || at.itemId, scriptTask = taskId || at.taskId;
  const always = !!useMySupport()?.script && !editing && !teaching, [allowedAt, setAllowedAt] = useState(''), hereAt = [classId, scriptItem, scriptTask, mediaId].join('/');
  const scriptMode: ScriptMode = always && allowedAt === hereAt && (chosen === 'none' || chosen === 'after') ? 'button' : chosen;
  const teacher = editing || teaching, plays = useContext(KeepPlays) === null ? 0 : allowed;
  // A recording that was replaced by a shorter one: the part is what is left of it.
  const known = useManifest(manifest !== undefined ? '' : classId, manifest !== undefined ? '' : mediaId), whole = (manifest !== undefined ? manifest : known)?.duration ?? 0, pa = asked?.a, pb = asked?.b;
  const part = useMemo(() => (pa === undefined || pb === undefined ? undefined : inside({ a: pa, b: pb }, whole ? { a: 0, b: whole } : null) ?? undefined), [pa, pb, whole]), place = placeKey(mediaId, part);
  const e = useEngine(classId, mediaId, manifest, { part, still: true, itemId, taskId, name: inline && !teacher ? null : title, follows: !teacher, fixed: !teacher && (plays > 0 || alike) }), { rules } = e, root = useRef<HTMLElement>(null);
  useNear(root, e);
  useEffect(() => { if (!active) e.pause(); }, [active]); // eslint-disable-line react-hooks/exhaustive-deps
  // A press before the sound is here plays it when it is. A new sound doesn't start by itself for an old press.
  const answered = useRef(begin ? -1 : press);
  useEffect(() => { if (press !== answered.current) { answered.current = press; e.play(); } }, [press]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (e.playing) onPlay?.(); }, [e.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<boolean|null>(null);
  const [scriptRecovery,setScriptRecovery]=useState(''),[scriptRetry,setScriptRetry]=useState(0);
  const [privateScript,setPrivateScript]=useState<{key:string;lines:ScriptLine[]}|null>(null);
  // Kept with the sound: it can end while the learner is at another task.
  const [scriptSession,setSession]=useState<{key:string;token:string}|null>(()=>(e.sound?.memo.script as {key:string;token:string}|undefined)??null);
  const setScriptSession=(x:{key:string;token:string})=>{if(e.sound)e.sound.memo.script=x;setSession(x);};
  const scriptKey=[classId,place,scriptItem||'',scriptTask||'',qrGrant||'',teacher?'teacher':scriptMode].join('/');
  const classMedia=!!classId&&isClassSpace(classId); // its script is kept apart, and the server says who reads it
  useLayoutEffect(()=>setOpen(null),[classId,mediaId,scriptMode,editing,teaching]);
  const script=(teacher||!classMedia)&&e.m?.script?.length?e.m.script:privateScript?.key===scriptKey?privateScript.lines:NO_LINES;
  const long = e.duration || e.m?.duration || 0;
  const allLines = useMemo(() => (e.m?.stems ? expandSavedSongScript(script, long).map(line => ({ ...line, who: undefined })) : script).filter((l) => l.text.trim()), [script, e.m?.stems, long]), lines = useMemo(() => linesIn(allLines, part, long), [allLines, part, long]);
  useEffect(()=>{
    let active=true;setScriptRecovery('');
    if(!teacher||!classMedia||!e.m||privateScript?.key===scriptKey||!(editing||scriptMode!=='none'||open))return;
    if(!lines.length)setScriptRecovery('Loading the saved script…');
    void loadTeacherManifest(classId,mediaId).then(async savedManifest=>{
      if(savedManifest?.script?.length)return savedManifest.script;
      if(!e.m?.aiGenerated)return [];
      const result=await httpsCallable(getFunctions(app,'us-central1'),'lessonAssistant')({action:'restoreAudioScript',classId,mediaId});
      return (result.data as {script?:ScriptLine[]}).script||[];
    }).then(saved=>{
      if(!active)return;
      if(saved?.length)setPrivateScript({key:scriptKey,lines:saved});
      setScriptRecovery('');
    }).catch(error=>{if(active)setScriptRecovery(saidOr(error, 'We couldn’t load the script. Try again or add it in Media Editor.'));});
    return()=>{active=false;};
  },[classId,mediaId,teacher,editing,scriptMode,!!e.m,e.m?.aiGenerated,open,scriptRetry,scriptKey,classMedia]); // eslint-disable-line react-hooks/exhaustive-deps
  const scriptAccess=useCallback((action:'read'|'start',session='')=>httpsCallable<{classId:string;mediaId:string;itemId?:string;taskId?:string;action:string;session:string;grant?:string;part?:Span},{mode:string;script?:ScriptLine[];session?:string;waitMs?:number}>(getFunctions(app,'us-central1'),'mediaScriptAccess')({classId,mediaId,itemId:scriptItem,taskId:scriptTask,action,session,grant:qrGrant,...(part?{part}:{})}),[classId,mediaId,scriptItem,scriptTask,qrGrant,part]);
  useEffect(() => {
    if (!always || !classMedia || !e.m || !scriptItem || !scriptTask || !['none', 'after'].includes(chosen) || allowedAt === hereAt) return;
    let active = true;
    void scriptAccess('read').then(({ data }) => { if (active && data.mode === 'button' && data.script?.length) { setAllowedAt(hereAt); setPrivateScript({ key: [classId, place, scriptItem, scriptTask, qrGrant || '', 'button'].join('/'), lines: data.script }); } }).catch(() => {});
    return () => { active = false; };
  }, [always, classMedia, e.m, scriptItem, scriptTask, chosen, hereAt, allowedAt, scriptAccess]); // eslint-disable-line react-hooks/exhaustive-deps
  // The server reads the mode saved in the task. A changed URL or a changed React prop
  // cannot turn a Hidden or After listening script into an immediately readable one.
  useEffect(()=>{
    if(teacher||!classMedia||!e.m||!scriptItem||!scriptTask||!['karaoke','button'].includes(scriptMode)||privateScript?.key===scriptKey)return;
    let active=true;
    void scriptAccess('read').then(({data})=>{if(active&&data.script?.length)setPrivateScript({key:scriptKey,lines:data.script});}).catch(()=>{});
    return()=>{active=false;};
  },[teacher,classMedia,e.m,scriptItem,scriptTask,scriptMode,scriptKey,privateScript?.key,scriptAccess]);
  useEffect(()=>{
    if(teacher||!classMedia||!e.m||!scriptItem||!scriptTask||scriptMode!=='after'||!e.playing||scriptSession?.key===scriptKey)return;
    let active=true;
    void scriptAccess('start').then(({data})=>{if(active&&data.session)setScriptSession({key:scriptKey,token:data.session});}).catch(()=>{});
    return()=>{active=false;};
  },[teacher,classMedia,e.m,scriptItem,scriptTask,scriptMode,scriptKey,e.playing,scriptSession,scriptAccess]);
  useEffect(()=>{
    if(teacher||!classMedia||!e.m||scriptMode!=='after'||e.ends===0||scriptSession?.key!==scriptKey||privateScript?.key===scriptKey)return;
    let active=true,timer:ReturnType<typeof setTimeout>|undefined;
    setScriptRecovery('Loading the script…');
    void scriptAccess('read',scriptSession.token).then(({data})=>{
      if(!active)return;
      if(data.script?.length){setPrivateScript({key:scriptKey,lines:data.script});setScriptRecovery('');}
      else if(data.waitMs){setScriptRecovery('We’re still loading the script.');timer=setTimeout(()=>setScriptRetry(n=>n+1),Math.max(1000,data.waitMs));}
      else setScriptRecovery('');
    }).catch(()=>{if(active)setScriptRecovery('We couldn’t load the script. Play it again to try once more.');});
    return()=>{active=false;if(timer)clearTimeout(timer);};
  },[teacher,classMedia,e.m,scriptMode,e.ends,scriptSession,scriptKey,privateScript?.key,scriptRetry,scriptAccess]);
  // Pause at the end of each line: for repeating after the speaker, or dictation.
  const said = useMemo(() => saidLines(lines, long), [lines, long]);
  const { lineStop, range, loop } = rules, setLineStop = (on: boolean) => rules.set({ lineStop: on });
  // Speakers: with A, B or names in the script, the teacher chooses whose lines are heard.
  const cast = [...new Set(lines.map((l) => l.who).filter(Boolean) as string[])];
  const [muted, setMutedState] = useState<string[]>(preset ?? []);
  useEffect(() => setMutedState(preset ?? []), [(preset ?? []).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMuted = (m: string[]) => (setMutedState(m), onMute?.(m));
  // What stops it and what it tells goes with the sound, so it holds while its player is out of sight.
  const tells = teaching ? mediaId : '', silent = muted.join('|');
  useLayoutEffect(() => { rules.set({ said, muted, tells, quietly: !!caught }); }, [rules, said, silent, tells, caught]); // eslint-disable-line react-hooks/exhaustive-deps
  const [big, setBig] = useBigPlay();
  useReplays(e, !teacher && !alike && plays === 0 && !e.video, itemId, taskId, classId, place);
  const count = usePlays(e, teacher ? 0 : plays, itemId, taskId, classId, place), used = plays > 0 && !teacher && count.spent, left = Math.max(0, count.left);
  // Live lessons: the class setting may have the teacher play sounds for everyone.
  const la = useLiveAudio();
  const waiting = !teacher && !la.mayPlay;
  // With a number of plays, in an exam, and while the teacher plays it, it is heard from start to end as it is.
  // The teacher plays it on their own device, and the class listens to that: it is the class’s moment here until this learner presses play.
  const inClass = useSyncExternalStore(onClassMedia, () => mediaInClass() === mediaId && within(classNow(), part)) && !teacher && !e.video && ((la.mode === 'teacher' && waiting) || (la.mode === 'self' && la.live && !!caught && !alike && !e.playing && !e.starting));
  const fixed = !teacher && (plays > 0 || alike || waiting || inClass), still = used || waiting || fixed;
  // “I didn’t catch that”, where the recording can’t go back: the teacher plays it for the class, or it has a number of plays.
  const uid = useContext(KeepPlays), answersIn = useContext(AnswersIn), own = useContext(OwnScreen);
  const mayMark = !!caught && !!classId && !classId.includes(':') && !teacher && !alike && !e.video && !!taskId && !!uid;
  const marks = useCaught(mayMark, itemId, taskId, classId, mediaId);
  // Only the teacher’s device plays: the row shows where it is, so there is a wave to mark.
  const shown = useMemo<Engine>(() => (inClass ? { ...e, on: onClassTime, now: classNow } : e), [inClass, e]);
  const catching = mayMark && (waiting || inClass || (fixed && !(answersIn === true || (answersIn === 'none' && used)))) ? { marks, now: shown.now } : undefined;
  if (e.sound) { e.sound.memo.caught = catching; e.sound.spent = used; e.sound.counted = plays > 0 && !teacher; }
  useEffect(() => { if (fixed && e.rate !== 1 && !e.sound?.apart) e.setRate(1); if (fixed && lineStop) rules.set({ lineStop: false }); }, [fixed, e.rate, lineStop]); // eslint-disable-line react-hooks/exhaustive-deps
  const stops = usePausePoints(e, !!pauses, part);
  const stopCard = pauses && stops.points.length > 0 && <PauseCard points={stops.points} open={stops.open} mediaId={mediaId} use={pauses} teacher={!!teacher} waiting={waiting} blocked={used} onPlayOn={stops.playOn} />;
  // The teacher plays a video for the class. (A sound follows by itself: sounds.ts.)
  const eRef = useRef(e);
  eRef.current = e;
  useEffect(() => {
    if (teacher || !e.video) return;
    const h = (ev: Event) => {
      const v = (ev as CustomEvent).detail as { k: string; media?: string; t?: number; playing?: boolean; at: number }, en = eRef.current;
      if (v.k !== 'media' || v.media !== mediaId) return;
      const target = (v.t ?? 0) + (v.playing ? (Date.now() - v.at) / 1000 : 0);
      if (!v.playing && en.playing) en.pause();
      if (Math.abs(en.now() - target) > 0.6) en.seek(target);
      if (!v.playing) en.rules.follow(v.t ?? -9);
      else if (!en.playing) en.play();
    };
    window.addEventListener('ll:live-play', h);
    return () => window.removeEventListener('ll:live-play', h);
  }, [mediaId, teacher, e.video]);
  // Closed until it is opened. “While it plays” shows the line being said, and all of it at a press.
  const spokenLine = scriptMode === 'karaoke' && lines.length > 0 && !e.video;
  const maySee = lines.length > 0 && (!!teacher || scriptMode === 'karaoke' || scriptMode === 'button' || (scriptMode === 'after' && e.ends > 0));
  // Before Play, and when the plays are used up, there is only the row.
  const lineOpen = spokenLine && !inline && (e.begun || e.playing || !!e.starting) && !used, showScript = maySee && !!open;
  const canToggleScript = maySee && (e.video ? scriptMode !== 'karaoke' || !!editing : !spokenLine || !!inline || !lineOpen);
  const sentences = useMemo(() => sentencesOf(maySee ? lines : [], e.duration || e.m?.duration || 0), [maySee, lines, e.duration, e.m?.duration]);
  const sayAgain = () => { e.seek(Math.max(e.from, againFrom(sentences, e.now()) ?? 0)); if (!e.playing) e.play(); };
  const keys = e.video ? undefined : playerKeys(e, still);
  const scriptMissing=!lines.length&&(editing||scriptMode==='karaoke'||scriptMode==='button'||open||(scriptMode==='after'&&e.ends>0));
  // A learner is told nothing when there is no script: it isn't theirs to add.
  const noScript=!teacher?'':e.video?'This video has no captions yet. Add them in Media Editor, then make the video again.':'This recording has no script yet. Make one in Media Editor.';
  const scriptStatus=scriptMissing&&(scriptRecovery||noScript)?<span className="mp-note" role="status">{scriptRecovery||noScript}{teacher&&scriptRecovery&&!scriptRecovery.startsWith('Loading')&&<button type="button" className="btn small-btn" onClick={()=>setScriptRetry(n=>n+1)}>Try again</button>}</span>:null;
  // A learner can't check a file or its address: only try it again.
  const problem = e.broken && !teacher ? <>We couldn’t play the recording. Check your connection and try again. <button type="button" className="btn small-btn" onClick={e.retry}>Try again</button></> : e.error;
  if (e.m === undefined) return inline ? <span className="mp mp-wait" /> : <div className="mp mp-wait" />;
  if (e.coming) return <SoundComing classId={classId} mediaId={mediaId} m={e.coming} teacher={!!teacher} inline={inline} />;
  if (e.m === null) return inline ? <span className="mp mp-missing">This sound or video is no longer in this class.</span> : <div className="mp mp-missing">This sound or video is no longer in this class.</div>;
  const name = title || e.m.title || (e.video ? 'Video' : 'Listening');
  // Only phrasing elements here, so a video remains valid inside a paragraph or dialogue line.
  if (inline && e.video) return <span className="mp mp-inline is-video vs-host">
    <VideoStage e={e} problem={problem} lines={lines} title={name} locked={used || waiting} inline lineStop={lineStop} onLineStop={setLineStop} />
    {waiting && <span className="mp-note">Your teacher plays this for the class.</span>}
    {plays>0&&<span className="mp-note">{used?'No plays left':!teacher&&!left?'Last play':teacher?tr(`Learners: ${plays===1?'1 play':plays+' plays'}`):`${left} ${left===1?'play':'plays'} left`}</span>}
    {scriptStatus}
  </span>;
  // A row has the wave once it has been played, and keeps it: it goes back to its name only when it is somewhere new.
  const started = e.begun || e.playing || !!e.starting || inClass;
  const tools: RowTools = {
    big: teaching && !inline ? { on: big, set: setBig } : undefined,
    fixed,
    again: !fixed && sentences.length ? sayAgain : undefined,
    caught: catching,
    lineStop: said.length > 1 ? { on: lineStop, set: setLineStop } : undefined,
    cast: teacher && cast.length > 1 ? { names: cast, muted, set: setMuted } : undefined,
    script: canToggleScript ? { open: showScript, toggle: () => setOpen(!showScript) } : undefined,
  };
  const ticks = stops.points.length > 0 && <PauseTicks points={stops.points} from={e.from} duration={(e.to ?? long) - e.from} open={stops.open} onShow={stops.show} />;
  const dots = mayMark && marks.list.length > 0 && <CaughtDots marks={marks} part={part} from={e.from} duration={(e.to ?? long) - e.from} />;
  const wave = <RowWave e={shown} classId={classId} mediaId={mediaId} lines={teacher && !inline ? lines : undefined} locked={still} range={teacher ? range : null} onRange={teacher && !inline ? (r) => rules.set({ range: r }) : undefined}>{ticks}{dots}</RowWave>;
  const playsLeft = plays > 0 ? (teacher ? tr(`Learners: ${plays === 1 ? '1 play' : plays + ' plays'}`) : !left ? (used ? 'No plays left' : 'Last play') : `${left} ${left === 1 ? 'play' : 'plays'} left`) : undefined;
  const selected = range && <>
    <button type="button" className={'mp-b mp-loop' + (loop ? ' on' : '')} onClick={() => rules.set({ loop: !loop })} aria-pressed={loop} aria-label="Loop the selected part" data-tip={loop ? 'Looping the selected part' : 'Loop the selected part'}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l3 3-3 3" /><path d="M4 11V9a4 4 0 0 1 4-4h12" /><path d="M7 22l-3-3 3-3" /><path d="M20 13v2a4 4 0 0 1-4 4H4" /></svg>
    </button>
    <button type="button" className="mp-b mp-clear" onClick={() => rules.set({ range: null })} aria-label="Clear the selection" data-tip="Clear the selection">×</button>
  </>;
  const ready = teaching && !e.playing && !e.starting && <ClassReady media={mediaId} />;
  const seekLine = still ? undefined : (t: number) => { e.seek(t); if (!e.playing) e.play(); };
  if (inline) return <span ref={root} data-sound={place} className="mp mp-inline" onKeyDown={keys} role="group" aria-label={name} data-on={started || undefined}>
    <SlimRow inline e={shown} name={name} tools={tools} locked={used || waiting} started={started} wave={wave} inside={showScript && <Follow e={e} lines={lines} onSeek={seekLine} />} />
    {playsLeft && <span className="mp-plays">{playsLeft}</span>}
    {spokenLine && e.playing && <FloatBy className="mp-cap" role="group" label="Script"><LineNow e={e} lines={lines} /></FloatBy>}
    {waiting && <span className="mp-note">Your teacher plays this for the class.</span>}
    {stopCard}
    {e.error && <span className="mp-error">{problem}</span>}
    {scriptStatus}
  </span>;

  return (
    <div ref={root as RefObject<HTMLDivElement>} data-sound={place} className={'mp' + (e.video ? ' is-video vs-host' : '') + (bare ? ' bare' : '')} onKeyDown={keys} role="group" aria-label={name} data-on={started || undefined} data-line={lineOpen || undefined} data-big={(teaching && big && !e.video) || undefined}>
      {e.video ? <>
        <VideoStage e={e} problem={problem} lines={lines} title={name} locked={used || waiting} lineStop={lineStop} onLineStop={setLineStop} />
        {(plays > 0 || extra) && <div className="mp-head"><span className="mp-title">{name}</span>{playsLeft && <span className="mp-plays">{playsLeft}</span>}{extra}</div>}
        {teacher && cast.length > 1 && (
          <span className="mp-speakers vs-speakers" role="group" aria-label="Speakers heard">
            <span className="hint">Heard:</span>
            {cast.map((w) => {
              const on = !muted.includes(w);
              return <button key={w} type="button" className="mp-spk" aria-pressed={on} onClick={() => setMuted(on ? [...muted, w] : muted.filter((x) => x !== w))}>{w}</button>;
            })}
          </span>
        )}
      </> : <SlimRow e={shown} name={name} onPage={bare} tools={tools} locked={used || waiting} started={started} wave={wave} plays={playsLeft} left={<>{ready}{extra}</>} extra={selected} />}
      {lineOpen && <LineNow e={e} lines={lines} open={!!open} onOpen={() => setOpen(!open)} canPress={!!seekLine} />}
      {waiting && <span className="mp-note mp-live-note">{la.mode === 'together' ? tr('Your teacher plays this recording. You’ll hear it here when they press play.') : tr('Your teacher plays this for the class.')}{la.mode === 'together' && <GetReady />}</span>}
      {catching && started && <CatchNote marks={marks} />}
      {stopCard}
      {mayMark && !waiting && !inClass && (answersIn === true || (answersIn === 'none' && (!fixed || used))) && <CaughtReview marks={marks} e={e} part={part} sentences={sentences} />}
      {teaching && caught && !e.video && own && taskId && <MissedNow classId={classId} taskId={taskId} media={mediaId} part={part} since={own.since} />}
      {e.error && !e.video && <p className="mp-error">{problem}</p>}
      {showScript && (
        <>
          {editing && scriptMode !== 'karaoke' && <span className="mp-note mp-for">{scriptMode === 'none' ? 'Script: learners don’t see it' : scriptMode === 'after' ? tr('Script: learners see it after listening') : tr('Script: learners open it with a button')}</span>}
          <Follow e={e} lines={lines} onSeek={seekLine} />
        </>
      )}
      {teacher && <NotUpYet classId={classId} mediaId={mediaId} />}
      {scriptStatus}
      {e.video && canToggleScript && (
        <button type="button" className="mp-script-btn" aria-expanded={!!showScript} onClick={() => setOpen(!showScript)}>
          {showScript ? 'Hide the script' : 'Show the script'}
        </button>
      )}
      {!teacher && scriptMode === 'after' && lines.length > 0 && e.ends === 0 && <span className="mp-note">The script appears when you’ve listened to the end.</span>}
      {below && <Below e={e}>{below}</Below>}
    </div>
  );
}

/** The same player for a sound that is only an address: a link, a file on this device. null: it is on its way. */
export function SoundPlayer({ url, title, duration, script, begin, id }: { url: string | null; title: string; duration?: number; script?: ScriptLine[]; begin?: boolean; /** Names it when its address changes with every visit. */ id?: string }) {
  const m = useMemo<Manifest | undefined>(() => (url ? { kind: 'link', url, size: 0, title, duration, script } : undefined), [url, title, duration, script]);
  return m ? <MediaPlayer classId="" mediaId={id ?? m.url!} manifest={m} title={title} scriptMode={script?.length ? 'button' : 'none'} begin={begin} /> : <div className="mp mp-wait" />;
}
