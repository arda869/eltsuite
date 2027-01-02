import { saidOr } from '../lib/saidOr';
import { useWeekOn, type AiUse } from '../ai/week';
import { useEffect, useId, useRef, useState } from 'react';
import { AiButton } from '../components/AiMark';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { showUndo } from '../components/UndoToast';
import { recordingVoiceOptions, type SpeechVoiceOptions } from '../lib/speech';
import type { MiniGame } from './model';
import { saysOf } from '../../functions/minigames/play.js';
import { saidWhy, usePrepare, WRITING } from '../lib/aiVoice';
import { loadFrom, MiniVoice, saidByVoice, saidIn, soundOf, unrecorded, withoutSound, withSound } from './voice';
import { LONGEST, recordOwn, recordWithVoice } from './voiceMake';
import '../components/say-button.css';
import './mini-sounds.css';

// How each word of a sound game is heard, in the settings on the right: our AI voice says them all, without the teacher
// doing anything. For any of them they can choose another voice, or use a recording of their own.

const ACCENTS: [string, string][] = [['British (southern England)', 'British'], ['American (General American)', 'American'], ['Australian', 'Australian'], ['Irish', 'Irish'], ['Scottish', 'Scottish'], ['Canadian', 'Canadian'], ['Indian English', 'Indian'], ['New Zealand', 'New Zealand'], ['South African', 'South African'], ['', 'The voice’s own']];
const KEPT = 'eltsuite.mini.voice';
const kept = (): { voice?: string; accent?: string } => { try { return JSON.parse(localStorage.getItem(KEPT) ?? '{}'); } catch { return {}; } };

