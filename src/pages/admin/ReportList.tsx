import { SoundPlayer } from '../../media/Player';
import { useEffect, useState } from 'react';
import { collection, doc, getDoc, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app, db } from '../../lib/firebase';
import { ask, tell } from '../../lib/ask';
import { openMenuAt } from '../../components/ContextMenu';
import { ReportDownload } from '../../components/ReportDownload';
import { showToast, Window } from '../../components/Window';
import type { Report as Page } from '../../lib/reportFiles';
import { UiIcon } from '../../components/UiIcon';
import { Chevron } from '../../components/Chevron';
import type { Reason, ReportOf } from '../../lib/safety';
import type { Org } from '../../lib/admin';
import { newsLine } from '../../lib/newsLine';
import { ago, dateStr, Empty, Panel, Pills, plural } from './ui';
import './reports.css';

// What people have reported. A class's teachers read reports about their learners, an organisation's admins read theirs, and the ELT Suite team those with no organisation,
// about an admin or somebody outside, or that waited a day. The copy was made by our server (functions/safety/reports.js).

type Who = { key: string; name: string; role: 'teacher' | 'learner' };
/** What was done about a report, and by whom. A closed one has the note its closer wrote. */
type Done = { what: 'down' | 'stop' | 'lift' | 'close' | 'open' | 'keep'; by: string; at: number; note?: string; days?: number; on?: boolean };
type Line = { by: string; name: string; at: number; text: string; voice?: { secs: number }; with?: string; deleted?: boolean; target?: boolean;
  /** It was deleted or changed before the report: these are the words from before (functions/messaging/kept.js). */ was?: 'deleted' | 'changed' | 'taken'; wasAt?: number;
  pictures?: string[]; gifs?: string[]; sound?: { secs: number; parts: string[] }; file?: { name: string; size: number; parts: string[] } };
export type Report = {
  id: string; kind: ReportOf['kind']; reason: Reason; note: string; at: number; status: 'open' | 'closed'; result: 'down' | 'stopped' | 'both' | 'none' | null; closedAt: number | null; late: boolean;
  by: Who; about: Who; className: string; copy: Line[]; gone: boolean; pictures?: string[]; voice?: { secs: number; parts: string[] }; org: string | null; orgName: string; suite: boolean; where: { group?: boolean };
  stop?: { days: number; until: number } | null; answeredBy?: { name: string; at: number }; log?: Done[]; kept?: boolean; closedOn?: number | null; /** What its sender has been told already. */ told?: string;
};
const answer = (d: { id: string; action: Done['what']; days?: number; note?: string; on?: boolean }) => httpsCallable(getFunctions(app, 'us-central1'), 'answerReport')(d);

/** Whose: an organisation's, the ELT Suite team's, or the ones about learners in a teacher's own classes. */
export function useReports({ org, teacher }: { org?: string; teacher?: string }) {
  const [list, setList] = useState<Report[] | null>(null), [error, setError] = useState(false);
  useEffect(() => {
    setList(null); setError(false);
    return onSnapshot(query(collection(db, 'reports'), teacher ? where('teachers', 'array-contains', teacher) : org ? where('org', '==', org) : where('suite', '==', true)), (s) => setList(s.docs.map((d) => ({ ...(d.data() as Omit<Report, 'id'>), id: d.id })).sort((a, b) => b.at - a.at)), () => setError(true));
  }, [org, teacher]);
  return { list, error };
}

const REASON: Record<Reason, string> = { unkind: 'Unkind or threatening', rude: 'Rude words or pictures', private: 'Asks for private things', meet: 'Asks to meet', worried: 'Worried about someone', other: 'Something else' };
const THING: Record<ReportOf['kind'], string> = { message: 'A message', person: 'A person', post: 'A post in a class discussion', board: 'A post on a class board', call: 'A call' };
const KEEP_DAYS = 90; // REPORT_DAYS in functions/safety/reports.js
const goes = (r: Report) => { const at = r.closedOn ?? r.closedAt; return at ? at + KEEP_DAYS * 864e5 : 0; };
const when = (at: number) => new Date(at).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });
const DID = (d: Done, thing: string) => (d.what === 'down' ? `Took the ${thing} down` : d.what === 'stop' ? `Stopped the writing for ${plural(d.days ?? 1, 'day')}` : d.what === 'lift' ? 'Let them write again' : d.what === 'close' ? 'Closed the report' : d.what === 'open' ? 'Opened the report again' : d.on ? 'Chose to keep the report' : 'Stopped keeping the report');
const WAS = (l: Line) => (l.was === 'changed' ? `Before it was changed, ${when(l.wasAt ?? 0)}` : l.was === 'taken' ? `Taken down, ${when(l.wasAt ?? 0)}` : `Deleted by ${l.name || 'the person who wrote it'}, ${when(l.wasAt ?? 0)}`);
const first = (n: string) => n.split(' ')[0] || 'this person';

