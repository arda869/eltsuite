import { useEffect, useMemo, useRef, useState } from 'react';
import { bareText, meaningsOf, syllablesOf, toneOf } from '../../functions/cantonese/jyutping.js';
import { UiIcon } from '../components/UiIcon';
import { onPhone } from '../lib/useMedia';
import { ask } from '../lib/ask';
import { whenLabel } from '../flash/review';
import { changeAll, remove, type Book, type Phrase } from './data';
import { knownOf, useStudies } from './log';
import { Choice, Meaning, PhraseMark, Tags } from './parts';
import { readyIn, type Kind } from './plan';
import { useRowSounds } from './rowSounds';
import { isShort, ToneMark } from './ToneMark';
import './cantonese.css';

/** anyway: one that seems to be there already is added all the same. */
export type OnAdd = (typed: string, tags: string[], anyway?: boolean) => Promise<{ ids: string[]; have: Phrase[] }>;
type AddProps = { tags: string[]; /** The tag the list shows now. */ tag: string; onAdd: OnAdd; onOpen: (id: string) => void; onTagged: (ids: string[]) => void; onAll: () => void };
/** One box for everything new: a phrase, or several with each on its own line, in English or Cantonese. */
export function AddBox({ tags, tag, onAdd, onOpen, onTagged, onAll }: AddProps) {
  const [typed, setTyped] = useState(''), [tagged, setTagged] = useState<string[]>([]), [says, setSays] = useState(''), [busy, setBusy] = useState(false), [had, setHad] = useState<{ have: Phrase[]; typed: string } | null>(null), [apart, setApart] = useState<{ ids: string[]; tag: string } | null>(null), lines = typed.split('\n').filter((l) => l.trim()).length;
  const add = async (what = typed, anyway = false) => {
    if (!what.trim() || busy) return;
    setBusy(true); setSays(''); setHad(null); setApart(null);
    try {
      const { ids, have } = await onAdd(what, tagged, anyway);
      setTyped('');
      if (have.length) setHad({ have, typed: what });
      // Another tag's list wouldn't show what was just added.
      if (ids.length && tag && !tagged.includes(tag)) setApart({ ids, tag });
    } catch (e) { console.error(e); setSays('We couldn’t save that just now. Check your connection and try again. Your words are still here.'); }
    setBusy(false);
  };
  return (
    <form className="cy-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <textarea rows={Math.min(8, Math.max(1, typed.split('\n').length))} value={typed} aria-label="New phrases" placeholder="Add a phrase, in English or Cantonese" onChange={(e) => setTyped(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && !onPhone()) { e.preventDefault(); void add(); } }} />
      {typed.trim() && <>
        <p className="cy-addsays is-hint">{onPhone() ? 'Each line is a phrase of its own.' : 'Press Enter to add. Shift and Enter starts another phrase.'}</p>
        <div className="cy-addfoot">
          <span className="cy-tags">{tags.slice(0, 8).map((t) => <button key={t} type="button" className={'cy-tag' + (tagged.includes(t) ? ' on' : '')} aria-pressed={tagged.includes(t)} onClick={() => setTagged(tagged.includes(t) ? tagged.filter((x) => x !== t) : [...tagged, t])}>{t}</button>)}</span>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Saving…' : lines > 1 ? `Add ${lines} phrases` : 'Add'}</button>
        </div>
      </>}
      <div role="status">
        {says && <p className="cy-addsays">{says}</p>}
        {had && <div className="cy-had"><p className="cy-addsays">{had.have.length === 1 ? 'You have this already.' : 'You have these already.'}</p>{had.have.slice(0, 4).map((p) => <button key={p.id} type="button" className="cy-link" aria-label={`Open ${p.jyutping || p.typed}`} onClick={() => { setHad(null); onOpen(p.id); }}><b>{p.jyutping || p.typed}</b><span>Open</span></button>)}{had.have.length === 1 && lineCount(had.typed) === 1 && <button type="button" className="cy-link is-quiet" onClick={() => void add(had.typed, true)}>Add another one</button>}</div>}
        {apart && tag === apart.tag && <div className="cy-had"><p className="cy-addsays">{apart.ids.length === 1 ? 'Added. It isn’t' : 'Added. They aren’t'} in this list, because the list shows only “{tag}”.</p><button type="button" className="cy-link" onClick={() => { onTagged(apart.ids); setApart(null); }}>Add the tag “{tag}”</button><button type="button" className="cy-link" onClick={() => { setApart(null); onAll(); }}>Show all</button></div>}
      </div>
    </form>
  );
}
const lineCount = (t: string) => t.split('\n').filter((l) => l.trim()).length;

