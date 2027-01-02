import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { httpsCallable, getFunctions } from 'firebase/functions';
import { UiIcon } from '../components/UiIcon';
import { useCloseGuard } from '../components/SaveState';
import { app, auth } from '../lib/firebase';
import { shuffle } from '../lib/questions';
import { TryNext } from '../feedback/Given';
import { removeFile, sendFile } from '../lib/uploads';
import type { Correction, Mark } from '../lib/tasks';
import { partnerTips } from '../../functions/pronunciation/wording.js';
import { LONGEST, RATE } from '../../functions/pronunciation/measure.js';
import { heardPairs, lengthOf, markWords, practiceOf, sayOf, soundFor, STEP_NAME, stepsOf, voiceLine, type SayAnswer, type SayAttrs, type SentTry, type StepId, type SayBack } from './model';
import { chosenWords, lengthPair } from '../../functions/pronunciation/areas.js';
import { BackBand, BackWords, BackWork } from './SayBackView';
import { POOR, decode, samplesOf, takeOf, useRecorder, type Take } from './record';
import { dropTries, dropTry, keepTry, mayRecordAgain, placeOfTries, triesKept } from './keptTries';
import { ask } from '../lib/ask';
import { PlayButton, Say, Sound, type From } from './Sound';
import './pronunciation.css';

// Pronunciation, as a learner does it: listen, say it with a partner, record, and after the teacher's feedback record
// again; then talk. A learner tries as often as they like and chooses what to send.

/** What the lesson page knows: whether this is an exam, and how to hand the task in when this is all there is in it. */
export const SayLesson = createContext<{ exam?: boolean; handIn?: () => void }>({});

type Props = { attrs: Record<string, unknown>; classId: string; /** Where its example sounds are kept, when that isn’t the class. */ space?: string; itemId?: string; taskId?: string; value?: SayAnswer; onChange?: (v: SayAnswer) => void; disabled?: boolean; checked?: boolean; mark?: Mark; correction?: Correction; teacher?: boolean; step?: StepId };
const day = (at?: number) => (at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '');

