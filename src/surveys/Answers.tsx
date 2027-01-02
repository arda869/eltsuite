import { useEffect, useMemo, useRef, useState } from 'react';
import { questionsOf, answered, isWritten, otherKey, pathOf, type SurveyAnswers, type SurveyForm, type SurveyLook, type SurveyQ } from '../../functions/surveys/model.js';
import { looksFor, placeName, roundName, type Block } from '../../functions/surveys/board.js';
import { inPlainWords, NOT_ASKED } from '../../functions/surveys/results.js';
import { openMenuAt, type MenuItem } from '../components/ContextMenu';
import { usePhone } from '../components/phone';
import { NSelect } from '../components/Select';
import { Chevron } from '../components/Chevron';
import { PersonFace } from '../components/avatars';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { saveXlsx } from '../lib/reportFiles';
import { localZone } from '../lib/tz';
import { answeredWords, turnoutLine, useAsked, useTurnout } from './asked';
import { Chart, answeredBy, people, wordsOf } from './charts';
import './charts.css';
import './answers.css';
import { surveyColour } from './colour';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { fromKey } from '../../functions/surveys/said.js';
import { viewWords } from '../../functions/surveys/languages.js';
import { ThemesBar } from './Themes';
import { Quote, saidLines, spokenLine, Translating } from './Translated';
import { againWords, askWords, closeWords, desk, newsOf, openNow, whyNot, type SurveyState } from './store';
import { DashHead, WaitWords } from './DashHead';
import { LEFT } from './Blocks';
import { forgetReadings, useReading } from './useReading';

// Everything people answered: question by question, one person at a time or as a table (with names only), and as a
// spreadsheet. A new round, a reminder and the rounds before are here too.

