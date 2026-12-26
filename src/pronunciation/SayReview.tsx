import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { UiIcon } from '../components/UiIcon';
import type { AnswerDoc } from '../lib/tasks';
import { AiButton } from '../components/AiMark';
import { useEdit } from '../feedback/CheckFields';
import { inExam, sendBack, suggest, useBefore, useHeld, useSuggested, useSuggestions, useWritten, type Where } from './checks';
import { lengthOf, markWords, sayOf, soundFor, voiceLine, type SayAnswer, type SayAttrs, type SayBack, type Suggested } from './model';
import { BackBand, BackWords, BackWork } from './SayBackView';
import { HowItSounded, PhraseWith, usePhrases } from './SayIpa';
import { Say, Sound, usePlay, type From } from './Sound';
import './pronunciation.css';

// One learner's recording, checked by their teacher: the recording beside the example, what the learner will read, and Send.
// The same in the checking page and where work is marked.

const MOST = 2;
type Point = { id: string; text: string; words: string[]; area?: string; /** We weren't sure: the teacher says whether it stays. */ ask?: boolean; out?: boolean };
export type Draft = { clear: Point; work: Point[]; /** For a mark. null: the word isn’t in the recording, so it isn’t counted. */ words: Record<string, boolean | null>; heard: string; again: boolean };
const blank = (): Draft => ({ clear: { id: 'clear', text: '', words: [] }, work: [], words: {}, heard: '', again: true });
/** A suggestion, as something the teacher can change. */
export function draftOf(s: Suggested | undefined, a: SayAttrs): Draft {
  const d = blank();
  if (s?.status !== 'ready' || s.poor) return a.feedback.kind === 'mark' ? d : { ...d, work: [{ id: 'own1', text: '', words: [] }] };
  return { ...d, clear: { id: 'clear', text: s.clear?.text ?? '', words: s.clear?.words ?? [] }, work: (s.work ?? []).map((w) => ({ id: w.id, text: w.text, words: w.words, area: w.area, ...(w.unsure ? { ask: true } : {}) })), heard: s.heard ?? '', words: Object.fromEntries((s.words ?? []).filter((w) => w.ok !== null).map((w) => [w.word, w.ok as boolean])), again: !!s.work?.length };
}
/** What goes to the learner, from what the teacher kept. */
export function backOf(d: Draft, a: SayAttrs, s: Suggested | undefined, file: string, again: boolean): SayBack {
  const work = d.work.filter((p) => !p.out && p.text.trim()), untouched = !!d.heard && (s?.work ?? []).every((x) => work.some((p) => p.id === x.id && p.text === x.text));
  return { file, at: Date.now(), clear: d.clear.out ? '' : d.clear.text.trim(), work: work.map((p) => ({ text: p.text.trim(), words: p.words, ...(p.area ? { area: p.area } : {}) })), ...(untouched ? { heard: d.heard } : {}), ...(a.feedback.kind === 'mark' ? { words: markWords(a).flatMap((word) => { const ok = d.words[word]; return typeof ok === 'boolean' ? [{ word, ok }] : []; }) } : {}), ...(s?.times?.length ? { times: s.times } : {}), ...(again ? { again: true } : {}) };
}
/** What was sent, to change and send again. */
const again = (b: SayBack): Draft => ({ ...blank(), clear: { id: 'clear', text: b.clear, words: [] }, work: b.work.map((x, i) => ({ id: `own${i}`, ...x })), words: Object.fromEntries((b.words ?? []).map((x) => [x.word, x.ok])), heard: b.heard ?? '', again: !!b.again });
/** Feedback written with no suggestion is kept on this device until it is sent. */
const storeOf = (classId: string, file: string) => `eltsuite-say:${classId}:${file}`;
export const keptOwn = (classId: string, file: string): Draft | null => { try { const k = localStorage.getItem(storeOf(classId, file)); return k ? { ...blank(), ...(JSON.parse(k) as Draft) } : null; } catch { return null; } };
export const refused = (message: string) => Object.assign(new Error(message), { code: 'functions/invalid-argument' });
/** What is still to do before it can go, in words; '' when it can. */
export function draftMissing(d: Draft, chosen: string[], mark: boolean): string {
  if (d.work.some((p) => p.ask && !p.out)) return 'We weren’t sure about one point. Listen, then keep it or leave it out.';
  if (mark && chosen.some((w) => d.words[w] === undefined)) return 'Say which words were clear.';
  if (!(mark && chosen.some((w) => typeof d.words[w] === 'boolean')) && ![d.clear, ...d.work].some((p) => !p.out && p.text.trim())) return 'Write something first.';
  return '';
}
const when = (at?: number) => { if (!at) return ''; const d = new Date(at), days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(at).setHours(0, 0, 0, 0)) / 86400_000); return days === 0 ? 'today' : days === 1 ? 'yesterday' : d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); };

