import './making.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LinkCode } from './LinkCode';
import { AccessRow, AddPeople, GeneralAccess, ShareShell } from '../components/ShareShell';
import { AddToLesson } from '../tools/AddToLesson';
import { giveSurvey, surveyIn } from '../beside/give';
import { showDone } from '../components/UndoToast';
import type { Into } from '../tools/model';
import { PersonFace } from '../components/avatars';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { useAppOn, useMyOrg } from '../lib/admin';
import type { Person } from '../lib/chat';
import { canEdit, useTeacherClasses } from '../lib/coteach';
import { useDirectory } from '../lib/directory';
import { surveyPolicy } from '../../functions/surveys/model.js';
import { placeCard, sendEach } from '../lib/sendMaterial';
import type { SharedDoc } from '../lib/sharedDocs';
import { surveyOf } from './making';
import { viewWords } from '../../functions/surveys/languages.js';
import { readyCodes } from '../../functions/surveys/translation.js';
import { PickLanguage, SendLanguages, type LangChoice } from './SendLanguages';
import { answerPath, closeWords, countLine, desk, linkTo, openNow, roundNow, useSurveyState, whyNot, type SurveyState } from './store';

// The one window a survey is sent from: to a class (it stands in the class, and a message tells its learners), into a lesson,
// or by a link or QR code. Who was asked, when it closes and Close the survey are here too, and the way to show the dashboard
// or to write the survey with a colleague.

type Way = 'class' | 'lesson' | 'link';
const WAYS: [Way, string][] = [['class', 'A class'], ['lesson', 'In a lesson'], ['link', 'A link or QR code']];