type Row = { id: string; name: string; from: string; at: number; /** The language they answered in, when there were several. */ lang?: string; answers: SurveyAnswers };
type Rows = { round: number; form: SurveyForm; n: number; rows: Row[] };
type How = 'questions' | 'person' | 'table';
/** Shorter, for a list: people who came by a link are told apart by when they answered. */
const brief = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const when = (t: number) => new Date(t).toLocaleString('en-GB', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

export function Answers({ id, title, state, uid, colour, look, art, before, onShare, starting, onStarted }: { /** Ask again was chosen and agreed to on the questions: the new round starts here. */ starting?: boolean; onStarted?: () => void; art?: SurveyForm['art']; id: string; title: string; state: SurveyState | null | undefined; uid: string; colour?: string; look?: SurveyLook; before: () => Promise<unknown>; onShare: () => void }) {
  const [chose, setHow] = useState<How | undefined>(() => lastKnown<How>('surveyAnswers')), first = useRef<How>(), [n, setN] = useState<number | null>(null), [note, setNote] = useState<{ t: string; bad?: boolean; tell?: boolean } | null>(null), [busy, setBusy] = useState(false), [who, setWho] = useState(() => lastKnown<{ table: Rows }>(`surveyTable ${id}`)?.table.rows[0]?.id ?? ''), [flat, setFlat] = useState<Record<string, boolean>>({});
  const phone = usePhone(), last = state?.rounds.at(-1), round = state?.rounds.find((r) => r.n === n) ?? last, open = openNow(round), names = useMemo(() => Object.fromEntries(Object.entries(state?.to.classes ?? {}).map(([c, x]) => [c, x.name])), [state]);
  const { reading, old, wrong, again: retry } = useReading(id, state, useMemo(() => ({ compare: '', where: [], ...(round ? { round: round.n } : {}) }), [round?.n])); // eslint-disable-line react-hooks/exhaustive-deps
  const { asked, left, tell, did, on } = useAsked(id, title, state, uid), { turnout, counting } = useTurnout(id, state, { asked, did });
  const ink = surveyColour(colour, look);
  // The table is kept while this tab is open, as the totals are (useReading.ts).
  const held = `surveyTable ${id}`, [table, setTable] = useState<Rows | null>(() => lastKnown<{ mark: string; table: Rows }>(held)?.table ?? null), [lost, setLost] = useState(''), rowsFor = useRef(lastKnown<{ mark: string }>(held)?.mark ?? '');
  if (round?.count) first.current ??= round.count < 5 ? 'person' : 'questions';
  // A few answers with names are read one person at a time; more of them, question by question. The last choice is kept.
  const named = !!state && !state.anonymous, how: How = !named ? 'questions' : chose ?? first.current ?? 'questions', show = (h: How) => { setHow(h); keepKnown('surveyAnswers', h); };
  const need = named && how !== 'questions', mark = `${round?.n}.${round?.count}.${state?.tv ?? 0}.${state?.into ?? ''}`;
  const load = async (from = 0) => { try { const t = await desk<Rows>(id, 'table', { round: round!.n, from }); setTable((was) => (from && was ? { ...t, rows: [...was.rows, ...t.rows] } : t)); setWho((w) => w || (t.rows[0]?.id ?? '')); setLost(''); } catch (e) { setLost(whyNot(e, 'We couldn’t get the answers. Check your connection and try again.')); } };
  useEffect(() => { if (!need || !round || rowsFor.current === mark) return; rowsFor.current = mark; void load(); }, [need, mark]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { if (table) keepKnown(held, { mark: rowsFor.current, table }); }, [table, held]);
  // Opened, nothing here is new any more: the note on Home and in the list goes.
  const news = state?.rounds.length ? newsOf(state) || (state.seen ? '' : 'first') : '';
  useEffect(() => { if (news) void desk(id, 'seen').catch(() => {}); }, [news, id]);
  const fresh = useRef((_sure: boolean) => {}), began = useRef(false); // once: a second start would be refused, and its words would hide the first’s
  useEffect(() => { if (!starting) began.current = false; else if (state && !began.current) { began.current = true; onStarted?.(); fresh.current(true); } }, [starting, !state]); // eslint-disable-line react-hooks/exhaustive-deps
  if (state === undefined) return <p className="sr-only" role="status">One moment…</p>;
  if (!state || !round || (!round.hidden && !state.rounds.some((r) => r.count || r.hidden))) return (
    <div className="sva"><div className="sva-empty"><h2>No answers yet</h2><p>{open ? 'The survey is open. Answers appear here as they come in.' : 'Send the survey to a class, colleagues or anyone with a link. Their answers appear here.'}</p><button type="button" className="btn primary" onClick={onShare}>{open ? 'Ask more people' : 'Share the survey'}</button></div></div>
  );
  const quiet = !!round.hidden, over = latest0(state, round), waits = quiet && open && !over;
  const run = async (work: () => Promise<void>, plain: string) => { setBusy(true); setNote(null); try { await work(); } catch (e) { setNote({ t: whyNot(e, plain), bad: true }); } setBusy(false); };
  const said = (sent: number, missed: number) => (sent ? `Sent to ${people(sent)}.` : '') + (missed ? ` ${missed === 1 ? 'One message' : `${missed} messages`} didn’t go. Copy the link from Send and give it to them yourself.` : '');
  const send = async (list: typeof asked, words: string) => { const t = await tell(list, words); setNote({ t: said(t.sent.length, t.failed.length + t.notAllowed.length) || 'Nobody has been sent a message.', bad: !t.sent.length }); };
  const remind = () => run(async () => {
    const list = await left();
    if (!list.length) return setNote({ t: asked.length ? 'Everyone you asked has answered.' : 'There’s nobody to remind. Only classes and colleagues you asked can get a message.' });
    if (!(await ask(state.anonymous ? `The survey is anonymous, so you can’t see who has answered. Send one message to everyone you asked (${people(list.length)})?` : `Remind ${list.length === 1 ? `${list[0].p.name}, who hasn’t` : `the ${list.length} people who haven’t`} answered yet? Each gets one message with the survey.`, { ok: 'Send the reminder' }))) return;
    await send(list, askWords.reminder(title, state.anonymous));
  }, 'We couldn’t send the reminder. Check your connection and try again.');
  const repeat = (sure = false) => run(async () => {
    if (!sure && !(await ask(againWords(title, state), { ok: 'Ask again' }))) return;
    await before(); await desk(id, 'again'); setN(null);
    setNote({ t: `Round ${last!.n + 1} is open.${asked.length && on ? ' Nobody has been told yet.' : ' Send the link again, or ask a class.'}${shared ? ` The dashboard you shared still shows ${shared}. You can change that on Dashboard, in Share the dashboard.` : ''}`, tell: asked.length > 0 && on });
  }, 'We couldn’t start a new round. Check your connection and try again.');
  const close = () => run(async () => {
    if (state.anonymous && !(await ask(closeWords(title, !!reading?.least), { ok: 'Close the survey' }))) return;
    await desk(id, 'stop');
    if (!state.anonymous) setNote({ t: 'The survey is closed. Nobody can answer it now. To open it again, choose Send.' });
  }, 'We couldn’t close the survey. Check your connection and try again.');
  fresh.current = (sure) => void repeat(sure);
  const sheet = () => run(async () => {
    const { rows } = await desk<{ rows: (string | number)[][] }>(id, 'sheet', { round: round.n, zone: localZone() });
    if (!rows.length) return setNote({ t: 'There’s nothing to download until five people have answered.' });
    await saveXlsx({ title: state.rounds.length > 1 ? `Answers, round ${round.n}` : 'Answers', context: title.trim() || 'Survey', columns: rows[0].map(String), rows: rows.slice(1), ...(named ? { note: 'An empty cell is no answer. “Not asked” means their answers led past the question.' } : {}) }, surveyColour(colour));
  }, 'We couldn’t make the spreadsheet. Check your connection and try again.');
  const drop = async (r: Row) => {
    if (!(await ask(`Delete ${r.name ? `${r.name}’s answers` : 'these answers'}? They go from every total and chart too. You can’t undo this.`, { ok: 'Delete the answers', danger: true }))) return;
    await run(async () => { await desk(id, 'drop', { answer: r.id }); forgetReadings(id); keepKnown(held, undefined); rowsFor.current = ''; setWho(''); await load(); }, 'We couldn’t delete these answers. Check your connection and try again.');
  };
  const board = state.board, shared = board?.round && (board.link || Object.keys(board.people).length) ? `round ${board.round}` : '';
  const latest = round === last, items: MenuItem[] = [
    ...(on && open && latest && asked.length ? [{ label: 'Remind people', icon: 'bell', onClick: () => void remind(), disabled: busy }] : []),
    ...(open && latest && !waits ? [{ label: 'Close the survey', icon: 'lock', onClick: () => void close(), disabled: busy }] : []),
    ...(latest && !open && (last!.count > 0 || round.few) ? [{ label: 'Ask again', icon: 'refresh', onClick: () => void repeat(), disabled: busy }] : []),
    ...(quiet ? [] : [{ label: 'Download a spreadsheet', icon: 'download', onClick: () => void sheet(), disabled: busy }]),
  ];
  const buttons = items.map((x) => (x === 'sep' ? null : <button key={(x as { label: string }).label} type="button" className="btn" disabled={busy} onClick={(x as { onClick: () => void }).onClick}>{(x as { label: string }).label}</button>));
  const asks = (r: Row) => new Set(pathOf(table!.form, r.answers).questions.map((q) => q.id));
  const at = Math.max(0, table?.rows.findIndex((r) => r.id === who) ?? 0), person = table?.rows[at], qs = table ? questionsOf(table.form) : [];
  const step = async (to: number) => { if (!table) return; if (to >= table.rows.length && to < table.n) await load(table.rows.length); setTable((t) => { const r = t?.rows[to]; if (r) setWho(r.id); return t; }); };
  /** Somebody's picture, when only one person of that name was asked there. */
  const faceOf = (name: string, from: string) => { const same = asked.filter((x) => x.p.name === name && (x.classId ?? 'people') === from); return same.length === 1 ? same[0].p.key : undefined; };
  const face = (r: Row, size: number) => <PersonFace id={r.name ? faceOf(r.name, r.from in names ? r.from : 'people') : undefined} name={r.name || '?'} size={size} />;
  return (
    <Translating id={id} state={state} reading={reading}><div className="sva"><div className="sva-page" style={{ ['--svd-own' as string]: ink }}>
      <DashHead small title={title} survey={{ look, art }} tone={ink} end={!open} part={latest && turnout?.of ? turnout.done / turnout.of : undefined} when={[open ? 'Open' : 'Closed', state.rounds.length > 1 ? `round ${round.n}` : '', state.anonymous ? 'anonymous' : ''].filter(Boolean).join(' · ')}
        {...(quiet ? {} : { n: latest && turnout ? turnout.n : round.count, of: answeredWords(latest && turnout ? turnout.n : round.count, latest ? turnout : null) })}
        below={latest && turnout && turnout.more > 0 ? <span>{turnoutLine(turnout)}.</span> : waits ? <WaitWords least={reading?.least} /> : undefined}
        acts={waits ? <><button type="button" className="btn" onClick={onShare}>Ask more people</button><button type="button" className="btn" disabled={busy} onClick={() => void close()}>Close the survey</button>{!phone && buttons}</> : phone || !items.length ? undefined : buttons} />
      {(phone || named || state.rounds.length > 1) && <div className="sva-bar">
        {state.rounds.length > 1 && <NSelect aria-label="Which round" value={String(round.n)} onChange={(e) => { setN(Number(e.target.value)); setWho(''); setTable(null); rowsFor.current = ''; }}>{[...state.rounds].reverse().map((r) => <option key={r.n} value={String(r.n)}>{roundName(r)}</option>)}</NSelect>}
        {named && <div className="seg" role="group" aria-label="How the answers show">{([['questions', 'By question'], ['person', 'By person'], ['table', 'Table']] as const).map(([k, t]) => <button key={k} type="button" className={how === k ? 'on' : ''} aria-pressed={how === k} onClick={() => show(k)}>{t}</button>)}</div>}
        {phone && <span className="sva-gap" />}
        {phone && <button type="button" className="btn" aria-haspopup="menu" aria-label="More for these answers" onClick={(e) => openMenuAt(e.currentTarget, items)}><UiIcon name="more" size={20} /></button>}
      </div>}
      <div role="status">{note && <p className="sva-note" data-bad={note.bad || undefined}><span>{note.t}</span>{note.tell && <button type="button" className="btn small-btn" disabled={busy} onClick={() => void run(() => send(asked, askWords.again(title, state.anonymous)), 'We couldn’t send the messages. Check your connection and try again.')}>Tell them in Messages</button>}<button type="button" className="btn small-btn" onClick={() => setNote(null)}>Close</button></p>}</div>
      {latest && counting && <details className="sva-left" data-wait="" aria-hidden="true"><summary tabIndex={-1}>&nbsp;</summary></details>}
      {latest && turnout && turnout.done < turnout.of && (
        <details className="sva-left"><summary>Who hasn’t answered ({turnout.of - turnout.done})<Chevron /></summary>
          <dl>{turnout.groups.map((g) => <div key={g.key}><dt>{g.name}<small>{g.done} of {g.of} answered</small></dt><dd>{g.left.length ? <ul>{g.left.sort((a, b) => a.localeCompare(b)).map((x, i) => <li key={x + i}><PersonFace id={faceOf(x, g.key)} name={x} size={24} /> {x}</li>)}</ul> : 'Everyone has answered.'}</dd></div>)}</dl></details>
      )}
      {how === 'questions' && (wrong ? <p className="sva-note" role="alert"><span>{wrong}</span><button type="button" className="btn small-btn" onClick={retry}>Try again</button></p>
        : !reading ? <p className="sva-wait" role="status">One moment…</p>
        : waits ? null : quiet ? (
          <div className="sva-empty is-quiet"><h2>{open ? 'The survey is open' : 'Fewer than five people answered'}</h2>
            <p>{open ? 'It’s anonymous, so nobody sees the answers until you close the survey. Then you see them all together, if five people or more have answered.' : over ? 'This round was anonymous, so nobody sees the answers.' : 'The survey is anonymous, so nobody sees the answers. To ask people again, choose Ask again.'}</p>
          </div>)
        : !reading.all || !round.count ? <div className="sva-empty"><h2>No answers in this round yet</h2><p>Answers appear here as they come in.</p></div>
        : <div className="svd sva-list dsh-fine" aria-busy={old || undefined} style={{ ['--svd-own' as string]: ink }}>
          {reading.left && <p className="svd-note">{LEFT[reading.left]}</p>}
          {[...saidLines(reading), spokenLine(reading)].filter(Boolean).map((l) => <p key={l} className="svd-note">{l}</p>)}
          {questionsOf(reading.form).map((q, i) => { const got = reading.all!.questions[q.id], themes = !flat[q.id] && !!got?.themes, b: Block & { kind: 'chart' } = { id: q.id, kind: 'chart', q: q.id, show: themes ? 'themes' : looksFor(q.type)[0], w: 4, h: 1 }; return (
            <section key={q.id} className="sva-q" data-is={q.type} aria-labelledby={`sva-${q.id}`}><header><span aria-hidden="true">{i + 1}</span><h2 id={`sva-${q.id}`}>{q.prompt}</h2><small>{answeredBy(reading, b)}</small></header>{isWritten(q) && got?.texts && <ThemesBar id={id} state={state} round={round} q={q.id} prompt={q.prompt} n={got.n ?? 0} rest={got.themes?.rest ?? 0} showing={themes} show={(on) => setFlat((f) => ({ ...f, [q.id]: !on }))} />}<Words id={id} round={round.n} q={q.id} total={got ? wordsOf(got).length + (got.more ?? 0) : 0}>{(most, more) => <Chart fine block={b} reading={reading} colour={ink} most={most} more={more} />}</Words></section>
          ); })}
        </div>)}
      {how !== 'questions' && (lost ? <p className="sva-note" role="alert"><span>{lost}</span><button type="button" className="btn small-btn" onClick={() => void load()}>Try again</button></p>
        : !table || table.round !== round.n ? <p className="sva-wait" role="status">One moment…</p>
        : !table.rows.length ? <div className="sva-empty"><h2>No answers in this round yet</h2><p>Answers appear here as they come in.</p></div>
        : how === 'person' && person ? (
          <div className="sva-people" style={{ ['--svd-own' as string]: ink }}>
          {!phone && <nav aria-label="Who answered"><ul>{table.rows.map((r) => <li key={r.id}><button type="button" aria-current={r === person || undefined} onClick={() => setWho(r.id)}>{face(r, 36)}<span><b>{r.name || 'No name'}</b><small>{placeName(r.from, names)}{r.from === 'link' && `, ${brief(r.at)}`}</small></span></button></li>)}</ul>{table.rows.length < table.n && <button type="button" className="btn" onClick={() => void load(table.rows.length)}>Show more</button>}</nav>}
          <article className="sva-person">
            <header>{face(person, 64)}<div><h2>{person.name || 'No name'}</h2><p>{placeName(person.from, names)}, {when(person.at)}{person.lang && `, in ${viewWords(person.lang)}`}</p></div>
              <div className="sva-step"><button type="button" className="btn" aria-label="The person before" disabled={at === 0} onClick={() => void step(at - 1)}><UiIcon name="prev" size={16} /></button><span>{at + 1} of {table.n}</span><button type="button" className="btn" aria-label="The next person" disabled={at + 1 >= table.n} onClick={() => void step(at + 1)}><UiIcon name="next" size={16} /></button></div></header>
            <dl>{((was) => qs.map((q, i) => { const has = answered(person.answers[q.id]), v = person.answers[q.id]; return <div key={q.id}><dt><span aria-hidden="true">{i + 1}</span>{q.prompt}</dt><dd data-none={!has || undefined}>{!has ? was.has(q.id) ? 'No answer' : NOT_ASKED : q.type === 'grid' && Array.isArray(v) ? <ul>{(q.rows ?? []).map((r, k) => <li key={k}><span>{r}</span><b>{v[k] >= 0 ? q.options?.[v[k]] : 'No answer'}</b></li>)}</ul> : q.type === 'rank' && Array.isArray(v) ? <ol>{v.map((x) => <li key={x}>{q.options?.[x]}</li>)}</ol> : fromOf(q, person.answers) !== null ? <Quote key={person.id} t={inPlainWords(q, person.answers)} from={fromOf(q, person.answers)} /> : `${inPlainWords(q, person.answers)}${q.type === 'scale' ? ` out of ${q.max ?? 5}` : q.type === 'nps' ? ' out of 10' : q.type === 'number' && q.unit ? ` ${q.unit}` : ''}`}{has && (q.type === 'scale' || q.type === 'nps') && typeof v === 'number' && <Pips n={q.type === 'nps' ? v : v + 1} of={q.type === 'nps' ? 10 : q.max ?? 5} />}</dd></div>; }))(asks(person))}</dl>
            <button type="button" className="btn" disabled={busy} onClick={() => void drop(person)}>Delete these answers</button>
          </article></div>
        ) : (
          <><div className="sva-scroll" tabIndex={0} role="group" aria-label="Everybody’s answers"><table><thead><tr><th scope="col">Name</th><th scope="col">From</th><th scope="col">Answered</th>{qs.map((q) => <th key={q.id} scope="col">{q.prompt}</th>)}</tr></thead>
            <tbody>{table.rows.map((r) => ((was) => <tr key={r.id}><th scope="row"><button type="button" onClick={() => { setWho(r.id); show('person'); }}>{r.name || 'No name'}</button></th><td>{placeName(r.from, names)}</td><td>{when(r.at)}</td>{qs.map((q) => <td key={q.id} data-none={!was.has(q.id) || undefined}><span>{answered(r.answers[q.id]) ? <>{inPlainWords(q, r.answers)}{typeof fromOf(q, r.answers) === 'string' && <small> (translated by AI)</small>}</> : was.has(q.id) ? '' : NOT_ASKED}</span></td>)}</tr>)(asks(r)))}</tbody></table></div>
            {table.rows.length < table.n && <button type="button" className="btn" onClick={() => void load(table.rows.length)}>Show more</button>}</>
        ))}
    </div></div></Translating>
  );
}
/** A written answer on one person's page and in the table: AI's translation, and what was written. */
const fromOf = (q: SurveyQ, a: SurveyAnswers) => (a[fromKey(isWritten(q) ? q.id : otherKey(q.id))] ?? null) as string | number | null;

/** A rating drawn: as many as they gave, out of as many as there are. */
const Pips = ({ n, of }: { n: number; of: number }) => <span className="sva-pips" aria-hidden="true">{Array.from({ length: of }, (_, i) => <i key={i} data-on={i < n || undefined} />)}</span>;
/** A round before the last one: it can't open again. */
const latest0 = (s: SurveyState, r: SurveyState['rounds'][number]) => s.rounds.at(-1) !== r;
/** Written answers, some at first; the rest are asked for when somebody wants them. */
function Words({ id, round, q, total, children }: { id: string; round: number; q: string; total: number; children: (most: number, more: React.ReactNode) => React.ReactNode }) {
  const [most, setMost] = useState(10), [rest, setRest] = useState<{ t: string; from?: string | number | null }[]>([]), [busy, setBusy] = useState(false);
  const more = async () => {
    if (most < Math.min(200, total)) return setMost((n) => n + 50);
    setBusy(true);
    try { const { texts, from } = await desk<{ texts: string[]; from?: (string | number | null)[] }>(id, 'words', { round, q, from: 200 + rest.length }); setRest((l) => [...l, ...texts.map((t, i) => ({ t, from: from?.[i] }))]); } catch { /* the button is still there to press again */ }
    setBusy(false);
  };
  const shown = Math.min(most, 200, total) + rest.length;
  return <>{children(most, <>{rest.length > 0 && <ul className="svd-words">{rest.map((x, i) => <li key={i}><Quote {...x} /></li>)}</ul>}{shown < total && <button type="button" className="btn" disabled={busy} onClick={() => void more()}>Show more ({total - shown})</button>}</>)}</>;
}