export function SayReview({ classId, itemId, taskId, nodeId, attrs, answer, uids, who, onSent, queue }: { classId: string; itemId: string; taskId: string; nodeId: string; attrs: Record<string, unknown>; answer: AnswerDoc; /** Everyone whose work this is. */ uids?: string[]; who: string; onSent?: () => void; /** In the checking page, whose own button sends it. */ queue?: MutableRefObject<(() => Promise<void>) | null> }) {
  const a = useMemo(() => sayOf(attrs), [attrs]), w: Where = { classId, taskId, learnerUid: answer.learnerUid, nodeId };
  const files = (answer.responses?.[nodeId] as unknown as SayAnswer | undefined)?.files ?? [], last = files.at(-1), backs = answer.marks?.[nodeId]?.say ?? [], sent = backs.find((b) => b.file === last?.id);
  const suggested = useSuggested(w)[last?.id ?? ''], can = useSuggestions(), chosen = markWords(a), marking = a.feedback.kind === 'mark';
  const written = useWritten(w)[last?.id ?? ''], held = useHeld<Partial<Draft>>(w, last?.id ?? ''), store = storeOf(classId, last?.id ?? '');
  // What the teacher changed in a suggestion is kept beside it. Their own words, with none, are kept on this device.
  const { edit: kept, change: keep, flush, failed: unsaved } = useEdit<Partial<Draft>>(classId, held?.id ?? null, held?.edit);
  const [own, setOwn] = useState<Draft | null>(() => keptOwn(classId, last?.id ?? '')), [changing, setChanging] = useState(false), [busy, setBusy] = useState<'' | 'suggest' | 'send'>(''), [error, setError] = useState(''), [exam, setExam] = useState(false), [sending, setSending] = useState(false);
  useEffect(() => { let on = true; void inExam(w, itemId).then((x) => on && setExam(x)); return () => { on = false; }; }, [classId, itemId, taskId, answer.learnerUid]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setChanging(false); setError(''); setBusy(''); setOwn(keptOwn(classId, last?.id ?? '')); }, [store]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = useMemo(() => (sent ? again(sent) : draftOf(suggested, a)), [sent, suggested, a]), draft: Draft = own ?? { ...start, ...(held ? kept : {}) };
  const lack = draftMissing(draft, chosen, marking), done = !!sent && !changing && !queue;
  const send = async () => {
    if (!last) return;
    if (lack) throw refused(lack);
    await flush();
    const back = backOf(draft, a, suggested, last.id, draft.again && !exam), was = answer.corrections?.[nodeId]?.status;
    for (const learnerUid of uids ?? [answer.learnerUid]) await sendBack({ ...w, learnerUid }, itemId, backs, back, was === 'resubmitted' || was === 'open', learnerUid === answer.learnerUid ? held?.id : undefined);
    localStorage.removeItem(store); setOwn(null); setChanging(false); onSent?.();
  };
  useEffect(() => { if (queue) queue.current = send; });
  if (!last) return <p className="sy-note">{who} hasn’t sent a recording yet.</p>;
  const change = (p: Partial<Draft>) => {
    if (!own && held) return keep(p);
    setOwn((d) => { const next = { ...(d ?? draft), ...p }; try { localStorage.setItem(store, JSON.stringify(next)); } catch { /* the page keeps it */ } return next; });
  };
  const point = (id: string, p: Partial<Point>) => change(id === 'clear' ? { clear: { ...draft.clear, ...p } } : { work: draft.work.map((x) => (x.id === id ? { ...x, ...p } : x)) });
  const from: From = { classId, file: last }, ex = soundFor(a, ''), times = suggested?.times;
  const ask = async () => { setBusy('suggest'); setSending(false); setError(''); try { await suggest(w, last.id); } catch (e) { setError((e as { code?: string }).code?.match(/resource-exhausted|failed-precondition/) ? (e as Error).message : 'We couldn’t listen to this one just now. Please listen to it yourself, or try again.'); } setBusy(''); };
  const press = async () => { setBusy('send'); setSending(true); setError(''); try { await send(); } catch (e) { console.error(e); setError('We couldn’t send that just now. Check your connection and try again. Your words are still here.'); } setBusy(''); };
  const marked = draft.work.filter((p) => !p.out).flatMap((p) => p.words);
  return (
    <div className="sy-review">
      <header><h2>{who}</h2></header>
      <Say text={a.text} chosen={chosen} />
      <Sound from={from} who={who} when={[files.length > 1 ? `Try ${files.length} of ${files.length}` : lengthOf(last.secs), when(last.at)].filter(Boolean).join(', ')} times={times} chosen={chosen} mark={done ? sent!.work.flatMap((x) => x.words) : marked} />
      <HowItSounded a={a} where={w} fileId={last.id} from={from} sounds={suggested?.poor ? undefined : suggested?.sounds} written={written} about={done ? sent!.work.flatMap((x) => x.words) : marked} />
      {ex && <Sound from={{ space: classId, media: ex.media }} who="An example" when={voiceLine(ex)} chosen={chosen} />}
      {files.length > 1 && <Sound from={{ classId, file: files[0] }} who="The first try" when={when(files[0].at)} chosen={chosen} />}
      {done ? <><h3>What {who} got back</h3><BackBand a={a} back={sent!} /><BackWords back={sent!} /><BackWork a={a} back={sent!} /><div className="sy-send"><span>{sent!.again ? `Sent ${when(sent!.at)}. ${who} can record again.` : `Sent ${when(sent!.at)}.`}</span><button type="button" className="btn" onClick={() => setChanging(true)}>Change it</button></div></> : <>
        <h3>What {who} will read</h3>
        {queue && sent && <p className="sy-hint">You sent this. Change it and send it again if you need to.</p>}
        {can && !suggested && !own && !sent && (can.ready ? <p className="sy-off">We can listen first and suggest what to say. You check it before {who} sees it. <AiButton type="button" className="btn small-btn" disabled={!!busy} onClick={() => void ask()}>{busy === 'suggest' ? 'Listening…' : 'Suggest feedback'}</AiButton></p>
          : <p className="sy-off">Suggested feedback isn’t switched on yet. Listen, then write what you want to say. Everything else works.</p>)}
        {suggested?.status === 'pending' && <p className="sy-off" role="status">Listening… You can write your own while you wait.</p>}
        {suggested?.poor && <p className="sy-off">We couldn’t hear this well, so we don’t suggest anything. Listen yourself, or ask for a new recording.</p>}
        {suggested?.status === 'failed' && !busy && <p className="sy-off">We couldn’t listen to this one. Please listen to it yourself. {can?.ready && <button type="button" className="btn small-btn" onClick={() => void ask()}>Try again</button>}</p>}
        {error && !sending && <p className="sy-poor" role="alert">{error}</p>}
        {marking && <p className="sy-hint">The mark counts these words, never the accent. A word that isn’t in the recording isn’t counted.</p>}
        {marking && <ul className="sy-marks" aria-label="Which words were clear?">{chosen.map((word) => <li key={word}><span>{word}</span><span className="sy-starts" role="group" aria-label={word}>{([[true, 'Clear'], [false, 'Not yet'], [null, 'Not said']] as const).map(([v, label]) => <button key={label} type="button" className={'btn small-btn' + (draft.words[word] === v ? ' primary' : '')} aria-pressed={draft.words[word] === v} onClick={() => change({ words: { ...draft.words, [word]: v } })}>{label}</button>)}</span></li>)}</ul>}
        <Card point={draft.clear} name="This was clear" from={from} times={times} set={(p) => point('clear', p)} placeholder="“Live” and “station” were easy to understand." />
        {draft.work.map((p, i) => <Card key={p.id} work point={p} name={draft.work.length > 1 ? `Work on this, ${i + 1}` : 'Work on this'} from={from} times={times} set={(x) => point(p.id, x)} placeholder="Hold the sound in “leave” a little longer: leeeave." />)}
        {draft.work.filter((p) => !p.out).length < MOST && <div><button type="button" className="btn small-btn" onClick={() => change({ work: [...draft.work, { id: `own${Date.now()}`, text: '', words: [] }] })}><UiIcon name="plus" size={16} /> Add something to work on</button></div>}
        <div className="sy-send">{!exam && <label><input type="checkbox" checked={draft.again} onChange={(e) => change({ again: e.target.checked })} /> Ask {who} to record again</label>}
          {!queue && <button type="button" className="btn primary" disabled={!!busy || !!lack} onClick={() => void press()}>{busy === 'send' ? 'Sending…' : `Send to ${who}`}</button>}{lack && <p>{lack}</p>}</div>
        {unsaved && <p className="sy-poor" role="alert">We couldn’t save your changes just now. They are still here, and go with the feedback when you send it.</p>}
      </>}
      {error && (sending || done) && <p className="sy-poor" role="alert">{error}</p>}
    </div>
  );
}

