import { Chevron } from '../components/Chevron';
import { CoverArt } from '../components/Covers';
import { DateTimeField } from '../components/DateTimeField';
import { UiIcon } from '../components/UiIcon';
import { Window } from '../components/Window';
import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, doc, getDocs, onSnapshot, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { useAuth } from '../lib/auth';
import { theme } from '../lib/themes';
import { useTeacherClasses } from '../lib/coteach';
import { addItem, type Item } from '../lib/classes';
import type { Card } from '../lib/flash';
import type { SharedDoc } from '../lib/sharedDocs';
import type { UsedIn } from '../tools/model';
import { showDone } from '../components/UndoToast';
import { useNavigate } from 'react-router-dom';
import { takeDeck, useOf, type DeckUse } from './deck';
import { DeckUseSettings, useInWords } from './DeckUseSettings';

// Sharing a flashcard set with classes: where it is already, and the window that gives it to one.

export type SharedIn = { classId: string; className: string; itemId: string; title: string; at: number; due: number | null };

// The classes this set has been given to: flashcard items in the teacher's classes that copied it.
export function useSharedIn(setId: string): SharedIn[] {
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const [rows, setRows] = useState<Record<string, SharedIn[]>>({});
  const key = (classes ?? []).map((c) => c.id).join(',');
  // Kept up to date, so a class the set has just been given to is there at once.
  useEffect(() => {
    setRows({});
    const stops = (classes ?? []).map((c) => onSnapshot(query(collection(db, 'classes', c.id, 'items'), where('deck.setId', '==', setId)), (s) => {
      const list = s.docs.map((d) => { const x = d.data() as Item; return { classId: c.id, className: c.name, itemId: d.id, title: x.title, at: x.deck?.copiedAt ?? 0, due: x.due ?? null }; });
      setRows((r) => (list.length || r[c.id]?.length ? { ...r, [c.id]: list } : r));
    }, () => {}));
    return () => stops.forEach((stop) => stop());
  }, [setId, key]); // eslint-disable-line react-hooks/exhaustive-deps
  return useMemo(() => Object.values(rows).flat(), [rows]);
}

/** The classes a set was given to are noted on its file, as the lessons it is added to are (toLesson.ts), so the
 *  Flashcards list says where it is used. Sets shared before this are noted when their owner opens them. */
export function useNoteShared(d: SharedDoc, shared: SharedIn[], owner: boolean) {
  const missing = owner ? shared.filter((s) => !d.used?.[s.itemId]) : [], key = missing.map((s) => s.itemId).join();
  useEffect(() => {
    if (!key) return;
    const note = (s: SharedIn): UsedIn => ({ classId: s.classId, className: s.className, itemId: s.itemId, lesson: s.title, taskId: s.itemId, nodeId: '', at: s.at });
    void updateDoc(doc(db, 'sharedDocs', d.id), Object.fromEntries(missing.map((s) => [`used.${s.itemId}`, note(s)]))).catch(() => {});
  }, [d.id, key]); // eslint-disable-line react-hooks/exhaustive-deps
}

// Who made the pictures that came from Wikimedia Commons, wherever the cards are listed.
export function PictureCredits({ cards }: { cards: Card[] }) {
  const credits = [...new Set(cards.map((c) => c.credit).filter((c): c is string => !!c))];
  if (!credits.length) return null;
  return <p className="fsx-credits"><strong>Picture credits.</strong> {credits.join(' · ')}</p>;
}

// Share a set with one or more classes. Each class gets a flashcards item with a copy of the cards, under its lessons,
// so learners see it in To do while it's due. How it is used is the same part as on the class page.
// onResults shows the classes that have the set, for a set shared with several at once.
export function ShareDialog({ set, title, onResults, onClose }: { set: string; title: string; onResults: () => void; onClose: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { classes } = useTeacherClasses(user?.uid);
  const live = useMemo(() => (classes ?? []).filter((c) => c.status === 'active'), [classes]);
  const [pick, setPick] = useState<string[]>([]);
  const [due, setDue] = useState('');
  const [use, setUse] = useState<DeckUse>(() => useOf({ ways: ['flashcards', 'learn', 'match', 'write', 'spell'], who: 'individual', ask: 'back' }));
  const [how, setHow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // The class is the question, so it has the cursor once the classes are here.
  const ready = live.length > 0, box = useRef<HTMLFieldSetElement>(null);
  useEffect(() => { if (ready) box.current?.querySelector('button')?.focus({ preventScroll: true }); }, [ready]);
  const toggle = (id: string) => setPick((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const names = pick.map((id) => live.find((c) => c.id === id)?.name ?? 'the class');
  const said = names.length === 1 ? names[0] : `${names.length} classes`;
  async function share() {
    if (!pick.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const deck = await takeDeck(set);
      const at = due ? new Date(due).getTime() : null;
      let itemId = '';
      for (const id of pick) {
        const items = await getDocs(collection(db, 'classes', id, 'items'));
        itemId = await addItem(id, null, title || 'Flashcards', items.size, 'flashcards', at, { deck, deckUse: use });
      }
      onClose();
      showDone(`Shared with ${said}.`, 'See the results', pick.length === 1 ? () => navigate(`/class/${pick[0]}/lesson/${itemId}`) : onResults);
    } catch {
      setError('We couldn’t share the set just now. Check your connection and try again.');
      setBusy(false);
    }
  }
  return (
    <Window steady title={`Share “${title || 'Flashcards'}” with a class`} size="md" initial="window" className="fsx-share" onClose={onClose}
      note={error ? <span className="error" role="alert">{error}</span> : undefined}
      actions={<button type="button" className="btn primary" disabled={!pick.length || busy} onClick={() => void share()}>{busy ? 'Sharing…' : pick.length ? `Share with ${said}` : 'Share'}</button>}>
      <div className="fsx-body">
        <fieldset className="fsx-rows" ref={box}>
          <legend>Class</legend>
          {!classes ? <span className="hint">One moment…</span> : !live.length ? <span className="hint">No classes yet. Make a class first, then share the set with it.</span> : live.map((c) => (
            <button key={c.id} type="button" className={'fsx-row' + (pick.includes(c.id) ? ' on' : '')} role="checkbox" aria-checked={pick.includes(c.id)} onClick={() => toggle(c.id)}>
              <span className="fsx-row-c" style={{ ['--accent' as string]: theme(c.themeColor).accent }}><CoverArt cover={c.cover} classId={c.id} /></span>
              <span className="fsx-row-t"><b>{c.name}</b><span>{c.level}</span></span>
              {pick.includes(c.id) && <UiIcon name="check" size={18} />}
            </button>
          ))}
        </fieldset>
        <DateTimeField label="Practise by (if you want a date)" time="23:59" value={due} onChange={setDue} />
        <div className="fsx-how">
          <button type="button" className="fsx-how-h" aria-expanded={how} onClick={(e) => { const at = e.currentTarget; setHow(!how); if (!how) requestAnimationFrame(() => at.scrollIntoView({ block: 'start', behavior: 'smooth' })); }}><span>How it’s used{!how && <span>{useInWords(use)}</span>}</span><Chevron /></button>
          {how && <DeckUseSettings deck={null} use={use} onUse={setUse} />}
        </div>
      </div>
    </Window>
  );
}
