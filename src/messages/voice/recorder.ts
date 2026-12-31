import { claimSound, quietSounds, releaseSound } from '../../lib/oneSound';
import { useCallback, useEffect, useRef, useState } from 'react';
import { letGo, micError, openMic } from '../../media/TakeCheck';
import { drafts, flagDrafts, freeTakes, holdTake, type KeptTake } from '../../media/draftStore';
import { decodeSound, peaks, toMono } from '../../lib/sound';
import { atRate, encodeMp3, VOICE_NOTE } from '../../lib/audioEncode';
import { wavOf } from '../../../functions/pronunciation/measure.js';
import { VOICE_LONGEST } from '../../../functions/messaging/voice-words.js';
import { pause as quiet } from './player';
import { buzz } from '../../lib/buzz';

// Recording a voice note. Each stretch between Record and Pause is a recording of its own, and they are joined as plain
// samples, so a note can be heard and carried on with. While it is being made it is kept in this browser every two
// seconds (with the app's other unsent recordings), and it goes from there only once it is sent or deleted.

export type RecState = 'idle' | 'asking' | 'on' | 'paused' | 'working';
export type Made = { blob: Blob; secs: number; levels: number[] };
const RATE = VOICE_NOTE.rate, SOON = 30; // the last half minute is counted down
export const SHORTEST = 0.6;
// The browser's own conversion: the plain averaging in measure.js buries s, f and th in noise at this rate, and the words suffer.
const samplesOf = async (b: Blob) => { const x = await decodeSound(b); return atRate(toMono(x), x.sampleRate, RATE); };
const join = (list: Float32Array[]) => { const out = new Float32Array(list.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of list) { out.set(x, at); at += x.length; } return out; };
export const placeOf = (chatId: string) => 'voice:' + chatId;

type Live = { stream: MediaStream; rec: MediaRecorder; parts: Blob[]; ctx: AudioContext; timer: number; from: number; stopped: Promise<void> };
export type Recorder = ReturnType<typeof useRecording>;

