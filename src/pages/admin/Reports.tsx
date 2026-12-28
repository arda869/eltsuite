import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { ask, tell } from '../../lib/ask';
import { openMenuAt } from '../../components/ContextMenu';
import { showToast } from '../../components/Window';
import { UiIcon } from '../../components/UiIcon';
import { Chevron } from '../../components/Chevron';
import type { Reason, ReportOf } from '../../lib/safety';
import { ago, dateStr, Empty, PageHead, Panel, Pills, plural } from './ui';
import './reports.css';

// What people have reported. A class's teachers read reports about their learners, an organisation's admins read theirs, and the ELT Suite team those with no organisation,
// about an admin or somebody outside, or that waited a day. The copy was made by our server (functions/safety/reports.js).

type Who = { key: string; name: string; role: 'teacher' | 'learner' };
type Line = { by: string; name: string; at: number; text: string; voice?: { secs: number }; with?: string; deleted?: boolean; target?: boolean };
export type Report = {
  id: string; kind: ReportOf['kind']; reason: Reason; note: string; at: number; status: 'open' | 'closed'; result: 'down' | 'stopped' | 'both' | 'none' | null; closedAt: number | null; late: boolean;
  by: Who; about: Who; className: string; copy: Line[]; gone: boolean; pictures?: string[]; voice?: { secs: number; parts: string[] }; org: string | null; orgName: string; suite: boolean; where: { group?: boolean };
  stop?: { days: number; until: number } | null; answeredBy?: { name: string; at: number };
};
const answer = (d: { id: string; action: 'down' | 'stop' | 'lift' | 'close'; days?: number }) => httpsCallable(getFunctions(app, 'us-central1'), 'answerReport')(d);

/** Whose: an organisation's, the ELT Suite team's, or the ones about learners in a teacher's own classes. */
export function useReports({ org, teacher }: { org?: string; teacher?: string }) {
  const [list, setList] = useState<Report[] | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    setList(null); setError(false);
    return onSnapshot(query(collection(db, 'reports'), teacher ? where('teachers', 'array-contains', teacher) : org ? where('org', '==', org) : where('suite', '==', true)), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Report, 'id'>), id: d.id })).sort((a, b) => b.at - a.at)), () => setError(true));
  }, [org, teacher]);
  return { list, error };
}

const REASON: Record<Reason, string> = { unkind: 'Unkind or threatening', rude: 'Rude words or pictures', private: 'Asks for private things', other: 'Something else' };
const THING: Record<ReportOf['kind'], string> = { message: 'A message', person: 'A person', post: 'A post in a class discussion', board: 'A post on a class board', call: 'A call' };
const first = (n: string) => n.split(' ')[0] || 'this person';

export function Reports({ org, wordsToo }: { org?: { id: string; name: string }; wordsToo?: React.ReactNode }) {
  return (
    <div className="hq-page">
      <PageHead title="Reports" lede={org ? 'What teachers and learners have reported. The person who is reported isn’t told who sent the report.' : 'Reports with no organisation, about an admin or somebody from outside, and reports nobody answered in 24 hours.'} />
      <ReportList org={org} />
      <p className="hint rq-info"><UiIcon name="info" size={15} /> <span>{org ? 'The class’s teachers read reports about their learners too. New reports also come by email. If nobody answers in 24 hours, the report comes to the ELT Suite team. Closed reports are deleted after 90 days.' : 'New reports also come to super admins by email. Closed reports are deleted after 90 days.'}</span></p>
      {wordsToo}
    </div>
  );
}

/** The reports themselves, to answer and closed. */
export function ReportList({ org, teacher }: { org?: { id: string; name: string }; teacher?: string }) {
  const { list, error } = useReports({ org: org?.id, teacher }), [show, setShow] = useState<'open' | 'closed'>('open');
  const open = (list ?? []).filter((r) => r.status === 'open'), closed = (list ?? []).filter((r) => r.status === 'closed'), shown = show === 'open' ? open : closed;
  return (
    <div className={teacher ? 'rq-mine' : 'rq-all'}>
      {!!list?.length && <Pills label="Which reports" value={show} onChange={(v) => setShow(v as 'open' | 'closed')} options={[{ v: 'open', label: 'To answer', n: open.length }, { v: 'closed', label: 'Closed', n: closed.length }]} />}
      {error ? <Panel><p className="error" role="alert">{teacher ? 'We couldn’t open the reports. Check your connection and try again.' : org ? `${org.name}’s admins read these reports. If you’re one of them, check your connection and try again.` : 'We couldn’t open the reports. Check your connection and try again.'}</p></Panel>
        : !list ? <Panel><p role="status">One moment…</p></Panel>
        : !shown.length ? <Panel><Empty title={show === 'open' ? 'No reports to answer' : 'No closed reports'} text={show === 'open' ? 'When someone reports a message, a person or a post, the report appears here.' : 'Reports you’ve answered stay here for 90 days.'} /></Panel>
        : <ul className="rq">{shown.map((r) => <li key={r.id}><OneReport r={r} team={!org && !teacher} /></li>)}</ul>}
    </div>
  );
}

