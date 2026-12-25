import './editor-note.css';
import { WinCloseIcon } from '../components/Window';

// What an editor has to say, on a small note over the foot of the timeline: only while there is something, never a strip.
export function EditorNote({ text, busy, act, onClose }: { text: string; busy?: boolean; act?: { label: string; go: () => void } | null; onClose?: () => void }) {
  if (!text) return null;
  return (
    <div className={'ed-note' + (busy ? ' is-busy' : '')}>
      {busy && <i aria-hidden="true" />}
      <span>{text}</span>
      {act && <button type="button" onClick={act.go}>{act.label}</button>}
      {onClose && <button type="button" className="ed-note-x" aria-label="Close" onClick={onClose}><WinCloseIcon /></button>}
    </div>
  );
}

// While a file is being put away, the editor waits under it.
export function EditorBusy({ words, done }: { words: string; done: number }) {
  return (
    <div className="ed-busy">
      <div role="status">
        <strong>{words}</strong>
        <span className="ed-busy-bar" role="progressbar" aria-label={words} aria-valuenow={Math.round(done * 100)} aria-valuemin={0} aria-valuemax={100}><i style={{ width: `${Math.max(3, Math.round(done * 100))}%` }} /></span>
      </div>
    </div>
  );
}
