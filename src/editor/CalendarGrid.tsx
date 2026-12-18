import { calDays, calTimes, SHORT, timeLabel, type CalAttrs } from '../lib/calendar';

// The calendar grid, shared by the Calendar question and Find a time together.
export type CellProps = { day: number; time: string };
export function Grid({ a, renderCell, className = '' }: { a: CalAttrs; renderCell: (c: CellProps) => React.ReactNode; className?: string }) {
  const days = calDays(a), times = calTimes(a);
  if (a.view === 'month') {
    return (
      <div className={'cal-grid cal-month ' + className} role="grid" aria-label={a.title || 'Calendar'}>
        {SHORT.map(d => <span key={d} className="cal-dow" role="columnheader">{d}</span>)}
        {days.map((d, i) => <div key={i} className={'cal-cell cal-mcell' + (d.outside ? ' outside' : '')} role="gridcell" aria-label={d.label}><span className="cal-date">{d.short}</span>{renderCell({ day: i, time: '' })}</div>)}
      </div>
    );
  }
  return (
    <div className={'cal-grid cal-' + a.view + ' ' + className} role="grid" aria-label={a.title || 'Calendar'} style={{ ['--cal-cols' as string]: days.length }}>
      <span className="cal-corner" />
      {days.map((d, i) => <span key={i} className="cal-dow" role="columnheader" title={d.label}>{a.view === 'day' ? d.label : d.short}</span>)}
      {times.map(t => (
        <div key={t} className="cal-row" role="row">
          <span className="cal-time" role="rowheader">{timeLabel(t)}</span>
          {days.map((d, i) => <div key={i} className="cal-cell" role="gridcell" aria-label={`${d.label}, ${timeLabel(t)}`}>{renderCell({ day: i, time: t })}</div>)}
        </div>
      ))}
    </div>
  );
}
