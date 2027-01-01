import { useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, doc, getDoc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { app, db } from '../../lib/firebase';
import { PLACES, titleOf, type FaultRecord } from '../../../functions/errors/clean.js';
import { shortRef } from '../../lib/problem';
import { Chevron } from '../../components/Chevron';
import { ago, Empty, PageHead, Panel, Pills, Setting } from './ui';
import type { Go } from './types';
import './errors.css';

type Row = { id: string; text: string; place: string; browser: string; screen: string; build: number; error: string; at: number; name: string; email: string; state: 'open' | 'answered' };
const when = (at: number) => new Date(at).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const first = (r: Row) => r.name.split(' ')[0] || 'the teacher';

/** What teachers told us with Report a problem (functions/problems). One that came after an error leads to it, and back (Errors.tsx). */
export function Problems({ go, open }: { go: Go; open: string }) {
  const [rows, setRows] = useState<Row[] | null>(null), [failed, setFailed] = useState(false), [show, setShow] = useState<Row['state']>('open'), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [errors, setErrors] = useState<Record<string, string>>({});
  useEffect(() => onSnapshot(query(collection(db, 'problemReports'), orderBy('at', 'desc'), limit(300)), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...d.data() }) as Row)), () => setFailed(true)), []);
  // The one an error led here for.
  const led = useRef(''), asked = rows?.find((r) => r.id === open)?.state;
  useEffect(() => { if (asked && led.current !== open) { led.current = open; setShow(asked); window.setTimeout(() => document.getElementById('problem-' + open)?.scrollIntoView({ block: 'center' }), 100); } }, [asked, open]);
  const named = [...new Set((rows ?? []).map((r) => r.error).filter(Boolean))].join();
  useEffect(() => { for (const id of named.split(',')) if (id) void getDoc(doc(db, 'appErrors', id)).then((s) => { if (s.exists()) setErrors((e) => ({ ...e, [id]: titleOf(s.data() as FaultRecord) })); }, () => {}); }, [named]);
  const mark = async (r: Row, state: Row['state']) => {
    setBusy(r.id); setNote('');
    try { await httpsCallable(getFunctions(app, 'us-central1'), 'answerProblem')({ id: r.id, state }); } catch { setNote('We couldn’t save that. Check your connection and try again.'); } finally { setBusy(''); }
  };
  const of = (s: Row['state']) => (rows ?? []).filter((r) => r.state === s), seen = of(show);
  return (
    <div className="hq-page er-page">
      <PageHead title="Problems from teachers" lede="What teachers tell us with Report a problem. Each report has the teacher’s name and email, so you can answer. We delete a report after 90 days, and with the teacher’s account." />
      <Panel title="From teachers" action={rows && <Pills label="Which reports to show" value={show} onChange={(v) => setShow(v as Row['state'])} options={[{ v: 'open', label: 'Open', n: of('open').length }, { v: 'answered', label: 'Answered', n: of('answered').length }]} />}>
        {note && <p className="error" role="alert">{note}</p>}
        {failed ? <p className="error" role="alert">We couldn’t open the reports. Check your connection and try again.</p>
          : !rows ? <p role="status">One moment…</p>
          : !seen.length ? <Empty title={show === 'open' ? 'Nothing to answer' : 'No answered reports yet'} text={show === 'open' ? 'When a teacher reports a problem, the report appears here.' : 'When you mark a report as answered, the report moves here.'} />
          : seen.map((r) => (
            <div key={r.id} id={'problem-' + r.id}><Setting title={`${r.name || r.email} · ${PLACES[r.place] ?? PLACES.other}`} about={<>
              <span className="pr-said">{r.text}</span>
              <span className="er-n">{ago(r.at)}, {r.email}</span>
              {errors[r.error] && <span className="er-n">After an error: <button type="button" className="btn link" onClick={() => go({ tab: 'errors', e: r.error })}>{errors[r.error]}</button></span>}
              <details className="er-more"><summary>Details <Chevron /></summary>
                <dl><dt>Time</dt><dd>{when(r.at)}</dd><dt>Browser</dt><dd>{r.browser || 'Not known'}</dd><dt>Screen</dt><dd>{r.screen || 'Not known'}</dd><dt>Version</dt><dd>{r.build ? when(r.build) : 'Not known'}</dd>{r.error && <><dt>Error</dt><dd>{shortRef(r.error)}</dd></>}</dl>
              </details>
            </>}>
              <a className="btn small-btn" href={`mailto:${r.email}?subject=${encodeURIComponent('Your report to ELT Suite')}&body=${encodeURIComponent(`Hello ${first(r)},\n\n\n\nYou wrote on ${when(r.at)}:\n${r.text}\n`)}`}>Answer by email</a>
              <button type="button" className={'btn small-btn' + (r.state === 'open' ? ' primary' : '')} disabled={busy === r.id} onClick={() => void mark(r, r.state === 'open' ? 'answered' : 'open')}>{r.state === 'open' ? 'Mark as answered' : 'Move to “Open”'}</button>
            </Setting></div>
          ))}
      </Panel>
    </div>
  );
}
