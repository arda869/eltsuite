import { useState } from 'react';
import { UiIcon } from '../../components/UiIcon';
import { Window } from '../../components/Window';
import type { ClassDoc } from '../../lib/classes';
import type { Occurrence } from '../../lib/sessions';
import { said } from '../../lib/said';
import { addMonths, lengthText, monthStart } from './dates';

/** How many lessons each class had in a month, and which were cancelled: for pay, and for the ones to make up. */
export function LessonCount({ month: first, classes, timesIn, madeUp, onClose }: {
  month: number; classes: ClassDoc[]; /** The times of every class between two moments, the cancelled ones too. */ timesIn: (from: number, to: number) => Occurrence[]; /** When a cancelled one is made up. */ madeUp: (o: Occurrence) => number | undefined; onClose: () => void;
}) {
  const [month, setMonth] = useState(() => monthStart(first)), end = addMonths(month, 1), now = Date.now();
  const all = timesIn(month, end).filter((o) => o.start >= month && o.start < end);
  const name = said(month, { month: 'long', year: 'numeric' }), date = (t: number) => said(t, { weekday: 'short', day: 'numeric', month: 'short' });
  const rows = classes.map((c) => {
    const own = all.filter((o) => o.s.classId === c.id), on = own.filter((o) => !o.off), given = on.filter((o) => o.end <= now);
    return { c, given, mins: given.reduce((n, o) => n + (o.end - o.start) / 60000, 0), coming: on.length - given.length, off: own.filter((o) => o.off) };
  }).filter((r) => r.given.length || r.coming || r.off.length);
  return (
    <Window title="Lessons given" size="sm" className="ttb-count" onClose={onClose} actions={<button type="button" className="btn" onClick={onClose}>Close</button>}>
      <div className="ttb-count-m">
        <button type="button" className="ttb-arrow" aria-label="The month before" onClick={() => setMonth(addMonths(month, -1))}><UiIcon name="prev" size={16} /></button>
        <b aria-live="polite">{name}</b>
        <button type="button" className="ttb-arrow" aria-label="The month after" onClick={() => setMonth(addMonths(month, 1))}><UiIcon name="next" size={16} /></button>
      </div>
      {!rows.length && <p className="hint">No lessons in {name}. They’ll count here once they’re in your calendar.</p>}
      <ul className="ttb-off-list">
        {rows.map(({ c, given, mins, coming, off }) => (
          <li key={c.id}><span>
            <b>{c.name}</b>
            <span>{[`${given.length} given${mins ? ` (${lengthText(mins)})` : ''}`, `${off.length} cancelled`, coming ? `${coming} to come` : ''].filter(Boolean).join(' · ')}</span>
            {off.length > 0 && <span className="hint">Cancelled: {off.map((o) => { const up = madeUp(o); return `${date(o.start)}${up ? ` (made up on ${date(up)})` : ''}`; }).join(', ')}</span>}
          </span></li>
        ))}
      </ul>
      {rows.length > 0 && <p className="hint">A lesson counts as given when its time is over and it isn’t cancelled.</p>}
    </Window>
  );
}
