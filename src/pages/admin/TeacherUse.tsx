import { useEffect, useState, type ReactNode } from 'react';
import { type Account, type Org, type OrgClass } from '../../lib/admin';
import { planOf, VIDEO_WORDS } from '../../lib/plans';
import { askVideoWeek, type VideoWeek } from '../../lib/videoWeek';
import { teachesIn } from './attention';
import { GB, fmtBytes, fmtGb } from './ui';
import './teacher-use.css';

// What one teacher uses beside what their plan gives, in the super admin's panel for them. The teacher sees the week's
// amounts as percentages (components/WeekBars.tsx), from the same records. A bar stands only where there is an amount.
function UseRow({ title, value, part, note, children }: { title: string; value: ReactNode; part?: number; note?: ReactNode; children?: ReactNode }) {
  const pct = part === undefined ? 0 : Math.round(part * 100);
  return (
    <li className="pu-row">
      <span className="pu-top"><b>{title}</b><span className="pu-v">{value}</span></span>
      {part !== undefined && <span className={'pu-bar' + (pct >= 100 ? ' is-full' : pct >= 90 ? ' is-near' : '')} role="img" aria-label={`${title}: ${pct}% used`}><i style={{ width: `${Math.min(100, Math.max(part > 0 ? 1 : 0, pct))}%` }} /></span>}
      {note && <span className="pu-note">{note}</span>}
      {children}
    </li>
  );
}
const num = (n: number) => (n > 0 && n < 0.05 ? 'under 0.1' : n.toLocaleString('en-GB', { maximumFractionDigits: 1 }));
const hoursOf = (n: number) => `${num(n)} ${num(n) === '1' ? 'hour' : 'hours'}`;

export function TeacherUse({ uid, account: a, org, gb, used, classes, space }: { uid: string; account: Account; org: Org | null; gb: number; used?: number; classes: OrgClass[]; space: ReactNode }) {
  const [week, setWeek] = useState<VideoWeek | null>(null), [failed, setFailed] = useState(false), [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    setWeek(null); setFailed(false);
    askVideoWeek(uid).then((w) => on && setWeek(w), () => on && setFailed(true));
    return () => { on = false; };
  }, [uid, again]);
  const most = org ? undefined : planOf(a.plan).videoHours;
  const open = classes.filter((c) => c.status === 'active' && teachesIn(c, uid));
  return (
    <ul className="pu">
      <UseRow title="Space" value={used === undefined ? `Not counted yet, of ${fmtGb(gb)}` : `${fmtBytes(used)} of ${fmtGb(gb)}`} part={used === undefined ? undefined : gb > 0 ? used / (gb * GB) : 1} note={a.over && 'Their space is full, so they can’t save anything new.'}>{space}</UseRow>
      {/* This teacher's AI this week, from the ai-weekly branch, goes here. */}
      <UseRow title="Group video this week" value={failed ? 'We couldn’t load this week' : !week ? 'One moment…' : most ? `${num(week.used)} of ${most} hours` : hoursOf(week.used)} part={most && week ? week.used / most : undefined}
        note={failed ? <button type="button" className="btn link small" onClick={() => setAgain(again + 1)}>Try again</button> : week && `Starts again on ${new Date(week.next).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}.`} />
      {week && <UseRow title="One-to-one video this week" value={hoursOf(week.oneToOne)} note={most ? `${VIDEO_WORDS.one}.` : undefined} />}
      <UseRow title="Open classes" value={open.length} />
      <UseRow title="Learners" value={open.reduce((n, c) => n + (c.learnerCount ?? 0), 0)} />
    </ul>
  );
}