export function SayActivity({ attrs, classId, space, itemId = '', taskId = '', value, onChange, disabled, checked, mark, correction, teacher, step: asked }: Props) {
  const a = useMemo(() => sayOf(attrs), [attrs]), { exam, handIn } = useContext(SayLesson), from = space ?? classId;
  const steps = stepsOf(a, exam), files = value?.files ?? [], backs = mark?.say ?? [], again = backs.length > 0;
  const now: StepId = again && steps.includes('again') ? 'again' : files.length ? (steps.includes('again') ? 'again' : 'record') : steps[0];
  const [at, setAt] = useState<StepId>(asked ?? now);
  useEffect(() => { if (asked) setAt(asked); }, [asked]);
  // New feedback opens where it is read.
  const seen = useRef(backs.length);
  useEffect(() => { if (backs.length > seen.current && !asked) setAt('again'); seen.current = backs.length; }, [backs.length, asked]);
  // Recordings made here and not sent: the step they are in opens, and they are there.
  const where = teacher ? '' : placeOfTries(classId, itemId, taskId, a.id), uid = auth.currentUser?.uid ?? '', [left, setLeft] = useState(false), may = mayRecordAgain(value, mark, correction) && (!!checked || !!onChange);
  const comeBack: StepId | '' = !files.length && !disabled && !checked && onChange ? 'record' : may && steps.includes('again') ? 'again' : files.length && !disabled && !checked && onChange ? 'record' : '';
  const back = useRef(comeBack); back.current = comeBack;
  useEffect(() => {
    let here = true;
    void triesKept(uid, where).then((l) => { if (!here || !l.length) return; setLeft(true); if (!asked && back.current) setAt(back.current); });
    return () => { here = false; };
  }, [uid, where]); // eslint-disable-line react-hooks/exhaustive-deps
  const gone = async () => { await dropTries(uid, where); setLeft(false); };
  const step = steps.includes(at) ? at : steps[0], done = (s: StepId) => (s === 'record' ? files.length > 0 : s === 'again' ? files.length > 1 : false);
  const next = steps[steps.indexOf(step) + 1], chosen = chosenWords(practiceOf(a)), title = a.title;
  return (
    <section className="sy" aria-label={title || 'Pronunciation'}>
      {title && <h3 className="sy-title">{title}</h3>}
      {steps.length > 1 && <ol className="sy-steps">{steps.map((s, i) => { const off = s === 'again' && !files.length && !teacher; return <li key={s} className={s === step ? 'on' : done(s) ? 'done' : ''}><button type="button" aria-current={s === step ? 'step' : undefined} disabled={off} title={off ? 'Send a recording first' : undefined} onClick={() => setAt(s)}><span aria-hidden="true">{done(s) && s !== step ? <UiIcon name="check" size={14} /> : i + 1}</span>{STEP_NAME[s]}</button></li>; })}</ol>}
      {step === 'listen' && <Listen a={a} space={from} />}
      {step === 'pair' && <Partner a={a} space={from} />}
      {step === 'record' && <Record {...{ a, space: from, chosen, classId, where, exam }} files={files} disabled={!!disabled || !!checked || !onChange} checked={checked} teacher={teacher} waits={!handIn && !exam}
        onSend={async (t) => { const sent = await send(classId, itemId, taskId, t); if (exam) { const old = files; onChange?.({ files: [sent] }); old.forEach((f) => void removeFile(classId, f).catch(() => {})); } else onChange?.({ files: [...files, sent] }); await gone(); if (handIn) window.setTimeout(handIn, 0); }} />}
      {step === 'again' && <Again {...{ a, space: from, chosen, classId, where, left, files, backs, teacher }} sentAgain={correction?.status === 'resubmitted'}
        can={!teacher && may}
        onSend={async (t) => { const sent = await send(classId, itemId, taskId, t); if (!checked) { onChange?.({ files: [...files, sent] }); await gone(); return; } await httpsCallable(getFunctions(app, 'us-central1'), 'pronunciationTry')({ classId, taskId, nodeId: a.id, fileId: sent.id }); await gone(); }} />}
      {step === 'talk' && <Talk a={a} />}
      {step === 'record' && !exam && !teacher && files.length > 0 && <footer className="sy-foot"><span>You don’t have to wait for your teacher.</span><button type="button" className="btn primary" onClick={() => setAt('again')}>Listen and record again</button></footer>}
      {!exam && next && next !== 'again' && (step === 'listen' || step === 'pair') && <footer className="sy-foot"><button type="button" className="btn primary" onClick={() => setAt(next)}>Go to {STEP_NAME[next]}</button></footer>}
    </section>
  );
}
async function send(classId: string, itemId: string, taskId: string, t: Take): Promise<SentTry> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('signed out');
  return { ...(await sendFile(classId, uid, '', taskId, t.file, undefined, itemId, 'say')), at: Date.now(), secs: Math.round(t.secs * 10) / 10 };
}

const exampleOf = (a: SayAttrs, space: string, word: string): { from: From; line: string } | null => { const s = soundFor(a, word); return s ? { from: { space, media: s.media }, line: voiceLine(s) } : null; };

