import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { NSelect } from '../components/Select';
import { useAuth } from '../lib/auth';
import { addCards, patchCards, saveConfig, type Card, type FlashConfig } from '../lib/flash';
import { newSharedDoc } from '../lib/sharedDocs';
import { onBackdrop } from '../lib/ask';
import { UiIcon } from '../components/UiIcon';
import { configFor, entriesOf, FROM_LABEL, gappedOf, markDuplicates, mergeInto, patchesOf, rowsOf, type CardDraft } from './drafts';
import { findWords } from './sides';
import { mySets, readSet, type SetChoice } from './deck';
import './modes.css';

// The one review for card drafts, from a lesson, a selection or AI (board 19): each draft beside where
// it came from, to edit, skip or merge. Only the drafts the teacher ticks become cards; nothing is
// written before “Make … cards”, so a rejected draft never reaches a set, or a class that copies it.
// Fill with AI uses it too (`fill`): each row is one of the teacher's own cards with what AI suggests
// for it, and only the ticked rows change.

type Dest = 'new' | 'set';

// The source sentence with the words that will be hidden picked out.
function Source({ d }: { d: CardDraft }) {
  const s = d.source ?? '';
  if (!s) return <span className="hint">{d.from === 'ai' ? 'Check it before you keep it.' : 'No sentence in the lesson.'}</span>;
  if (d.cardId) return <span className="dr-sentence">{s}</span>;
  const at = d.hide ? findWords(s, d.hide) : null;
  if (!at) return <span className="dr-sentence">{s}</span>;
  return <span className="dr-sentence">{s.slice(0, at.start)}<mark>{s.slice(at.start, at.end)}</mark>{s.slice(at.end)}</span>;
}

