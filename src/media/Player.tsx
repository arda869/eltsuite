import { NSelect } from '../components/Select';
import { VideoStage } from './VideoStage';
import {getFunctions,httpsCallable} from 'firebase/functions';
import {app} from '../lib/firebase';
import { tr } from '../lib/terms';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { loadManifest, loadTeacherManifest, soundUrl, useManifest, youTubeId, type Manifest, type ScriptLine } from '../lib/archive';
import { expandSavedSongScript } from '../lib/songScript';
import { UiIcon } from '../components/UiIcon';
import { FloatBy } from '../components/FloatBy';
import { decodeSound, fmtTime, peaks as peaksOf, toMono } from '../lib/sound';
import { broadcast, useLiveAudio } from '../lib/liveAudio';
import { NotUpYet, SoundComing } from './SoundComing';
import { PauseCard, PauseTicks, usePausePoints, type PauseUse } from './PausePoints';

// Playing sound and video: a stored recording, a sound or video file on the web, or YouTube.
// One engine drives all three, so the karaoke script can follow any of them.

/* eslint-disable @typescript-eslint/no-explicit-any */
declare global {
  interface Window {
    YT?: any;
    onYouTubeIframeAPIReady?: () => void;
  }
}
let ytLoading: Promise<any> | null = null;
function loadYouTube(): Promise<any> {
  if (!ytLoading)
    ytLoading = new Promise((res) => {
      if (window.YT?.Player) return res(window.YT);
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        res(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      document.head.appendChild(s);
    });
  return ytLoading;
}

export const isVideoUrl = (u = '') => !!youTubeId(u) || /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(u);
export const mediaIsVideo = (m?: Manifest | null) => !!m && (m.kind === 'link' ? !!m.video || isVideoUrl(m.url) : !!m.video);

export type Engine = { vocalsOn?:boolean;setVocalsOn?:(on:boolean)=>void;
  duck: (quiet: boolean) => void;
  volume: number;
  setVolume: (v: number) => void;
  broken?: boolean; // the file itself couldn't be loaded; retry asks for it again
  retry?: () => void;
  coming?: Manifest; // it is in the lesson and still on its way up
  m: Manifest | null | undefined;
  ready: boolean;
  playing: boolean;
  time: number;
  duration: number;
  ends: number; // how many times it has been played to the end
  error: string;
  video: boolean;
  host: (el: HTMLElement | null) => void; // where a video is shown
  play: () => void;
  pause: () => void;
  seek: (t: number) => void;
  rate: number;
  setRate: (r: number) => void;
  // Sound off for now, without changing the volume setting; the video element itself (not YouTube).
  muted?: boolean;
  setMuted?: (m: boolean) => void;
  media?: () => HTMLMediaElement | null;
};

export function useEngine(classId: string, mediaId: string, given?: Manifest | null): Engine {
  const live = useManifest(given !== undefined ? '' : classId, given !== undefined ? '' : mediaId);
  const known = given !== undefined ? given : live, coming = known?.coming ? known : undefined;
  const m = coming ? null : known;
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [ends, setEnds] = useState(0);
  const [error, setError] = useState('');
  // The file itself didn't load, and how many times it was asked for again.
  const [broken, setBroken] = useState(false), [tries, setTries] = useState(0);
  const retry = () => { setError(''); setBroken(false); setTries((n) => n + 1); };
  const [rate, setRateState] = useState(1);
  const rateRef = useRef(1);
  const [hostEl, setHostEl] = useState<HTMLElement | null>(null);
  const el = useRef<HTMLMediaElement | null>(null);
  const yt = useRef<any>(null);
  const url = m?.kind === 'link' ? m.url ?? '' : '';
  const ytId = youTubeId(url);
  const video = mediaIsVideo(m);
  const stored = m?.kind === 'audio';
  const [vocalsOn,setVocalsOn]=useState(true);const switchPosition=useRef<{time:number;playing:boolean}|null>(null);
  const chooseVocals=(on:boolean)=>{setError('');if(el.current)switchPosition.current={time:el.current.currentTime,playing:!el.current.paused};setReady(false);setVocalsOn(on);};
  useEffect(()=>{setVocalsOn(!m?.stems?.vocalsOff);switchPosition.current=null;},[classId,mediaId,m?.stems?.vocalsOff]);

  // The teacher replaced it: what was said about the old one no longer counts.
  useEffect(() => { setError(''); setBroken(false); }, [m?.v]);
  // A sound or video element (stored sound, or a file on the web).
  useEffect(() => {
    if (!m || ytId) return;
    if (video && !hostEl) return;
    let cancelled = false;
    const media: HTMLMediaElement = video ? document.createElement('video') : new Audio();
    media.preload = 'metadata';
    // A new sound starts at the speed on the button (loading a file goes back to the default one).
    media.defaultPlaybackRate = media.playbackRate = rateRef.current;
    if (media instanceof HTMLVideoElement) {
      media.playsInline = true;
      media.className = 'mp-video';
      hostEl?.appendChild(media);
    }
    el.current = media;
    let raf = 0;
    const tick = () => {
      setTime(media.currentTime);
      raf = requestAnimationFrame(tick);
    };
    media.onloadedmetadata = () => {
      if (Number.isFinite(media.duration)) setDuration(media.duration);
      setReady(true);
      const prior=switchPosition.current;if(prior){switchPosition.current=null;media.currentTime=Math.min(prior.time,media.duration||prior.time);if(prior.playing)void media.play().catch(()=>setError('Press play to start the track again.'));}
    };
    media.oncanplay = () => setReady(true);
    // A page in the background gets no animation frames, but the sound plays on.
    media.ontimeupdate = () => { if (document.hidden && !media.paused) setTime(media.currentTime); };
    // A voice note in a chat and this never play at once.
    const other = (e: Event) => { if ((e as CustomEvent).detail === 'voice') media.pause(); };
    window.addEventListener('elt:sound', other);
    media.onplay = () => {
      window.dispatchEvent(new CustomEvent('elt:sound', { detail: 'player' }));
      setPlaying(true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    media.onpause = () => {
      setPlaying(false);
      cancelAnimationFrame(raf);
      setTime(media.currentTime);
    };
    media.onended = () => setEnds((n) => n + 1);
    media.onerror = () => {setBroken(vocalsOn);setError(!vocalsOn?'The backing track isn’t available right now. You still have the original song.':stored?'We couldn’t open this recording.':'We couldn’t play this file. Check the address.');if(!vocalsOn)setVocalsOn(true);};
    (stored ? (!vocalsOn&&m.stems?loadManifest(classId,m.stems.instrumental).then(stem=>{if(!stem)throw Error('missing stem');return soundUrl(classId,m.stems!.instrumental,stem);}):soundUrl(classId, mediaId, m)) : Promise.resolve(url)).then(
      (src) => {
        if (cancelled) return;
        media.src = src;
        if (m.duration) setDuration(m.duration);
      },
      () => {setBroken(vocalsOn);setError(!vocalsOn?'The backing track isn’t available right now. You still have the original song.':'We couldn’t open this recording.');if(!vocalsOn)setVocalsOn(true);},
    );
    return () => {
      cancelled = true;
      window.removeEventListener('elt:sound', other);
      cancelAnimationFrame(raf);
      media.pause();
      media.removeAttribute('src');
      media.load();
      media.remove();
      el.current = null;
      setReady(false);
      setPlaying(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [m?.kind, m?.parts, m?.v, m?.stems?.instrumental, vocalsOn, url, ytId, video, hostEl, classId, mediaId, tries]);

  // YouTube.
  useEffect(() => {
    if (!ytId || !hostEl) return;
    let cancelled = false;
    let poll = 0;
    const box = document.createElement('div');
    hostEl.appendChild(box);
    loadYouTube().then((YT) => {
      if (cancelled) return;
      yt.current = new YT.Player(box, {
        videoId: ytId,
        // Our own controls sit on the picture, so YouTube's are hidden.
        playerVars: { rel: 0, modestbranding: 1, playsinline: 1, controls: 0, disablekb: 1, iv_load_policy: 3, fs: 0 },
        events: {
          onReady: (e: any) => {
            setReady(true);
            if (rateRef.current !== 1) e.target.setPlaybackRate?.(rateRef.current);
            setDuration(e.target.getDuration?.() || 0);
          },
          onStateChange: (e: any) => {
            const p = e.data === YT.PlayerState.PLAYING;
            setPlaying(p);
            window.clearInterval(poll);
            if (p) poll = window.setInterval(() => setTime(yt.current?.getCurrentTime?.() ?? 0), 100);
            if (e.data === YT.PlayerState.ENDED) setEnds((n) => n + 1);
            const d = yt.current?.getDuration?.();
            if (d) setDuration(d);
          },
          onError: () => setError('This video can’t play here. It may be private, or blocked from other sites.'),
        },
      });
    });
    return () => {
      cancelled = true;
      window.clearInterval(poll);
      try {
        yt.current?.destroy?.();
      } catch {
        /* already gone */
      }
      yt.current = null;
      box.remove();
      setReady(false);
      setPlaying(false);
    };
  }, [ytId, hostEl]);

  const play = useCallback(() => {
    if (yt.current) yt.current.playVideo?.();
    else el.current?.play().catch(() => {});
  }, []);
  const pause = useCallback(() => {
    if (yt.current) yt.current.pauseVideo?.();
    else el.current?.pause();
  }, []);
  const seek = useCallback((t: number) => {
    setTime(t);
    if (yt.current) yt.current.seekTo?.(t, true);
    else if (el.current) el.current.currentTime = t;
  }, []);
  const setRate = useCallback((r: number) => {
    setRateState(r);
    rateRef.current = r;
    if (yt.current) yt.current.setPlaybackRate?.(r);
    else if (el.current) el.current.defaultPlaybackRate = el.current.playbackRate = r;
  }, []);
  // Volume, remembered on this device for every player.
  const [volume, setVolumeState] = useState(() => {
    try {
      const v = Number(localStorage.getItem('ll.volume'));
      return v > 0 && v <= 1 ? v : 1;
    } catch {
      return 1;
    }
  });
  const setVolume = useCallback((v: number) => {
    setVolumeState(v);
    try {
      localStorage.setItem('ll.volume', String(v));
    } catch {
      /* fine */
    }
    const out = mutedRef.current || duckedRef.current ? 0 : v;
    if (yt.current) yt.current.setVolume?.(Math.round(out * 100));
    else if (el.current) el.current.volume = out;
  }, []);
  useEffect(() => {
    const out = mutedRef.current || duckedRef.current ? 0 : volume;
    if (el.current) el.current.volume = out;
    else if (yt.current) yt.current.setVolume?.(Math.round(out * 100));
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
  // Silent for a moment without changing the volume setting (a speaker who is switched off).
  const volRef = useRef(volume);
  volRef.current = volume;
  const [muted, setMutedState] = useState(false);
  const mutedRef = useRef(false);
  const duckedRef = useRef(false);
  const duck = useCallback((quiet: boolean) => {
    duckedRef.current = quiet;
    const v = quiet || mutedRef.current ? 0 : volRef.current;
    if (yt.current) yt.current.setVolume?.(Math.round(v * 100));
    else if (el.current && el.current.volume !== v) el.current.volume = v;
  }, []);
  const setMuted = useCallback((on: boolean) => {
    mutedRef.current = on;
    setMutedState(on);
    const v = on || duckedRef.current ? 0 : volRef.current;
    if (yt.current) yt.current.setVolume?.(Math.round(v * 100));
    else if (el.current) el.current.volume = v;
  }, []);
  const media = useCallback(() => el.current, []);
  const host = useCallback((h: HTMLElement | null) => setHostEl(h), []);
  return { vocalsOn,setVocalsOn:chooseVocals,m, coming, ready, playing, time, duration, ends, error, broken, retry, video, host, play, pause, seek, rate, setRate, volume, setVolume, duck, muted, setMuted, media };
}

// ------------------------------------------------------------------ the sound wave

// The shape of the sound, for seeing where each line starts. YouTube does not share its sound,
// so YouTube videos get a plain timeline.
const waveCache = new Map<string, Promise<Float32Array | null>>();
export function useWave(classId: string, mediaId: string, m: Manifest | null | undefined): Float32Array | null | false {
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
          .then((b) => decodeSound(b))
          .then((b) => {
            const p = peaksOf(toMono(b), 900);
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

// The wave (or a timeline) with a numbered mark where each line starts. Marks can be dragged.
export function Wave({ wave, duration, time, lines, onSeek, onMove, height = 54, range, onRange }: { wave: Float32Array | null | false; duration: number; time: number; lines?: ScriptLine[]; onSeek?: (t: number) => void; onMove?: (i: number, t: number) => void; height?: number; range?: { a: number; b: number } | null; onRange?: (r: { a: number; b: number } | null) => void }) {
  const sel0 = useRef<{ x: number; t: number; moved: boolean } | null>(null);
  const box = useRef<HTMLDivElement>(null);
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
  const p = duration ? Math.min(1, Math.max(0, time / duration)) : 0;
  const at = (clientX: number) => {
    const r = box.current!.getBoundingClientRect();
    return Math.max(0, Math.min(duration, ((clientX - r.left) / r.width) * duration));
  };
  return (
    <div
      className={'wv' + (wave ? '' : ' plain') + (wave === null ? ' loading' : '')}
      ref={box}
      style={{ height: wave ? height : 18 }}
      role="slider"
      tabIndex={0}
      aria-label="Position"
      aria-valuemin={0}
      aria-valuemax={Math.round(duration)}
      aria-valuenow={Math.round(time)}
      onKeyDown={(ev) => {
        const step = ev.key === 'ArrowLeft' ? -5 : ev.key === 'ArrowRight' ? 5 : 0;
        if (!step || !duration) return;
        ev.preventDefault();
        onSeek?.(Math.max(0, Math.min(duration, time + step)));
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
      {range && duration > 0 && <span className="wv-range" style={{ left: `${(range.a / duration) * 100}%`, width: `${((range.b - range.a) / duration) * 100}%` }} />}
      <span className="wv-head" style={{ left: `${p * 100}%` }} />
      {duration > 0 &&
        (lines ?? []).map((l, i) =>
          l.t === null ? null : (
            <span
              key={i}
              className={'wv-mark' + (onMove ? ' movable' : '')}
              style={{ left: `${(l.t / duration) * 100}%` }}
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
    </div>
  );
}

// ------------------------------------------------------------------ karaoke

// Each line lights up while it is spoken, and the box keeps it in view.
export function Karaoke({ lines, time, duration, onSeek, big }: { lines: ScriptLine[]; time: number; duration: number; onSeek?: (t: number) => void; big?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const timed = lines.some((l) => l.t !== null);
  const cast = [...new Set(lines.map((l) => l.who).filter(Boolean) as string[])];
  // A listener’s “mm” inside somebody else’s line lights up beside it: the line goes on.
  let now = -1, until = -1;
  const inside = lines.map((l) => { if (l.t === null || l.e === undefined) return false; const is = l.e <= until; until = Math.max(until, l.e); return is; });
  if (timed) lines.forEach((l, i) => l.t !== null && l.t <= time + 0.05 && !inside[i] && (now = i));
  void duration;
  useLayoutEffect(() => {
    const b = box.current;
    const row = b?.querySelector<HTMLElement>('.kl-line.now');
    if (!b || !row) return;
    const top = row.offsetTop - b.clientHeight * 0.35;
    if (Math.abs(b.scrollTop - top) > 4) b.scrollTo({ top, behavior: 'smooth' });
  }, [now]);
  return (
    <div className={'kl' + (big ? ' big' : '') + (timed ? ' timed' : '')} ref={box} role="group" aria-label="Script" tabIndex={big ? undefined : 0}>
      {lines.map((l, i) => {
        const state = !timed ? '' : i === now || (inside[i] && l.t! <= time + 0.05 && l.e! > time) ? ' now' : i < now ? ' past' : '';
        const words: ReactNode = l.text; // the line lights up as a whole: word timing inside a line is only a guess
        return (
          // Not a <p>: a lesson's own paragraph spacing would open the lines up again.
          <div key={i} className={'kl-line' + state + (onSeek && l.t !== null ? ' seekable' : '') + (l.who ? ' has-who' : '')} onClick={() => onSeek && l.t !== null && onSeek(l.t)}>
            {l.who && <b className={'kl-who sp' + (cast.indexOf(l.who) % 4)}>{l.who}</b>}
            {words}
          </div>
        );
      })}
    </div>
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

const PlayIcon = ({ playing }: { playing: boolean }) =>
  playing ? (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="6" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
      <rect x="14" y="5" width="4" height="14" rx="1.2" fill="currentColor" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.4-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" fill="currentColor" />
    </svg>
  );

// Play, the sound wave as the bar (click or drag it to move), the time and the speed.
export function Transport({ e, locked, compact, children, tools }: { e: Engine; locked?: boolean; compact?: boolean; children?: ReactNode; tools?: ReactNode }) {
  const d = e.duration || e.m?.duration || 0;
  return (
    <div className={'mp-bar' + (compact ? ' compact' : '')}>
      <button type="button" className="mp-play" onClick={() => (e.playing ? e.pause() : e.play())} disabled={(!e.ready && !e.video) || (locked && !e.playing)} aria-label={e.playing ? 'Pause' : 'Play'}>
        <PlayIcon playing={e.playing} />
      </button>
      <span className="mp-wave">{children}</span>
      <span className="mp-time">
        {fmtTime(e.time)}
        <span> / {fmtTime(d)}</span>
      </span>
      {e.m?.stems&&<button type="button" className="btn small-btn" aria-pressed={e.vocalsOn} disabled={!e.ready} onClick={()=>e.setVocalsOn?.(!e.vocalsOn)}>{e.vocalsOn?'Vocals on':'Vocals off · sing-along'}</button>}
      {tools}
      <VolumeMenu volume={e.volume} onVolume={e.setVolume} />
      <SpeedMenu rate={e.rate} onRate={e.setRate} />
    </div>
  );
}

function VolumeMenu({ volume, onVolume }: { volume: number; onVolume: (v: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  const before = useRef(1);
  useEffect(() => {
    if (!open) return;
    const close = (ev: MouseEvent) => ref.current && !ref.current.contains(ev.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  const waves = volume === 0 ? 0 : volume < 0.5 ? 1 : 2;
  return (
    <span className="mp-speed mp-vol" ref={ref}>
      <button type="button" className={'mp-rate mp-vol-btn' + (volume < 1 ? ' on' : '')} onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open} aria-label={`Volume ${Math.round(volume * 100)}%`} data-tip="Volume">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z" fill="currentColor" fillOpacity=".15" />
          {waves === 0 ? <path d="M16 9.5l5 5M21 9.5l-5 5" /> : <path d="M15.5 9.5a3.5 3.5 0 0 1 0 5" />}
          {waves === 2 && <path d="M18 7a7 7 0 0 1 0 10" />}
        </svg>
      </button>
      {open && (
        <FloatBy className="mp-speed-menu mp-vol-menu" role="dialog" label="Volume">
          <span className="mp-speed-head">Volume</span>
          <span className="mp-vol-row">
            <button type="button" className="mp-vol-mute" onClick={() => (volume > 0 ? ((before.current = volume), onVolume(0)) : onVolume(before.current || 1))}>
              {volume > 0 ? 'Mute' : 'Sound on'}
            </button>
            <input type="range" min={0} max={1} step={0.05} value={volume} onChange={(ev) => onVolume(Number(ev.target.value))} aria-label="Volume" />
            <b>{Math.round(volume * 100)}%</b>
          </span>
        </FloatBy>
      )}
    </span>
  );
}

export const SPEEDS = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2];
const speedLabel = (r: number) => (r === 1 ? '1×' : `${r}×`);
function SpeedMenu({ rate, onRate }: { rate: number; onRate: (r: number) => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (ev: MouseEvent) => ref.current && !ref.current.contains(ev.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);
  return (
    <span className="mp-speed" ref={ref}>
      <button type="button" className={'mp-rate' + (rate !== 1 ? ' on' : '')} onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open} aria-label={`Speed ${speedLabel(rate)}`} data-tip="Speed">
        {speedLabel(rate)}
      </button>
      {open && (
        <FloatBy className="mp-speed-menu" role="menu">
          <span className="mp-speed-head">Speed</span>
          {SPEEDS.map((r) => (
            <button
              key={r}
              type="button"
              role="menuitemradio"
              aria-checked={r === rate}
              className={r === rate ? 'on' : ''}
              onClick={() => {
                onRate(r);
                setOpen(false);
              }}
            >
              {r === 1 ? 'Normal' : speedLabel(r)}
            </button>
          ))}
        </FloatBy>
      )}
    </span>
  );
}

function PlayerWave({ e, classId, mediaId, lines, locked, range, onRange }: { e: Engine; classId: string; mediaId: string; lines?: ScriptLine[]; locked?: boolean; range?: { a: number; b: number } | null; onRange?: (r: { a: number; b: number } | null) => void }) {
  const wave = useWave(classId, mediaId, e.m);
  return <Wave wave={wave} duration={e.duration || e.m?.duration || 0} time={e.time} lines={lines} onSeek={locked ? undefined : e.seek} height={40} range={range} onRange={onRange} />;
}

// teacher: the lesson editor (everything shows). teaching: the teaching screen, which the class may
// see, so the script follows the setting and the teacher opens it with a button.
export function MediaPlayer({ classId, mediaId, itemId, taskId, qrGrant, title, scriptMode = 'karaoke', plays = 0, teacher: editing, teaching, manifest, extra, bare, mute: preset, onMute, below, inline, active = true, pauses, press = 0, onPlay }: { /** Counts up each time something outside it asks it to play. */ press?: number; /** It has started to play. */ onPlay?: () => void; /** Stop at the pause points: only the player in a task. */ pauses?: PauseUse; classId: string; mediaId: string; itemId?: string; taskId?: string; qrGrant?: string; title?: string; scriptMode?: ScriptMode; plays?: number; teacher?: boolean; teaching?: boolean; manifest?: Manifest | null; extra?: ReactNode; bare?: boolean; mute?: string[]; onMute?: (m: string[]) => void; below?: (e: Engine) => ReactNode; inline?:boolean; active?:boolean }) {
  const teacher = editing || teaching;
  const e = useEngine(classId, mediaId, manifest);
  useEffect(() => { if (!active) e.pause(); }, [active]);
  // A press before the sound is here plays it when it is. A new sound doesn't start by itself for an old press.
  const answered = useRef(press);
  useEffect(() => { if (press !== answered.current && e.ready) { answered.current = press; e.play(); } }, [press, e.ready]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (e.playing) onPlay?.(); }, [e.playing]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<boolean|null>(null);
  const [scriptRecovery,setScriptRecovery]=useState(''),[scriptRetry,setScriptRetry]=useState(0);
  const [privateScript,setPrivateScript]=useState<{key:string;lines:ScriptLine[]}|null>(null);
  const [scriptSession,setScriptSession]=useState<{key:string;token:string}|null>(null);
  const scriptKey=[classId,mediaId,itemId||'',taskId||'',qrGrant||'',teacher?'teacher':scriptMode].join('/');
  const classMedia=!!classId&&!classId.includes(':');
  useLayoutEffect(()=>setOpen(null),[classId,mediaId,scriptMode,editing,teaching]);
  const script=(teacher||!classMedia)&&e.m?.script?.length?e.m.script:privateScript?.key===scriptKey?privateScript.lines:[];
  const lines = (e.m?.stems ? expandSavedSongScript(script, e.m.duration || e.duration || 0).map(line => ({ ...line, who: undefined })) : script).filter((l) => l.text.trim());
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
    }).catch(error=>{if(active)setScriptRecovery(error.message||'We couldn’t load the script. Try again or add it in Media Editor.');});
    return()=>{active=false;};
  },[classId,mediaId,teacher,editing,scriptMode,!!e.m,e.m?.aiGenerated,open,scriptRetry,scriptKey,classMedia]); // eslint-disable-line react-hooks/exhaustive-deps
  const scriptAccess=useCallback((action:'read'|'start',session='')=>httpsCallable<{classId:string;mediaId:string;itemId?:string;taskId?:string;action:string;session:string;grant?:string},{mode:string;script?:ScriptLine[];session?:string;waitMs?:number}>(getFunctions(app,'us-central1'),'mediaScriptAccess')({classId,mediaId,itemId,taskId,action,session,grant:qrGrant}),[classId,mediaId,itemId,taskId,qrGrant]);
  // The server reads the mode saved in the task. A changed URL or a changed React prop
  // cannot turn a Hidden or After listening script into an immediately readable one.
  useEffect(()=>{
    if(teacher||!classMedia||!e.m||!itemId||!taskId||!['karaoke','button'].includes(scriptMode)||privateScript?.key===scriptKey)return;
    let active=true;
    void scriptAccess('read').then(({data})=>{if(active&&data.script?.length)setPrivateScript({key:scriptKey,lines:data.script});}).catch(()=>{});
    return()=>{active=false;};
  },[teacher,classMedia,e.m,itemId,taskId,scriptMode,scriptKey,privateScript?.key,scriptAccess]);
  useEffect(()=>{
    if(teacher||!classMedia||!e.m||!itemId||!taskId||scriptMode!=='after'||!e.playing||scriptSession?.key===scriptKey)return;
    let active=true;
    void scriptAccess('start').then(({data})=>{if(active&&data.session)setScriptSession({key:scriptKey,token:data.session});}).catch(()=>{});
    return()=>{active=false;};
  },[teacher,classMedia,e.m,itemId,taskId,scriptMode,scriptKey,e.playing,scriptSession,scriptAccess]);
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
  const [lineStop, setLineStop] = useState(false);
  const timed = lines.filter((l) => l.t !== null).map((l) => l.t as number).sort((a, b) => a - b);
  const stopAt = useRef<number | null>(null);
  useEffect(() => {
    if (!e.playing) return void (stopAt.current = null);
    if (stopAt.current === null) stopAt.current = timed.find((t) => t > e.time + 0.15) ?? null;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.playing]);
  useEffect(() => {
    if (!lineStop || !e.playing || stopAt.current === null) return;
    if (e.time >= stopAt.current - 0.05) {
      const t = stopAt.current;
      stopAt.current = null;
      e.pause();
      e.seek(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.time, lineStop]);
  // A part selected on the wave (teachers): play it, stop at its end or loop it.
  const [range, setRange] = useState<{ a: number; b: number } | null>(null);
  const [loop, setLoop] = useState(false);
  useEffect(() => {
    if (!range || !e.playing) return;
    if (e.time >= range.b) {
      if (loop) e.seek(range.a);
      else (e.pause(), e.seek(range.a));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.time, range, loop]);
  useEffect(() => {
    if (e.playing && range && (e.time < range.a - 0.05 || e.time >= range.b - 0.05)) e.seek(range.a);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.playing]);
  // Speakers: with A, B or names in the script, the teacher chooses whose lines are heard.
  const cast = [...new Set(lines.map((l) => l.who).filter(Boolean) as string[])];
  const [muted, setMutedState] = useState<string[]>(preset ?? []);
  useEffect(() => setMutedState(preset ?? []), [(preset ?? []).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const setMuted = (m: string[]) => (setMutedState(m), onMute?.(m));
  const spans = useMemo(() => {
    const ts = lines.filter((l) => l.t !== null).sort((a, b) => (a.t as number) - (b.t as number));
    // One inside somebody else’s line isn’t taken out: the line would lose its words.
    let until = -1;
    return ts.map((l, i) => ({ who: l.who, a: l.t as number, b: l.e ?? (ts[i + 1]?.t as number | undefined) ?? Infinity })).filter((x) => { const inside = x.b <= until; if (x.b < Infinity) until = Math.max(until, x.b); return !inside; });
  }, [lines]);
  useEffect(() => {
    if (!muted.length) return void e.duck(false);
    const quiet = spans.some((x) => x.who && muted.includes(x.who) && e.time >= x.a - 0.02 && e.time < x.b);
    e.duck(quiet);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.time, muted, spans]);
  const used = plays > 0 && !teacher && e.ends >= plays && !e.playing;
  // Live lessons: the class setting may have the teacher play sounds for everyone.
  const la = useLiveAudio();
  const waiting = !teacher && !la.mayPlay;
  const stops = usePausePoints(e, mediaId, !!pauses, !teacher);
  const stopCard = pauses && stops.points.length > 0 && <PauseCard points={stops.points} open={stops.open} mediaId={mediaId} use={pauses} teacher={!!teacher} waiting={waiting} blocked={used} onPlayOn={stops.playOn} />;
  const timeRef = useRef(0);
  timeRef.current = e.time;
  useEffect(() => {
    if (!teaching) return;
    broadcast({ k: 'media', media: mediaId, t: timeRef.current, playing: e.playing });
    if (!e.playing) return;
    const iv = window.setInterval(() => broadcast({ k: 'media', media: mediaId, t: timeRef.current, playing: true }), 4000);
    return () => window.clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [e.playing, teaching, mediaId]);
  const eRef = useRef(e);
  eRef.current = e;
  useEffect(() => {
    if (teacher) return;
    const h = (ev: Event) => {
      const v = (ev as CustomEvent).detail as { k: string; media?: string; t?: number; playing?: boolean; at: number };
      if (v.k !== 'media' || v.media !== mediaId) return;
      const en = eRef.current;
      const target = (v.t ?? 0) + (v.playing ? (Date.now() - v.at) / 1000 : 0);
      if (Math.abs(timeRef.current - target) > 0.6) en.seek(target);
      if (v.playing && !en.playing) en.play();
      if (!v.playing && en.playing) en.pause();
    };
    window.addEventListener('ll:live-play', h);
    return () => window.removeEventListener('ll:live-play', h);
  }, [mediaId, teacher]);
  const showScript = lines.length > 0 && (scriptMode === 'karaoke' ? e.playing && !e.video : editing || ((teaching||scriptMode==='button'?open:null) ?? (scriptMode === 'after' && e.ends > 0)));
  const canToggleScript=!editing&&lines.length>0&&((teaching&&scriptMode!=='karaoke')||scriptMode==='button');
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
    {plays>0&&<span className="mp-note">{used?'No plays left':teacher?`Learners can play ${plays} times`:`${plays-e.ends} plays left`}</span>}
    {scriptStatus}
  </span>;
  if (inline) return <span className={'mp mp-inline' + (e.video ? ' is-video' : '')}>
    <span className="mp-title">{name}</span>
    {waiting && <span className="mp-note">Your teacher plays this for the class.</span>}
    <span className="im-transport">
      <button type="button" className="mp-play" disabled={!e.ready || used || waiting} onClick={()=>e.playing?e.pause():e.play()} aria-label={e.playing?'Pause':'Play'}><PlayIcon playing={e.playing}/></button>
      <input type="range" aria-label="Position" min={0} max={e.duration||e.m.duration||0} step={0.05} value={e.time} disabled={used||waiting||!e.ready} onChange={ev=>e.seek(Number(ev.target.value))}/>
      <span>{fmtTime(e.time)} / {fmtTime(e.duration||e.m.duration||0)}</span>
    </span>
    <span className="im-transport"><label>Volume<input type="range" aria-label="Volume" min={0} max={1} step={0.05} value={e.volume} onChange={ev=>e.setVolume(Number(ev.target.value))}/></label><label>Speed<NSelect aria-label="Playback speed" value={e.rate} onChange={ev=>e.setRate(Number(ev.target.value))}>{[.75,1,1.25,1.5].map(r=><option key={r} value={r}>{r}×</option>)}</NSelect></label></span>
    {e.m?.stems&&<button type="button" className="btn small-btn" aria-pressed={e.vocalsOn} disabled={!e.ready} onClick={()=>e.setVocalsOn?.(!e.vocalsOn)}>{e.vocalsOn?'Vocals on':'Vocals off · sing-along'}</button>}
    {plays>0&&<span className="mp-note">{used?'No plays left':teacher?`Learners can play ${plays} times`:`${plays-e.ends} plays left`}</span>}
    {stopCard}
    {e.error&&<span className="mp-error">{problem}</span>}
    {showScript&&<span className="im-script">{lines.map((l,i)=><span key={i} className={l.t!==null&&e.time>=l.t?'said':''}>{l.text} </span>)}</span>}
    {scriptStatus}{canToggleScript&&<button type="button" className="mp-script-btn" aria-expanded={!!showScript} onClick={()=>setOpen(!showScript)}>{showScript?'Hide the script':'Show the script'}</button>}
  </span>;

  return (
    <div className={'mp' + (e.video ? ' is-video vs-host' : '')}>
      {e.video && <VideoStage e={e} problem={problem} lines={lines} title={name} locked={used || waiting} lineStop={lineStop} onLineStop={setLineStop} />}
      {!(e.video && !plays && !extra) && <div className="mp-head" hidden={bare && !plays && !extra}>
        <span className="mp-kind" aria-hidden="true">
          <UiIcon name={e.video ? 'video' : 'music'} size={16} />
        </span>
        <span className="mp-title">{name}</span>
        {plays > 0 && <span className="mp-plays">{teacher ? tr(`Learners can play it ${plays === 1 ? 'once' : plays + ' times'}`) : used ? 'No plays left' : `${plays - e.ends} ${plays - e.ends === 1 ? 'play' : 'plays'} left`}</span>}
        {extra}
      </div>}
      {waiting && <span className="mp-note mp-live-note">{la.mode === 'together' ? tr('Your teacher plays this recording. You’ll hear it here when they press play.') : tr('Your teacher plays this for the class.')}</span>}
      {e.video ? (teacher && cast.length > 1 && (
        <span className="mp-speakers vs-speakers" role="group" aria-label="Speakers heard">
          <span className="hint">Heard:</span>
          {cast.map((w) => {
            const on = !muted.includes(w);
            return <button key={w} type="button" className={'mp-spk' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setMuted(on ? [...muted, w] : muted.filter((x) => x !== w))}>{w}</button>;
          })}
        </span>
      )) : <Transport
        e={e}
        locked={used || waiting}
        tools={
          <>
          {teacher && cast.length > 1 && (
            <span className="mp-speakers" role="group" aria-label="Speakers heard">
              {cast.map((w) => {
                const on = !muted.includes(w);
                return (
                  <button key={w} type="button" className={'mp-spk' + (on ? ' on' : '')} aria-pressed={on} onClick={() => setMuted(on ? [...muted, w] : muted.filter((x) => x !== w))} data-tip={on ? tr(`You can hear ${w}. Click to silence ${w}, so learners can say the lines.`) : `${w} is silent. Click to hear ${w}.`}>
                    {w}
                  </button>
                );
              })}
            </span>
          )}
          {range && (
            <>
              <button type="button" className={'mp-rate mp-loop' + (loop ? ' on' : '')} onClick={() => setLoop((v) => !v)} aria-pressed={loop} aria-label="Loop the selected part" data-tip={loop ? 'Looping the selected part' : 'Loop the selected part'}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 2l3 3-3 3" /><path d="M4 11V9a4 4 0 0 1 4-4h12" /><path d="M7 22l-3-3 3-3" /><path d="M20 13v2a4 4 0 0 1-4 4H4" /></svg>
              </button>
              <button type="button" className="mp-rate mp-clear" onClick={() => setRange(null)} aria-label="Clear the selection" data-tip="Clear the selection">
                ×
              </button>
            </>
          )}
          {timed.length > 1 ? (
            <button type="button" className={'mp-rate mp-linestop' + (lineStop ? ' on' : '')} onClick={() => setLineStop((v) => !v)} aria-pressed={lineStop} aria-label="Pause after each line" data-tip={lineStop ? 'Pausing after each line' : 'Pause after each line'}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
                <path d="M4 7h9M4 12h9M4 17h6" />
                <path d="M17 9v8M21 9v8" />
              </svg>
            </button>
          ) : null}
          </>
        }
      >
        <PlayerWave e={e} classId={classId} mediaId={mediaId} lines={teacher ? lines : undefined} locked={used || waiting} range={teacher ? range : null} onRange={teacher ? setRange : undefined} />
        {stops.points.length > 0 && <PauseTicks points={stops.points} duration={e.duration || e.m.duration || 0} open={stops.open} onShow={stops.show} />}
      </Transport>}
      {stopCard}
      {e.error && !e.video && <p className="mp-error">{problem}</p>}
      {showScript && (
        <>
          {editing && scriptMode !== 'karaoke' && <span className="mp-note mp-for">{scriptMode === 'none' ? 'Script: only you see it' : scriptMode === 'after' ? tr('Script: learners see it after listening') : tr('Script: learners open it with a button')}</span>}
          <Karaoke lines={lines} time={e.time} duration={e.duration || e.m.duration || 0} onSeek={(t) => (e.seek(t), !e.playing && !used && e.play())} />
        </>
      )}
      {teacher && <NotUpYet classId={classId} mediaId={mediaId} />}
      {scriptStatus}
      {canToggleScript && (
        <button type="button" className="mp-script-btn" aria-expanded={!!showScript} onClick={() => setOpen(!showScript)}>
          {showScript ? 'Hide the script' : 'Show the script'}
        </button>
      )}
      {!teacher && scriptMode === 'after' && lines.length > 0 && e.ends === 0 && <span className="mp-note">The script appears when you’ve listened to the end.</span>}
      {below?.(e)}
    </div>
  );
}