function Listen({ a, space }: { a: SayAttrs; space: string }) {
  const [round, setRound] = useState(0), [picked, setPicked] = useState<Record<number, 0 | 1>>({});
  const rows = useMemo(() => shuffle(heardPairs(a).map((p, i) => ({ p, i })), `${a.id}${round}`).map((x) => ({ ...x, right: shuffle([0, 1], `${a.id}${round}${x.i}`)[0] as 0 | 1 })), [a, round]);
  const all = rows.every((_, i) => picked[i] !== undefined), good = rows.filter((r, i) => picked[i] === r.right).length;
  return <>
    <h4>Which word do you hear?</h4><p>Listen as many times as you like.</p>
    <ul className="sy-hear">{rows.map(({ p, right }, i) => { const words = [p.a, p.b], ex = exampleOf(a, space, words[right])!, pick = picked[i]; return <li key={`${round}-${i}`}>
      <PlayButton from={ex.from} name={`word ${i + 1}`} example />
      <span role="group" aria-label={`Word ${i + 1}`}>{words.map((w, k) => { const on = pick === k, ok = on && pick === right; return <button key={k} type="button" aria-pressed={on} className={on ? (ok ? 'on' : 'on not') : ''} onClick={() => setPicked((x) => ({ ...x, [i]: k as 0 | 1 }))}>{w}{ok && <UiIcon name="check" size={16} />}{ok && <span className="sr-only">, yes</span>}</button>; })}</span>
      <small role="status">{pick !== undefined && pick !== right ? 'Not this one. Listen again.' : ex.line}</small></li>; })}</ul>
    {all && <p className="sy-row" role="status">You heard {good} of {rows.length}. <button type="button" className="btn small-btn" onClick={() => { setPicked({}); setRound(round + 1); }}>Listen again in a new order</button></p>}
  </>;
}

function Partner({ a, space }: { a: SayAttrs; space: string }) {
  const pairs = a.pairs.filter((p) => p.a.trim() && p.b.trim()), byLength = pairs.map((p) => lengthPair(p.a, p.b)).find((x) => x);
  const [alone, setAlone] = useState(false), [word, setWord] = useState(''), [take, setTake] = useState<Take | null>(null);
  useEffect(() => () => { if (take) URL.revokeObjectURL(take.url); }, [take]);
  const rec = useRecorder((s) => setTake(takeOf(s, word)));
  const ex = word ? exampleOf(a, space, word) : null;
  return <>
    <h4>{alone ? 'Say one, then listen to yourself' : 'Say one. Can your partner tell?'}</h4>
    <p>{alone ? 'Choose a word and record it. Listen. Is it the word you chose?' : 'Choose a word and say it. Your partner points to the word they heard. Then change.'}</p>
    <div className="sy-cards">{pairs.flatMap((p) => [p.a, p.b]).map((w, i) => (alone ? <button key={i} type="button" aria-pressed={word === w} className={word === w ? 'on' : ''} disabled={rec.state !== 'idle'} onClick={() => { setWord(w); setTake(null); }}>{w}</button> : <b key={i}>{w}</b>))}</div>
    {alone && word && <><RecordButton rec={rec} name={`Record “${word}”`} />
      {take && <Sound from={{ url: take.url }} samples={take.samples} who="You" />}{take && ex && <Sound from={ex.from} who="An example" when={ex.line} example />}
      {take && !take.quality.ok && take.quality.problem && take.quality.problem !== 'short' && <p className="sy-poor" role="status">{POOR[take.quality.problem]}</p>}</>}
    {!alone && byLength && <TryNext title="If your partner chose the other word">{partnerTips(byLength).map((t) => <span key={t} className="sy-point">{t}</span>)}</TryNext>}
    <p className="sy-row"><button type="button" className="btn small-btn" onClick={() => { setAlone(!alone); setWord(''); setTake(null); }}>{alone ? 'I have a partner' : 'I’m working alone'}</button></p>
  </>;
}

const clock = (n: number) => `0:${String(Math.min(59, Math.floor(n))).padStart(2, '0')}`;
function RecordButton({ rec, name = 'Record', note }: { rec: ReturnType<typeof useRecorder>; name?: string; note?: string }) {
  const on = rec.state === 'on', wait = rec.state === 'asking' || rec.state === 'working';
  return <div className="sy-rec"><button type="button" aria-label={on ? 'Stop' : name} className={on ? 'on' : ''} disabled={wait} style={on ? { boxShadow: `0 0 0 ${2 + Math.round(rec.level * 12)}px color-mix(in srgb, #b93a30 25%, transparent)` } : undefined} onClick={() => (on ? rec.stop() : void rec.start())}><UiIcon name={on ? 'videoStop' : 'mic'} size={32} /></button>
    <span><b>{on ? `Recording ${clock(rec.secs)}` : wait ? 'One moment…' : name}</b><small>{on ? `Press again to stop. Recording stops by itself after ${LONGEST} seconds.` : note}</small></span>
    <span className="sr-only" role="status">{on ? 'Recording' : ''}</span>{rec.error && <p role="alert" className="sy-poor">{rec.error}</p>}</div>;
}

