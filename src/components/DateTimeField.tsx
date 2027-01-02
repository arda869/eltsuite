import { useId } from 'react';
import { DateField } from './DateField';
import { TimeField } from './TimeField';
import { time as clock } from '../lib/days';
import './date-time.css';

// A day and a time, everywhere a date is asked for. The day is enough: the time starts at the usual one for the
// job and shows, so nothing chosen is ever dropped. `value` is “2031-05-06T18:30”, or empty for no date.
export function DateTimeField({ label, value, onChange, time = '09:00', focus, next, className = 'field' }: { label: string; value: string; onChange: (v: string) => void; time?: string; focus?: boolean; /** The class's next lesson, offered with its own time (`useNextLesson`). */ next?: number; className?: string }) {
  const id = useId();
  const [day = '', at = ''] = value.split('T');
  return (
    <div className={className + ' dt'} role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <span className="dt-row">
        <DateField max="2099-12-31" label={`${label}: day`} inputProps={{ 'data-autofocus': focus || undefined }} value={day} next={next} onChange={(d, ms) => onChange(d ? `${d}T${ms ? clock(ms) : at || time}` : '')} />
        {day && <TimeField label={`${label}: time`} value={at} onChange={(v) => onChange(`${day}T${v || time}`)} />}
      </span>
    </div>
  );
}
