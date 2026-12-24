import { useId } from 'react';
import './date-time.css';

// A day and a time, everywhere a date is asked for. The day is enough: the time starts at the usual one for the
// job and shows, so nothing chosen is ever dropped. `value` is “2031-05-06T18:30”, or empty for no date.
export function DateTimeField({ label, value, onChange, time = '09:00', focus, className = 'field' }: { label: string; value: string; onChange: (v: string) => void; time?: string; focus?: boolean; className?: string }) {
  const id = useId();
  const [day = '', at = ''] = value.split('T');
  return (
    <div className={className + ' dt'} role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <span className="dt-row">
        <input type="date" max="2099-12-31" aria-label={`${label}: day`} data-autofocus={focus || undefined} value={day} onChange={(e) => onChange(e.target.value ? `${e.target.value}T${at || time}` : '')} />
        <input type="time" aria-label={`${label}: time`} disabled={!day} value={day ? at : ''} onChange={(e) => onChange(`${day}T${e.target.value || time}`)} />
      </span>
    </div>
  );
}