export function useRecording(chatId: string, me: string, name: string) {
  const [state, setState] = useState<RecState>('idle'), [error, setError] = useState(''), [note, setNote] = useState(''), [secs, setSecs] = useState(0), [sound, setSound] = useState<Float32Array | null>(null);
  const [kept, setKept] = useState<KeptTake[]>([]);
  const live = useRef<Live | null>(null), done = useRef<Float32Array>(new Float32Array(0)), id = useRef(''), free = useRef<() => void>(() => {}), alive = useRef(true), turn = useRef(0);
  const ears = useRef(new Set<(level: number) => void>()); // the moving line listens here
  const where = placeOf(chatId), length = () => done.current.length / RATE;
  const refresh = useCallback(() => void freeTakes(me, where).then((l) => { if (alive.current) setKept(l.filter((t) => t.id !== id.current).reverse()); }, () => {}), [me, where]);

  const keep = (more?: Blob, take = id.current, x = done.current) => {
    if (!take) return Promise.resolve();
    const t: KeptTake = { id: take, uid: me, where, at: Date.now(), name, blob: new Blob(x.length ? [wavOf(x, RATE)] : [], { type: 'audio/wav' }), duration: x.length / RATE, ...(more?.size ? { more } : {}) };
    return drafts.keepTake(t).then(() => flagDrafts(true), () => {});
  };
  const drop = (takeId: string) => drafts.dropTake({ uid: me, where, id: takeId }).catch(() => {});

  /** The microphone is let go. What was said since it opened, as the browser recorded it. */
  const stopLive = async (): Promise<Blob | null> => {
    const l = live.current;
    if (!l) return null;
    live.current = null;
    window.clearInterval(l.timer);
    if (alive.current) buzz('done');
    if (l.rec.state !== 'inactive') l.rec.stop();
    letGo(l.stream);
    void l.ctx.close().catch(() => {});
    await l.stopped;
    return l.parts.length ? new Blob(l.parts, { type: l.rec.mimeType }) : null;
  };
  const finish = async () => {
    const raw = await stopLive();
    if (raw) {
      await keep(raw); // before anything is worked out from it
      try { done.current = join([done.current, await samplesOf(raw)]).slice(0, Math.floor(VOICE_LONGEST * RATE)); } catch (e) { if (!done.current.length) throw e; console.error(e); }
      void keep();
    }
    return done.current;
  };
  const clear = () => { turn.current++; id.current = ''; free.current(); free.current = () => {}; done.current = new Float32Array(0); setSound(null); setSecs(0); setNote(''); setState('idle'); };
  const LOST = 'We couldn’t keep that recording. Record it again.';

  const pause = useCallback(async (why = '') => {
    if (!live.current) return;
    setState('working');
    try { const x = await finish(); if (alive.current) { setSound(x); setSecs(length()); setNote(why); setState('paused'); } }
    catch (e) { console.error(e); if (alive.current) { clear(); setError(LOST); } }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Record, or carry on after a pause. */
  const start = useCallback(async () => {
    if (live.current) return;
    const mine = ++turn.current, back: RecState = id.current ? 'paused' : 'idle';
    setError(''); setNote(''); setState('asking');
    quiet();
    quietSounds(); // anything playing in the app stops
    let stream: MediaStream;
    try { stream = await openMic({ device: '', noise: true, echo: true, auto: true }); }
    catch (e) { if (alive.current && mine === turn.current) { setError(navigator.mediaDevices ? micError(e) : 'This browser can’t record. Try the newest version of it, or another one.'); setState(back); } return; }
    if (!alive.current || mine !== turn.current) return letGo(stream);
    try {
      const rec = new MediaRecorder(stream), parts: Blob[] = [], ctx = new AudioContext(), an = ctx.createAnalyser(), wave = new Float32Array((an.fftSize = 1024));
      ctx.createMediaStreamSource(stream).connect(an); void ctx.resume();
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      const stopped = new Promise<void>((ok) => { rec.onstop = () => ok(); });
      if (!id.current) { id.current = crypto.randomUUID(); free.current = holdTake({ uid: me, where, id: id.current }); }
      const before = length(), from = performance.now();
      let saved = from;
      const timer = window.setInterval(() => {
        const now = performance.now(), gone = before + (now - from) / 1000;
        an.getFloatTimeDomainData(wave);
        const level = Math.min(1, Math.sqrt(wave.reduce((s, x) => s + x * x, 0) / wave.length) * 6);
        ears.current.forEach((f) => f(level));
        setSecs(gone);
        if (gone >= VOICE_LONGEST) return void pause('Your voice note is five minutes long, which is the maximum.');
        if (now - saved > 2000) { saved = now; void keep(new Blob(parts, { type: rec.mimeType })); }
      }, 60);
      // Unplugged, or taken away: what was said stays.
      stream.getAudioTracks()[0].onended = () => void pause('The microphone stopped. What you said is still here.');
      live.current = { stream, rec, parts, ctx, timer, from, stopped };
      buzz('done');
      rec.start(250);
      setState('on');
    } catch (e) { letGo(stream); console.error(e); setError('This browser can’t record. Try the newest version of it, or another one.'); if (id.current && !length()) clear(); else setState(back); }
  }, [me, where, pause]); // eslint-disable-line react-hooks/exhaustive-deps

  /** Finished: the note as a small MP3, which every browser plays. It stays kept until `sent`. Null when nothing was said. */
  const make = async (): Promise<{ made: Made; take: string } | null> => {
    setState('working');
    try {
      const x = await finish();
      if (x.length / RATE < SHORTEST) { void drop(id.current); clear(); setError('Your voice note was too short. Press the microphone, speak, then press Send.'); return null; }
      const p = peaks(x, 64), top = Math.max(0.05, ...p);
      return { take: id.current, made: { blob: await encodeMp3(x, RATE, VOICE_NOTE), secs: x.length / RATE, levels: Array.from(p, (v) => Math.round((v / top) * 100)) } };
    } catch (e) { console.error(e); if (alive.current) { if (length()) { setSound(done.current); setState('paused'); } else clear(); setError(LOST); } return null; }
  };
  const failed = (why?: string | null) => { setSound(done.current); setSecs(length()); setState('paused'); setError(why || 'We couldn’t send your voice note. Check your connection and try again. It’s still here.'); };
  const sent = (take: string) => { void drop(take); if (id.current === take) clear(); refresh(); };

  /** Made, and about to be sent: the microphone is free for the next one. Until `gone` it stays kept, `back` opens it here again
   *  and `stay` leaves it above the writing box. */
  const setAside = () => {
    const take = id.current, x = done.current, release = free.current;
    free.current = () => {}; clear();
    return {
      gone: () => { void drop(take); release(); },
      stay: (why: string) => { release(); if (alive.current) { setError(why); refresh(); } },
      back: () => { release(); return open({ id: take, uid: me, where, at: Date.now(), name, blob: new Blob([wavOf(x, RATE)], { type: 'audio/wav' }), duration: x.length / RATE }); },
    };
  };

  /** Thrown away. What comes back brings it back. */
  const cancel = async () => {
    const take = id.current, waiting = !live.current && state === 'asking';
    if (waiting && !take) { clear(); return null; }
    const x = await finish().catch(() => new Float32Array(0));
    await drop(take); clear();
    return x.length / RATE < 2 ? null : async () => { await keep(undefined, take, x); if (alive.current) refresh(); };
  };
  const open = async (t: KeptTake) => {
    setState('working'); setError('');
    try {
      const parts = await Promise.all([t.blob, t.more].filter((b): b is Blob => !!b?.size).map(samplesOf));
      done.current = join(parts); id.current = t.id; free.current = holdTake(t);
      setSound(done.current); setSecs(length()); setState('paused');
      refresh();
    } catch (e) { console.error(e); setState('idle'); setError('We couldn’t open that voice note.'); }
  };
  const discard = (t: KeptTake) => void drop(t.id).then(refresh);

  useEffect(() => { alive.current = true; refresh(); return () => {
    alive.current = false; turn.current++;
    // Leaving the chat: what was said so far stays, and is offered when they come back.
    const release = free.current;
    if (!live.current) return release();
    void stopLive().then((raw) => keep(raw ?? undefined)).finally(() => { release(); window.dispatchEvent(new Event('elt:kept-voice')); });
  }; }, [refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.addEventListener('elt:kept-voice', refresh); return () => window.removeEventListener('elt:kept-voice', refresh); }, [refresh]);
  // Another recording or sound starts while this one is being made: this one waits.
  useEffect(() => {
    if (state !== 'on') return;
    const me = {};
    claimSound(me, () => void pause());
    return () => releaseSound(me);
  }, [state, pause]);

  const left = Math.ceil(VOICE_LONGEST - secs);
  return { state, error, setError, note, secs, left: state === 'on' && left <= SOON ? left : 0, full: left <= 1, sound, rate: RATE, kept, ears: ears.current, start, pause, make, setAside, sent, failed, cancel, open, discard };
}