function OneReport({ r, team }: { r: Report; team: boolean }) {
  const [busy, setBusy] = useState(false), f = first(r.about.name), post = r.kind === 'post' || r.kind === 'board', thing = post ? 'post' : 'message';
  const run = async (d: Parameters<typeof answer>[0], done: string) => {
    setBusy(true);
    try { await answer(d); showToast(done); } catch (e) {
      console.error(e);
      const said = e as { code?: string; message?: string };
      void tell(/permission-denied|failed-precondition/.test(said.code ?? '') && said.message ? said.message : 'We couldn’t answer the report. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  const down = r.result === 'down' || r.result === 'both', stopped = !!r.stop && r.stop.until > Date.now(), canTake = r.copy.length > 0 && !down && !r.gone;
  const takeDown = async () => { if (await ask(`Take this ${thing} down? Everyone ${post ? 'in the class' : 'in the chat'} stops seeing it. You can’t undo this. The copy in this report stays until the report is deleted.`, { ok: 'Take it down', danger: true })) void run({ id: r.id, action: 'down' }, `The ${thing} is down`); };
  const stop = async (days: number) => { if (await ask(`Stop ${r.about.name} writing for ${plural(days, 'day')}? ${f} can’t write in Messages, class discussions or class boards until then, and is told so. Lessons still work. You can let ${f} write again from this report.`, { ok: `Stop ${f} writing`, danger: true })) void run({ id: r.id, action: 'stop', days }, `${f} can’t write for ${plural(days, 'day')}`); };
  const how = [down && `${post ? 'Post' : 'Message'} taken down`, r.stop && (stopped ? `${f} can’t write until ${dateStr(r.stop.until)}` : `${f} was stopped for ${plural(r.stop.days, 'day')}`), r.status === 'closed' && !down && !r.stop && 'Closed'].filter(Boolean).join(' · ');
  return (
    <article className="rq-one" aria-label={`Report about ${r.about.name || 'someone'}`}>
      <header className="rq-h">
        <h2>{r.about.name || 'Someone'}</h2>
        <span className={'rq-state' + (r.status === 'open' ? ' new' : '')}>{r.status === 'open' ? (r.late ? 'Waited a day' : 'New') : how}</span>
      </header>
      <p className="rq-sub">{THING[r.kind]}{r.className ? ` · ${r.className}` : ''}{r.kind === 'message' && r.where?.group ? ' · in a group' : ''}{team && r.orgName ? ` · ${r.orgName}` : ''} · {r.about.role === 'teacher' ? 'Teacher' : 'Learner'}</p>
      {r.copy.length > 0 && (
        <ol className="rq-copy" aria-label={`The ${thing} and what came before it`}>
          {r.copy.map((l, i) => (
            <li key={i} className={l.target ? 'is' : ''}>
              <span className="rq-by">{l.name || 'Someone'} · {new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{l.target && r.copy.length > 1 && <b> · Reported</b>}</span>
              <span className="rq-text">{l.text || (l.deleted ? 'Deleted before the report was sent' : l.voice ? 'A voice note' : 'No words')}{l.with ? ` (with “${l.with}”)` : ''}</span>
              {l.target && <Kept r={r} />}
            </li>
          ))}
        </ol>
      )}
      {r.gone && <p className="hint">This message was already deleted when the report was sent.</p>}
      <p className="rq-why"><b>{REASON[r.reason]}</b>{r.note && <> · “{r.note}”</>}</p>
      <p className="rq-sub">Sent by {r.by.name || 'someone'} · {ago(r.at)}{r.answeredBy ? ` · Answered${r.answeredBy.name ? ` by ${r.answeredBy.name}` : ''} ${ago(r.answeredBy.at)}` : ''}</p>
      <div className="rq-acts">
        {canTake && <button type="button" className={'btn' + (r.status === 'open' ? ' primary' : '')} disabled={busy} onClick={() => void takeDown()}>Take the {thing} down</button>}
        {stopped
          ? <button type="button" className="btn" disabled={busy} onClick={() => void run({ id: r.id, action: 'lift' }, `${f} can write again`)}>Let {f} write again</button>
          : <button type="button" className={'btn' + (r.status === 'open' && !canTake ? ' primary' : '')} disabled={busy} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [1, 7, 30].map((d) => ({ label: `For ${plural(d, 'day')}`, onClick: () => void stop(d) })))}>Stop {f} writing <Chevron size={12} /></button>}
        {r.status === 'open' && <button type="button" className="btn" disabled={busy} onClick={() => void run({ id: r.id, action: 'close' }, 'The report is closed')}>Close the report</button>}
      </div>
    </article>
  );
}

/** The pictures and sound kept with the report. */
function Kept({ r }: { r: Report }) {
  const [pics, setPics] = useState<string[]>([]), [sound, setSound] = useState(''), ids = (r.pictures ?? []).join(), parts = (r.voice?.parts ?? []).join();
  useEffect(() => {
    let on = true;
    const read = async (id: string) => String((await getDoc(doc(db, 'reports', r.id, 'media', id))).data()?.data ?? '');
    if (ids) void Promise.all(ids.split(',').map(read)).then((x) => on && setPics(x.filter(Boolean)), () => {});
    if (parts) void Promise.all(parts.split(',').map(read)).then((x) => on && setSound(x.every(Boolean) ? URL.createObjectURL(new Blob(x.map((p) => Uint8Array.from(atob(p), (c) => c.charCodeAt(0))), { type: 'audio/mpeg' })) : ''), () => {});
    return () => { on = false; };
  }, [r.id, ids, parts]);
  useEffect(() => () => { if (sound) URL.revokeObjectURL(sound); }, [sound]);
  return (
    <>
      {pics.map((p, i) => <img key={i} className="rq-pic" src={p} alt="A picture in the reported message" />)}
      {sound && <audio controls src={sound} aria-label="The reported voice note" />}
    </>
  );
}
