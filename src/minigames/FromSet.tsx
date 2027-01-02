import { useEffect, useRef, useState, type RefObject } from 'react';
import { showUndo } from '../components/UndoToast';
import { showToast, Window } from '../components/Window';
import { UiIcon } from '../components/UiIcon';
import { mySets, readSet, type SetChoice } from '../flash/deck';
import { SetPick } from '../flash/SetPick';
import { atOnce } from '../lib/atOnce';
import { carryMedia, mediaIds, remap } from '../lib/fullcopy';
import { useSchoolFiles } from '../lib/schoolFiles';
import { uploadPictureFull } from '../lib/uploadPicture';
import { hearGamePaste } from '../things/gamePaste';
import { fromCards, noCards, outSays, takesCards, type Out } from './fromCards';
import { MOST_WORDS, type MiniGame, type MiniItem } from './model';
import { cleared, samplesLeft } from './samples';

// A game's words from a flashcard set: chosen in a window, or pasted. The cards are turned into what this game needs
// (fromCards.ts) and put after the teacher's own lines, as one step to undo. Nothing ties the game to the set afterwards.

/** What a teacher is told when something didn't go in. */
export type Fit = { title: string; lines: string[] };
export const filled = (i: MiniItem) => !!(i.w.trim() || i.c.trim() || i.p?.some(Boolean) || i.cp?.some(Boolean));

/** The pictures of these lines, kept where the game keeps its own. One with a web address stays there. */
async function withPictures(items: MiniItem[], setId: string, space: string): Promise<MiniItem[]> {
  const map = await carryMedia('doc:' + setId, space, [items]), ids = new Set<string>(); mediaIds(items, ids);
  if ([...ids].some((id) => !map[id])) throw new Error('We couldn’t copy a picture.');
  const all = remap(items, map) as MiniItem[], data = [...new Set(all.flatMap((i) => [...(i.p ?? []), ...(i.cp ?? [])]).filter((x) => x.startsWith('data:')))];
  const kept = new Map(await atOnce(data, async (x) => [x, (await uploadPictureFull(space, await (await fetch(x)).blob())).src] as const, 3)), put = (l?: string[]) => l?.map((x) => kept.get(x) ?? x);
  return all.map((i) => ({ ...i, ...(i.p ? { p: put(i.p) } : {}), ...(i.cp ? { cp: put(i.cp) } : {}) }));
}

export function useCardsIn({ game, onChange, space, tell }: { game: MiniGame; onChange: (g: MiniGame) => void; space?: string; tell: (f: Fit | null) => void }) {
  const now = useRef({ game, onChange }); now.current = { game, onChange };
  /** Puts a set in, or the chosen cards of it. */
  return async (setId: string, only?: string[]) => {
    const kind = now.current.game.game, set = await readSet(setId), cards = only ? set.cards.filter((c) => only.includes(c.id)) : set.cards, got = fromCards({ cfg: set.cfg, cards }, kind), out: Out[] = [...got.out];
    const own = () => cleared(now.current.game).items.filter(filled), same = (a: MiniItem, b: MiniItem) => a.w.trim().toLowerCase() === b.w.trim().toLowerCase() && a.c.trim().toLowerCase() === b.c.trim().toLowerCase();
    let items = got.items.filter((i) => { const there = own().some((x) => same(x, i)); if (there) out.push({ name: i.w, why: ['is already in the game', 'are already in the game'] }); return !there; });
    const room = Math.max(0, MOST_WORDS - own().length); for (const i of items.slice(room)) out.push({ name: i.w, why: [`didn’t go in, because a game can have ${MOST_WORDS} lines`, `didn’t go in, because a game can have ${MOST_WORDS} lines`] });
    items = items.slice(0, room);
    if (space !== undefined) items = await withPictures(items, setId, space);
    else items = items.map(({ p: _p, cp: _c, about: _a, ...i }) => i);
    const all = items.length + out.length, n = items.length, { game: was } = now.current;
    // The teacher may have gone to another game while the pictures were being copied.
    if (was.game !== kind) return;
    if (n) { const base = cleared(was); now.current.onChange({ ...base, items: [...base.items.filter(filled), ...items].slice(0, MOST_WORDS) }); }
    tell(out.length || !all ? { title: !all ? `“${set.title}” has no cards yet.` : !n ? `No cards from “${set.title}” went into the game.` : `${n} of ${all} cards from “${set.title}” ${n === 1 ? 'is' : 'are'} in the game.`, lines: outSays(out) } : null);
    if (n) showUndo(`${n} ${n === 1 ? 'card' : 'cards'} added to the game.`, () => { tell(null); now.current.onChange(was); });
  };
}

const SORRY = 'We couldn’t use that set. Check your connection and try again. Your game is as it was.';
/** “Use a flashcard set”, beside where the words are written. */
export function FromSet({ take, game }: { take: (setId: string) => Promise<void>; game: MiniGame }) {
  const [open, setOpen] = useState(false); if (!takesCards(game.game)) return null;
  return <>
    <button type="button" className="btn small-btn mini-from-set" aria-haspopup="dialog" onClick={() => setOpen(true)}><UiIcon name="cards" size={16} />Use a flashcard set</button>
    {open && <SetWindow take={take} game={game} onClose={() => setOpen(false)} />}
  </>;
}
function SetWindow({ take, game, onClose }: { take: (setId: string) => Promise<void>; game: MiniGame; onClose: () => void }) {
  const [sets, setSets] = useState<SetChoice[] | null>(null), [busy, setBusy] = useState(''), [error, setError] = useState(''), school = useSchoolFiles(['flash']);
  useEffect(() => { void mySets().then(setSets, () => { setSets([]); setError('We couldn’t open your flashcard sets. Check your connection and try again.'); }); }, []);
  const own = cleared(game).items.some(filled);
  return (
    <Window title="Use a flashcard set" onClose={onClose} closeDisabled={!!busy} sub={own ? 'The cards go after the words you have.' : samplesLeft(game) ? 'The cards take the place of the sample words.' : undefined}>
      {!sets ? <p className="hint">One moment…</p> : !sets.length && !error ? <p className="hint">No flashcard sets yet. Make one in Flashcards, and it appears here.</p>
        : <SetPick sets={sets} school={school} busy={busy} busyText="Adding the cards…" onPick={(id) => { setBusy(id); setError(''); void take(id).then(onClose, (e) => { console.error(e); setError(SORRY); setBusy(''); }); }} />}
      {error && <p className="error" role="alert">{error}</p>}
    </Window>
  );
}
/** A set copied with “Copy to paste later”, pasted into one of the boxes. */
export function useSetPaste(at: RefObject<HTMLElement>, game: MiniGame, take: (setId: string, only?: string[]) => Promise<void>) {
  const now = useRef({ game, take }); now.current = { game, take };
  const put = (setId: string, only?: string[]) => { const { game: g, take: t } = now.current; if (!takesCards(g.game)) return showToast(noCards(g.game), true); void t(setId, only).catch((e) => { console.error(e); showToast(SORRY, true); }); };
  const latest = useRef(put); latest.current = put;
  useEffect(() => at.current ? hearGamePaste(at.current, (t) => {
    if (t.kind !== 'flash' || t.from.at !== 'file') return showToast('A game’s words can come from a flashcard set, a list or a spreadsheet. Nothing was pasted.', true);
    latest.current(t.from.id);
  }) : undefined, [at]);
  return put;
}