const local = (t: number) => new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const day = (t: number) => new Date(t).toLocaleString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function SendSurvey({ d, title, state, anonymous, uid, before, into, onColleague, onDashboard, onClose }: { d: SharedDoc; /** The class it was opened from: chosen already, with the topic it goes in. */ into?: Into; /** To show the results, not to ask. */ onDashboard: () => void; title: string; state: SurveyState | null; anonymous: boolean; uid: string; /** Changes still to be kept go first. */ before: () => Promise<unknown>; /** To write it together, not to answer it. */ onColleague: () => void; onClose: () => void }) {
  const id = d.id, dir = useDirectory(), nav = useNavigate(), org = useMyOrg(), { classes } = useTeacherClasses(uid), messages = useAppOn()('messages'), limit = org ? surveyPolicy(org) : 'anyone';
  const [way, setWay] = useState<Way>('class'), [placing, setPlacing] = useState(false), [picked, setPicked] = useState<string[]>([]), [note, setNote] = useState(''), [tell, setTell] = useState(true), [busy, setBusy] = useState(false), [said, setSaid] = useState(''), [wrong, setWrong] = useState('');
  const round = roundNow(state), open = openNow(round), to = state?.to ?? { classes: {}, org: null, people: {} };
  const mine = (classes ?? []).filter((c) => c.status === 'active' && canEdit(c, uid));
  const mates = useMemo(() => { const m = new Map<string, Person>(); for (const g of dir?.groups ?? []) for (const p of g.people) if (p.role === 'teacher' && p.key !== uid) m.set(p.key, p); return [...m.values()]; }, [dir, uid]);
  const count = (c: { id: string; learnerCount?: number }) => { const n = c.learnerCount ?? dir?.groups.find((g) => g.id === c.id)?.people.filter((p) => p.role === 'learner').length; return n === undefined ? 'Your class' : n === 1 ? '1 learner' : `${n} learners`; };
  // Where it is in each class it was given to: on its own there, only in a lesson, or gone. Only the first has it already.
  const [places, setPlaces] = useState<Record<string, 'own' | 'lesson' | ''>>({}), given = JSON.stringify(Object.entries(to.classes).flatMap(([c, x]) => (x.via ? [[c, x.via]] : [])));
  useEffect(() => { let on = true; void Promise.all((JSON.parse(given) as [string, string[]][]).map(async ([c, via]) => [c, await surveyIn(c, via)] as const)).then((l) => on && setPlaces(Object.fromEntries(l))); return () => void (on = false); }, [given]);
  // The languages that are ready, and which one people get. It is kept as it is chosen, also before the survey goes out.
  const codes = useMemo(() => readyCodes(surveyOf(d.survey), title), [d.survey, title]), [chosen, setChosen] = useState<LangChoice | null>(null), choice = chosen ?? { start: state?.langs?.start ?? '', of: state?.langs?.of ?? {} }, [linkLang, setLinkLang] = useState('');
  const from = useRef(into?.classId);
  useEffect(() => { const c = from.current; if (!c || !classes) return; from.current = undefined; if (mine.some((x) => x.id === c) && !to.classes[c]) setPicked(['c:' + c]); }, [classes]); // eslint-disable-line react-hooks/exhaustive-deps
  const square = <span className="s2-class"><UiIcon name="groups" size={18} /></span>;
  const options = [
    ...mine.filter((c) => !to.classes[c.id] || (to.classes[c.id].via && places[c.id] !== 'own')).map((c) => ({ key: 'c:' + c.id, name: c.name, sub: count(c), face: square })),
    ...(org && limit !== 'class' && !to.org ? [{ key: 'org', name: `Everyone at ${org.name}`, sub: 'Every teacher', face: square }] : []),
    ...(limit === 'class' ? [] : mates.filter((p) => !to.people[p.key]).map((p) => ({ key: 'p:' + p.key, name: p.name, sub: 'Colleague', face: <PersonFace id={p.key} name={p.name} size={36} /> }))),
  ];
  const run = async (work: () => Promise<unknown>, plain: string) => { setBusy(true); setWrong(''); setSaid(''); try { await work(); return true; } catch (e) { setWrong((e as { said?: string }).said ?? whyNot(e, plain)); return false; } finally { setBusy(false); } };
  // The first person asked opens it, with the questions as they are now.
  const opened = async () => { await before(); if (!open || !round?.count) await desk(id, 'start'); }; // until somebody has answered, it goes out as it is now
  const people = (keys: string[]) => keys.filter((k) => k.startsWith('p:')).map((k) => k.slice(2));
  const send = async () => {
    const cls = picked.filter((k) => k.startsWith('c:')).map((k) => k.slice(2)), who = people(picked), all = picked.includes('org'), tells = tell && messages && !!dir;
    const names = picked.map((k) => options.find((o) => o.key === k)?.name ?? '').filter(Boolean).join(', ');
    const words = note.trim() || `Please answer this survey: ${title}. ${anonymous ? 'Your answers are anonymous.' : 'I can see your name with your answers.'}`;
    let missed = 0;
    const post = async (list: Person[], classId?: string) => { if (!tells || !list.length) return; const t = await sendEach(dir!.me, list, () => placeCard({ kind: 'survey', title, to: answerPath(id, classId) }, dir!.me, words, note)).catch(() => ({ sent: [], notAllowed: [], failed: list })); missed += t.failed.length + t.notAllowed.length; };
    const ok = await run(async () => {
      await before();
      // It stands in each class, and asks it from there: hiding or deleting it there stops that class's answers. One that has
      // it is done, so pressing Send again after a problem never puts it there twice.
      for (const c of cls) {
        await giveSurvey(id, { classId: c, className: mine.find((x) => x.id === c)?.name ?? 'the class', topicId: c === into?.classId ? into.topicId || null : null });
        await post(dir?.groups.flatMap((g) => g.people).filter((p, i, l) => p.role === 'learner' && p.classId === c && l.findIndex((x) => x.key === p.key) === i) ?? [], c);
        setPicked((l) => l.filter((k) => k !== 'c:' + c));
      }
      if (!who.length && !all) return;
      await opened();
      await desk(id, 'to', { ...(who.length ? { people: [...Object.keys(to.people), ...who] } : {}), ...(all ? { org: true } : {}) });
      await post(all ? mates.filter((p) => org?.teachers?.[p.key]) : mates.filter((p) => who.includes(p.key)));
    }, 'We couldn’t send the survey. Check your connection and try again.');
    if (!ok) return;
    setPicked([]); setNote('');
    // Opened from a class: back to it, where the survey now is.
    if (into && cls.length === 1 && cls[0] === into.classId && !who.length && !all && !missed) { onClose(); nav(`/class/${into.classId}`); return showDone(`Sent to ${names}. The survey is in the class.`, 'Open the survey', () => nav(`/doc/${id}`)); }
    const there = cls.length ? ` The survey is in ${cls.length === 1 ? 'the class' : 'each class'} too.` : '';
    setSaid(tells ? `Sent to ${names}.${there}${missed ? ` ${missed === 1 ? 'One person hasn’t' : `${missed} people haven’t`} been told in Messages. Turn on the link and give it to them yourself.` : ''}` : `${names} can answer it now.${there} Nobody has been sent a message.`);
  };
  const drop = async (name: string, more: object) => { if (await ask(`Stop asking ${name}? They can’t open the survey any more. Answers you already have stay.`, { ok: 'Stop asking' })) await run(() => desk(id, 'to', more), 'We couldn’t change that. Check your connection and try again.'); };
  const link = async (on: boolean) => {
    if (on) return void run(async () => { await opened(); await desk(id, 'link', { on: true }); }, 'We couldn’t turn the link on. Check your connection and try again.');
    if (await ask('Turn off this link? It stops working straight away. If you turn it on again, you’ll get a new link. Answers you already have stay. You can’t undo this.', { ok: 'Turn off the link', danger: true })) void run(() => desk(id, 'link', { on: false }), 'We couldn’t turn the link off. Check your connection and try again.');
  };
  const inLang = (c: LangChoice) => { setChosen(c); void run(() => desk(id, 'langs', c), 'We couldn’t change the languages. Check your connection and try again.').then((ok) => { if (!ok) setChosen(null); }); };
  const until = round?.closesAt ? 'date' : round?.most ? 'most' : 'hand';
  const when = (closesAt: number | null, most: number | null) => run(() => desk(id, 'when', { closesAt, most }), 'We couldn’t change that. Check your connection and try again.');
  const url = state?.link ? linkTo(state.link.token, codes.length > 1 ? linkLang : '') : '', classIds = Object.keys(to.classes), unask = (k: string) => <button type="button" className="btn small-btn" disabled={busy} onClick={() => void drop(k === 'org' ? `everyone at ${org?.name ?? 'your organisation'}` : k.startsWith('c:') ? to.classes[k.slice(2)].name : to.people[k.slice(2)], k === 'org' ? { org: false } : k.startsWith('c:') ? { classes: classIds.filter((c) => c !== k.slice(2)) } : { people: Object.keys(to.people).filter((p) => p !== k.slice(2)) })}>Stop asking</button>;
  const done = !!round?.final && !open, others = classIds.length > 0 || to.org || Object.keys(to.people).length > 0;
  const shut = async () => { if (anonymous ? await ask(closeWords(title), { ok: 'Close the survey' }) : true) void run(() => desk(id, 'stop'), 'We couldn’t close the survey. Check your connection and try again.'); };
  if (placing) return <AddToLesson d={{ ...d, title }} inLesson into={into} onClose={() => setPlacing(false)} onAdded={onClose} />;
  return (
    <ShareShell say="Send" name={title} onClose={onClose} link={way === 'link' && url ? url : undefined} actions={way === 'class' && picked.length ? <><button type="button" className="btn s2-cancel" disabled={busy} onClick={() => setPicked([])}>Cancel</button><button type="button" className="btn primary" disabled={busy} onClick={() => void send()}>{busy ? 'Sending…' : 'Send the survey'}</button></> : undefined}>
      <div className="seg svsh-ways" role="group" aria-label="How you send it">{WAYS.map(([k, name]) => <button key={k} type="button" className={way === k ? 'on' : ''} aria-pressed={way === k} onClick={() => { setWay(k); setSaid(''); setWrong(''); }}>{name}</button>)}</div>
      <p className="svsh-who"><UiIcon name={anonymous ? 'lock' : 'person'} size={16} /> <span>{anonymous ? 'Anonymous. You see the results when you close the survey, if five people or more have answered. You won’t see who wrote an answer.' : 'With names. You see each person’s answers beside their name.'}{!state?.locked && ' You can’t change this after the first answer.'}</span></p>
      {done ? <p className="svsh-way">This survey is closed for good, because it’s anonymous. To ask people again, choose Ask again under Answers.</p>
        : round && !open && (round.count > 0 || round.hidden) ? <p className="svsh-way">This survey is closed. Open the survey again below, then you can send it.</p> : way === 'class' ? (
        // The list of names opens inside the window, whole.
        <div className="svsh-way svsh-people" onFocus={(e) => { const box = e.currentTarget; window.setTimeout(() => box.querySelector('.wpp-pop')?.scrollIntoView({ block: 'nearest' }), 80); }}>
          <AddPeople placeholder={limit === 'class' ? 'Choose a class' : 'Choose a class or colleagues'} options={options} loading={!classes || !!dir?.loading} picked={picked.map((k) => options.find((o) => o.key === k)!).filter(Boolean)} onPick={(o) => { setPicked((l) => [...l, o.key]); setSaid(''); }} onUnpick={(k) => setPicked((l) => l.filter((x) => x !== k))} />
          {!picked.length && <p className="hint">The survey goes in the class, and a message tells the learners. They can answer straight away.</p>}
          {picked.length > 0 && messages && <div className="s2-send"><label className="el-check"><input type="checkbox" checked={tell} onChange={(e) => setTell(e.target.checked)} /><span>Tell them in Messages</span></label>
            {tell && <textarea className="s2-note" rows={3} aria-label="Message" placeholder="Add a message, if you like" value={note} onChange={(e) => setNote(e.target.value)} />}</div>}
        </div>
      ) : way === 'lesson' ? (
        <div className="svsh-way"><p className="hint">The survey goes in a lesson you choose. Learners can answer when you press “Ask this class” in the lesson.</p>
          <button type="button" className="btn" disabled={busy} onClick={() => void run(before, 'We couldn’t save the survey. Check your connection and try again.').then((ok) => ok && setPlacing(true))}>Choose a lesson…</button></div>
      ) : (
        <div className="svsh-way"><GeneralAccess open={!!url} about={url ? 'Anyone with the link can answer, without an account.' : org && limit !== 'anyone' ? 'Your organisation doesn’t allow surveys for people outside it.' : 'Turn on a link to ask anyone, without an account.'}>
          <NSelect className="s2-sel" aria-label="Who can open it with the link" value={url ? 'on' : 'off'} disabled={busy || (!url && !!org && limit !== 'anyone')} onChange={(e) => void link(e.target.value === 'on')}><option value="off">Nobody: the link is off</option><option value="on">Anyone with the link</option></NSelect>
        </GeneralAccess>
          {url && <><p className="hint">Use this link for as many people as you like. Each person’s answers stay apart.</p>{codes.length > 1 && <div className="svsh-row"><span>This link opens in</span><PickLanguage codes={codes} value={linkLang} first="A language they choose" label="The language this link opens in" onPick={setLinkLang} /></div>}<LinkCode url={url} title={linkLang ? `${title}, ${viewWords(linkLang)}` : title} /></>}</div>
      )}
      {codes.length > 1 && !done && way !== 'link' && <SendLanguages codes={codes} choice={choice} busy={busy} onChange={inLang} classes={[...classIds.map((c) => ({ id: c, name: to.classes[c].name })), ...picked.filter((k) => k.startsWith('c:') && !to.classes[k.slice(2)]).map((k) => ({ id: k.slice(2), name: mine.find((c) => c.id === k.slice(2))?.name ?? 'A class' }))]} people={[...Object.entries(to.people).map(([k, name]) => ({ id: k, name })), ...people(picked).filter((k) => !to.people[k]).map((k) => ({ id: k, name: mates.find((p) => p.key === k)?.name ?? 'A colleague' }))]} />}
      {wrong && <p className="s2-msg err" role="alert">{wrong}</p>}
      <p className="s2-msg" role="status">{said}</p>
      {others && (
        <section><h3 className="wn-label">Who was asked</h3>
          {classIds.map((c) => <AccessRow key={c} face={square} name={to.classes[c].name} sub={to.classes[c].via && c in places ? places[c] === 'own' ? 'In the class' : places[c] ? 'In a lesson' : 'You’ve deleted it from the class' : mine.find((x) => x.id === c) ? count(mine.find((x) => x.id === c)!) : 'Class'} right={unask('c:' + c)} />)}
          {to.org && <AccessRow face={square} name={`Everyone at ${org?.name ?? 'your organisation'}`} right={unask('org')} />}
          {Object.entries(to.people).map(([k, n]) => <AccessRow key={k} face={<PersonFace id={k} name={n} size={36} />} name={n} sub="Colleague" right={unask('p:' + k)} />)}
        </section>
      )}
      {round && (
        <section className="svsh-when"><h3 className="wn-label">Taking answers</h3>
          <div className="svsh-row"><span className="svsh-state" data-open={open || undefined}>{open ? 'Open' : 'Closed'}</span><span>{firstUpper(countLine(round))}</span>
            {!done && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void (open ? shut() : run(() => before().then(() => desk(id, 'start')), 'We couldn’t open the survey. Check your connection and try again.'))}>{open ? 'Close the survey' : 'Open the survey again'}</button>}</div>
          {open && <div className="svsh-row">
            <NSelect aria-label="How long it is open" value={until} disabled={busy} onChange={(e) => void (e.target.value === 'hand' ? when(null, null) : e.target.value === 'date' ? when(Date.now() + 7 * 864e5, null) : when(null, Math.max(round.count + 1, 30)))}><option value="hand">Until I close it</option><option value="date">Until a day and time</option>{(!anonymous || until === 'most') && <option value="most">Until a number of answers</option>}</NSelect>
            {until === 'date' && <input type="datetime-local" aria-label="Closes on" key={round.closesAt} defaultValue={local(round.closesAt!)} onBlur={(e) => { const t = new Date(e.target.value).getTime(); if (t && t !== round.closesAt) void when(t, null); }} />}
            {until === 'most' && !anonymous && <input type="number" aria-label="Closes after this many answers" min={round.count + 1} max={5000} key={round.most} defaultValue={round.most!} onBlur={(e) => { const n = Number(e.target.value); if (Number.isInteger(n) && n !== round.most) void when(null, n); }} />}
          </div>}
          {open && round.closesAt && <p className="hint">Closes on {day(round.closesAt)}.</p>}
        </section>
      )}
      <div className="svsh-more"><button type="button" className="s2-link" onClick={onDashboard}>Share the dashboard…</button><button type="button" className="s2-link" onClick={onColleague}>Write this survey with a colleague…</button></div>
    </ShareShell>
  );
}
const firstUpper = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

/** The same window from a list of files, where the survey isn't open. */
export function SurveyShare({ d, onColleague, onClose }: { d: SharedDoc; onColleague: () => void; onClose: () => void }) {
  const state = useSurveyState(d.id, true), nav = useNavigate();
  return state === undefined ? null : <SendSurvey d={d} title={d.title} state={state} anonymous={state?.locked ? state.anonymous : surveyOf(d.survey).anonymous} uid={d.owner} before={async () => {}} onColleague={onColleague} onDashboard={() => nav(`/doc/${d.id}?tab=dashboard&share=1`)} onClose={onClose} />;
}
