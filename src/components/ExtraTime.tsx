import { useState } from 'react';
import { EXTRA_MAX, minutesFor, type ExtraTime as Extra } from '../../functions/learning/extra-time.js';
import { ask } from '../lib/ask';
import { useAlwaysExtra } from '../lib/support';
import { setExtraTime, timeLeft, useExtraTimes, type ExamRun, type ExamScope } from '../lib/exam';
import { serverNow } from '../lib/serverTime';
import { tr } from '../lib/terms';
import { Select } from './Select';
import { Window } from './Window';

type Person = { id: string; name: string };
type Kind = 'percent' | 'minutes';
const says = (e: Extra) => (e.percent ? `${e.percent}% more` : `${e.minutes} more ${e.minutes === 1 ? 'minute' : 'minutes'}`);

/** Extra time for single learners in a test with a time limit, before they start or while they write. */
export function ExtraTimes({ classId, scope, itemId, runs, roster }: { classId: string; scope: ExamScope & { minutes: number }; itemId: string; runs: ExamRun[]; roster: Person[] }) {
  const saved = useExtraTimes(classId, scope.id), always = useAlwaysExtra(classId);
  const [open, setOpen] = useState<{ who: string; fixed: boolean } | null>(null);
  const [kind, setKind] = useState<Kind>('percent'), [amount, setAmount] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  // What each has here: saved for this test, or what they always have (support.ts) until they start.
  const runOf = (id: string) => runs.find((r) => r.learnerId === id), savedOf = (id: string) => saved.find((e) => e.learnerId === id);
  const given = Object.fromEntries(roster.flatMap(({ id }) => { const e = savedOf(id) ?? (runOf(id) ? undefined : always[id]); return e ? [[id, e]] : []; })) as Record<string, Extra>;
  const people = [...roster].sort((a, b) => a.name.localeCompare(b.name));
  const list = people.filter((p) => given[p.id]), free = people.filter((p) => !given[p.id] && !runOf(p.id)?.submittedMs);
  const show = (who: string, fixed: boolean) => {
    const e = given[who];
    setKind(e?.minutes ? 'minutes' : 'percent'); setAmount(String(e?.percent ?? e?.minutes ?? 25)); setError(''); setOpen({ who, fixed });
  };
  const name = people.find((p) => p.id === open?.who)?.name ?? '', n = Number(amount), good = Number.isInteger(n) && n >= 1 && n <= EXTRA_MAX[kind];
  const chosen: Extra | null = good ? (kind === 'percent' ? { percent: n } : { minutes: n }) : null;
  const save = async (extra: Extra | null) => {
    if (!open?.who) return setError(tr('Choose a learner.'));
    if (extra === null && !open.fixed) return setError(`Write a number from 1 to ${EXTRA_MAX[kind]}.`);
    const run = runOf(open.who);
    // Less time than they have already had hands their work in at once.
    if (run && !run.submittedMs && timeLeft({ ...run, extra: extra ?? undefined }, scope.minutes, serverNow()) === 0
      && !(await ask(`${name} has had more time than this already. Change it and hand in ${name}’s ${scope.word} now? You can’t undo this.`, { ok: 'Change it and hand in', danger: true }))) return;
    setBusy(true); setError('');
    try { await setExtraTime(classId, scope.id, itemId, open.who, extra); setOpen(null); } catch (e) {
      console.error(e);
      setError((e as { code?: string }).code === 'functions/failed-precondition' ? `${name} has handed in the ${scope.word}. Open it again to give more time.` : 'We couldn’t save the extra time. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  return <div className="extra-time">
    <span className="extra-time-h">Extra time</span>
    {list.length > 0 && <ul>{list.map((p) => {
      const inIt = !!runOf(p.id)?.submittedMs;
      return <li key={p.id}><span><b>{p.name}</b> <span>{says(given[p.id])}{(savedOf(p.id) ? savedOf(p.id)!.always : always[p.id]) ? ', as in every test' : ''}, {minutesFor(scope.minutes, given[p.id])} minutes in all</span></span>
        {!inIt && <button type="button" className="btn small-btn" aria-label={`Change ${p.name}’s extra time`} onClick={() => show(p.id, true)}>Change</button>}</li>;
    })}</ul>}
    {free.length > 0 && <button type="button" className="btn small-btn" onClick={() => show('', false)}>Give extra time…</button>}
    {open && <Window title={open.fixed ? `${name}’s extra time` : 'Give extra time'} size="sm" className="exam-reopen" onClose={() => setOpen(null)} closeDisabled={busy} onSubmit={() => void save(chosen)} actions={<>
      {open.fixed && savedOf(open.who) && <button type="button" className="btn" disabled={busy} onClick={() => void save(null)}>Take it away</button>}
      <button type="button" className="btn" disabled={busy} onClick={() => setOpen(null)}>Cancel</button>
      <button type="submit" className="btn primary" disabled={busy || !chosen}>{busy ? 'Saving…' : open.fixed ? 'Save' : 'Give extra time'}</button>
    </>}>
      {!open.fixed && <div className="field"><span>{tr('Learner')}</span>
        <Select label={tr('Learner')} value={open.who} placeholder={tr('Choose a learner')} options={free.map((p) => ({ v: p.id, label: p.name }))} onChange={(who) => { setError(''); setOpen({ who, fixed: false }); }} /></div>}
      <div className="field"><span id="extra-how">How much more</span>
        <span className="extra-time-how"><input inputMode="numeric" aria-labelledby="extra-how" value={amount} onChange={(e) => { setAmount(e.target.value.replace(/\D/g, '').slice(0, 3)); setError(''); }} />
          <Select<Kind> label="Percent or minutes" value={kind} options={[{ v: 'percent', label: 'percent' }, { v: 'minutes', label: 'minutes' }]} onChange={(k) => { setKind(k); setError(''); }} /></span>
        <small className="hint">{chosen ? `${minutesFor(scope.minutes, chosen)} minutes in all, not ${scope.minutes}.` : `Write a number from 1 to ${EXTRA_MAX[kind]}.`}{open.who && runOf(open.who) ? ` ${name} has started. The new time counts at once.` : ''}</small></div>
      {error && <p className="error" role="alert">{error}</p>}
    </Window>}
  </div>;
}
