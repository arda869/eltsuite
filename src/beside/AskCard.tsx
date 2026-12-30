import { useMemo, useState } from 'react';
import { QuestionResult, SurveyInput } from '../components/Survey';
import { submitSurvey, useMySurvey, useResponses, useSharedResults, type SurveyResponse } from '../lib/survey';
import type { ClassDoc, Item } from '../lib/classes';
import type { Learner } from '../lib/learners';
import { askQ } from './ask';
import './beside.css';

// A quick question in a class. A learner answers with one press, in the list or on its page, and can change it until the
// teacher closes it. It is one question of the app's own questionnaire (lib/survey.ts), so its answers are kept, counted and
// drawn as a poll's are, and nothing about it is a mark.

type Me = { uid: string; learnerId: string; name: string };
export function AskLearner({ c, item, me, closed }: { c: ClassDoc | null; item: Item; me: Me; /** The item or its topic is closed. */ closed?: boolean }) {
  const a = item.ask!, q = useMemo(() => askQ(a), [a]), classId = c?.id ?? '', { mine, done } = useMySurvey(classId, a.id, me.uid);
  const [sent, setSent] = useState<number | null>(null), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const was = typeof mine?.q === 'number' ? mine.q : null, now = sent ?? was, over = !!a.closed || !!closed || (!!c && c.status !== 'active');
  // Numbers only, and only for someone who has answered: the rules don't let anyone else read them.
  const results = useSharedResults(classId, a.show === 'after' && done ? a.id : undefined);
  const send = async (v: number) => {
    if (over || busy || v === now) return;
    const before = sent;
    setSent(v); setBusy(true); setError('');
    try {
      await submitSurvey(classId, { surveyId: a.id, itemId: item.id, anonymous: false, uid: me.uid, learnerId: me.learnerId, name: me.name, answers: { q: v } });
    } catch { setSent(before); setError('We couldn’t save your answer. Check your connection and try again.'); }
    setBusy(false);
  };
  return (
    <div className="bs-ask" role="group" aria-label={a.q}>
      <SurveyInput q={q} value={now ?? undefined} onChange={(v) => { if (typeof v === 'number') void send(v); }} disabled={over} />
      {error ? <p className="error" role="alert">{error}</p> : <p className="hint" role="status">{over ? 'This question is closed.' : now === null ? 'Choose one answer.' : 'Your answer is saved. You can change it.'}</p>}
      {results?.q && now !== null && <div className="bs-ask-all"><strong>Your class</strong><QuestionResult q={q} r={results.q} /></div>}
    </div>
  );
}

/** The numbers, and the names behind one of them when it is pressed. */
export function AskTeacher({ classId, item, learners }: { classId: string; item: Item; learners: Learner[] }) {
  const a = item.ask!, all = useResponses(classId, a.id), [open, setOpen] = useState<number | null>(null);
  const names = (list: SurveyResponse[]) => list.map((r) => learners.find((l) => l.authUid === r.uid)?.displayName ?? r.name ?? 'Learner').sort((x, y) => x.localeCompare(y));
  const answered = new Set(all.map((r) => r.uid)), waits = learners.filter((l) => !answered.has(l.authUid ?? '')), most = Math.max(1, ...a.options.map((_, i) => all.filter((r) => r.answers?.q === i).length));
  const row = (label: string, list: string[], k: number, n: number) => (
    <li key={k}>
      <button type="button" className="bs-count" aria-expanded={open === k} disabled={!list.length} onClick={() => setOpen(open === k ? null : k)}>
        <span className="bs-count-l">{label}</span><span className="bs-count-b" aria-hidden="true"><i style={{ width: `${(n / most) * 100}%` }} /></span><b>{n}</b>
      </button>
      {open === k && list.length > 0 && <p className="bs-names">{list.join(', ')}</p>}
    </li>
  );
  return (
    <section className="bs-card" aria-label="Answers">
      <p className="hint">{all.length} of {learners.length} answered. Press a number to see the names.</p>
      <ul className="bs-counts">{a.options.map((o, i) => { const l = all.filter((r) => r.answers?.q === i); return row(o, names(l), i, l.length); })}</ul>
      {waits.length > 0 && learners.length > 0 && <ul className="bs-counts is-waits">{row('Not answered yet', waits.map((l) => l.displayName).sort((x, y) => x.localeCompare(y)), -1, waits.length)}</ul>}
    </section>
  );
}