/** space: where the game's media are kept (media.ts): a class's id, "user:…", "share:…" or "doc:…". */
export function MiniSounds({ game, onChange, space }: { game: MiniGame; onChange: (g: MiniGame) => void; space: string }) {
  const weekOn = useWeekOn();
  const texts = saidIn(game), left = unrecorded(game.sounds, texts), have = texts.length - left.length, long = texts.some((t) => t.includes(' ') && t.length > 40);
  const what = long ? 'sentence' : 'word', many = (n: number) => `${n} ${what}${n === 1 ? '' : 's'}`;
  const [options, setOptions] = useState<SpeechVoiceOptions | null>(null), [choosing, setChoosing] = useState(false), [pick, setPick] = useState({ voice: '', accent: ACCENTS[0][0], ...kept() });
  const [busy, setBusy] = useState<{ say: string; how: 'make' | 'own' } | null>(null), [done, setDone] = useState(0), [error, setError] = useState(''), [playing, setPlaying] = useState(''), [getting, setGetting] = useState(false);
  const [rec, setRec] = useState<{ say: string; r: MediaRecorder } | null>(null), [secs, setSecs] = useState(0);
  usePrepare(saidByVoice(game), { wait: WRITING });
  const latest = useRef({ game, onChange }), alive = useRef(true), stopped = useRef(false), voice = useRef<MiniVoice | null>(null), file = useRef<HTMLInputElement>(null), forFile = useRef('');
  const title = useId();
  latest.current = { game, onChange };
  useEffect(() => { alive.current = true; return () => { alive.current = false; stopped.current = true; voice.current?.close(); }; }, []);
  const recording = useRef<MediaRecorder | null>(null);
  recording.current = rec?.r ?? null;
  useEffect(() => () => { const r = recording.current; if (r) { r.onstop = null; if (r.state !== 'inactive') r.stop(); r.stream.getTracks().forEach((t) => t.stop()); } }, []);
  useEffect(() => {
    if (!rec) return;
    const t = window.setInterval(() => setSecs((s) => { if (s + 1 >= LONGEST && rec.r.state === 'recording') rec.r.stop(); return s + 1; }), 1000);
    return () => window.clearInterval(t);
  }, [rec]);
  if (!texts.length) return null;

  const change = (f: (g: MiniGame) => MiniGame) => { const { game: g, onChange: c } = latest.current, next = f(g); latest.current.game = next; c(next); };
  const choose = async () => {
    setChoosing(true); setError('');
    try {
      const o = await recordingVoiceOptions();
      if (!alive.current) return;
      setOptions(o);
      setPick((p) => ({ ...p, voice: o.voices.some((v) => v.id === p.voice) ? p.voice : o.voices[0].id }));
    } catch (e) { if (alive.current) setError(saidOr(e, 'We couldn’t get the voices. Try again in a moment.')); }
    finally { if (alive.current) setChoosing(false); }
  };
  const make = async (which: string[]) => {
    if (busy || !options) return;
    setError(''); setDone(0); stopped.current = false;
    try { localStorage.setItem(KEPT, JSON.stringify(pick)); } catch { /* kept for this visit only */ }
    try {
      for (const say of which) {
        if (stopped.current) break;
        setBusy({ say, how: 'make' });
        const s = await recordWithVoice(space, say, pick, options);
        // Leaving the page stops the rest. What was made is kept.
        change((g) => withSound(g, s));
        if (!alive.current) return;
        setDone((n) => n + 1);
      }
    } catch (e) { if (alive.current) setError(`${saidOr(e, 'We couldn’t make that recording. Try again.')} The recordings you have are safe.`); }
    finally { if (alive.current) setBusy(null); }
  };
  const own = async (say: string, sound: Blob) => {
    setError(''); setBusy({ say, how: 'own' });
    try { const s = await recordOwn(space, say, sound); change((g) => withSound(g, s)); }
    catch (e) { if (alive.current) setError((e as Error).message === 'too-big' ? `Keep it under ${LONGEST} seconds.` : saidOr(e, 'We couldn’t save that recording. Check your connection and try again.')); }
    finally { if (alive.current) setBusy(null); }
  };
  const start = async (say: string) => {
    setError(''); voice.current?.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }), r = new MediaRecorder(stream), parts: Blob[] = [];
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      r.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); setRec(null); void own(say, new Blob(parts, { type: r.mimeType || 'audio/webm' })); };
      r.start(); setSecs(0); setRec({ say, r });
    } catch { setError('We couldn’t use your microphone. Check that this site is allowed to use it.'); }
  };
  const hear = async (say: string) => {
    if (playing === say) { voice.current?.close(); voice.current = null; setPlaying(''); return; }
    voice.current?.close();
    const v = voice.current = new MiniVoice(latest.current.game.sounds, loadFrom(space), true, saysOf(latest.current.game));
    setPlaying(say); setGetting(true); setError('');
    const how = await v.play(say, 1, () => setGetting(false));
    if (!alive.current || voice.current !== v) return;
    setPlaying('');
    if (how === 'none') setError(saidWhy());
  };
  const remove = (say: string) => {
    const was = soundOf(game.sounds, say);
    change((g) => withoutSound(g, say));
    if (was) showUndo(`Deleted the recording of “${say}”.`, () => change((g) => withSound(g, was)));
  };
  const locked = !!busy || !!rec;
  return (
    <section className="mini-sounds" aria-labelledby={title}>
      <h4 id={title}>Sound</h4>
      <p className="hint">{!have ? `Our AI voice says each ${what}. You can choose another voice, or record your own.` : left.length ? `${have} of ${many(texts.length)} ${have === 1 ? 'has' : 'have'} a recording. Our AI voice says the others.` : `${texts.length === 1 ? `The ${what} has` : `All ${many(texts.length)} have`} a recording.`}</p>
      {(left.length > 0 || options) && (!options
        ? <button type="button" className="btn small-btn" disabled={choosing || locked} onClick={() => void choose()}>{choosing ? 'Getting the voices…' : 'Choose another voice'}</button>
        : <div className="mini-voice">
          <label className="field"><span>Voice</span><NSelect aria-label="Voice" value={pick.voice} disabled={locked} onChange={(e) => setPick({ ...pick, voice: e.target.value })}>{options.voices.map((v) => <option key={v.id} value={v.id}>{v.label}{v.nativeAccent ? ` (${v.nativeAccent})` : ''}</option>)}</NSelect></label>
          {options.supportsAccent && <label className="field"><span>Accent</span><NSelect aria-label="Accent" value={pick.accent} disabled={locked} onChange={(e) => setPick({ ...pick, accent: e.target.value })}>{ACCENTS.map(([v, l]) => <option key={l} value={v}>{l}</option>)}</NSelect></label>}
          {busy?.how === 'make'
            ? <div className="mini-making"><span role="status">Making “{busy.say}”…{left.length + done > 1 ? ` ${done} done.` : ''}</span><button type="button" className="btn small-btn" onClick={() => { stopped.current = true; }}>Stop after this one</button></div>
            : left.length > 0 && <AiButton type="button" className="btn small-btn" credits={left.length} uses={left.map((t): AiUse => ['speech', t.length])} disabled={locked} onClick={() => void make(left)}>{left.length === 1 ? 'Make 1 recording' : `Make ${left.length} recordings`}</AiButton>}
        </div>)}
      {error && <p className="error" role="alert">{error}</p>}
      <ul>
        {texts.map((say) => {
          const s = soundOf(game.sounds, say), mine = rec?.say === say, making = busy?.say === say;
          return (
            <li key={say}>
              <button type="button" className="mini-play" aria-pressed={playing === say} aria-label={`${playing === say ? 'Stop' : 'Play'} “${say}”`} aria-busy={(playing === say && getting) || undefined} disabled={locked} onClick={() => void hear(say)}>{playing === say && getting ? <span className="say-wait" style={{ width: 16, height: 16 }} aria-hidden="true" /> : <UiIcon name={playing === say ? 'videoStop' : 'videoPlay'} size={16} />}</button>
              <span className="mini-say"><b>{say}</b><small>{mine ? `Recording… ${secs} s` : making ? (busy.how === 'make' ? 'Making…' : 'One moment…') : s ? (s.by === 'own' ? 'Your recording' : 'Made with our voices') : 'AI voice'}</small></span>
              {mine ? <button type="button" className="btn small-btn" onClick={() => rec.r.stop()}>Stop</button> : <span className="mini-acts">
                <button type="button" aria-label={`Record “${say}” yourself`} data-tip="Record it yourself" disabled={locked} onClick={() => void start(say)}><UiIcon name="mic" size={16} /></button>
                <button type="button" aria-label={`Upload a sound for “${say}”`} data-tip="Upload a sound" disabled={locked} onClick={() => { forFile.current = say; file.current?.click(); }}><UiIcon name="upload" size={16} /></button>
                {s && options && <button type="button" aria-label={`Make “${say}” again`} data-tip={weekOn ? 'Make it again' : 'Make it again: 1 AI credit'} disabled={locked} onClick={() => void make([say])}><UiIcon name="tryAgain" size={16} /></button>}
                {s && <button type="button" aria-label={`Delete the recording of “${say}”`} data-tip="Delete" disabled={locked} onClick={() => remove(say)}><UiIcon name="trash" size={16} /></button>}
              </span>}
            </li>
          );
        })}
      </ul>
      <input ref={file} type="file" accept="audio/*" hidden aria-label="Sound file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void own(forFile.current, f); }} />
    </section>
  );
}
