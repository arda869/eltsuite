import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { soundUrl, useManifest, youTubeId, type Manifest } from '../lib/archive';
import { claimSound, releaseSound } from '../lib/oneSound';
import { Rules } from './rules';
import { keepPitch, onVolume, setVolume, Sound, soundFor, volumeNow } from './sounds';

// One way to play a sound (sounds.ts), a video file or YouTube, so the player, the script window and the captions can
// follow any of them.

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

/** iPhones and iPads leave the volume to their own buttons: a page can’t set it, so it isn’t offered there. */
let volumeSet: boolean | undefined;
export const canSetVolume = () => (volumeSet ??= typeof Audio !== 'undefined' && (() => { const a = new Audio(); a.volume = 0.5; return a.volume === 0.5; })());

export type Engine = {
  /** What stops it, silences a speaker and tells the class while it plays. */ rules: Rules;
  /** Fetch it, so a press plays it at once. */ prepare: () => void;
  /** Played since it was opened. */ begun: boolean;
  /** The sound itself, unless it is a video. */ sound?: Sound;
  /** Where it is, now. `time` below is only looked at when it starts, stops or is moved, unless it is a video. */ now: () => number;
  /** Told the time with every frame while it plays, and when it is moved. Gives back how to stop listening. */ on: (f: (t: number) => void) => () => void;
  /** Pressed, and on its way. */ starting?: boolean;
  /** The part of the recording it has: all of it, unless it was given a start and an end. */ from: number; to?: number;
  vocalsOn?:boolean;setVocalsOn?:(on:boolean)=>void;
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

type Asked = { /** Only its parts that move are drawn while it plays (e.on), not whoever asked for the engine. */ still?: boolean; itemId?: string; taskId?: string; /** null: the lesson doesn’t show it. */ name?: string | null; follows?: boolean; fixed?: boolean; part?: { a: number; b: number } };

/** Plays a stored recording, a sound or video on the web, or YouTube, all in the same way. */
export function useEngine(classId: string, mediaId: string, given?: Manifest | null, asked: Asked = {}): Engine {
  const live = useManifest(given !== undefined ? '' : classId, given !== undefined ? '' : mediaId);
  const known = given !== undefined ? given : live, coming = known?.coming ? known : undefined, m = coming ? null : known, video = mediaIsVideo(m);
  const sound = useSound(classId, mediaId, video ? null : m, asked), film = useFilm(classId, mediaId, video ? m! : null);
  return { ...(video ? film : sound), m, coming };
}

const NOTHING: Manifest = { kind: 'audio', size: 0 };
function useSound(classId: string, mediaId: string, m: Manifest | null | undefined, { still, itemId = '', taskId = '', name, follows = false, fixed = false, part }: Asked): Omit<Engine, 'm' | 'coming'> {
  const has = !!m, key = [classId, mediaId, itemId, taskId, part ? `${part.a}-${part.b}` : ''].join('/');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const s = useMemo(() => (has ? soundFor(key, classId, mediaId, m!) : new Sound('', '', '', NOTHING)), [has, key]);
  const st = useSyncExternalStore(s.subscribe, s.state), volume = useSyncExternalStore(onVolume, volumeNow);
  useLayoutEffect(() => { if (m) s.is(m); }, [s, m]);
  useLayoutEffect(() => { Object.assign(s, { itemId, taskId, follows, fixed, name: name === null ? '' : name || m?.title || '', part }); if (part && s.at < part.a) s.at = part.a; });
  useEffect(() => { if (has) s.recall(); });
  useEffect(() => { if (!has) return; s.owners++; return () => { s.owners--; window.setTimeout(() => s.left()); }; }, [s, has]);
  const [time, setTime] = useState(0);
  useEffect(() => (still ? undefined : s.on(setTime)), [s, still]);
  useEffect(() => { if (has && !still) void s.prepare(); }, [s, has, still]);
  return {
    ...st, rules: s.rules, sound: s, prepare: s.prepare, retry: s.retry, now: s.now, on: s.on, from: s.from, to: part?.b,
    duration: st.duration, time: still ? s.at : time, video: false, host: NONE, play: s.play, pause: s.pause, seek: s.seek,
    setRate: s.setRate, setVocalsOn: s.setVocals, volume, setVolume, muted: false,
  };
}
const NONE = () => {};

// A video keeps an element of its own, on the page where it is shown.
function useFilm(classId: string, mediaId: string, m: Manifest | null): Omit<Engine, 'm' | 'coming'> {
  const me = useRef({});
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTimeState] = useState(0), at = useRef(0), ears = useRef(new Set<(t: number) => void>());
  const tell = useCallback((t: number) => { at.current = t; ears.current.forEach((f) => f(t)); }, []);
  const setTime = useCallback((t: number) => { tell(t); setTimeState(t); }, [tell]);
  const on = useCallback((f: (t: number) => void) => { ears.current.add(f); f(at.current); return () => void ears.current.delete(f); }, []);
  const now = useCallback(() => at.current, []);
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

  // The teacher replaced it: what was said about the old one no longer counts.
  useEffect(() => { setError(''); setBroken(false); }, [m?.v]);
  // The video element (a file on the web).
  useEffect(() => {
    if (!m || ytId || !hostEl) return;
    const media = document.createElement('video');
    media.preload = 'metadata';
    // A new video starts at the speed on the button (loading a file goes back to the default one).
    media.defaultPlaybackRate = media.playbackRate = rateRef.current;
    media.playsInline = true;
    media.className = 'mp-video';
    keepPitch(media);
    hostEl.appendChild(media);
    el.current = media;
    let raf = 0;
    const tick = () => {
      setTime(media.currentTime);
      raf = requestAnimationFrame(tick);
    };
    media.onloadedmetadata = () => {
      if (Number.isFinite(media.duration)) setDuration(media.duration);
      setReady(true);
    };
    media.oncanplay = () => setReady(true);
    // A page in the background gets no animation frames, but the video plays on.
    media.ontimeupdate = () => { if (document.hidden && !media.paused) setTime(media.currentTime); };
    media.onplay = () => {
      claimSound(me.current, () => media.pause());
      setPlaying(true);
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(tick);
    };
    media.onpause = () => {
      setPlaying(false);
      releaseSound(me.current);
      cancelAnimationFrame(raf);
      setTime(media.currentTime);
    };
    media.onended = () => setEnds((n) => n + 1);
    media.onerror = () => { setBroken(true); setError('We couldn’t play this file. Check the address.'); };
    let gone = false;
    void (m.kind === 'link' ? Promise.resolve(url) : soundUrl(classId, mediaId, m)).then((src) => { if (!gone) media.src = src; }, () => { setBroken(true); setError('We couldn’t open this recording.'); });
    if (m.duration) setDuration(m.duration);
    return () => {
      gone = true;
      releaseSound(me.current);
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
  }, [classId, mediaId, m?.kind, m?.v, url, ytId, hostEl, tries]);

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
            if (p) claimSound(me.current, () => yt.current?.pauseVideo?.()); else releaseSound(me.current);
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
      releaseSound(me.current);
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
  }, [setTime]);
  const setRate = useCallback((r: number) => {
    setRateState(r);
    rateRef.current = r;
    if (yt.current) yt.current.setPlaybackRate?.(r);
    else if (el.current) el.current.defaultPlaybackRate = el.current.playbackRate = r;
  }, []);
  const volume = useSyncExternalStore(onVolume, volumeNow);
  useEffect(() => {
    const out = mutedRef.current || duckedRef.current ? 0 : volume;
    if (el.current) el.current.volume = out;
    else if (yt.current) yt.current.setVolume?.(Math.round(out * 100));
  }, [ready, volume]);
  // Silent for a moment without changing the volume setting (a speaker who is switched off).
  const volRef = useRef(volume);
  volRef.current = volume;
  const [muted, setMutedState] = useState(false);
  const mutedRef = useRef(false);
  const duckedRef = useRef(false);
  const duck = useCallback((quiet: boolean) => {
    duckedRef.current = quiet;
    const v = quiet || mutedRef.current ? 0 : volRef.current;
    if (el.current && el.current.muted !== quiet) el.current.muted = quiet; // where the volume isn’t the page’s to set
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
  // What happens while it plays: pause points, a stop after each line, a silent speaker, telling the class.
  const [, drawn] = useState(0), long = useRef(0);
  long.current = duration;
  const rules = useRef<Rules>(null as unknown as Rules);
  rules.current ??= new Rules({ now, long: () => long.current, rate: () => rateRef.current, pause, seek, duck }, () => drawn((n) => n + 1));
  useEffect(() => {
    if (!m || !playing) return;
    const r = rules.current;
    r.started();
    const off = on((t) => void r.tick(t));
    return () => { off(); r.stopped(); };
  }, [playing, !!m]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { rules.current.fresh(); setBegun(false); }, [mediaId, url]);
  const [begun, setBegun] = useState(false);
  useEffect(() => { if (playing) setBegun(true); }, [playing]);
  return { rules: rules.current, prepare: NONE, begun, now, on, from: 0, ready, playing, time, duration, ends, error, broken, retry, video: true, host, play, pause, seek, rate, setRate, volume, setVolume, muted, setMuted, media };
}
