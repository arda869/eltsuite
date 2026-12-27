import './way.css';
import { useId } from 'react';
import { WAY_NAMES } from '../../functions/speech/ways.js';
import { WAY_ABOUT, WAYS, type Way } from '../lib/listeningWays';

// How people speak: the one choice, wherever AI makes a listening.
export function WayChoice({ value, onChange, disabled, label = 'How people speak', only }: { value: Way | undefined; onChange: (way: Way) => void; disabled?: boolean; label?: string; /** Only these, where some don't apply. */ only?: Way[] }) {
  const id = useId(), shown = WAYS.filter((w) => !only || only.includes(w));
  const move = (e: React.KeyboardEvent, i: number) => {
    const by = ['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : ['ArrowLeft', 'ArrowUp'].includes(e.key) ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const to = (i + by + shown.length) % shown.length;
    onChange(shown[to]);
    (e.currentTarget.parentElement?.children[to] as HTMLElement | undefined)?.focus();
  };
  return (
    <div className="way" role="radiogroup" aria-labelledby={id + 'l'} aria-describedby={id + 'd'}>
      <span className="way-label" id={id + 'l'}>{label}</span>
      <span className="seg way-seg">
        {shown.map((w, i) => <button key={w} type="button" role="radio" aria-checked={value === w} className={value === w ? 'on' : ''} tabIndex={value === w || (!value || !shown.includes(value)) && !i ? 0 : -1} disabled={disabled} onKeyDown={(e) => move(e, i)} onClick={() => onChange(w)}>{WAY_NAMES[w]}</button>)}
      </span>
      <span className="way-about" id={id + 'd'} aria-live="polite">
        {value && shown.includes(value) && <>{WAY_ABOUT[value].how} <b>{WAY_ABOUT[value].use}</b></>}
      </span>
    </div>
  );
}
