import { useMemo, useState } from 'react';
import { bareText, syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { onPhone } from '../lib/useMedia';
import type { Book, Phrase } from './data';
import { Meaning } from './parts';
import { ToneMark } from './ToneMark';
import './cantonese.css';

/** One box for everything new: a phrase, or several with each on its own line, in English or Cantonese. */
export function AddBox({ tags, onAdd }: { tags: string[]; onAdd: (typed: string, tags: string[]) => Promise<{ added: number; again: number }> }) {
  const [typed, setTyped] = useState(''), [tagged, setTagged] = useState<string[]>([]), [says, setSays] = useState(''), [busy, setBusy] = useState(false), lines = typed.split('\n').filter((l) => l.trim()).length;
  const add = async () => {
    if (!typed.trim() || busy) return;
    setBusy(true); setSays('');
    try {
      const { added, again } = await onAdd(typed, tagged);
      setTyped('');
      setSays(!added ? (again === 1 ? 'You have that phrase already.' : 'You have all of those already.') : again ? `${again === 1 ? 'One was' : `${again} were`} there already.` : '');
    } catch (e) { console.error(e); setSays('We couldn’t save that just now. Check your connection and try again. Your words are still here.'); }
    setBusy(false);
  };
  return (
    <form className="cy-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <textarea rows={Math.min(8, Math.max(1, typed.split('\n').length))} value={typed} aria-label="New phrases" placeholder="Add a phrase, in English or Cantonese" onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !onPhone()) { e.preventDefault(); void add(); } }} />
      {typed.trim() && <div className="cy-addfoot">
        <span className="cy-tags">{tags.slice(0, 8).map((t) => <button key={t} type="button" className={'cy-tag' + (tagged.includes(t) ? ' on' : '')} aria-pressed={tagged.includes(t)} onClick={() => setTagged(tagged.includes(t) ? tagged.filter((x) => x !== t) : [...tagged, t])}>{t}</button>)}</span>
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Saving…' : lines > 1 ? `Add ${lines} phrases` : 'Add'}</button>
      </div>}
      {says && <p className="cy-addsays" role="status">{says}</p>}
    </form>
  );
}

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Found by its characters, its Jyutping (with or without tone numbers), what it means or a tag. */
export const finds = (p: Phrase, q: string) => { const w = plain(q).trim(); return !w || [p.text, p.english, p.typed, p.jyutping, p.jyutping.replace(/[1-6]/g, ''), p.jyutping.replace(/[1-6 ]/g, ''), ...p.tags].some((s) => plain(s).includes(w)) || (!!bareText(w) && bareText(p.text).includes(bareText(w))); };

export function PhraseList({ book, tags, open, onOpen }: { book: Book; tags: string[]; open: string | null; onOpen: (id: string) => void }) {
  const { phrases } = book, [q, setQ] = useState(''), [tag, setTag] = useState(''), shown = useMemo(() => phrases.filter((p) => (!tag || p.tags.includes(tag)) && finds(p, q)), [phrases, q, tag]);
  if (!phrases.length) return <div className="cy-none"><h2>No phrases yet</h2><p>Type something you want to say, in English or Cantonese. We’ll write it as people say it in Hong Kong, with its Jyutping and its sound.</p></div>;
  return (
    <>
      <div className="cy-find">
        <label className="cy-search"><UiIcon name="search" size={18} /><input type="search" value={q} aria-label="Search your phrases" placeholder="Search" onChange={(e) => setQ(e.target.value)} /></label>
        {tags.length > 0 && <div className="cy-filter" role="group" aria-label="Show a tag">{['', ...tags].map((t) => <button key={t} type="button" className={'cy-tag' + (tag === t ? ' on' : '')} aria-pressed={tag === t} onClick={() => setTag(t)}>{t || 'All'}</button>)}</div>}
      </div>
      {!shown.length && <p className="cy-quiet">No phrases found. Try another word.</p>}
      <ul className="cy-items">
        {shown.map((p) => (
          <li key={p.id}>
            <button type="button" className={'cy-item' + (open === p.id ? ' on' : '')} aria-current={open === p.id || undefined} onClick={() => onOpen(p.id)}>
              {!p.jyutping ? <><span className="cy-itext"><b>{p.text || p.typed}</b></span><span className="cy-quiet">{p.state === 'failed' ? 'We couldn’t fill this in. Open it to try again.' : 'Filling in the rest…'}</span></>
                : <>
                  <span className="cy-imarks" aria-hidden="true">{syllablesOf(p.jyutping).slice(0, 12).map((s, i) => <ToneMark key={i} tone={toneOf(s)} size={18} />)}</span>
                  <span className="cy-itext">{p.learn ? <b lang="yue-Hant-HK">{p.text}</b> : <b>{p.jyutping}</b>}{p.learn ? <small>{p.jyutping}</small> : <small lang="yue-Hant-HK">{p.text}</small>}</span>
                  <Meaning as="span" english={p.english} />
                </>}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}
