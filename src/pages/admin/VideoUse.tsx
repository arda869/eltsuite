import { useEffect, useMemo, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import type { Teacher } from '../../lib/admin';
import { csvCell, downloadCsv } from '../../lib/callHistory';
import { Chevron } from '../../components/Chevron';
import { Select } from '../../components/Select';
import { Empty, Meter, PageHead, Panel, Who, plural } from './ui';
import './ai-costs.css';
import './video-use.css';

// Super Admin → Use of video: what each teacher's video lessons came to in a month, and what they would cost on
// Daily and on our own tool. The server works everything out (functions/calls/use-core.js, with the prices) and
// sends numbers only: no learner's name or account comes here.

type Row = { uid: string; used: number; group: number; oneToOne: number; calls: number; people: number; daily: number; own: number };
type Report = { month: string; teachers: Row[]; other: { calls: number; daily: number; own: number }; week: Record<string, number>; more: boolean; prices: { dailyPersonMinute: number; ownGb: number; ownGbAnHour: [number, number][] }; weekHours: number };

const MONTHS = () => Array.from({ length: 12 }, (_, i) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)); }).map((d) => ({ v: d.toISOString().slice(0, 7), label: d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }) }));
const num = (n: number) => n.toLocaleString('en-GB', { maximumFractionDigits: n < 100 ? 1 : 0 });
const hours = (n: number) => (n > 0 && n < 0.05 ? 'Under 0.1' : num(n));
const money = (n: number) => (n > 0 && n < 0.01 ? 'Under $0.01' : new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n));
const middle = (list: number[]) => { const l = [...list].sort((a, b) => a - b), m = l.length >> 1; return !l.length ? 0 : l.length % 2 ? l[m] : (l[m - 1] + l[m]) / 2; };
const total = (list: number[]) => list.reduce((a, b) => a + b, 0);
const SUMS: ['group' | 'oneToOne' | 'daily' | 'own', string, (n: number) => string][] = [['group', 'Group hours', hours], ['oneToOne', 'One-to-one hours', hours], ['daily', 'Cost on Daily', money], ['own', 'Cost on our own tool', money]];