/** Record as often as you like; one is sent. The others never leave this device, and until one is sent they stay on it. */
function Tries({ a, where, words, disabled, note, onSend, sentLine, ex }: { a: SayAttrs; /** Where they are kept (keptTries.ts). */ where: string; /** There is an example above to compare with. */ ex?: boolean; words: number; disabled?: boolean; note: string; onSend: (t: Take) => Promise<void>; sentLine?: string }) {
  const [tries, setTries] = useState<One[]>([]), [pick, setPick] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [sent, setSent] = useState(0), count = useRef(0);
  const kept = useRef(tries); kept.current = tries;
  useEffect(() => () => kept.current.forEach((x) => URL.revokeObjectURL(x.t.url)), []);
  const uid = auth.currentUser?.uid ?? '', keeps = !!where && !!uid && !disabled, making = useRef(''), named = (s: Float32Array, n: number) => takeOf(s, `${a.title || 'Pronunciation'}, try ${n}`, words), [only, setOnly] = useState(false), [back, setBack] = useState(0);
  const rec = useRecorder((s) => {
    const n = ++count.current, id = making.current || crypto.randomUUID(), t = named(s, n), over = kept.current.length > 9 ? kept.current[0] : null;
    making.current = '';
    setTries((l) => [...l.slice(-9), { id, n, t }]); setPick(n); setError('');
    if (keeps) { void keepTry(uid, where, { id, blob: t.file, duration: t.secs }).then((ok) => { if (!ok) setOnly(true); }); if (over) void dropTry(uid, where, over.id); }
  }, undefined, keeps ? (said) => { making.current ||= crypto.randomUUID(); void keepTry(uid, where, { id: making.current, blob: new Blob([]), more: said }); } : undefined);
  // The ones from the last time, before any new one.
  useEffect(() => {
    if (!keeps) return;
    let here = true;
    void (async () => {
      const old: { id: string; s: Float32Array }[] = [];
      for (const k of (await triesKept(uid, where)).filter((x) => !kept.current.some((t) => t.id === x.id))) {
        const s = await (k.more?.size ? k.more.arrayBuffer().then(decode) : (async () => { const url = URL.createObjectURL(k.blob); try { return await samplesOf(url); } finally { URL.revokeObjectURL(url); } })()).catch(() => null);
        if (s && s.length > RATE / 2) old.push({ id: k.id, s }); else void dropTry(uid, where, k.id);
      }
      if (!here || !old.length) return;
      const was = old.map((x, i) => ({ id: x.id, n: i + 1, t: named(x.s, i + 1) })), more = old.length;
      count.current += more; setBack(more);
      setTries((l) => [...was, ...l.map((x) => ({ ...x, n: x.n + more }))]);
      setPick((p) => (p ? p + more : more));
    })();
    return () => { here = false; };
  }, [keeps, uid, where]); // eslint-disable-line react-hooks/exhaustive-deps
  // Kept on this device, they are there the next time: the browser asks only when it couldn't keep them.
  useCloseGuard(busy || (tries.some((x) => x.n > sent) && !disabled && (only || !keeps)));
  if (disabled) return null;
  const last = tries.at(-1);
  const away = async (x: One) => {
    if (!(await ask(`Delete try ${x.n}? You can’t undo this.`, { ok: 'Delete', danger: true }))) return;
    void dropTry(uid, where, x.id); URL.revokeObjectURL(x.t.url);
    setTries((l) => l.filter((t) => t.id !== x.id)); setPick((p) => (p === x.n ? kept.current.filter((t) => t.id !== x.id).at(-1)?.n ?? 0 : p));
  };
  const go = async (x: One) => { setBusy(true); setError(''); try { await onSend(x.t); setSent(x.n); } catch (e) { console.error(e); setError('We couldn’t send your recording. Check your connection and try again. It’s still here.'); } setBusy(false); };
  return <>
    <RecordButton rec={rec} note={note} />
    {last && !last.t.quality.ok && last.t.quality.problem && <p className="sy-poor" role="status">{POOR[last.t.quality.problem]}</p>}
    {back > 0 && !sent && tries.some((x) => x.n <= back) && <p className="sy-unsent" role="status"><b>You have {back === 1 ? 'a recording' : 'recordings'} you haven’t sent.</b> Listen, then send {back === 1 ? 'it' : 'one'}, or record again.</p>}
    {tries.length > 0 && <ul className="sy-tries" aria-label="Your recordings">{tries.map((x) => <li key={x.n} className={x.n === pick ? 'on' : ''}><PlayButton from={{ url: x.t.url }} name={`try ${x.n}`} onPlayed={() => setPick(x.n)} /><b>Try {x.n}</b><small>{lengthOf(x.t.secs)}</small>
      {x.n === sent ? <span className="sy-sent"><UiIcon name="check" size={16} /> Sent</span> : <button type="button" className={'btn' + (x.n === pick ? ' primary' : '')} disabled={busy || rec.state !== 'idle' || x.t.quality.problem === 'empty'} aria-label={`Send try ${x.n}`} onClick={() => void go(x)}>{busy && x.n === pick ? 'Sending…' : 'Send this one'}</button>}
      {x.n !== sent && <button type="button" className="icon-btn sy-away" disabled={busy || rec.state !== 'idle'} aria-label={`Delete try ${x.n}`} data-tip="Delete" onClick={() => void away(x)}><UiIcon name="trash" size={18} /></button>}</li>)}</ul>}
    {(() => { const x = tries.find((t) => t.n === pick); return x && ex && <div className="sy-row"><Sound from={{ url: x.t.url }} samples={x.t.samples} who={`You, try ${x.n}`} when={lengthOf(x.t.secs)} /></div>; })()}
    <p className="sr-only" role="status">{last ? `Try ${last.n} is ready. ${lengthOf(last.t.secs)}.` : ''}</p>
    {sent > 0 && sentLine && <p className="sy-note" role="status">{sentLine}</p>}
    {error && <p className="sy-poor" role="alert">{error}</p>}
  </>;
}
type One = { id: string; n: number; t: Take };
const wordCount = (t: string) => t.split(/\s+/).filter(Boolean).length;

