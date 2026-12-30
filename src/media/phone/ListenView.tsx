import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { ScriptLine } from '../../lib/archive';
import { SoundPlayer } from '../Player';
import { PhoneBack } from '../../components/phone';
import { UiIcon } from '../../components/UiIcon';
import { SayAgainButton } from '../SayAgain';
import { LineSheet, type LineDo } from './LineSheet';
import './phone-media.css';
import './phone-edit.css';

// A recording on a phone: its name, a player with 5 seconds back and on, and its script. Edit the recording opens PhoneEdit.tsx.

export function PhoneMediaBar({ title, label, to, state, onBack, end }: { title: string; label: string; to?: string; state?: unknown; onBack?: () => void; end?: ReactNode }) {
  return (
    <header className="pm-bar">
      <PhoneBack label={label} to={onBack ? undefined : to} state={state} onClick={onBack} />
      <span className="pm-names"><small>{label}</small><h1>{title}</h1></span>
      {end}
    </header>
  );
}

/** url: the sound, as something a player can open. null while it is being fetched. begin: opened by a tap on it, it plays. */
export function SoundCard({ url, title, length, begin, failed, onAgain }: { url: string | null; title: string; length: number; begin?: boolean; failed?: boolean; onAgain?: () => void }) {
  if (failed) return <section className="pm-card pm-failed" role="alert"><p>We couldn’t get this recording. Check your connection and try again.</p><button type="button" className="btn" onClick={onAgain}>Try again</button></section>;
  return <section className="pm-player" aria-label="Player"><SoundPlayer url={url} title={title} duration={length || undefined} begin={begin} /></section>;
}

export function ListenView({ name, onName, card, script, changes = [], onAgain, onEdit, lineAt, writing, note, onMenu, back, onBack, onAnother, onAdd }: {
  name: string; onName: (name: string) => void; card: ReactNode; script: ScriptLine[]; /** What was done to the recording, with Undo, and what Tidy up would do. */ changes?: { words: string; label?: string; go?: () => void }[]; /** Record a line of the script again. Nothing for a line nobody recorded. */ onAgain?: (i: number) => (() => void) | undefined; /** Cut the recording. */ onEdit?: () => void; /** What can be done to a line of the script. */ lineAt?: (i: number) => LineDo | undefined; /** What is being done about the script, or why there isn't one. */ writing?: string;
  note: string; onMenu?: (el: HTMLElement) => void; back: { label: string; to: string; state?: unknown }; /** Back asks first. */ onBack?: () => void; onAnother: () => void; onAdd?: () => void;
}) {
  const [line, setLine] = useState<LineDo | null>(null), [text, setText] = useState(name), typing = useRef(false);
  useEffect(() => { if (!typing.current) setText(name); }, [name]);
  const done = () => { typing.current = false; const t = text.trim().slice(0, 160); if (!t) return setText(name); setText(t); if (t !== name) onName(t); };
  return (
    <div className="pm">
      <PhoneMediaBar title="Recording" {...back} onBack={onBack} end={onMenu && <button type="button" className="pm-more" aria-label="More" aria-haspopup="menu" onClick={(e) => onMenu(e.currentTarget)}><UiIcon name="more" size={24} /></button>} />
      <main className="pm-listen">
        <label className="pm-name"><span>Name</span><input value={text} maxLength={160} enterKeyHint="done" onFocus={() => { typing.current = true; }} onChange={(e) => setText(e.target.value)} onBlur={done} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} /></label>
        {card}
        {onEdit && <button type="button" className="btn pm-edit" onClick={onEdit}>Edit the recording</button>}
        {changes.map((x) => <section key={x.label ?? x.words} className="pm-card pm-tidy" aria-label={x.label}><p role="status">{x.words}</p>{x.label && <button type="button" className="btn" onClick={x.go}>{x.label}</button>}</section>)}
        {(script.length > 0 || writing) && <section className="pm-card pm-script" aria-label="Script">
          <h2>Script</h2>
          {lineAt && script.length > 0 && <p className="pm-writing">Tap a line for what you can change.</p>}
          {script.length ? script.map((l, i) => { const again = onAgain?.(i), can = lineAt?.(i); return (
            <div key={i} className={onAgain ? 'pm-line' : undefined}>
              {can ? <button type="button" className="pm-linemore" aria-haspopup="dialog" onClick={() => setLine(can)}>{l.who && <b>{l.who} </b>}{l.text}</button> : <p>{l.who && <b>{l.who} </b>}{l.text}</p>}
              {again && <SayAgainButton label="Record this sentence again" onClick={again} />}
            </div>); }) : <p className="pm-writing" role="status">{writing}</p>}
        </section>}
        <p className="pm-note" role="status">{note}</p>
      </main>
      <footer className="pm-foot"><button type="button" className="btn" onClick={onAnother}>Record another</button><button type="button" className="btn primary" disabled={!onAdd} onClick={onAdd}>Add to a lesson</button></footer>
      {line && <LineSheet line={line} onClose={() => setLine(null)} />}
    </div>
  );
}
