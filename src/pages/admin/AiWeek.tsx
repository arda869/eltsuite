// The weekly allowance of AI for super admins: what each plan gets, the switch that turns it on, how past weeks would
// have gone, and one teacher's own amount. Money shows here and nowhere else; teachers see percentages (src/ai/week.tsx).
import { useEffect, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../../lib/firebase';
import { ask } from '../../lib/ask';
import { WeekBar } from '../../ai/week';
import { Chevron } from '../../components/Chevron';
import { PLANS, type Plan } from '../../lib/admin';
import { Panel, plural } from './ui';

/** What three things cost us, in millionths of a dollar. */
type Worth = { task: number; picture: number; plan: number };
type Week = { worth: Worth; on: boolean; plans: Record<Plan, number>; version: number; startMicroUsd: number; monthCapMicroUsd: number; capBeforeMicroUsd: number; capOnMicroUsd: number; monthUsedMicroUsd: number; sharedUsedMicroUsd: number; monthOut: boolean; monthStartsAgainAt: number; pricesGoodUntil?: number; modelsClosing?: ModelClosing[] };
type Past = { complete: boolean; unknown: number; weeks: { week: string; teachers: number; over: number; highestMicroUsd: number; typicalMicroUsd: number }[] };
export type TeacherWeek = { worth: Worth; on: boolean; plan: Plan; planMicroUsd: number; ownMicroUsd: number | null; amountMicroUsd: number; usedMicroUsd: number; heldMicroUsd: number; kinds: { kind: string; microUsd: number }[]; startsAgainAt: number };
const call = async <T,>(data: Record<string, unknown>) => (await httpsCallable<Record<string, unknown>, T>(getFunctions(app, 'us-central1'), 'adminAiUsage', { timeout: 60000 })(data)).data;
const usd = (micro: number) => (micro > 0 && micro < 10000 ? 'less than 1¢' : `$${(micro / 1e6).toFixed(2)}`);
const text = (micro: number) => (micro / 1e6).toFixed(2);
/** Dollars as typed, or null when they aren't an amount from 0 to 1,000. */
const micro = (typed: string) => (/^\d{1,4}(\.\d{1,2})?$/.test(typed.trim()) && Number(typed) <= 1000 ? Math.round(Number(typed) * 1e6) : null);
const day = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const share = (cost: number, amount: number) => (cost > amount ? 'more than a week' : `${Math.ceil((cost / amount) * 100)}%`);
/** What the figure means to a teacher, in the things they make. */
const worth = (amount: number, of: Worth) => (amount > 0 ? `1% is about ${Math.round(amount / 1e4) / 100}¢. A task takes about ${share(of.task, amount)}, a picture ${share(of.picture, amount)}, a lesson plan ${share(of.plan, amount)}.` : 'No AI.');
const wrong = (e: unknown, otherwise: string) => (e instanceof Error && / /.test(e.message) ? e.message : otherwise);

/** Whole dollars without the cents: $100, $1.15. */
const short = (n: number) => usd(n).replace(/\.00$/, '');
/** From here on, super admins are told that the month's limit is close. */
const NEAR_CAP = 0.8;
const sharePct = (used: number, cap: number) => (cap > 0 ? Math.floor((used / cap) * 100) : 100);
/** 1 January: the first of next month, in UTC, when the limit starts again. */
const monthStarts = (w: { monthStartsAgainAt: number }) => new Date(w.monthStartsAgainAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
/** A model in use that its company closes within a month, or only promises for so long (functions/ai/model-closings.js). */
export type ModelClosing = { model: string; label: string; closesAt: number | null; promisedUntil: number | null; stopsUsingAt: number | null; jobs: { id: string; label: string; saved: boolean; next: string | null }[] };
export type AiMonth = { percent: number; out: boolean; on: boolean; starts: string };
/** What the Overview needs to know about AI: how the month's limit for all teachers together stands, once 80% or more
 *  of it has gone, and until when our server trusts its price list (PRICE_REVIEW_AFTER in functions/ai/budget.js), and which models close. */
export function useAiNotices() {
  const [near, setNear] = useState<{ month: AiMonth | null; pricesUntil: number | null; closing: ModelClosing[] }>({ month: null, pricesUntil: null, closing: [] });
  useEffect(() => {
    let here = true;
    call<Week>({ action: 'weekGet' }).then((w) => { if (here) setNear({ closing: w.modelsClosing ?? [], pricesUntil: w.pricesGoodUntil ?? null, month: w.monthOut || w.monthUsedMicroUsd >= w.monthCapMicroUsd * NEAR_CAP ? { percent: sharePct(w.monthUsedMicroUsd, w.monthCapMicroUsd), out: w.monthOut, on: w.on, starts: monthStarts(w) } : null }); }, (e) => console.error(e));
    return () => { here = false; };
  }, []);
  return near;
}

function Dollars({ label, value, onChange, disabled, per = 'a week' }: { label: string; value: string; onChange: (v: string) => void; disabled?: boolean; per?: string }) {
  return <label><span aria-hidden="true">$</span><input className="hq-in" inputMode="decimal" aria-label={label} aria-invalid={micro(value) === null || undefined} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)} /><span>{per}</span></label>;
}

