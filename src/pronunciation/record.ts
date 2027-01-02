import { useCallback, useEffect, useRef, useState } from 'react';
import { LONGEST, RATE, quality, readWav, toRate, wavOf, type Quality } from '../../functions/pronunciation/measure.js';
import { letGo, micError } from '../media/TakeCheck';

// A learner's voice, from their microphone to a small sound file every browser can play. It is measured on their own device
// as soon as it is made. Nothing leaves the device until they send it.

export type Take = { file: File; url: string; samples: Float32Array; secs: number; quality: Quality };

let heard: AudioContext | null = null;
/** Any sound the browser can play, as plain numbers at the rate everything here uses. */
export async function decode(bytes: ArrayBuffer): Promise<Float32Array> {
  heard ??= new AudioContext();
  const b = await heard.decodeAudioData(bytes), out = new Float32Array(b.length);
  for (let c = 0; c < b.numberOfChannels; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) out[i] += d[i] / b.numberOfChannels; }
  return toRate(out, b.sampleRate, RATE);
}
export async function samplesOf(url: string): Promise<Float32Array> {
  const bytes = await (await fetch(url)).arrayBuffer();
  try { const w = readWav(new Uint8Array(bytes)); return w.rate === RATE ? w.samples : toRate(w.samples, w.rate, RATE); } catch { return decode(bytes); }
}
export function takeOf(samples: Float32Array, name: string, words = 0): Take {
  const cut = samples.length > LONGEST * RATE ? samples.slice(0, LONGEST * RATE) : samples;
  const file = new File([wavOf(cut, RATE)], `${name.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Recording'}.wav`, { type: 'audio/wav' });
  return { file, url: URL.createObjectURL(file), samples: cut, secs: cut.length / RATE, quality: quality(cut, RATE, words) };
}

/** What to say about a recording nobody could check. */
export const POOR: Record<Exclude<Quality['problem'], ''>, string> = {
  empty: 'We couldn’t hear anything. Check your microphone and record again.',
  quiet: 'We couldn’t hear that well. Move closer and record again.',
  noisy: 'We couldn’t hear that well. Find a quieter place and record again.',
  cut: 'Your voice was cut off. Wait a moment after you press Record, and after you finish.',
  short: 'That was very short. Say the whole sentence.',
  long: 'That was very long. Say only the sentence.',
};

/** onEars: what hears the microphone while it is on, for a screen that draws the voice as it comes.
 *  onSoFar: what was said up to now, every two seconds and when the page is left, for a place that keeps it. */
export function useRecorder(onTake: (samples: Float32Array) => void, onEars?: (ears: AnalyserNode) => void, onSoFar?: (said: Blob) => void) {
  const [state, setState] = useState<'idle' | 'asking' | 'on' | 'working'>('idle'), [error, setError] = useState(''), [secs, setSecs] = useState(0), [level, setLevel] = useState(0);
  const now = useRef<{ stream: MediaStream; rec: MediaRecorder; ctx: AudioContext; timer: number } | null>(null), alive = useRef(true), done = useRef(onTake), listens = useRef(onEars), soFar = useRef(onSoFar);
  done.current = onTake; listens.current = onEars; soFar.current = onSoFar;
  const free = () => { const n = now.current; now.current = null; if (!n) return; window.clearInterval(n.timer); letGo(n.stream); void n.ctx.close().catch(() => {}); };
  useEffect(() => { alive.current = true; return () => { alive.current = false; if (now.current?.rec.state === 'recording') now.current.rec.stop(); free(); }; }, []);
  const stop = useCallback(() => { const r = now.current?.rec; if (r?.state === 'recording') { setState('working'); r.stop(); } }, []);
  const start = useCallback(async () => {
    setError(''); setState('asking'); setSecs(0);
    let stream: MediaStream;
    // Nothing is taken out of the voice: noise that is taken out can take a quiet s or f with it.
    try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: true } }); }
    catch (e) { if (alive.current) { setError(micError(e)); setState('idle'); } return; }
    if (!alive.current) return letGo(stream);
    try {
      const rec = new MediaRecorder(stream), parts: Blob[] = [], ctx = new AudioContext(), ears = ctx.createAnalyser(), wave = new Float32Array((ears.fftSize = 1024)), at = Date.now(), said = () => { if (parts.length) soFar.current?.(new Blob(parts, { type: rec.mimeType })); };
      let kept = at;
      ctx.createMediaStreamSource(stream).connect(ears); void ctx.resume();
      listens.current?.(ears);
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = async () => {
        free();
        if (!alive.current) return said();
        try { done.current(await decode(await new Blob(parts, { type: rec.mimeType }).arrayBuffer())); }
        catch { if (alive.current) setError('We couldn’t save that recording. Record again.'); }
        if (alive.current) { setState('idle'); setLevel(0); }
      };
      const timer = window.setInterval(() => {
        ears.getFloatTimeDomainData(wave);
        setLevel(Math.min(1, Math.sqrt(wave.reduce((s, x) => s + x * x, 0) / wave.length) * 6));
        const gone = (Date.now() - at) / 1000;
        setSecs(gone);
        if (Date.now() - kept > 2000) { kept = Date.now(); said(); }
        if (gone >= LONGEST - 0.5) stop();
      }, 100);
      now.current = { stream, rec, ctx, timer };
      rec.start(250);
      setState('on');
    } catch (e) { letGo(stream); console.error(e); if (alive.current) { setError('This browser can’t record. Try the newest version of it, or another one.'); setState('idle'); } }
  }, [stop]);
  return { state, error, secs, level, start, stop };
}