function Card({ point: p, name, work, from, times, set, placeholder }: { point: Point; name: string; work?: boolean; from: From; times?: SayBack['times']; set: (p: Partial<Point>) => void; placeholder: string }) {
  const [open, setOpen] = useState(false), writing = open || (!p.text && !p.out), { state, toggle } = usePlay(from), at = times?.find((t) => p.words.includes(t.w.toLowerCase())), was = useRef(!p.text);
  // An empty card is written in at once, and stays open while the teacher writes.
  useEffect(() => { if (was.current && p.text) setOpen(true); was.current = !p.text; }, [p.text]);
  return <section className={'sy-sug' + (work ? ' try' : '') + (p.out ? ' is-out' : '')} aria-label={name}>
    <header><b>{name}</b>{p.ask && !p.out && <em>Not sure. Please listen.</em>}{p.out && <span>Left out</span>}</header>
    {writing && !p.out ? <textarea rows={2} maxLength={600} aria-label={name} placeholder={placeholder} value={p.text} onChange={(e) => set({ text: e.target.value, ask: false })} /> : <p>{p.text}</p>}
    <footer>{p.out ? <button type="button" className="btn small-btn" onClick={() => set({ out: false, ask: false })}>Put it back</button> : <>
      {at && <button type="button" className="btn small-btn" onClick={() => void toggle({ s: at.s, e: at.e })}><UiIcon name={state === 'on' ? 'videoStop' : 'videoPlay'} size={16} /> Hear “{at.w.toLowerCase()}”</button>}
      {p.ask && <button type="button" className="btn small-btn" onClick={() => set({ ask: false })}>Keep it</button>}
      {!writing && <button type="button" className="btn small-btn" onClick={() => setOpen(true)}>Change the words</button>}
      {(p.text || work) && <button type="button" className="btn small-btn" onClick={() => { setOpen(false); set({ out: true }); }}>Leave it out</button>}</>}</footer>
  </section>;
}