export function VideoUse({ teachers }: { teachers: Teacher[] }) {
  const months = useMemo(MONTHS, []);
  const [month, setMonth] = useState(months[0].v), [report, setReport] = useState<Report | null>(null), [error, setError] = useState(false), [again, setAgain] = useState(0);
  useEffect(() => {
    let on = true;
    setReport(null); setError(false);
    httpsCallable<{ month: string }, Report>(getFunctions(app, 'us-central1'), 'adminVideoUse')({ month }).then((r) => on && setReport(r.data), () => on && setError(true));
    return () => { on = false; };
  }, [month, again]);
  const byUid = useMemo(() => new Map(teachers.map((t) => [t.uid, t])), [teachers]);
  const nameOf = (uid: string) => byUid.get(uid)?.name || byUid.get(uid)?.email || 'A deleted account';
  const rows = useMemo(() => [...(report?.teachers ?? [])].sort((a, b) => b.group - a.group || b.oneToOne - a.oneToOne), [report]);
  const when = months.find((m) => m.v === month)?.label ?? month, most = report?.weekHours ?? 5;
  const past = rows.filter((r) => (report?.week[r.uid] ?? 0) > most).length;
  const sums = SUMS.map(([k, label, words]) => { const l = rows.map((r) => r[k]); return { label, all: words(total(l)), each: words(l.length ? total(l) / l.length : 0), mid: words(middle(l)) }; });
  const save = () => {
    if (!report) return;
    const two = (n: number) => Math.round(n * 100) / 100, cells = (name: string, email: string, r: Omit<Row, 'uid'>, week: number | '') => [name, email, two(r.group), two(r.oneToOne), two(r.calls), two(r.people), week, week === '' ? '' : Math.round((week / most) * 100), two(r.daily), two(r.own)];
    const list = [['Teacher', 'Email', 'Group hours', 'One-to-one hours', 'Calls', 'People in a call (average)', 'Group hours in the last 7 days', `Percentage of ${most} hours`, 'Cost on Daily (USD, estimate)', 'Cost on our own tool (USD, estimate)'], ...rows.map((r) => cells(nameOf(r.uid), byUid.get(r.uid)?.email ?? '', r, two(report.week[r.uid] ?? 0)))];
    downloadCsv(`Use of video ${month}`, list.map((r) => r.map(csvCell).join(',')).join('\r\n'));
  };
  return (
    <div className="hq-page vu">
      <PageHead title="Use of video" lede="How much each teacher teaches by video, and what the calls would cost on Daily and on our own tool. Learners are counted, never named." actions={<>
        <Select value={month} options={months} onChange={setMonth} label="Month" />
        <button type="button" className="btn" disabled={!rows.length} onClick={save}>Download as CSV</button>
      </>} />
      {error ? <Empty title="We couldn’t load the use of video" text="Check your connection and try again." action={<button type="button" className="btn" onClick={() => setAgain(again + 1)}>Try again</button>} />
        : !report ? <p role="status">One moment…</p>
        : !rows.length ? <Empty title={`No video lessons in ${when}`} text="A teacher appears here after a video call with a learner." />
        : <>
          <Panel className="cost-sum">
            <p className="cost-say">{plural(rows.length, 'teacher')} taught <b>{hours(total(rows.map((r) => r.group + r.oneToOne)))} hours</b> by video in {when}.</p>
            {report.more && <p role="status">There were more than 5,000 calls, so the numbers are too low.</p>}
            <table className="vu-sums">
              <thead><tr><td />{sums.map((s) => <th key={s.label} scope="col">{s.label}</th>)}</tr></thead>
              <tbody>
                <tr><th scope="row">All teachers</th>{sums.map((s) => <td key={s.label} data-label={s.label}>{s.all}</td>)}</tr>
                <tr><th scope="row">Average teacher</th>{sums.map((s) => <td key={s.label} data-label={s.label}>{s.each}</td>)}</tr>
                <tr><th scope="row">Middle teacher</th>{sums.map((s) => <td key={s.label} data-label={s.label}>{s.mid}</td>)}</tr>
              </tbody>
            </table>
            <p className="hint">Half the teachers are above the middle teacher and half are below. All costs are estimates.</p>
          </Panel>
          <p className="vu-week">{past ? `${plural(past, 'teacher')} went past ${most} group hours in the last 7 days.` : `Nobody went past ${most} group hours in the last 7 days.`}</p>
          <div className="hq-table-wrap cost-table vu-table">
            <table className="hq-table">
              <thead><tr><th>Teacher</th><th className="hq-n">Group hours</th><th className="hq-n">One-to-one hours</th><th className="hq-n">Calls</th><th className="hq-n">People in a call</th><th>Group hours in the last 7 days, of {most}</th><th className="hq-n">Cost on Daily</th><th className="hq-n">Cost on our own tool</th></tr></thead>
              <tbody>{rows.map((r) => {
                const week = report.week[r.uid] ?? 0, over = week > most;
                return (
                  <tr key={r.uid} className="still">
                    <td data-label="Teacher"><Who name={nameOf(r.uid)} pic={byUid.get(r.uid)?.avatar} size={30} /></td>
                    <td data-label="Group hours" className="hq-n"><b>{hours(r.group)}</b></td>
                    <td data-label="One-to-one hours" className="hq-n">{hours(r.oneToOne)}</td>
                    <td data-label="Calls" className="hq-n">{r.calls}</td>
                    <td data-label="People in a call" className="hq-n">{num(r.people)}</td>
                    <td data-label="Last 7 days" className="vu-w"><Meter used={week} of={most} small /><span className={over ? 'vu-over' : undefined}>{hours(week)} · {Math.round((week / most) * 100)}%{over && ` · Past ${most}`}</span></td>
                    <td data-label="Cost on Daily" className="hq-n">{money(r.daily)}</td>
                    <td data-label="Cost on our own tool" className="hq-n">{money(r.own)}</td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          <div className="cost-folds"><details><summary><span>How the numbers are worked out</span><span /><Chevron /></summary><div>
            <p>Group hours are the hours a teacher and two or more learners were in a lesson together. One-to-one hours are the hours with one learner, and they have no limit. A lesson of an hour is one hour, whatever the size of the class, and its groups are part of it. Two lessons at the same time count once each. People who join by a link count as learners.</p>
            <p>When two teachers are in a call, the call counts for the teacher who was with learners longest. “People in a call” is the most people in each call at one time, teachers too, as an average. Learners in groups are counted, but a group’s room isn’t counted as another call.</p>
            <p>On Daily, one person costs ${report.prices.dailyPersonMinute} a minute. On our own tool, one GB costs ${report.prices.ownGb}. We estimate {new Intl.ListFormat('en-GB').format(report.prices.ownGbAnHour.filter(([, gb]) => gb).map(([n, gb]) => `${gb} GB an hour for ${n} people`))}, and work out the sizes in between. Free allowances and tax aren’t taken into account.</p>
            <p>{report.other.calls ? `${plural(report.other.calls, 'other call')} had no teacher or no learner. The cost would be ${money(report.other.daily)} on Daily or ${money(report.other.own)} on our own tool, and isn’t in the numbers above.` : 'Calls with no teacher or no learner aren’t in the numbers above. There were none.'}</p>
            <p>A month runs from midnight to midnight UTC. A call belongs to the month it started in. If a teacher’s browser closes suddenly, the end of a call can be missing.</p>
          </div></details></div>
        </>}
    </div>
  );
}
