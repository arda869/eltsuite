import { useEffect, useRef, useState } from 'react';
import { levelOf } from '../../functions/cantonese/levels.js';
import { isJyutping, syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { change, correct, remove, sorry, type Phrase, type Settings } from './data';
import { useStudies } from './log';
import { Choice, LevelMark, Meaning, Tags } from './parts';
import { SayIt } from './SayIt';
import './cantonese.css';

/** One phrase: what it means, how it sounds, and everything that can be changed about it. */
export function PhrasePage({ uid, p, settings, tags, onGone, onAgain }: { uid: string; p: Phrase; settings: Settings; tags: string[]; onGone: () => void; onAgain: () => void }) {
  const [edit, setEdit] = useState(false), [problem, setProblem] = useState('');
  const { log, speak, read } = useStudies(), now = useRef({ speak: 0, read: 0 });
  now.current = { speak: levelOf(speak.progress[p.id]), read: levelOf(read.progress[p.id]) };
  // Opening it is a line in the log, with the time it was looked at.
  useEffect(() => { const d = log.begin(p, 'opened'); return () => d.end({ level: now.current.speak }); }, [log, p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (work: Promise<unknown>) => { setProblem(''); work.catch((e) => { console.error(e); setProblem(sorry(e, 'We couldn’t save that just now. Check your connection and try again.')); }); };
  const gone = async () => { if (!(await ask('Delete this phrase? Its sound and your recordings of it go too. You can’t undo this.', { ok: 'Delete phrase' }))) return; run(remove(uid, [p]).then(onGone)); };
  return (
    <article className="cy-page">
      <div className="cy-paper">
        <header className="cy-top">{p.english ? <Meaning as="h1" english={p.english} /> : <h1 className="cy-means">{p.text || p.typed}</h1>}</header>
        {p.jyutping ? <SayIt key={p.text + p.jyutping} uid={uid} p={p} settings={settings} /> : p.state === 'failed' ? <p className="cy-says is-off" role="alert">{p.problem || 'We couldn’t fill this in.'} <button type="button" className="cy-link" onClick={onAgain}>Try again</button></p> : <p className="cy-quiet is-tall" role="status">Filling in the rest…</p>}
      </div>
      {p.better && (
        <div className="cy-better">
          <p>People more often say</p>
          <p className="cy-bettertext"><b lang="yue-Hant-HK">{p.better.text}</b><span>{p.better.jyutping}</span></p>
          {p.better.why && <p className="cy-note">{p.better.why}</p>}
          <div><button type="button" className="btn" onClick={() => run(change(uid, p.id, { text: p.better!.text, jyutping: p.better!.jyutping, english: p.own.english ? p.english : p.better!.english || p.english, better: null, own: { ...p.own, text: 'hand', jyutping: 'hand' } }))}>Use this one</button><button type="button" className="cy-link" onClick={() => run(change(uid, p.id, { better: null }))}>Keep mine</button></div>
        </div>
      )}
      {edit ? <Edit p={p} onDone={() => setEdit(false)} onSave={(to) => correct(uid, p, to)} /> : (
        <div className="cy-more">
          {p.note && <p className="cy-note">{p.note}</p>}
          {!!p.unsure?.length && <p className="cy-note">Check {p.unsure.length === 1 ? 'this reading' : 'these readings'}: {p.unsure.map((i) => syllablesOf(p.jyutping)[i]).filter(Boolean).join(', ')}. {p.unsure.length === 1 ? 'It isn’t' : 'They aren’t'} in our list.</p>}
          {p.row?.gone && <p className="cy-note">This phrase is no longer in your sheet.</p>}
          {p.jyutping && <dl className="cy-known"><div><dt>Say and hear</dt><dd><LevelMark of={speak.progress[p.id]} when /></dd></div>{p.learn && <div><dt>Read</dt><dd><LevelMark of={read.progress[p.id]} when /></dd></div>}</dl>}
          <Tags tags={p.tags} all={tags} onChange={(t) => run(change(uid, p.id, { tags: t }))} />
          <Choice label="The characters" value={p.learn ? 'yes' : 'no'} onChange={(v) => run(change(uid, p.id, { learn: v === 'yes' }))} options={[{ v: 'yes', label: 'Recognise the characters' }, { v: 'no', label: 'Don’t learn the characters' }]} />
          <div className="cy-foot"><button type="button" className="cy-link" onClick={() => setEdit(true)}><UiIcon name="edit" size={18} />Correct</button><button type="button" className="cy-link is-off" onClick={() => void gone()}><UiIcon name="trash" size={18} />Delete</button></div>
        </div>
      )}
      {problem && <p className="cy-says is-off" role="alert">{problem}</p>}
    </article>
  );
}

function Edit({ p, onDone, onSave }: { p: Phrase; onDone: () => void; onSave: (to: { text: string; jyutping: string; english: string }) => Promise<void> }) {
  const [to, setTo] = useState({ text: p.text, jyutping: p.jyutping, english: p.english }), [says, setSays] = useState('');
  const save = async () => {
    if (to.jyutping.trim() && !isJyutping(to.jyutping)) return setSays('Check the Jyutping. Each syllable ends in its tone, from 1 to 6, as in “m4 goi1”.');
    try { await onSave(to); onDone(); } catch (e) { console.error(e); setSays('We couldn’t save that just now. Check your connection and try again. Your work is still here.'); }
  };
  const field = (k: keyof typeof to, label: string, lang?: string) => <label><span>{label}</span><input value={to[k]} lang={lang} autoCapitalize="off" autoCorrect="off" spellCheck={k === 'english'} onChange={(e) => setTo({ ...to, [k]: e.target.value })} /></label>;
  return (
    <form className="cy-edit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {field('text', 'Cantonese', 'yue-Hant-HK')}{field('jyutping', 'Jyutping')}{field('english', 'English')}
      <p className="cy-note">What you correct here stays as you wrote it.</p>
      {says && <p className="cy-says is-off" role="alert">{says}</p>}
      <div><button type="submit" className="btn primary">Save</button><button type="button" className="btn" onClick={onDone}>Cancel</button></div>
    </form>
  );
}