function Record({ a, space, chosen, classId, where, files, disabled, checked, teacher, exam, waits, onSend }: { a: SayAttrs; space: string; chosen: string[]; classId: string; where: string; files: SentTry[]; disabled: boolean; checked?: boolean; teacher?: boolean; exam?: boolean; waits: boolean; onSend: (t: Take) => Promise<void> }) {
  const ex = exam ? null : exampleOf(a, space, ''), last = files.at(-1);
  return <>
    <h4>Record this sentence</h4><Say text={a.text} chosen={exam ? [] : chosen} />
    {ex && <Sound from={ex.from} who="An example" when={ex.line} chosen={chosen} example />}
    {last && <Sound from={{ classId, file: last }} who="The one you sent" when={day(last.at)} chosen={chosen} />}
    {last && checked && !teacher && <p className="sy-note">Your teacher will listen to your recording. You’ll see their feedback later, in “Record again”.</p>}
    {!disabled && <Tries a={a} where={where} ex={!!ex} words={wordCount(a.text)} note={exam ? 'You can record again. Then choose one recording to send.' : 'Try as many times as you like. Then choose one recording to send.'} onSend={onSend} sentLine={exam ? 'Saved with your exam. You can send another one until you hand it in.' : waits ? 'Saved with this task. Your teacher gets it when you hand in the task.' : 'Your teacher will listen to it.'} />}
    {disabled && !last && !teacher && <p className="sy-note">You didn’t send a recording.</p>}
    {teacher && disabled && !last && <RecordStill />}
  </>;
}
const RecordStill = () => <div className="sy-rec"><button type="button" disabled aria-label="Record"><UiIcon name="mic" size={32} /></button><span><b>Record</b><small>Learners try as many times as they like. Then they choose one recording to send.</small></span></div>;