const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
/** Found by its characters, its Jyutping (with or without tone numbers), what it means or a tag. */
export const finds = (p: Phrase, q: string) => { const w = plain(q).trim(); return !w || [p.text, p.english, p.typed, p.jyutping, p.jyutping.replace(/[1-6]/g, ''), p.jyutping.replace(/[1-6 ]/g, ''), ...p.tags].some((s) => plain(s).includes(w)) || (!!bareText(w) && bareText(p.text).includes(bareText(w))); };

type ListProps = { uid: string; book: Book; tags: string[]; tag: string; onTag: (t: string) => void; open: string | null; onOpen: (id: string) => void; onPractise: (kind: Kind) => void };
export function PhraseList({ uid, book, tags, tag, onTag, open, onOpen, onPractise }: ListProps) {
  const { phrases, settings } = book, { say, hear } = useStudies(), [q, setQ] = useState(''), shown = useMemo(() => phrases.filter((p) => (!tag || p.tags.includes(tag)) && finds(p, q)), [phrases, q, tag]);
  const sounds = useRowSounds(uid, shown, settings.voice), [chosen, setChosen] = useState<Set<string> | null>(null), list = useRef<HTMLUListElement>(null);
  const at = useRef({ shown, open, sounds, chosen }); at.current = { shown, open, sounds, chosen };
  // On a computer: P plays the row that is chosen, and the arrows go up and down the list.
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || (e.target as HTMLElement).closest('input, textarea, [contenteditable], dialog, [role="dialog"]')) return;
      const { shown, open, sounds, chosen } = at.current, here = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[data-row]')?.dataset.row, id = here ?? open;
      if (e.key.toLowerCase() === 'p' && id && !chosen) { const p = shown.find((x) => x.id === id); if (p?.jyutping) { e.preventDefault(); void sounds.press(p); } }
      if (here && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const next = shown[shown.findIndex((x) => x.id === here) + (e.key === 'ArrowDown' ? 1 : -1)]; if (next) { e.preventDefault(); list.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(next.id)}"] .cy-item`)?.focus(); } }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  if (!phrases.length) return <div className="cy-none"><h2>No phrases yet</h2><p>Type something you want to say, in English or Cantonese. We’ll write it as people say it in Hong Kong, with its Jyutping and its sound.</p></div>;
  const flip = (id: string) => setChosen((c) => { const n = new Set(c); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  return (
    <>
      {!chosen && <PractiseBox phrases={phrases} tag={tag} onPractise={onPractise} />}
      <div className="cy-find">
        <div className="cy-findrow">
          <label className="cy-search"><UiIcon name="search" size={18} /><input type="search" value={q} aria-label="Search your phrases" placeholder="Search" onChange={(e) => setQ(e.target.value)} /></label>
          <button type="button" className="cy-link" aria-pressed={!!chosen} onClick={() => setChosen(chosen ? null : new Set())}>{chosen ? 'Done' : 'Select'}</button>
        </div>
        {tags.length > 0 && <div className="cy-filter" role="group" aria-label="Show a tag">{['', ...tags].map((t) => <button key={t} type="button" className={'cy-tag' + (tag === t ? ' on' : '')} aria-pressed={tag === t} onClick={() => onTag(t)}>{t || 'All'}</button>)}</div>}
      </div>
      {sounds.problem && <p className="cy-says is-off" role="alert">{sounds.problem}</p>}
      {!shown.length && <p className="cy-quiet">No phrases found. Try another word.</p>}
      <ul className="cy-items" ref={list}>
        {shown.map((p) => {
          const on = sounds.on?.id === p.id ? sounds.on : null, name = meaningsOf(p.english).first || p.text || p.typed, picked = !!chosen?.has(p.id);
          return (
            <li key={p.id} data-row={p.id} ref={sounds.row(p.id)} className={'cy-line' + (open === p.id && !chosen ? ' on' : '') + (picked ? ' is-picked' : '')}>
              {chosen ? <span className={'cy-tick' + (picked ? ' on' : '')} aria-hidden="true">{picked && <UiIcon name="check" size={18} />}</span>
                : <button type="button" className={'cy-play' + (on ? (on.waiting ? ' is-waiting' : ' on') : '')} disabled={!p.jyutping} aria-label={`${on ? 'Stop' : 'Play'} “${name}”`} title={onPhone() ? undefined : on ? 'Stop' : 'Play (P)'} onClick={() => void sounds.press(p)}><UiIcon name={on && !on.waiting ? 'pause' : 'play'} size={20} /></button>}
              <button type="button" className="cy-item" aria-current={(open === p.id && !chosen) || undefined} aria-pressed={chosen ? picked : undefined} onClick={() => (chosen ? flip(p.id) : onOpen(p.id))}>
                {!p.jyutping ? <><span className="cy-itext"><b>{p.text || p.typed}</b></span><span className="cy-quiet">{p.state === 'failed' ? 'We couldn’t fill this in. Open it to try again.' : 'Filling in the rest…'}</span></>
                  : <>
                    <span className="cy-imarks" aria-hidden="true">{syllablesOf(p.jyutping).slice(0, 14).map((s, i) => <ToneMark key={i} tone={toneOf(s)} size={18} short={isShort(s)} ghost />)}</span>
                    <span className="cy-itext">{p.learn ? <b lang="yue-Hant-HK">{p.text}</b> : <b>{p.jyutping}</b>}{p.learn ? <small>{p.jyutping}</small> : <small lang="yue-Hant-HK">{p.text}</small>}</span>
                    <Meaning as="span" english={p.english} />
                  </>}
              </button>
              {p.jyutping && <PhraseMark say={say.progress[p.id]} hear={hear.progress[p.id]} />}
            </li>
          );
        })}
      </ul>
      {chosen && <Together uid={uid} phrases={phrases.filter((p) => chosen.has(p.id))} all={shown} tags={tags} onAll={(ids) => setChosen(new Set(ids))} onDone={() => setChosen(null)} />}
    </>
  );
}

/** What can be done to several phrases at once. */
function Together({ uid, phrases, all, tags, onAll, onDone }: { uid: string; phrases: Phrase[]; all: Phrase[]; tags: string[]; onAll: (ids: string[]) => void; onDone: () => void }) {
  const [problem, setProblem] = useState(''), [tagging, setTagging] = useState(false), n = phrases.length, ids = phrases.map((p) => p.id), shared = tags.filter((t) => n > 0 && phrases.every((p) => p.tags.includes(t)));
  // The app's own bar makes room, as it does wherever things are picked (file-tile.css).
  useEffect(() => { document.documentElement.setAttribute('data-phone-picks', ''); return () => document.documentElement.removeAttribute('data-phone-picks'); }, []);
  const run = (work: Promise<unknown>, then?: () => void) => { setProblem(''); work.then(then, (e) => { console.error(e); setProblem('We couldn’t save that just now. Check your connection and try again.'); }); };
  const retag = (to: string[]) => { const gone = shared.filter((t) => !to.includes(t)), fresh = to.filter((t) => !shared.includes(t)); run(changeAll(uid, ids, (id) => ({ tags: [...new Set([...phrases.find((p) => p.id === id)!.tags.filter((t) => !gone.includes(t)), ...fresh])] }))); };
  const gone = async () => { if (!(await ask(n === 1 ? 'Delete this phrase? Its sound and your recordings of it go too. You can’t undo this.' : `Delete these ${n} phrases? Their sounds and your recordings of them go too. You can’t undo this.`, { ok: n === 1 ? 'Delete phrase' : 'Delete phrases' }))) return; run(remove(uid, phrases), onDone); };
  return (
    <div className="cy-together" role="region" aria-label="The phrases you selected">
      <div className="cy-togetherhead"><b>{n === 1 ? '1 phrase' : `${n} phrases`}</b><button type="button" className="cy-link" onClick={() => onAll(n === all.length ? [] : all.map((p) => p.id))}>{n === all.length ? 'Select none' : 'Select all'}</button></div>
      {tagging && n > 0 && <Tags tags={shared} all={tags} onChange={retag} />}
      <div className="cy-togetherdo">
        <button type="button" disabled={!n} aria-expanded={tagging} onClick={() => setTagging(!tagging)}><UiIcon name="tag" size={20} />Tags</button>
        <button type="button" disabled={!n} onClick={() => run(changeAll(uid, ids, () => ({ learn: true })), onDone)}><UiIcon name="eye" size={20} />Recognise the characters</button>
        <button type="button" disabled={!n} onClick={() => run(changeAll(uid, ids, () => ({ learn: false })), onDone)}><UiIcon name="hide" size={20} />Don’t learn the characters</button>
        <button type="button" className="is-off" disabled={!n} onClick={() => void gone()}><UiIcon name="trash" size={20} />Delete</button>
      </div>
      {problem && <p className="cy-says is-off" role="alert">{problem}</p>}
    </div>
  );
}

const KINDS: { v: Kind; label: string }[] = [{ v: 'mix', label: 'Mixed' }, { v: 'hear', label: 'Listen' }, { v: 'say', label: 'Speak' }, { v: 'match', label: 'Match' }, { v: 'read', label: 'Read' }];
/** What is ready to practise, and the way in. */
function PractiseBox({ phrases, tag, onPractise }: { phrases: Phrase[]; tag: string; onPractise: (kind: Kind) => void }) {
  const studies = useStudies(), [kind, setKind] = useState<Kind>('mix'), from = useMemo(() => phrases.filter((p) => !tag || p.tags.includes(tag)), [phrases, tag]);
  const kinds = KINDS.filter((k) => (k.v === 'read' ? from.some((p) => p.learn && p.jyutping) : k.v === 'match' ? from.filter((p) => p.jyutping && p.english).length >= 3 : true)), now = kinds.some((k) => k.v === kind) ? kind : 'mix';
  const ready = readyIn(from, knownOf(studies), now);
  if (!from.some((p) => p.jyutping && p.english)) return null;
  const words = [ready.due ? `${ready.due} to practise again` : '', ready.fresh ? `${ready.fresh} new${ready.due ? '' : ready.fresh === 1 ? ' phrase' : ' phrases'}` : ''].filter(Boolean).join(', ');
  return (
    <section className="cy-practise" aria-label="Practise">
      <div><p className="cy-ready">{words || (ready.next ? `Nothing is waiting. More comes back ${whenLabel(ready.next)}.` : 'Nothing is waiting.')}</p>{tag && <p className="cy-note">With the tag “{tag}”</p>}</div>
      <button type="button" className="btn primary" onClick={() => onPractise(now)}>{words ? 'Practise' : 'Practise anyway'}</button>
      {kinds.length > 1 && <Choice label="How to practise" value={now} onChange={setKind} options={kinds} className="is-full" />}
    </section>
  );
}