/** Beside it, for the teacher only: what we heard and left alone, and how the learner is getting on. */
export function OnlyForYou({ classId, taskId, nodeId, learnerUid, who, fileId, words, a }: Where & { who: string; fileId?: string; /** The words a mark counts here. */ words: string[]; a: SayAttrs }) {
  const s = useSuggested({ classId, taskId, learnerUid, nodeId })[fileId ?? ''], phrases = usePhrases(a, s?.sounds), all = useBefore(classId, learnerUid), same = words.join(' '), marked = all.filter((x) => x.of && x.words === same).slice(-4), first = all[0], last = all.at(-1);
  return <aside className="sy-only"><h2>Only for you</h2>
    {s?.status === 'ready' && !s.poor && <section><b>Heard, and left alone</b>{s.alone?.length ? <ul>{s.alone.map((x, i) => <li key={i}><span>{x.what}</span><PhraseWith phrases={phrases} word={x.word} /><small>{x.why}</small></li>)}</ul> : <p>Nothing else to tell you.</p>}</section>}
    <section><b>How {who} is getting on</b>
      {marked.length > 1 && <><div className="sy-line">{marked.map((x, i) => <span key={i}><i style={{ height: 24 + Math.round((x.right! / x.of!) * 72) }}>{x.right}/{x.of}</i><small>{when(x.at)}</small></span>)}</div><small>Clear words, out of the same ones each time: {words.join(', ')}</small></>}
      {all.length > 1 && first && last ? <div className="sy-pair"><Hear classId={classId} x={first} name="First" /><Hear classId={classId} x={last} name="Latest" /></div> : <p>{all.length ? 'This is the first recording. The next ones show here beside it.' : 'No recordings yet.'}</p>}
    </section></aside>;
}
function Hear({ classId, x, name }: { classId: string; x: { file: SayAnswer['files'][number]; at: number }; name: string }) {
  const { state, toggle } = usePlay({ classId, file: x.file });
  return <span><button type="button" className="btn" aria-label={state === 'on' ? `Stop: ${name}` : `${name}, ${when(x.at)}`} onClick={() => void toggle()}><UiIcon name={state === 'on' ? 'videoStop' : 'videoPlay'} size={16} /> {name}</button><small>{when(x.at)}</small></span>;
}