/** The reports themselves, to answer and closed. */
export function ReportList({ org, teacher, orgs = [] }: { org?: { id: string; name: string }; teacher?: string; /** Every organisation, for the ELT Suite team: whose admin somebody is. */ orgs?: Org[] }) {
  const { list, error } = useReports({ org: org?.id, teacher }), [show, setShow] = useState<'open' | 'closed'>('open');
  const open = (list ?? []).filter((r) => r.status === 'open'), closed = (list ?? []).filter((r) => r.status === 'closed'), shown = show === 'open' ? open : closed;
  return (
    <div className={teacher ? 'rq-mine' : 'rq-all'}>
      {!!list?.length && <Pills label="Which reports" value={show} onChange={(v) => setShow(v as 'open' | 'closed')} options={[{ v: 'open', label: 'To answer', n: open.length }, { v: 'closed', label: 'Closed', n: closed.length }]} />}
      {error ? <Panel><p className="error" role="alert">{teacher ? 'We couldn’t open the reports. Check your connection and try again.' : org ? `${org.name}’s admins read these reports. If you’re one of them, check your connection and try again.` : 'We couldn’t open the reports. Check your connection and try again.'}</p></Panel>
        : !list ? <Panel><p role="status">One moment…</p></Panel>
        : !shown.length ? <Panel><Empty title={show === 'open' ? 'No reports to answer' : 'No closed reports'} text={show === 'open' ? 'When someone reports a message, a person or a post, the report appears here.' : 'Reports you close stay here for 90 days, or longer if you keep them.'} /></Panel>
        : <ul className="rq">{shown.map((r) => <li key={r.id}><OneReport r={r} team={!org && !teacher} adminOf={adminOf(orgs, r.about)} /></li>)}</ul>}
    </div>
  );
}

/** A report about an admin is the team's to answer: the card says so. */
const adminOf = (orgs: Org[], who: Who) => orgs.find((o) => { const e = who.role === 'teacher' && o.teachers[who.key]?.email.toLowerCase(); return !!e && o.adminEmails.includes(e); })?.name ?? '';

