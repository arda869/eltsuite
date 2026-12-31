import { useEffect, useRef, useState } from 'react';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { collection, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { app, db } from '../../lib/firebase';
import { PLACES, titleOf, type FaultRecord } from '../../../functions/errors/clean.js';
import { copyText } from '../../lib/copyText';
import { Chevron } from '../../components/Chevron';
import { ago, dateStr, Empty, PageHead, Panel, Pills, plural, Setting } from './ui';
import type { Go } from './types';
import './errors.css';

type Row = FaultRecord & { id: string };
type Show = 'open' | 'quiet' | 'fixed';
const WHO: Record<string, string> = { teacher: 'Teachers', learner: 'Learners', visitor: 'People not signed in' };
const list = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

/** The errors as text, for whoever fixes them: the same as Details shows, and nothing about who. */
const asText = (rows: Row[]) => rows.map((r) => [
  `${titleOf(r)}${r.back ? ' (it was marked as fixed, and is back)' : ''}`,
  `Error: ${[r.name, r.words].filter(Boolean).join(': ')}`,
  `${plural(r.count, 'time')}${r.people ? `, ${plural(r.people, 'person', 'people')}` : ''}. First ${new Date(r.first).toISOString()}, last ${new Date(r.last).toISOString()}`,
  r.kind === 'job' ? '' : `Where: ${r.places.join(', ')}. Who: ${r.who.join(', ')}. Browsers: ${r.browsers.join(', ') || 'not known'}`,
  r.build ? `Version: ${new Date(r.build).toISOString()}` : '',
  r.lines.length ? `Code: ${r.lines.join(' < ')}` : '',
].filter(Boolean).join('\n')).join('\n\n');

// What broke for teachers and learners. Our server keeps it, with nothing about who (functions/errors).
export function Errors({ go, open }: { go: Go; open: string }) {
  const [rows, setRows] = useState<Row[] | null>(null), [failed, setFailed] = useState(false), [show, setShow] = useState<Show>('open'), [note, setNote] = useState(''), [busy, setBusy] = useState(''), [copied, setCopied] = useState(false);
  useEffect(() => onSnapshot(query(collection(db, 'appErrors'), orderBy('last', 'desc'), limit(300)), (s) => setRows(s.docs.map((d) => ({ id: d.id, ...(d.data() as FaultRecord) }))), () => setFailed(true)), []);
  // The one a teacher's report led here for (Problems.tsx).
  const led = useRef(''), asked = rows?.find((r) => r.id === open)?.state;
  useEffect(() => { if (asked && led.current !== open) { led.current = open; setShow(asked); window.setTimeout(() => document.getElementById('error-' + open)?.scrollIntoView({ block: 'center' }), 100); } }, [asked, open]);
  const answer = async (id: string, state: Show) => {
    setBusy(id); setNote('');
    try { await httpsCallable(getFunctions(app, 'us-central1'), 'answerError')({ id, state }); } catch { setNote('We couldn’t save that. Check your connection and try again.'); } finally { setBusy(''); }
  };
  const of = (s: Show) => (rows ?? []).filter((r) => r.state === s), seen = of(show);
  const copy = async () => { setNote(''); if (await copyText(asText(seen))) { setCopied(true); window.setTimeout(() => setCopied(false), 2000); } };
  return (
    <div className="hq-page er-page">
      <PageHead title="Errors" lede="When something breaks for a teacher or a learner, the error appears here. We email super admins about new errors, once an hour at most. The error doesn’t say who had it or what they wrote. If a teacher reports a problem just after an error, the error leads to the report. We delete each error 90 days after it last happened." />
      <Panel title="What broke" action={rows && <>{!!seen.length && <button type="button" className="btn small-btn" onClick={() => void copy()}>{copied ? 'Copied' : seen.length === 1 ? 'Copy this error' : `Copy these ${seen.length} errors`}</button>}<Pills label="Which errors to show" value={show} onChange={(v) => setShow(v as Show)} options={[{ v: 'open', label: 'To fix', n: of('open').length }, { v: 'quiet', label: 'No emails', n: of('quiet').length }, { v: 'fixed', label: 'Fixed', n: of('fixed').length }]} /></>}>
        {note && <p className="error" role="alert">{note}</p>}
        {failed ? <p className="error" role="alert">We couldn’t open the errors. Check your connection and try again.</p>
          : !rows ? <p role="status">One moment…</p>
          : !seen.length ? <Empty title={show === 'open' ? 'Nothing to fix' : show === 'fixed' ? 'No fixed errors yet' : 'No errors without emails'} text={show === 'open' ? 'When something breaks for a teacher or a learner, the error appears here.' : show === 'fixed' ? 'Choose “Mark as fixed” beside an error and the error moves here.' : 'Choose “Stop emails” beside an error and the error moves here.'} />
          : seen.map((r) => (
            <div key={r.id} id={'error-' + r.id}><Setting title={titleOf(r)} about={<>
              <span className="er-n">{plural(r.count, 'time')}{r.people ? `, ${plural(r.people, 'person', 'people')}` : ''}. Last {ago(r.last)}, first on {dateStr(r.first)}.{r.back && ' You marked this error as fixed, and the error is back.'}</span>
              {!!r.problems?.length && <span className="er-n">{r.problems.length === 1 ? 'A teacher told us about this error.' : `Teachers told us about this error ${r.problems.length} times.`} <button type="button" className="btn link" onClick={() => go({ tab: 'problems', p: r.problems!.at(-1) })}>See the report</button></span>}
              <details className="er-more" open={r.id === open || undefined}><summary>Details <Chevron /></summary>
                <dl>
                  <dt>Error</dt><dd><code>{[r.name, r.words].filter(Boolean).join(': ')}</code></dd>
                  {r.kind !== 'job' && <><dt>Where</dt><dd>{list([...new Set(r.places.map((p) => PLACES[p] ?? PLACES.other))])}</dd>
                    <dt>People</dt><dd>{r.who.map((w) => WHO[w] ?? w).join(', ')}</dd>
                    <dt>Browsers</dt><dd>{r.browsers.join(', ') || 'Not known'}</dd></>}
                  {!!r.build && <><dt>Version</dt><dd>Made on {new Date(r.build).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</dd></>}
                  {!!r.lines.length && <><dt>In the code</dt><dd><code>{r.lines.join('\n')}</code></dd></>}
                </dl>
              </details>
            </>}>
              {r.state !== 'open' ? <button type="button" className="btn small-btn" disabled={busy === r.id} onClick={() => void answer(r.id, 'open')}>Move to “To fix”</button> : <>
                <button type="button" className="btn small-btn" disabled={busy === r.id} onClick={() => void answer(r.id, 'quiet')}>Stop emails</button>
                <button type="button" className="btn small-btn primary" disabled={busy === r.id} onClick={() => void answer(r.id, 'fixed')}>Mark as fixed</button></>}
            </Setting></div>
          ))}
      </Panel>
    </div>
  );
}
