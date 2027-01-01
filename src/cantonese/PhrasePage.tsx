import { useEffect, useRef, useState } from 'react';
import { bothLevel } from '../../functions/cantonese/levels.js';
import { isJyutping, meaningsOf, syllablesOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { change, correct, remove, sorry, type Phrase, type Settings } from './data';
import { useStudies } from './log';
import { Heard, Notes, NoteText, usualWords } from './Notes';
import { Choice, LevelMark, Meaning, Tags, useBar } from './parts';
import { SayIt } from './SayIt';
import './cantonese.css';

/** One phrase: what it means, how it sounds, and everything that can be changed about it. */
export function PhrasePage({ uid, p, settings, tags, phrases, twin, onOpen, onGone, onAgain }: { uid: string; p: Phrase; settings: Settings; tags: string[]; phrases: Phrase[]; /** The same Cantonese, added before. */ twin: Phrase | null; onOpen: (id: string) => void; onGone: () => void; onAgain: () => void }) {
  const [edit, setEdit] = useState(false), [problem, setProblem] = useState('');
  const { log, say, hear, read } = useStudies(), level = useRef(0), [bar, setBar] = useBar();
  level.current = bothLevel(say.progress[p.id], hear.progress[p.id]);
  // Opening it is a line in the log, with the time it was looked at.
  useEffect(() => { const d = log.begin(p, 'opened'); return () => d.end({ level: level.current }); }, [log, p.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const run = (work: Promise<unknown>) => { setProblem(''); work.catch((e) => { console.error(e); setProblem(sorry(e, 'We couldn’t save that just now. Check your connection and try again.')); }); };
  const gone = async () => { if (!(await ask('Delete this phrase? Its sound and your recordings of it go too. You can’t undo this.', { ok: 'Delete phrase' }))) return; run(remove(uid, [p]).then(onGone)); };
  return (
    <article className="cy-page">
      <div className="cy-scroll">
      <div className="cy-paper">
        <header className="cy-top">{p.english ? <Meaning as="h1" english={p.english} /> : <h1 className="cy-means">{p.text || p.typed}</h1>}</header>
        {p.jyutping ? <SayIt key={p.text + p.jyutping} uid={uid} p={p} settings={settings} bar={bar} /> : p.state === 'failed' ? <p className="cy-says is-off" role="alert">{p.problem || 'We couldn’t fill this in.'} <button type="button" className="cy-link" onClick={onAgain}>Try again</button></p> : <p className="cy-quiet is-tall" role="status">Filling in the rest…</p>}
      </div>
      {twin && twin.made < p.made && <div className="cy-better"><p>You have this already</p><p className="cy-bettertext"><b lang="yue-Hant-HK">{twin.text}</b><span>{meaningsOf(twin.english).first}</span></p><div><button type="button" className="btn" onClick={() => onOpen(twin.id)}>Open</button><button type="button" className="cy-link" onClick={() => run(remove(uid, [p]).then(() => onOpen(twin.id)))}>Delete this one</button></div></div>}
      {p.better && (
        <div className="cy-better">
          <p>People more often say, from AI</p>
          <p className="cy-bettertext"><Heard uid={uid} p={p} text={p.better.text} jyutping={p.better.jyutping} voice={settings.voice} /></p>
          {p.better.why && <p className="cy-note"><NoteText uid={uid} p={p} note={p.better.why} phrases={phrases} voice={settings.voice} /></p>}
          <div><button type="button" className="btn" onClick={() => run(change(uid, p.id, { text: p.better!.text, jyutping: p.better!.jyutping, english: p.own.english ? p.english : p.better!.english || p.english, better: null, own: { ...p.own, text: 'hand', jyutping: 'hand' } }))}>Use this one</button><button type="button" className="cy-link" onClick={() => run(change(uid, p.id, { better: null }))}>Keep mine</button></div>
        </div>
      )}
      {edit ? <Edit p={p} onDone={() => setEdit(false)} onSave={(to) => correct(uid, p, to)} /> : (
        <div className="cy-more">
          {p.jyutping && <Notes uid={uid} p={p} phrases={phrases} voice={settings.voice} />}
          {!!p.unsure?.length && <p className="cy-note">Check {p.unsure.length === 1 ? 'this reading' : 'these readings'}: {p.unsure.map((i) => syllablesOf(p.jyutping)[i]).filter(Boolean).join(', ')}. {p.unsure.length === 1 ? 'It isn’t' : 'They aren’t'} in our list.</p>}
          {p.row?.gone && <p className="cy-note">This phrase is no longer in your sheet.</p>}
          {p.jyutping && <dl className="cy-known"><div><dt>Say it</dt><dd><LevelMark of={say.progress[p.id]} say tried={!!p.tries?.length} when /></dd></div><div><dt>Follow it by ear</dt><dd><LevelMark of={hear.progress[p.id]} when /></dd></div>{p.learn && <div><dt>Read it</dt><dd><LevelMark of={read.progress[p.id]} when /></dd></div>}</dl>}
          <Tags tags={p.tags} all={tags} onChange={(t) => run(change(uid, p.id, { tags: t }))} />
          <Choice label="The characters" value={p.learn ? 'yes' : 'no'} onChange={(v) => run(change(uid, p.id, { learn: v === 'yes' }))} options={[{ v: 'yes', label: 'Recognise the characters' }, { v: 'no', label: 'Don’t learn the characters' }]} />
          <div className="cy-foot"><button type="button" className="cy-link" onClick={() => setEdit(true)}><UiIcon name="edit" size={18} />Edit</button><button type="button" className="cy-link is-off" onClick={() => void gone()}><UiIcon name="trash" size={18} />Delete</button></div>
        </div>
      )}
      {problem && <p className="cy-says is-off" role="alert">{problem}</p>}
      </div>
      <div className="cy-bar" ref={setBar} />
    </article>
  );
}

function Edit({ p, onDone, onSave }: { p: Phrase; onDone: () => void; onSave: (to: { text: string; jyutping: string; english: string }) => Promise<void> }) {
  const [to, setTo] = useState({ text: p.text, jyutping: p.jyutping, english: p.english }), [says, setSays] = useState(''), [odd, setOdd] = useState<{ said: string; char: string; usual: string[] }[]>([]), warned = useRef('');
  const save = async () => {
    if (to.jyutping.trim() && !isJyutping(to.jyutping)) return setSays('Check the Jyutping. Each syllable ends in its tone, from 1 to 6, as in “m4 goi1”.');
    // A reading that isn't the usual one is often a slip. It is kept if it is meant.
    const what = to.text + to.jyutping, strange = to.jyutping.trim() && what !== p.text + p.jyutping && what !== warned.current ? await usualWords().then((m) => m.checkJyutping(to.text, to.jyutping).odd).catch(() => []) : [];
    if (strange.length) { warned.current = what; setSays(''); return setOdd(strange); }
    try { await onSave(to); onDone(); } catch (e) { console.error(e); setSays('We couldn’t save that just now. Check your connection and try again. Your work is still here.'); }
  };
  const field = (k: keyof typeof to, label: string, lang?: string) => <label><span>{label}</span><input value={to[k]} lang={lang} autoCapitalize="off" autoCorrect="off" spellCheck={k === 'english'} onChange={(e) => { setTo({ ...to, [k]: e.target.value }); setOdd([]); }} /></label>;
  return (
    <form className="cy-edit" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      {field('text', 'Cantonese', 'yue-Hant-HK')}{field('jyutping', 'Jyutping')}{field('english', 'English')}
      <p className="cy-note">What you write here stays as you wrote it.</p>
      {says && <p className="cy-says is-off" role="alert">{says}</p>}
      {odd.length > 0 && <div className="cy-odd" role="alert">{odd.slice(0, 3).map((o) => <p key={o.char + o.said}><b>{o.said}</b> is an unusual way to read <span lang="yue-Hant-HK">{o.char}</span>. People usually say <b>{o.usual.slice(0, 3).join(' or ')}</b>.</p>)}<p>If you mean it, save it as it is.</p></div>}
      <div><button type="submit" className="btn primary">{odd.length ? 'Save as it is' : 'Save'}</button><button type="button" className="btn" onClick={onDone}>Cancel</button></div>
    </form>
  );
}
