import { Select } from '../../components/Select';
import { lengthText, MINS } from './dates';
import './form-parts.css';

// What every form for a session shares: the days of the week, how long, and online or in person.

const DAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
export function DayPicks({ days, onToggle, label }: { days: number[]; onToggle: (day: number) => void; label: string }) {
  return (
    <span className="ttb-days" role="group" aria-label={label}>
      {[1, 2, 3, 4, 5, 6, 0].map((i) => <button key={i} type="button" className={days.includes(i) ? 'on' : ''} aria-pressed={days.includes(i)} aria-label={DAY_NAMES[i]} onClick={() => onToggle(i)}>{DAYS[i]}</button>)}
    </span>
  );
}

export function LengthSelect({ mins, onChange, label = 'How long' }: { mins: number; onChange: (mins: number) => void; label?: string }) {
  return <Select label={label} value={String(mins)} options={[...new Set([...MINS, mins])].sort((a, b) => a - b).map((m) => ({ v: String(m), label: lengthText(m) }))} onChange={(v) => onChange(Number(v))} />;
}

export function WherePick({ online, onChange }: { online: boolean; onChange: (online: boolean) => void }) {
  return (
    <span className="seg small-seg" role="radiogroup" aria-label="Where">
      {([['Online', true], ['In person', false]] as const).map(([l, v]) => <button key={l} type="button" role="radio" aria-checked={online === v} className={online === v ? 'on' : ''} onClick={() => onChange(v)}>{l}</button>)}
    </span>
  );
}
export const PLACE = 'Room 4, or the address';
