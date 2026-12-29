import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { NSelect } from '../components/Select';
import { UiIcon } from '../components/UiIcon';
import { FeedbackChoice } from '../feedback/FeedbackChoice';
import { useAuth } from '../lib/auth';
import { areaByName, areasFor, cardsFor, FIRST_LANGUAGES, LEVELS, SEVERAL, wordsOf } from '../../functions/pronunciation/areas.js';
import { useSuggestions } from './checks';
import { keepOwn, makeExample, missingSounds, wanted } from './examples';
import { newSay, sayMissing, soundFor, voiceLine, type SayAttrs, type SaySound } from './model';
import { POOR, takeOf, useRecorder } from './record';
import { PlayButton } from './Sound';
import './pronunciation.css';

// What the teacher writes for a pronunciation practice: on a file's own page and in the lesson editor's pane.

export const MARKING = { about: 'The mark counts clear words, never the learner’s accent.', note: 'The mark counts the most important word and the words that sound similar in the sentence. You check each one before you send the mark.' };
const parts = (w: string) => (w.toLowerCase().replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length;
const ORDER = ['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'];

type FormProps = { value: SayAttrs; /** Where its sounds are kept: a class, or a file. */ space: string; onChange: (p: Partial<SayAttrs>) => void; /** The Name or Title field. */ name?: ReactNode; disabled?: boolean };
/** All of it, in the lesson editor's pane. A file's own page has the two parts under its steps (ToolPage). */
export const SayForm = (p: FormProps) => <div className="sy-form"><SayTask {...p} /><SayFeedback value={p.value} onChange={p.onChange} disabled={p.disabled} /></div>;

export function SayTask({ value: a, space, onChange, name, disabled }: FormProps) {
  const id = useId(), list = useRef<HTMLUListElement>(null), cards = cardsFor(a.language), empty = !a.text.trim() && !a.pairs.length;
  const words = [...new Set(wordsOf(a.text).map((w) => w.word))];
  const wantsStress = Object.keys(a.stress).length > 0 || (a.feedback.kind === 'areas' && a.feedback.areas.some((x) => areaByName(x)?.id === 'stress')), long = words.filter((w) => parts(w) > 2);
  const pair = (i: number, p: Partial<{ a: string; b: string }>) => onChange({ pairs: a.pairs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  return (
    <div className="sy-form">
      {name}
      <div className="sy-two">
        <label className="field"><span>Learners’ first language</span><NSelect aria-label="Learners’ first language" value={a.language || SEVERAL} disabled={disabled} onChange={(e) => onChange({ language: e.target.value === SEVERAL ? '' : e.target.value })}>{[SEVERAL, ...Object.keys(FIRST_LANGUAGES).filter((x) => x !== SEVERAL).sort()].map((x) => <option key={x}>{x}</option>)}</NSelect></label>
        <label className="field"><span>Level</span><NSelect aria-label="Level" value={a.level || 'B1'} disabled={disabled} onChange={(e) => onChange({ level: e.target.value })}>{LEVELS.map((x) => <option key={x}>{x}</option>)}</NSelect></label>
      </div>
      {empty && !disabled && <div className="sy-part"><span id={id + 's'}>Ready-made examples</span><div className="sy-starts" role="group" aria-labelledby={id + 's'}>{cards.map((c) => <button key={c.id} type="button" className="btn small-btn" onClick={() => { const made = newSay(c.id); onChange({ ...made, language: a.language, feedback: a.feedback, title: a.title || made.title }); }}>{c.name}</button>)}</div><p className="sy-hint">Or write your own words below.</p></div>}
      <div className="sy-part"><span id={id + 'p'}>Words that sound similar</span>
        {a.pairs.length > 0 && <ul ref={list} className="sy-pairs" aria-labelledby={id + 'p'}>{a.pairs.map((p, i) => <li key={i}>
          <input value={p.a} maxLength={40} disabled={disabled} aria-label={`Pair ${i + 1}, the first word`} placeholder="sit" onChange={(e) => pair(i, { a: e.target.value })} />
          <input value={p.b} maxLength={40} disabled={disabled} aria-label={`Pair ${i + 1}, the second word`} placeholder="seat" onChange={(e) => pair(i, { b: e.target.value })} />
          <button type="button" className="icon-btn" aria-label={`Remove ${p.a || 'these words'}${p.b ? ` and ${p.b}` : ''}`} disabled={disabled} onClick={() => onChange({ pairs: a.pairs.filter((_, j) => j !== i) })}><UiIcon name="close" size={16} /></button></li>)}</ul>}
        {!disabled && a.pairs.length < 12 && <div><button type="button" className="btn small-btn" onClick={() => { flushSync(() => onChange({ pairs: [...a.pairs, { a: '', b: '' }] })); list.current?.querySelector<HTMLInputElement>('li:last-child input')?.focus(); }}><UiIcon name="plus" size={16} /> Add two words</button></div>}
      </div>
      <label className="field"><span>What learners record</span><textarea rows={2} value={a.text} maxLength={400} disabled={disabled} placeholder="They live near the station, but they leave early." onChange={(e) => onChange({ text: e.target.value })} /></label>
      {words.length > 1 && <label className="field"><span>The most important word</span><NSelect aria-label="The most important word" value={words.includes(a.main) ? a.main : ''} disabled={disabled} onChange={(e) => onChange({ main: e.target.value })}><option value="">None</option>{words.map((w) => <option key={w} value={w}>{w}</option>)}</NSelect></label>}
      {wantsStress && <div className="sy-part"><span>The strong part of long words</span>{long.length ? <div className="sy-two">{long.map((w) => <label key={w} className="field"><span>{w}</span><NSelect aria-label={`The strong part of ${w}`} value={String(a.stress[w] ?? '')} disabled={disabled} onChange={(e) => { const { [w]: _, ...rest } = a.stress; onChange({ stress: e.target.value === '' ? rest : { ...rest, [w]: Number(e.target.value) } }); }}><option value="">Don’t check this word</option>{ORDER.slice(0, Math.max(3, parts(w) + 1)).map((n, i) => <option key={n} value={i}>{n} part</option>)}</NSelect></label>)}</div> : <p className="sy-hint">Use a long word in the sentence, such as “photography”.</p>}</div>}
      <Examples a={a} space={space} disabled={disabled} onSounds={(sounds) => onChange({ sounds })} />
      <label className="field"><span>Topic to discuss next</span><input value={a.talk} maxLength={200} disabled={disabled} placeholder="Tell your partner about your week" onChange={(e) => onChange({ talk: e.target.value })} /></label>
      <Questions value={a.questions} disabled={disabled} onChange={(questions) => onChange({ questions })} />
    </div>
  );
}

export function SayFeedback({ value: a, onChange, disabled, headed }: Pick<FormProps, 'value' | 'onChange' | 'disabled'> & { /** Under a heading of its own. */ headed?: boolean }) {
  const lack = sayMissing(a), own = a.feedback.kind === 'areas' ? a.feedback.areas.filter((x) => !areaByName(x)) : [];
  // Only while a speech service is connected do recordings come with suggestions. Until then nothing here says that they do.
  const suggests = !!useSuggestions()?.ready;
  return (
    <div className="sy-form">
      <FeedbackChoice kind="pronunciation" headed={headed} areas={areasFor(a.language).map((x) => x.name)} value={a.feedback} disabled={disabled} marking={MARKING} onChange={(feedback) => onChange({ feedback })} />
      {suggests && own.length > 0 && <p className="sy-hint">You listen for {own.map((x) => `“${x}”`).join(' and ')} yourself. We can only suggest feedback on the areas above.</p>}
      {lack ? <p className="sy-hint is-ask">{lack}</p> : <p className="sy-hint">{suggests ? 'AI suggests the feedback. You check each recording before learners see anything.' : 'You listen to each recording and write the feedback.'}</p>}
    </div>
  );
}

function Questions({ value, disabled, onChange }: { value: string[]; disabled?: boolean; onChange: (q: string[]) => void }) {
  const [text, setText] = useState(value.join('\n')), mine = useRef(value.join('\n'));
  useEffect(() => { const now = value.join('\n'); if (now !== mine.current) { mine.current = now; setText(now); } }, [value]);
  return <label className="field"><span>Discussion questions, one on each line</span><textarea rows={3} value={text} disabled={disabled} placeholder="When do you leave home?" onChange={(e) => { setText(e.target.value); const q = e.target.value.split('\n').map((x) => x.trim()).filter(Boolean).slice(0, 8); mine.current = q.join('\n'); onChange(q); }} /></label>;
}

function Examples({ a, space, disabled, onSounds }: { a: SayAttrs; space: string; disabled?: boolean; onSounds: (s: SaySound[]) => void }) {
  const { profile } = useAuth(), all = wanted(a), lack = missingSounds(a);
  const [busy, setBusy] = useState(''), [error, setError] = useState(''), [at, setAt] = useState<string | null>(null), now = useRef(a), stop = useRef(false);
  now.current = a;
  useEffect(() => () => { stop.current = true; }, []);
  const put = (s: SaySound) => { const sounds = [...now.current.sounds.filter((x) => x.word.toLowerCase() !== s.word.toLowerCase()), s]; now.current = { ...now.current, sounds }; onSounds(sounds); };
  const make = async (list: string[]) => {
    setError(''); stop.current = false;
    try { for (const w of list) { if (stop.current) return; setBusy(w || 'the sentence'); put(await makeExample(now.current, space, w, Math.max(0, all.indexOf(w)))); } }
    catch (e) { console.error(e); setError((e as { code?: string }).code === 'functions/resource-exhausted' ? (e as Error).message : 'We couldn’t make that example. Try again, or record your own.'); }
    finally { if (!stop.current) setBusy(''); }
  };
  const rec = useRecorder((samples) => {
    const word = at ?? '', q = takeOf(samples, word || 'Sentence').quality;
    if (!q.ok && q.problem && q.problem !== 'short') { setError(POOR[q.problem]); return; }
    keepOwn(space, word, samples, (profile?.role === 'teacher' && profile.displayName) || 'Your teacher').then(put, () => setError('We couldn’t save that recording. Check your connection and try again.'));
  });
  if (!all.length) return null;
  return <div className="sy-part sy-voices"><span>Example recordings</span>
    <ul>{all.map((w) => { const s = soundFor(a, w), name = w || 'The sentence', on = at === w && rec.state === 'on'; return <li key={w}>
      {s ? <PlayButton from={{ space, media: s.media }} name={name} /> : null}
      <span><b>{name}</b><small>{busy === (w || 'the sentence') ? 'Making it…' : on ? 'Recording…' : s ? voiceLine(s) : 'No example yet'}</small></span>
      {!disabled && <><button type="button" className="btn small-btn" disabled={!!busy || (rec.state !== 'idle' && !on)} aria-label={on ? 'Stop recording' : `Record ${name} yourself`} onClick={() => { if (on) return rec.stop(); setError(''); setAt(w); void rec.start(); }}><UiIcon name={on ? 'videoStop' : 'mic'} size={16} /> {on ? 'Stop' : 'Record'}</button>
        {s && <button type="button" className="icon-btn" aria-label={`Remove the example of ${name}`} disabled={!!busy} onClick={() => onSounds(a.sounds.filter((x) => x !== s))}><UiIcon name="close" size={16} /></button>}</>}</li>; })}</ul>
    {!disabled && lack.length > 0 && <div><button type="button" className="btn small-btn" disabled={!!busy || rec.state !== 'idle'} onClick={() => void make(lack)}>{busy ? 'One moment…' : lack.length === all.length ? 'Make the examples with AI voices' : `Make the other ${lack.length === 1 ? 'one' : lack.length} with AI voices`}</button></div>}
    <p className="sy-hint">{lack.length ? 'Listen to each one before you use it. If there are no examples, learners start with a partner or by recording.' : 'Listen to each one before you use it.'}</p>
    {(error || rec.error) && <p className="sy-hint is-ask" role="alert">{error || rec.error}</p>}
  </div>;
}
