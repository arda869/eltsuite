import { WinActions, Window } from '../components/Window';
import { useEffect, useMemo, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { useTeacherClasses } from '../lib/coteach';
import { addItem, type Item } from '../lib/classes';
import type { Card } from '../lib/flash';
import { MODES, type Mode } from './Modes';
import { takeDeck, WAYS, type DeckUse } from './deck';

// Sharing a flashcard set with classes: where it is already, and the window that gives it to one.

export type SharedIn = { classId: string; className: string; itemId: string; due: number | null };

// The classes this set has been given to: flashcard items in the teacher's classes that copied it.
export function useSharedIn(setId: string): SharedIn[] {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const [rows, setRows] = useState<SharedIn[]>([]);
  const key = (classes ?? []).map((c) => c.id).join(',');
  useEffect(() => {
    if (!classes?.length) { setRows([]); return; }
    let stop = false;
    void Promise.all(classes.map((c) => getDocs(query(collection(db, 'classes', c.id, 'items'), where('deck.setId', '==', setId))).then(
      (s) => s.docs.map((d) => ({ classId: c.id, className: c.name, itemId: d.id, due: (d.data() as Item).due ?? null })),
      () => [] as SharedIn[],
    ))).then((l) => { if (!stop) setRows(l.flat()); });
    return () => { stop = true; };
  }, [setId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return rows;
}

// Who made the pictures that came from Wikimedia Commons, wherever the cards are listed.
export function PictureCredits({ cards }: { cards: Card[] }) {
  const credits = [...new Set(cards.map((c) => c.credit).filter((c): c is string => !!c))];
  if (!credits.length) return null;
  return <p className="fsx-credits"><strong>Picture credits.</strong> {credits.join(' · ')}</p>;
}

// Share a set with one or more classes (board 19 D). Each class gets a flashcards item with a copy of
// the cards, under its lessons, so learners see it in To do while it's due.
export function ShareDialog({ set, title, onClose }: { set: string; title: string; onClose: () => void }) {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const live = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]);
  const [pick, setPick] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const [ways, setWays] = useState<DeckUse['ways']>(['flashcards', 'learn', 'match', 'write', 'spell']);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState<string[] | null>(null);
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const toggleWay = (k: Mode) => setWays((w) => (w.includes(k) ? (w.length > 1 ? w.filter((x) => x !== k) : w) : WAYS.map((x) => x.k).filter((x) => x === k || w.includes(x))));
  async function share() {
    if (!pick.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const deck = await takeDeck(set);
      const at = due ? new Date(due + 'T23:59').getTime() : null;
      for (const id of pick) {
        const items = await getDocs(collection(db, 'classes', id, 'items'));
        await addItem(id, null, title || 'Flashcards', items.size, 'flashcards', at, { deck, deckUse: { ways, who: 'individual', ask: 'back' } });
      }
      setDone(pick.map((id) => live.find((c) => c.id === id)?.name ?? 'the class'));
    } catch {
      setError('We couldn’t share the set just now. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window steady title={<>Share “{title || 'Flashcards'}” with a class</>} size="md" className="fsx-share" onClose={onClose}>
      {done ? (
          <>
            <p role="status">Shared with {done.join(' and ')}. Learners find it in their class under To do.</p>
            <WinActions><button type="button" className="btn primary" onClick={onClose}>Done</button></WinActions>
          </>
        ) : (
          <>
            <fieldset className="fsx-share-f">
              <legend>Which classes?</legend>
              {!classes ? <span className="hint">One moment…</span> : !live.length ? <span className="hint">No classes yet. Make a class first, then share the set with it.</span> : (
                <div className="fsx-share-cls">
                  {live.map((c) => (
                    <label key={c.id} className={'fsx-cls' + (pick.includes(c.id) ? ' on' : '')}>
                      <input type="checkbox" checked={pick.includes(c.id)} onChange={() => toggle(c.id)} />
                      <span><strong>{c.name}</strong><span className="hint">{c.level}</span></span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
            <label className="fsx-share-f">Practise by (optional)
              <input type="date" className="fs-in" value={due} onChange={(e) => setDue(e.target.value)} />
              <span className="hint">Learners see it in To do until then.</span>
            </label>
            <fieldset className="fsx-share-f">
              <legend>Ways learners can use</legend>
              <div className="fsx-chips">
                {WAYS.map((w) => (
                  <button key={w.k} type="button" className={'fsx-chip' + (ways.includes(w.k) ? ' on' : '')} aria-pressed={ways.includes(w.k)} onClick={() => toggleWay(w.k)}>{MODES.find((m) => m.k === w.k)?.label ?? w.label}</button>
                ))}
              </div>
            </fieldset>
            <p className="hint">The set stays yours. Learners practise a copy of it, so they can’t change it. You see who has practised in the class.</p>
            {error && <p className="error" role="alert">{error}</p>}
            <WinActions>
              <button type="button" className="btn" onClick={onClose}>Cancel</button>
              <button type="button" className="btn primary" disabled={!pick.length || busy} onClick={() => void share()}>{busy ? 'Sharing…' : 'Share with the class'}</button>
            </WinActions>
          </>
        )}
    </Window>
  );
}
