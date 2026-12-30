import './making.css';
import { lazy, Suspense, useMemo, useState } from 'react';
import { LinkCode } from './LinkCode';
import { AccessRow, AddPeople, GeneralAccess, ShareShell } from '../components/ShareShell';
import { PersonFace } from '../components/avatars';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { useAppOn, useMyOrg } from '../lib/admin';
import type { Person } from '../lib/chat';
import { useTeacherClasses } from '../lib/coteach';
import { useDirectory } from '../lib/directory';
import { surveyPolicy } from '../../functions/surveys/model.js';
import { placeCard, sendEach } from '../lib/sendMaterial';
import type { SharedDoc } from '../lib/sharedDocs';
import { surveyOf } from './making';
import { answerPath, desk, linkTo, openNow, roundNow, useSurveyState, whyNot, type SurveyState } from './store';

// Who is asked: classes, colleagues, or anyone with a link, in the one Share window. Sending it opens the survey; a card
// with its link goes to each person in Messages. When it stops taking answers is here too.

const AddToLesson = lazy(() => import('../tools/AddToLesson').then((m) => ({ default: m.AddToLesson })));
const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
export const answersCount = (n: number) => (n === 1 ? '1 answer' : `${n} answers`);
const day = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function ShareSurvey({ id, title, state, anonymous, uid, before, onColleague, onLesson, onClose }: { id: string; title: string; state: SurveyState | null; anonymous: boolean; uid: string; /** Changes still to be kept go first. */ before: () => Promise<unknown>; /** To write it together, not to answer it. */ onColleague: () => void; onLesson: () => void; onClose: () => void }) {
  const dir = useDirectory(), org = useMyOrg(), { classes } = useTeacherClasses(uid), messages = useAppOn()('messages'), limit = org ? surveyPolicy(org) : 'anyone';
  const [picked, setPicked] = useState<string[]>([]), [note, setNote] = useState(''), [tell, setTell] = useState(true), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [wrong, setWrong] = useState('');
  const round = roundNow(state), open = openNow(round), to = state?.to ?? { classes: {}, org: null, people: {} };
  const mine = (classes ?? []).filter((c) => c.status === 'active' && (c.teacherId === uid || c.coTeachers?.[uid]?.role === 'co'));
  const mates = useMemo(() => { const m = new Map<string, Person>(); for (const g of dir?.groups ?? []) for (const p of g.people) if (p.role === 'teacher' && p.key !== uid) m.set(p.key, p); return [...m.values()]; }, [dir, uid]);
  const count = (c: { id: string; learnerCount?: number }) => { const n = c.learnerCount ?? dir?.groups.find((g) => g.id === c.id)?.people.filter((p) => p.role === 'learner').length; return n === undefined ? 'Your class' : n === 1 ? '1 learner' : `${n} learners`; };
  const square = <span className="s2-class"><UiIcon name="groups" size={18} /></span>;
  const options = [
    ...mine.filter((c) => !to.classes[c.id]).map((c) => ({ key: 'c:' + c.id, name: c.name, sub: count(c), face: square })),
    ...(org && limit !== 'class' && !to.org ? [{ key: 'org', name: `Everyone at ${org.name}`, sub: 'Every teacher', face: square }] : []),
    ...(limit === 'class' ? [] : mates.filter((p) => !to.people[p.key]).map((p) => ({ key: 'p:' + p.key, name: p.name, sub: 'Colleague', face: <PersonFace id={p.key} name={p.name} size={36} /> }))),
  ];
  const run = async (work: () => Promise<unknown>, plain: string) => { setBusy(true); setWrong(''); setSaid(''); try { await work(); return true; } catch (e) { setWrong(whyNot(e, plain)); return false; } finally { setBusy(false); } };
  // The first person asked opens it, with the questions as they are now.
  const opened = async () => { await before(); if (!open) await desk(id, 'start'); };
  const people = (keys: string[]) => keys.filter((k) => k.startsWith('p:')).map((k) => k.slice(2));
  const send = async () => {
    const cls = picked.filter((k) => k.startsWith('c:')).map((k) => k.slice(2)), who = people(picked), all = picked.includes('org');
    const ok = await run(async () => {
      await opened();
      await desk(id, 'to', { ...(cls.length ? { classes: [...Object.keys(to.classes), ...cls] } : {}), ...(who.length ? { people: [...Object.keys(to.people), ...who] } : {}), ...(all ? { org: true } : {}) });
    }, 'We couldn’t send the survey. Check your connection and try again.');
    if (!ok) return;
    const names = picked.map((k) => options.find((o) => o.key === k)?.name ?? '').filter(Boolean).join(', ');
    setPicked([]); setNote('');
    if (!(tell && messages && dir)) return setSaid(`${names} can answer it now. Nobody has been sent a message.`);
    const words = note.trim() || `Please answer this survey: ${title}. ${anonymous ? 'Your answers are anonymous.' : 'Your name goes with your answers.'}`;
    let missed = 0;
    const post = async (list: Person[], classId?: string) => { if (!list.length) return; const t = await sendEach(dir.me, list, () => placeCard({ kind: 'survey', title, to: answerPath(id, classId) }, dir.me, words, note)).catch(() => ({ sent: [], notAllowed: [], failed: list })); missed += t.failed.length + t.notAllowed.length; };
    setBusy(true);
    for (const c of cls) await post(dir.groups.flatMap((g) => g.people).filter((p, i, l) => p.role === 'learner' && p.classId === c && l.findIndex((x) => x.key === p.key) === i), c);
    await post(all ? mates.filter((p) => org?.teachers?.[p.key]) : mates.filter((p) => who.includes(p.key)));
    setBusy(false);
    setSaid(`Sent to ${names}.${missed ? ` ${missed === 1 ? 'One person hasn’t' : `${missed} people haven’t`} been told in Messages. Copy the link and give it to them yourself.` : ''}`);
  };
  const drop = async (name: string, more: object) => { if (await ask(`Stop asking ${name}? They can’t open the survey any more. Answers you already have stay.`, { ok: 'Stop asking' })) await run(() => desk(id, 'to', more), 'We couldn’t change that. Check your connection and try again.'); };
  const link = async (on: boolean) => {
    if (on) return void run(async () => { await opened(); await desk(id, 'link', { on: true }); }, 'We couldn’t turn the link on. Check your connection and try again.');
    if (await ask('Turn off this link? It stops working straight away. If you turn it on again, you’ll get a new link. Answers you already have stay. You can’t undo this.', { ok: 'Turn off the link', danger: true })) void run(() => desk(id, 'link', { on: false }), 'We couldn’t turn the link off. Check your connection and try again.');
  };
  const until = round?.closesAt ? 'date' : round?.most ? 'most' : 'hand';
  const when = (closesAt: number | null, most: number | null) => run(() => desk(id, 'when', { closesAt, most }), 'We couldn’t change that. Check your connection and try again.');
  const url = state?.link ? linkTo(state.link.token) : '', classIds = Object.keys(to.classes), gone = (k: string) => <button type="button" className="btn small-btn" disabled={busy} onClick={() => void drop(k === 'org' ? `everyone at ${org?.name ?? 'your organisation'}` : k.startsWith('c:') ? to.classes[k.slice(2)].name : to.people[k.slice(2)], k === 'org' ? { org: false } : k.startsWith('c:') ? { classes: classIds.filter((c) => c !== k.slice(2)) } : { people: Object.keys(to.people).filter((p) => p !== k.slice(2)) })}>Stop asking</button>;
  return (
    <ShareShell name={title} onClose={onClose} link={url || undefined} actions={picked.length ? <><button type="button" className="btn s2-cancel" disabled={busy} onClick={() => setPicked([])}>Cancel</button><button type="button" className="btn primary" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Send the survey'}</button></> : undefined}>
      <AddPeople placeholder={limit === 'class' ? 'Ask a class' : 'Ask a class or colleagues'} options={options} loading={!classes || !!dir?.loading} picked={picked.map((k) => options.find((o) => o.key === k)!).filter(Boolean)} onPick={(o) => { setPicked((l) => [...l, o.key]); setSaid(''); }} onUnpick={(k) => setPicked((l) => l.filter((x) => x !== k))} />
      {wrong && <p className="s2-msg err" role="alert">{wrong}</p>}
      <p className="s2-msg" role="status">{said}</p>
      {picked.length > 0 ? (
        <div className="s2-send">
          <p className="svsh-who"><UiIcon name={anonymous ? 'lock' : 'person'} size={16} /> {anonymous ? 'Anonymous. You won’t see who wrote an answer.' : 'With names. You’ll see each person’s answers.'}{!state?.locked && ' You can’t change this after the first answer.'}</p>
          {messages && <><label className="el-check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /><span>Tell them in Messages</span></label>
            {tell && <textarea className="s2-note" rows={3} aria-label="Message" placeholder="Add a message, if you like" value={note} onChange={(e) => setNote(e.target.value)} />}</>}
        </div>
      ) : (
        <>
          {(classIds.length > 0 || to.org || Object.keys(to.people).length > 0) && (
            <section><h3 className="wn-label">Who can answer</h3>
              {classIds.map((c) => <AccessRow key={c} face={square} name={to.classes[c].name} sub={mine.find((x) => x.id === c) ? count(mine.find((x) => x.id === c)!) : 'Class'} right={gone('c:' + c)} />)}
              {to.org && <AccessRow face={square} name={`Everyone at ${org?.name ?? 'your organisation'}`} right={gone('org')} />}
              {Object.entries(to.people).map(([k, n]) => <AccessRow key={k} face={<PersonFace id={k} name={n} size={36} />} name={n} sub="Colleague" right={gone('p:' + k)} />)}
            </section>
          )}
          <GeneralAccess open={!!url} about={url ? 'Anyone with the link can answer, without an account.' : org && limit !== 'anyone' ? 'Your organisation doesn’t allow surveys for people outside it.' : 'Turn on a link to ask anyone, without an account.'}>
            <NSelect className="s2-sel" aria-label="Who can open it with the link" value={url ? 'on' : 'off'} disabled={busy || (!url && !!org && limit !== 'anyone')} onChange={(e) => void link(e.target.value === 'on')}><option value="off">Only the people above</option><option value="on">Anyone with the link</option></NSelect>
          </GeneralAccess>
          {url && <LinkCode url={url} title={title} />}
          {round && (
            <section className="svsh-when"><h3 className="wn-label">Taking answers</h3>
              <div className="svsh-row"><span className="svsh-state" data-open={open || undefined}>{open ? 'Open' : 'Closed'}</span><span>{answersCount(round.count)}</span>
                <button type="button" className="btn small-btn" disabled={busy} onClick={() => void run(() => (open ? desk(id, 'stop') : before().then(() => desk(id, 'start'))), 'We couldn’t change that. Check your connection and try again.')}>{open ? 'Close the survey' : 'Open it again'}</button></div>
              {open && <div className="svsh-row">
                <NSelect aria-label="How long it is open" value={until} disabled={busy} onChange={(e) => void (e.target.value === 'hand' ? when(null, null) : e.target.value === 'date' ? when(Date.now() + 7 * 864e5, null) : when(null, Math.max(round.count + 1, 30)))}><option value="hand">Until I close it</option><option value="date">Until a day and time</option><option value="most">Until a number of answers</option></NSelect>
                {until === 'date' && <input type="datetime-local" aria-label="Closes on" key={round.closesAt} defaultValue={local(round.closesAt!)} onBlur={(e) => { const t = new Date(e.target.value).getTime(); if (t && t !== round.closesAt) void when(t, null); }} />}
                {until === 'most' && <input type="number" aria-label="Closes after this many answers" min={round.count + 1} max={5000} key={round.most} defaultValue={round.most!} onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n !== round.most) void when(null, n); }} />}
              </div>}
              {open && round.closesAt && <p className="hint">Closes on {day(round.closesAt)}.</p>}
            </section>
          )}
          <button type="button" className="s2-link svsh-mate" onClick={onLesson}>Put this survey in a lesson…</button>
          <button type="button" className="s2-link svsh-mate" onClick={onColleague}>Write this survey with a colleague…</button>
        </>
      )}
    </ShareShell>
  );
}

/** The same window from a list of files, where the survey isn't open. */
export function SurveyShare({ d, onColleague, onClose }: { d: SharedDoc; onColleague: () => void; onClose: () => void }) {
  const state = useSurveyState(d.id, true), [placing, setPlacing] = useState(false);
  return placing ? <Suspense fallback={null}><AddToLesson d={d} onClose={onClose} /></Suspense> : state === undefined ? null : <ShareSurvey id={d.id} title={d.title} state={state} anonymous={state?.locked ? state.anonymous : surveyOf(d.survey).anonymous} uid={d.owner} before={async () => {}} onColleague={onColleague} onLesson={() => setPlacing(true)} onClose={onClose} />;
}