function OneReport({ r, team, adminOf = '' }: { r: Report; team: boolean; adminOf?: string }) {
  const [busy, setBusy] = useState(false), [closing, setClosing] = useState(false), kept = useKept(r), f = first(r.about.name), post = r.kind === 'post' || r.kind === 'board', thing = post ? 'post' : 'message';
  const run = async (d: Parameters<typeof answer>[0], done: string) => {
    setBusy(true);
    try { await answer(d); showToast(done); } catch (e) {
      console.error(e);
      const said = e as { code?: string; message?: string };
      void tell(/permission-denied|failed-precondition/.test(said.code ?? '') && said.message ? said.message : 'We couldn’t answer the report. Check your connection and try again.');
    } finally { setBusy(false); }
  };
  const down = r.result === 'down' || r.result === 'both', stopped = !!r.stop && r.stop.until > Date.now(), canTake = r.copy.some((l) => l.target) && !down && !r.gone;
  const takeDown = async () => { if (await ask(`Take this ${thing} down? Everyone ${post ? 'in the class' : 'in the chat'} stops seeing the ${thing}. You can’t undo this. The copy in this report stays until the report is deleted.`, { ok: `Take the ${thing} down`, danger: true })) void run({ id: r.id, action: 'down' }, `The ${thing} is down`); };
  const stop = async (days: number) => { if (await ask(`Stop ${r.about.name} writing for ${plural(days, 'day')}? ${f} can’t write in Messages, class discussions or class boards until then, and is told so. Lessons still work. You can let ${f} write again from this report.`, { ok: `Stop ${f} writing`, danger: true })) void run({ id: r.id, action: 'stop', days }, `${f} can’t write for ${plural(days, 'day')}`); };
  const keep = async (on: boolean) => {
    if (!on && goes(r) && goes(r) < Date.now() && !(await ask(`Stop keeping this report? It was closed more than ${KEEP_DAYS} days ago, so we delete the report now. You can’t undo this.`, { ok: 'Stop keeping the report', cancel: 'Keep the report', danger: true }))) return;
    void run({ id: r.id, action: 'keep', on }, on ? 'We’ll keep this report' : `The report goes ${KEEP_DAYS} days after somebody closes it`);
  };
  const how = [down && `${post ? 'Post' : 'Message'} taken down`, r.stop && (stopped ? `${f} can’t write until ${dateStr(r.stop.until)}` : `${f} was stopped for ${plural(r.stop.days, 'day')}`), r.status === 'closed' && !down && !r.stop && 'Closed'].filter(Boolean).join(' · ');
  return (
    <article className="rq-one" aria-label={`Report about ${r.about.name || 'someone'}`}>
      <header className="rq-h">
        <h2>{r.about.name || 'Someone'}</h2>
        <span className={'rq-state' + (r.status === 'open' ? ' new' : '')}>{r.status === 'open' ? [r.late && !how ? 'Waited a day' : '', how || (r.late ? '' : r.log?.some((d) => d.what === 'open') ? 'Open again' : 'New')].filter(Boolean).join(' · ') : how}</span>
      </header>
      <p className="rq-sub">{THING[r.kind]}{r.className ? ` · ${r.className}` : ''}{r.kind === 'message' && r.where?.group ? ' · in a group' : ''}{team && r.orgName && r.orgName !== adminOf ? ` · ${r.orgName}` : ''} · {adminOf ? `Admin of ${adminOf}` : r.about.role === 'teacher' ? 'Teacher' : 'Learner'}</p>
      {r.copy.length > 0 && (
        <ol className="rq-copy" aria-label={r.kind === 'person' ? `What ${f} deleted or changed in the chat` : `The ${thing} and what came before it`}>
          {r.copy.map((l, i) => (
            <li key={i} className={l.target ? 'is' : ''}>
              <span className="rq-by">{l.name || 'Someone'} · {new Date(l.at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}{l.target && r.copy.length > 1 && <b> · Reported</b>}</span>
              {l.was && <span className="rq-was">{WAS(l)}</span>}
              <span className="rq-text">{l.text || (l.deleted ? 'Deleted before the report was sent' : l.voice ? 'A voice note' : 'No words')}{l.with ? ` (with “${l.with}”)` : ''}</span>
              {l.target && <Kept {...kept} />}
              {!!(l.pictures || l.gifs || l.sound || l.file) && <LineMedia report={r.id} l={l} />}
            </li>
          ))}
        </ol>
      )}
      {r.gone && !r.copy.some((l) => l.target && l.was) && <p className="hint">This message was already deleted when the report was sent.</p>}
      <p className="rq-why"><b>{REASON[r.reason]}</b>{r.note && <> · “{r.note}”</>}</p>
      <p className="rq-sub">Sent by {r.by.name || 'someone'} · {ago(r.at)}{r.answeredBy && !r.log?.length ? ` · Answered${r.answeredBy.name ? ` by ${r.answeredBy.name}` : ''} ${ago(r.answeredBy.at)}` : ''}</p>
      {!!r.log?.length && (
        <div className="rq-log">
          <h3>What was done</h3>
          <ol>{r.log.map((d, i) => <li key={i}><span className="rq-by">{d.by || 'Someone'} · {when(d.at)}</span><span className="rq-text">{DID(d, thing)}{d.note ? <>: “{d.note}”</> : ''}</span></li>)}</ol>
        </div>
      )}
      <label className="rq-keep"><input type="checkbox" checked={!!r.kept} disabled={busy} onChange={(e) => void keep(e.target.checked)} /> <span>Keep this report<span className="rq-by">{r.kept ? 'The report stays until you turn this off.' : r.status === 'closed' && goes(r) ? `If you don’t, we delete the report on ${dateStr(goes(r))}.` : `If you don’t, we delete the report ${KEEP_DAYS} days after somebody closes it.`}</span></span></label>
      <div className="rq-acts">
        {canTake && <button type="button" className={'btn' + (r.status === 'open' ? ' primary' : '')} disabled={busy} onClick={() => void takeDown()}>Take the {thing} down</button>}
        {stopped
          ? <button type="button" className="btn" disabled={busy} onClick={() => void run({ id: r.id, action: 'lift' }, `${f} can write again`)}>Let {f} write again</button>
          : <button type="button" className={'btn' + (r.status === 'open' && !canTake && !how ? ' primary' : '')} disabled={busy} aria-haspopup="menu" onClick={(e) => openMenuAt(e.currentTarget, [1, 7, 30].map((d) => ({ label: `For ${plural(d, 'day')}`, onClick: () => void stop(d) })))}>Stop {f} writing <Chevron size={12} /></button>}
        {r.status === 'open' ? <button type="button" className={'btn' + (how && !canTake ? ' primary' : '')} disabled={busy} onClick={() => setClosing(true)}>Close the report…</button>
          : <button type="button" className="btn" disabled={busy} onClick={() => void run({ id: r.id, action: 'open' }, 'The report is open again')}>Open the report again</button>}
        <ReportDownload pages make={() => page(r, kept.pics)} disabled={!kept.ready} label="Download" />
        {kept.sound && <a className="btn" href={kept.sound} download="Reported voice note.mp3">Download the voice note</a>}
      </div>
      {closing && <CloseReport r={r} onClose={() => setClosing(false)} />}
    </article>
  );
}

/** Closing asks what was done. The note stays with the report, for the people who read it. */
function CloseReport({ r, onClose }: { r: Report; onClose: () => void }) {
  // Its sender hears once (functions/safety/reports.js): when something was done, or else now.
  const told = !!r.told || (!r.log && !!r.answeredBy);
  const [note, setNote] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const send = async () => {
    if (!note.trim() || busy) return;
    setBusy(true); setError('');
    try { await answer({ id: r.id, action: 'close', note: note.trim() }); onClose(); showToast('The report is closed'); } catch (e) {
      console.error(e);
      const said = e as { code?: string; message?: string };
      setError(/permission-denied|failed-precondition/.test(said.code ?? '') && said.message ? said.message : 'We couldn’t close the report. Check your connection and try again. What you wrote is still here.');
      setBusy(false);
    }
  };
  return (
    <Window size="sm" className="rq-close" title="Close this report" onClose={onClose} outsideCloses={!note.trim()} initial="textarea" onSubmit={() => void send()}
      actions={<><button type="button" className="btn" onClick={onClose}>Cancel</button><button type="submit" className="btn primary" disabled={!note.trim() || busy}>{busy ? 'Closing…' : 'Close the report'}</button></>}>
      <label className="field">
        <span>What did you do?</span>
        <textarea rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="For example: I talked to the learner and told our safeguarding lead." />
      </label>
      <p className="hint">Everyone who reads this report sees your note, with your name. {r.about.name || 'The person it’s about'} and {r.by.name || 'the person who sent it'} don’t.</p>
      <p className="hint">{told ? 'We’ve told' : 'We’ll tell'} {r.by.name || 'the person who sent it'}: “{newsLine({ id: r.id, to: '', at: 0, kind: 'result', what: r.kind, result: r.result === 'both' ? 'down' : r.result ?? 'none' })}”</p>
      {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}

/** The report as pages for the school's own file. */
function page(r: Report, pictures: string[]): Page {
  const who = (x: Who) => `${x.name || 'Someone'} (${x.role})`, closed = r.closedOn ?? r.closedAt;
  return {
    title: `Report about ${r.about.name || 'someone'}`, context: [r.orgName, r.className].filter(Boolean).join(' · ') || 'ELT Suite', columns: ['', ''],
    rows: [
      ['About', who(r.about)], ['What was reported', THING[r.kind] + (r.where?.group ? ', in a group' : '')], ['Reason', REASON[r.reason] ?? r.reason],
      ...(r.note ? [['What the sender wrote', r.note]] : []), ['Sent by', who(r.by)], ['Sent', when(r.at)], ['State', r.status === 'open' ? 'Open' : closed ? `Closed, ${when(closed)}` : 'Closed'],
      ...(!r.log?.length && r.answeredBy ? [['Answered by', `${r.answeredBy.name}, ${when(r.answeredBy.at)}`]] : []),
    ],
    note: 'This report has people’s names in it. Keep it where only the people who need it can read it.',
    sheets: [
      ...(r.copy.length ? [{ title: r.kind === 'person' ? 'What was deleted or changed' : 'What was written', context: r.kind === 'person' ? 'In the chat, before the report' : 'The reported message is marked', columns: ['When', 'Who', 'Words'], pictures, rows: r.copy.map((l) => [when(l.at), l.name || 'Someone', `${l.target ? '(Reported) ' : ''}${l.was ? `(${WAS(l)}) ` : ''}${l.text || (l.deleted ? 'Deleted before the report was sent' : l.voice ? 'A voice note' : 'No words')}${l.with ? ` (with “${l.with}”)` : ''}${l.target && r.voice ? ' The sound isn’t in this file. Download the voice note from the report.' : ''}`]) }] : []),
      ...(r.log?.length ? [{ title: 'What was done', context: 'In ELT Suite', columns: ['When', 'Who', 'What'], rows: r.log.map((d) => [when(d.at), d.by || 'Someone', DID(d, r.kind === 'message' ? 'message' : 'post') + (d.note ? `: ${d.note}` : '')]) }] : []),
    ],
  };
}

/** The pictures and sound kept with the report. */
function useKept(r: Pick<Report, 'id' | 'pictures' | 'voice'>) {
  const [pics, setPics] = useState<string[] | null>(null), [sound, setSound] = useState(''), ids = (r.pictures ?? []).join(), parts = (r.voice?.parts ?? []).join();
  useEffect(() => {
    let on = true;
    const read = async (id: string) => String((await getDoc(doc(db, 'reports', r.id, 'media', id))).data()?.data ?? '');
    if (ids) void Promise.all(ids.split(',').map(read)).then((x) => on && setPics(x.filter(Boolean)), () => on && setPics([]));
    else setPics([]);
    if (parts) void Promise.all(parts.split(',').map(read)).then((x) => on && setSound(x.every(Boolean) ? URL.createObjectURL(new Blob(x.map((p) => Uint8Array.from(atob(p), (c) => c.charCodeAt(0))), { type: 'audio/mpeg' })) : ''), () => {});
    return () => { on = false; };
  }, [r.id, ids, parts]);
  useEffect(() => () => { if (sound) URL.revokeObjectURL(sound); }, [sound]);
  return { pics: pics ?? [], sound, ready: !!pics };
}
/** What came with one line: pictures, GIFs, a voice note and a file, from the report's own copies. */
function LineMedia({ report, l }: { report: string; l: Line }) {
  const { pics, sound } = useKept({ id: report, pictures: l.pictures, voice: l.sound });
  const save = async () => {
    try {
      const got = await Promise.all(l.file!.parts.map(async (id) => String((await getDoc(doc(db, 'reports', report, 'media', id))).data()?.data ?? '')));
      if (!got.every(Boolean)) throw Error('A piece is missing.');
      const url = URL.createObjectURL(new Blob(got.map((x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0))), { type: 'application/octet-stream' }));
      Object.assign(document.createElement('a'), { href: url, download: l.file!.name }).click();
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) { console.error(e); void tell('We couldn’t download the file. Check your connection and try again.'); }
  };
  return (
    <>
      <Kept pics={[...pics, ...(l.gifs ?? [])]} sound={sound} />
      {l.file && <button type="button" className="btn small-btn rq-file" onClick={() => void save()}><UiIcon name="download" size={16} /> Download “{l.file.name}”</button>}
    </>
  );
}
function Kept({ pics, sound }: { pics: string[]; sound: string }) {
  return (
    <>
      {pics.map((p, i) => <img key={i} className="rq-pic" src={p} alt="A picture in the reported message" />)}
      {sound && <SoundPlayer url={sound} title="The reported voice note" />}
    </>
  );
}