export function AiWeekSettings() {
  const [saved, setSaved] = useState<Week | null>(null), [typed, setTyped] = useState<Record<string, string>>({}), [cap, setCap] = useState('');
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [note, setNote] = useState('');
  const [past, setPast] = useState<Past | null>(null), [looking, setLooking] = useState(false);
  const take = (w: Week) => { setSaved(w); setTyped(Object.fromEntries(PLANS.map((p) => [p.k, text(w.plans[p.k])]))); setCap(text(w.monthCapMicroUsd)); };
  const load = async () => {
    setError('');
    try { take(await call<Week>({ action: 'weekGet' })); } catch (e) { console.error(e); setError('We couldn’t load the weekly allowance. Check your connection and try again.'); }
  };
  useEffect(() => { void load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const amounts = Object.fromEntries(PLANS.map((p) => [p.k, micro(typed[p.k] ?? '')])) as Record<Plan, number | null>;
  const bad = PLANS.some((p) => amounts[p.k] === null) || micro(cap) === null, dirty = !!saved && (PLANS.some((p) => amounts[p.k] !== saved.plans[p.k]) || micro(cap) !== saved.monthCapMicroUsd);
  const save = async (on: boolean, plans: Record<string, number | null>) => {
    if (!saved || busy) return;
    setBusy(true); setError(''); setNote('');
    try { take(await call<Week>({ action: 'weekSave', on, plans, ...(on && saved.on ? { monthCapMicroUsd: micro(cap) } : {}), version: saved.version })); setNote('Saved. It applies from the next thing a teacher makes.'); }
    catch (e) { console.error(e); setError(wrong(e, 'We couldn’t save that. Check your connection and try again.')); }
    finally { setBusy(false); }
  };
  const turn = async () => {
    if (!saved) return;
    const on = !saved.on;
    const some = [...new Set(PLANS.map((p) => saved.plans[p.k]))].sort((a, b) => a - b), each = some.length === 1 ? short(some[0]) : `${short(some[0])} to ${short(some[some.length - 1])}`;
    const yes = await ask(on ? `Turn on the weekly allowance? Each teacher gets ${each} a week${some.length === 1 ? '' : ', by plan'}. The daily limits stop, and teachers see it straight away. The limit for all teachers together goes from ${short(saved.monthCapMicroUsd)} to ${short(saved.capOnMicroUsd)} a month.`
      : `Turn off the weekly allowance? The daily limits come back. The limit for all teachers together goes ${saved.monthCapMicroUsd === saved.capBeforeMicroUsd ? 'back to' : `from ${short(saved.monthCapMicroUsd)} back to`} ${short(saved.capBeforeMicroUsd)} a month. ${saved.sharedUsedMicroUsd >= saved.capBeforeMicroUsd ? `More than that is used already, so making tasks, lessons and imports with AI stops for every teacher until next month. ` : ''}What teachers have used this week is kept.`, { ok: on ? 'Turn it on' : 'Turn it off' });
    if (yes) await save(on, saved.plans);
  };
  const near = !!saved && (saved.monthOut || saved.monthUsedMicroUsd >= saved.monthCapMicroUsd * NEAR_CAP);
  const lookBack = async () => {
    setLooking(true); setError('');
    try { setPast(await call<Past>({ action: 'weekLookBack' })); } catch (e) { console.error(e); setError('We couldn’t look at the last four weeks. Try again.'); }
    finally { setLooking(false); }
  };
  return (
    <Panel title="Weekly allowance of AI">
      <p>Each teacher has one amount of AI a week, in what it costs us. They see only a percentage. It starts again on Monday at 00:00 UTC, and nothing carries over.</p>
      {error && <p role="alert">{error} {!saved && <button type="button" className="btn small-btn" onClick={() => void load()}>Try again</button>}</p>}
      {!saved && !error && <p role="status">One moment…</p>}
      {saved && <>
        <div className="week-acts">
          <button type="button" role="switch" aria-checked={saved.on} className={'btn' + (saved.on ? ' primary' : '')} disabled={busy || dirty} onClick={() => void turn()}>{saved.on ? 'On' : 'Off'}</button>
          <span>{saved.on ? 'Teachers use their week. The daily limits are off.' : 'Today’s daily limits still hold. Look at the last four weeks before you turn it on.'}</span>
        </div>
        {PLANS.map((p) => (
          <div className="week-plan" key={p.k}><b>{p.label}</b><Dollars label={`${p.label} plan, dollars a week`} value={typed[p.k] ?? ''} disabled={busy} onChange={(v) => { setTyped((t) => ({ ...t, [p.k]: v })); setNote(''); }} /><span className="hint">{amounts[p.k] === null ? 'Write an amount from 0 to 1,000.' : worth(amounts[p.k]!, saved.worth)}</span></div>
        ))}
        <div className="week-plan"><b>All teachers together</b>{saved.on
          ? <Dollars label="Limit for all teachers together, dollars a month" per="a month" value={cap} disabled={busy} onChange={(v) => { setCap(v); setNote(''); }} />
          : <span>{short(saved.monthCapMicroUsd)} a month</span>}<span className="hint">{micro(cap) === null ? 'Write an amount from 0 to 1,000.' : `${usd(saved.monthUsedMicroUsd)} of it is used or set aside this month.${saved.on ? '' : ` It goes to ${short(saved.capOnMicroUsd)} when you turn the allowance on.`}`}</span></div>
        <p className="hint">Schwa’s questions have their own limit of {short(saved.capBeforeMicroUsd)} a month.</p>
        {near && <p role="status" className="week-near">{!saved.on ? <><b>{sharePct(saved.monthUsedMicroUsd, saved.monthCapMicroUsd)}% of this month’s limit is used.</b> When it runs out, making tasks, lessons and imports with AI stops for every teacher until {monthStarts(saved)}.</>
          : saved.monthOut ? <><b>This month’s limit is used up.</b> Making things with AI has stopped for every teacher until {monthStarts(saved)}. To start it again now, raise the limit above and save.</>
          : <><b>{sharePct(saved.monthUsedMicroUsd, saved.monthCapMicroUsd)}% of this month’s limit is used.</b> When it runs out, making things with AI stops for every teacher until {monthStarts(saved)}. Raise the limit above if you need to.</>}</p>}
        <div className="week-acts">
          <button type="button" className="btn primary" disabled={!dirty || bad || busy} onClick={() => void save(saved.on, { ...saved.plans, ...amounts })}>{busy ? 'Saving…' : 'Save the amounts'}</button>
          <button type="button" className="btn" disabled={!dirty || busy} onClick={() => take(saved)}>Discard changes</button>
          <button type="button" className="btn" disabled={looking} onClick={() => void lookBack()}>{looking ? 'One moment…' : 'Look at the last four weeks'}</button>
        </div>
        <p role="status">{note}</p>
        {past && <div className="week-back" role="region" aria-label="The last four weeks" tabIndex={0}>
          <table className="hq-table"><thead><tr><th>Week from</th><th>Teachers who used AI</th><th>Would have passed 100%</th><th>Highest</th><th>Typical</th></tr></thead>
            <tbody>{past.weeks.map((w) => <tr key={w.week}><td>{day(w.week)}</td><td>{w.teachers}</td><td>{w.over}</td><td>{w.teachers ? usd(w.highestMicroUsd) : '–'}</td><td>{w.teachers ? usd(w.typicalMicroUsd) : '–'}</td></tr>)}</tbody></table>
          <p className="hint">From what was really spent, beside the amounts saved now. Super admins are counted too.{past.unknown > 0 && ` ${plural(past.unknown, 'call')} had no price, so it is a little low.`}{!past.complete && ' There were too many calls to read them all, so it is low.'}</p>
        </div>}
        <details className="week-more"><summary>What stays as it was <Chevron /></summary>
          <p className="hint">The limit for all teachers together covers everything that takes from a teacher’s week. Voice notes, words read aloud, videos made into MP4 and the check of an AI connection are outside both, and keep their daily counts. Schwa’s questions are outside too. The daily spending stops in AI costs stay. A teacher can start 500 jobs a day at most, and a learner ten speaking conversations.</p>
        </details>
      </>}
    </Panel>
  );
}

/** One teacher: this week's use, and an amount of their own in place of their plan's. `own` is null for the plan's. */
export function TeacherAiWeek({ week, own, onOwn, disabled }: { week: TeacherWeek; own: string | null; onOwn: (v: string | null) => void; disabled?: boolean }) {
  const used = week.usedMicroUsd + week.heldMicroUsd, amount = own === null ? week.planMicroUsd : micro(own) ?? week.amountMicroUsd;
  const plan = PLANS.find((p) => p.k === week.plan)?.label ?? 'Free';
  return (
    <div className="week-own">
      <p><b>This week:</b> {usd(used)} of {usd(week.amountMicroUsd)}{week.amountMicroUsd > 0 && `, ${Math.min(100, Math.floor((used / week.amountMicroUsd) * 100))}%`} <WeekBar percent={week.amountMicroUsd ? (used / week.amountMicroUsd) * 100 : 0} />{!week.on && <span className="hint"> The weekly allowance is off, so nothing is counted yet.</span>}</p>
      {week.kinds.length > 0 && <details className="week-more"><summary>What used it this week <Chevron /></summary><ul>{week.kinds.map((k) => <li key={k.kind}><span>{k.kind}</span><b>{usd(k.microUsd)}</b></li>)}</ul></details>}
      <div className="week-plan">
        <label><input type="checkbox" checked={own !== null} disabled={disabled} onChange={(e) => onOwn(e.target.checked ? text(week.ownMicroUsd ?? week.planMicroUsd) : null)} />An amount of their own</label>
        {own === null ? <span>{usd(week.planMicroUsd)} a week, from the {plan} plan.</span> : <Dollars label="This teacher’s amount, dollars a week" value={own} disabled={disabled} onChange={onOwn} />}
        <span className="hint">{own !== null && micro(own) === null ? 'Write an amount from 0 to 1,000.' : worth(amount, week.worth)}</span>
      </div>
    </div>
  );
}
export const ownText = (week?: TeacherWeek) => (week && week.ownMicroUsd !== null ? text(week.ownMicroUsd) : null);
/** What to save: null for the plan's, undefined when it can't be read. */
export const ownMicro = (own: string | null) => (own === null ? null : micro(own) ?? undefined);