/** Both tries and the example side by side, and another go whenever they like. Only what the teacher sends says how it went. */
function Again({ a, space, chosen, classId, where, left, files, backs, can, sentAgain, teacher, onSend }: { a: SayAttrs; space: string; chosen: string[]; classId: string; where: string; /** Recordings made here wait to be sent. */ left: boolean; files: SentTry[]; backs: SayBack[]; can: boolean; sentAgain: boolean; teacher?: boolean; onSend: (t: Take) => Promise<void> }) {
  const [going, setGoing] = useState(false), back = backs.at(-1), count = files.length, ex = exampleOf(a, space, '');
  useEffect(() => setGoing(left), [count, left]);
  if (!count) return <p className="sy-note">{teacher ? 'Learners hear their recording beside the example here, and can record again. Your feedback shows here too.' : 'Send a recording first. Then you can listen, compare and record again.'}</p>;
  const marked = back?.work.flatMap((w) => w.words) ?? [], of = files.find((f) => f.id === back?.file) ?? files.at(-1), newest = files.at(-1)!, first = files[0];
  const timesOf = (f?: SentTry) => backs.find((b) => b.file === f?.id)?.times;
  return <>
    {back ? <BackBand a={a} back={back} /> : <><h4>Listen and compare</h4><p>{ex ? 'Listen to the example, then to yourself.' : 'Listen to yourself.'} Can a listener hear every word? Record again if you want to change something.</p></>}
    {count > 1 && <Sound from={{ classId, file: first }} who="Your first try" when={day(first.at)} times={timesOf(first)} chosen={chosen} />}
    <Sound from={{ classId, file: newest }} who={count > 1 ? 'Your new try' : 'You'} when={day(newest.at)} times={timesOf(newest)} chosen={chosen} mark={newest === of ? marked : []} />
    {ex && <Sound from={ex.from} who="An example" when={ex.line} chosen={chosen} example />}
    {back && <><BackWords back={back} /><BackWork a={a} back={back} /></>}
    {back && sentAgain && <p className="sy-note">Your teacher will listen to your new recording. This feedback is about the last one.</p>}
    {!going && <footer className="sy-foot"><span>{back ? 'Checked by your teacher' : 'Your teacher’s feedback will be here later.'}</span>{can && <button type="button" className="btn primary" onClick={() => setGoing(true)}>Record again</button>}</footer>}
    {going && can && <><Say text={a.text} chosen={chosen} /><Tries a={a} where={where} words={wordCount(a.text)} note="Try as many times as you like. Then choose one recording to send." onSend={onSend} sentLine="Your teacher will listen to it." /></>}
  </>;
}

function Talk({ a }: { a: SayAttrs }) {
  const words = a.pairs.flatMap((p) => [p.a, p.b]).filter((w) => w.trim()).slice(0, 8), extra = words.length ? words : markWords(a);
  return <><h4>{a.talk || 'Talk with your partner'}</h4>
    {a.questions.length > 0 && <ul className="sy-asks">{a.questions.map((q, i) => <li key={i}>{q}</li>)}</ul>}
    {extra.length > 0 && <div className="sy-cards">{extra.map((w, i) => <b key={i}>{w}</b>)}</div>}
    <TryNext title="While you talk">Think about what you want to say. No partner? Say your answers aloud.</TryNext></>;
}