export default function DraftReview({ heading, intro, drafts: start, from, defaultName, setId, fill, extra, onClose, onOpenSet }: {
  heading: string;
  intro?: ReactNode;
  drafts: CardDraft[];
  // Lesson drafts can all be ticked at once; AI drafts are accepted one by one.
  from: 'lesson' | 'ai';
  defaultName: string;
  // Given when the review is opened inside a set: the cards go into it.
  setId?: string;
  // Fill with AI: the set's cards as they are, which the ticked suggestions are added to.
  fill?: { cfg: FlashConfig; cards: Card[] };
  // Shown under each draft (pictures to choose from).
  extra?: (d: CardDraft, change: (patch: Partial<CardDraft>) => void) => ReactNode;
  onClose: () => void;
  onOpenSet?: (id: string) => void;
}) {
  const { user } = useAuth();
  const [list, setList] = useState<CardDraft[]>(start);
  const [dest, setDest] = useState<Dest>(setId ? 'set' : 'new');
  const [name, setName] = useState(defaultName);
  const [sets, setSets] = useState<SetChoice[] | null>(null);
  const [pick, setPick] = useState(setId ?? '');
  const [there, setThere] = useState<{ id: string; cfg: FlashConfig; cards: Card[]; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<{ id: string; title: string; n: number } | null>(null);

  useEffect(() => { if (!setId && dest === 'set' && !sets) void mySets().then(setSets, () => setSets([])); }, [dest, sets, setId]);
  useEffect(() => {
    const id = dest === 'set' && !fill ? pick : '';
    if (!id) { setThere(null); return; }
    let stop = false;
    void readSet(id).then((s) => { if (!stop) setThere({ id, ...s }); }, () => { if (!stop) setError('We couldn’t open that set just now. Check your connection and try again.'); });
    return () => { stop = true; };
  }, [dest, pick]);

  // Repeats of another draft, or of a card already in the set, can't be ticked until merged or changed.
  const shown = useMemo(() => (fill ? list : markDuplicates(list, there ? entriesOf(there.cfg, there.cards) : [])), [list, there, fill]);
  const kept = shown.filter((d) => d.keep && !d.dupOf && !d.inSet && d.expression.trim());
  const n = kept.length;
  const change = (id: string, patch: Partial<CardDraft>) => setList((l) => l.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  const canTickAll = from === 'lesson' && shown.some((d) => !d.keep && !d.dupOf && !d.inSet);
  const label = (fill ? 'Add to ' : dest === 'new' ? 'Make ' : 'Add ') + n + (n === 1 ? ' card' : ' cards');
  const ready = fill ? true : dest === 'new' || !!there;

  async function make() {
    if (!user || !n || busy || !ready) return;
    setBusy(true);
    setError('');
    try {
      if (fill && setId) {
        const { cfg, places } = configFor(kept, fill.cfg);
        if (JSON.stringify(cfg) !== JSON.stringify(fill.cfg)) await saveConfig(setId, cfg);
        await patchCards(setId, patchesOf(kept, places, fill.cfg, fill.cards));
        setDone({ id: setId, title: '', n });
        return;
      }
      let id = there?.id ?? '';
      let title = there?.title ?? '';
      if (dest === 'new') {
        title = name.trim() || defaultName;
        id = await newSharedDoc({ uid: user.uid, name: user.displayName || 'Teacher' }, 'flash', title);
      }
      const { cfg, places } = configFor(kept, dest === 'set' ? there!.cfg : undefined);
      if (dest === 'new' || JSON.stringify(cfg) !== JSON.stringify(there!.cfg)) await saveConfig(id, cfg);
      const next = there ? Math.max(-1, ...there.cards.map((c) => c.order)) + 1 : 0;
      await addCards(id, next, rowsOf(shown, places));
      setDone({ id, title, n });
    } catch {
      setError('We couldn’t make the cards just now. Check your connection and try again. Your drafts are still here.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="scrim" {...onBackdrop(onClose)}>
      <div className="dialog dr" role="dialog" aria-modal="true" aria-labelledby="dr-h" onKeyDown={(e) => e.key === 'Escape' && onClose()}>
        <h2 id="dr-h">{heading}</h2>
        {done ? (
          <>
            <p role="status">{fill
              ? `${done.n === 1 ? 'One card has' : `${done.n} cards have`} what you ticked. Nothing else in the set changed.`
              : `${done.n === 1 ? 'One card is' : `${done.n} cards are`} in “${done.title}”. The drafts you didn’t tick weren’t added.`}</p>
            <div className="dialog-actions">
              {onOpenSet && !setId && <button type="button" className="btn" onClick={() => onOpenSet(done.id)}>Open the set</button>}
              <button type="button" className="btn primary" onClick={onClose}>Done</button>
            </div>
          </>
        ) : (
          <>
            {intro ?? <p className="hint">{fill
              ? 'Tick the suggestions to keep. Change any words first. Your own words stay as they are, and a card you don’t tick doesn’t change.'
              : 'Tick the cards to keep. Change any words first: the cards keep yours. Drafts you don’t tick aren’t added.'}</p>}
            {!setId && !fill && (
              <div className="dr-dest" role="group" aria-label="Where the cards go">
                <span className="seg small-seg" role="radiogroup" aria-label="Where the cards go">
                  <button type="button" role="radio" aria-checked={dest === 'new'} className={dest === 'new' ? 'on' : ''} onClick={() => setDest('new')}>A new set</button>
                  <button type="button" role="radio" aria-checked={dest === 'set'} className={dest === 'set' ? 'on' : ''} onClick={() => setDest('set')}>A set you have</button>
                </span>
                {dest === 'new'
                  ? <input className="fs-in" aria-label="Name of the new set" value={name} onChange={(e) => setName(e.target.value)} />
                  : !sets ? <span className="hint">One moment…</span> : !sets.length ? <span className="hint">You have no sets yet. Make a new one.</span> : (
                    <NSelect className="fs-in" aria-label="Set to add to" value={pick} onChange={(e) => setPick(e.target.value)}>
                      <option value="">Choose a set…</option>
                      {sets.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
                    </NSelect>
                  )}
              </div>
            )}
            {!shown.length ? (
              <div className="ma-empty"><strong>Nothing to make cards from yet</strong><span className="hint">{from === 'ai' ? 'Nothing came back to check. Close this and try again.' : 'Add gaps, a word bank, a glossary or definitions to the lesson, or select words in a task and choose Make cards from selection.'}</span></div>
            ) : (
              <ol className="dr-list">
                {shown.map((d, i) => {
                  const twin = d.dupOf ? shown.findIndex((x) => x.id === d.dupOf) : -1;
                  const gapped = gappedOf(d);
                  return (
                    <li key={d.id} className={'dr-row' + (d.keep && !d.dupOf && !d.inSet ? ' on' : '') + (d.dupOf || d.inSet ? ' dup' : '')}>
                      <label className="dr-keep">
                        <input type="checkbox" checked={d.keep && !d.dupOf && !d.inSet} disabled={!!d.dupOf || !!d.inSet} onChange={(e) => change(d.id, { keep: e.target.checked })} />
                        <span className="sr-only">{fill ? 'Keep the suggestions for' : 'Keep'} card {i + 1}, {d.expression || 'with no words'}</span>
                      </label>
                      <div className="dr-src">
                        <span className="dr-kicker">{d.cardId ? 'Your card' : FROM_LABEL[d.from]}{d.task ? ` · ${d.task}` : ''}</span>
                        <Source d={d} />
                      </div>
                      <div className="dr-card">
                        <label className="dr-f">Expression<input className="fs-in" value={d.expression} onChange={(e) => change(d.id, { expression: e.target.value, ...(d.hide === d.expression ? { hide: e.target.value } : {}) })} /></label>
                        {d.chunk && d.chunk !== d.expression && (
                          <span className="dr-note" role="note">Easier to learn as a chunk: <b>{d.chunk}</b>. <button type="button" className="btn link small" onClick={() => change(d.id, { expression: d.chunk, hide: d.chunk })}>Use the chunk</button></span>
                        )}
                        <label className="dr-f"><span>Meaning{d.ai?.includes('meaning') && <em className="dr-ai">Suggested</em>}</span><input className="fs-in" value={d.meaning} placeholder="A short meaning" onChange={(e) => change(d.id, { meaning: e.target.value })} /></label>
                        <label className="dr-f"><span>Example{d.ai?.includes('example') && <em className="dr-ai">Suggested</em>}</span><input className="fs-in" value={d.example} placeholder="A sentence with the expression" onChange={(e) => change(d.id, { example: e.target.value })} /></label>
                        {gapped && <span className="dr-see">Learners see <span className="st-cue gapped">{gapped}</span></span>}
                        {d.ipa !== undefined && <label className="dr-f">Pronunciation<input className="fs-in" lang="en-fonipa" value={d.ipa} onChange={(e) => change(d.id, { ipa: e.target.value })} /></label>}
                        {d.picture && (
                          <span className="dr-pic">
                            <img src={d.picture} alt="" />
                            {d.credit && <span className="hint">{d.credit}</span>}
                            <button type="button" className="btn small-btn" onClick={() => change(d.id, { picture: undefined, credit: undefined })}>Remove the picture</button>
                          </span>
                        )}
                        {extra?.(d, (patch) => change(d.id, patch))}
                        {d.dupOf && twin >= 0 && (
                          <span className="dr-note" role="note">
                            {d.meaning.trim() && shown[twin].meaning.trim() ? `Same words and meaning as card ${twin + 1}.` : `Same words as card ${twin + 1}. If they mean something different here, give both cards a meaning and you can keep both.`}{' '}
                            <button type="button" className="btn link small" onClick={() => setList((l) => mergeInto(markDuplicates(l), d.id))}>Merge into card {twin + 1}</button>
                          </span>
                        )}
                        {d.inSet && <span className="dr-note" role="note">Already in the set.</span>}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {error && <p className="error" role="alert">{error}</p>}
            <div className="dialog-actions dr-acts">
              {canTickAll && <button type="button" className="btn" onClick={() => setList((l) => { const ids = new Set(shown.filter((d) => !d.dupOf && !d.inSet).map((d) => d.id)); return l.map((d) => (ids.has(d.id) ? { ...d, keep: true } : d)); })}><UiIcon name="check" size={14} /> Tick all</button>}
              <span className="hint dr-count" aria-live="polite">{n} of {shown.length} ticked</span>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={!n || busy || !user || !ready} onClick={() => void make()}>{busy ? (fill ? 'Saving…' : 'Making the cards…') : label}</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
