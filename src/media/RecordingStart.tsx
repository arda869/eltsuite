import './recording-start.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import '../startPages/start-pages.css';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import type { Line } from '../lib/mix';
import { MicInput, MicMeter, Prompter, type Mic, type MicCheck } from './TakeCheck';

// A new recording starts here: one big button, and the other ways to begin under it. The timeline, the transport and
// the settings come once there is a sound to work on. While the first take is made, this screen shows it grow.

const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function StartScreen({ recording, busy, seconds, peaks, reading, cue, error, mic, onRecord, onStop, onMic, ways, onDropRead }: {
  recording: boolean; busy: boolean; seconds: number; peaks: number[];
  reading: Line[]; cue: number; error: string; mic: string;
  onRecord: () => void; onStop: () => void; onMic: () => void; onDropRead: () => void;
  ways: { label: string; art: ReactNode; onClick: () => void }[];
}) {
  const last = peaks.slice(-72);
  return (
    <div className={'rs' + (recording ? ' is-on' : '')}>
      <div className="rs-main">
        <button type="button" className="rs-rec" onClick={recording ? onStop : onRecord} disabled={busy} aria-label={recording ? 'Stop recording' : 'Start recording'}><i /></button>
        {recording ? (
          <>
            <strong className="rs-time" role="timer">{time(seconds)}</strong>
            <span className="rs-wave" aria-hidden="true">{Array.from({ length: 72 }, (_, i) => <i key={i} style={{ height: `${Math.max(6, Math.min(1, (last[i - (72 - last.length)] ?? 0) * 1.5) * 100)}%` }} />)}</span>
          </>
        ) : (
          <>
            <strong>{busy ? 'One moment…' : reading.length ? 'Press record, then read aloud' : 'Press record and start talking'}</strong>
            {error ? <span className="rs-err" role="alert">{error}</span> : reading.length > 0
              ? <span className="rs-note">{reading.length === 1 ? 'You’ll see your line' : `You’ll see your ${reading.length} lines`} in large text while you record. <button type="button" className="sx-link" onClick={onDropRead}>Don’t use a script</button></span>
              : <button type="button" className="rs-mic" onClick={onMic}><UiIcon name="mic" size={16} />{mic}</button>}
          </>
        )}
      </div>
      {recording && reading.length > 0 && <Prompter lines={reading} now={Math.max(0, cue - 1)} note={cue >= reading.length ? 'Last line. Press the red button to stop.' : cue ? 'Space for the next line' : 'Press Space as you start the first line'} />}
      {!recording && (
        <ul className="rs-ways" aria-label="More options">
          {ways.map((w) => (
            <li key={w.label}><button type="button" onClick={w.onClick}><span className="rs-art">{w.art}</span>{w.label}</button></li>
          ))}
        </ul>
      )}
    </div>
  );
}

// The microphone and how a take is made. Everything here is kept as it is changed.
export function MicWindow({ mic, mics, onMic, check, onOpen, counting, onCounting, script, onScript, onClose }: {
  mic: Mic; mics: MediaDeviceInfo[]; onMic: (m: Mic) => void; check: MicCheck; onOpen: (on: boolean) => void;
  counting: boolean; onCounting: (v: boolean) => void; script: boolean; onScript: (v: boolean) => void; onClose: () => void;
}) {
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => { open.current(true); return () => open.current(false); }, []);
  const row = (label: ReactNode, on: boolean, set: (v: boolean) => void) => <label className="switch-row"><span>{label}</span><input type="checkbox" role="switch" checked={on} onChange={(e) => set(e.target.checked)} /></label>;
  return (
    <Window title="Microphone" size="sm" onClose={onClose} actions={<button type="button" className="btn primary" onClick={onClose}>Done</button>}>
      <div className="rs-micset">
        <MicInput label="Microphone" mic={mic} mics={mics} onChange={onMic} />
        <div className="rs-hear">{check.error ? <span className="rs-err" role="alert">{check.error}</span> : <MicMeter check={check} />}</div>
        <div className="rs-rows">
          {row('Count in 3, 2, 1', counting, onCounting)}
          {row('Reduce background noise', mic.noise, (noise) => onMic({ ...mic, noise }))}
          {row('Reduce echo', mic.echo, (echo) => onMic({ ...mic, echo }))}
          {row('Set my volume automatically', mic.auto, (auto) => onMic({ ...mic, auto }))}
          {row('Write a script from my voice with AI', script, onScript)}
        </div>
      </div>
    </Window>
  );
}

// What to read aloud, one sentence to a line.
export function ReadWindow({ value, onUse, onClose }: { value: string; onUse: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState(value);
  return (
    <Window title="Read from a script" size="md" onClose={onClose} initial="textarea" actions={<>
      <button type="button" className="btn" onClick={onClose}>Cancel</button>
      <button type="button" className="btn primary" disabled={!text.trim()} onClick={() => onUse(text)}>Use this script</button>
    </>}>
      <label className="rs-read"><span className="sr">Script</span>
        <textarea rows={11} value={text} onChange={(e) => setText(e.target.value)} placeholder={'Type or paste it here, one sentence to a line.\n\nAnna: A table for two, please.\nWaiter: Of course. Inside or outside?'} />
      </label>
    </Window>
  );
}
