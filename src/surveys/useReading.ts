import { useEffect, useMemo, useState } from 'react';
import { keepKnown, lastKnown } from '../lib/lastKnown';
import { needsOf, readBoard, type Board, type Reading, type Results } from '../../functions/surveys/board.js';
import { desk, whyNot, type SurveyState } from './store';

// The totals a dashboard shows, asked from the server once for each round, comparison and filter, and kept while this tab is
// open: going between a survey's tabs shows them at once, and what has changed since comes quietly over them.

/** What the server said, by round and what was asked of it, and the last totals shown for each thing asked. */
type Had = { said: Map<string, Promise<Results>>; shown: Map<string, { marks: string; reading: Reading }> };
const hadOf = (id: string): Had => lastKnown<Had>(`surveyReading ${id}`) ?? keepKnown(`surveyReading ${id}`, { said: new Map(), shown: new Map() });

/** An answer was deleted, so nothing from before may show it again. */
export function forgetReadings(id: string) { const had = hadOf(id); had.said.clear(); had.shown.clear(); }

const TRY = 'We couldn’t get the answers. Check your connection and try again.';
export function useReading(id: string, state: SurveyState | null | undefined, board: Pick<Board, 'compare' | 'round' | 'where' | 'same'>) {
  const [wrong, setWrong] = useState(''), [turn, setTurn] = useState(0), had = useMemo(() => hadOf(id), [id]);
  const need = useMemo(() => (state?.rounds.length ? needsOf(board as Board, state.rounds, state.anonymous) : null), [state, board.compare, board.round, board.same, JSON.stringify(board.where)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = JSON.stringify([need, board.compare === 'rounds']), mark = (n: number) => { const r = state?.rounds.find((x) => x.n === n); return r ? `${r.n}.${r.count}.${r.form}.${r.open}${r.done ?? ''}${r.few ?? ''}.${state?.themed?.[r.n] ? state.themeV ?? 0 : ''}.${r.tr ? `${state?.into ?? ''}.${state?.tv ?? 0}` : ''}` : ''; };
  const marks = need ? [need.round, ...need.rounds].map(mark).join() : '';
  // Until the new totals are here, the ones before them stay: for the same question from the last time it was asked, or what is on the page now.
  const [got, setGot] = useState<Reading | null>(() => had.shown.get(ask)?.reading ?? null), reading = need ? got : null;
  useEffect(() => {
    if (!need || !state) { setGot(null); return; }
    const was = had.shown.get(ask);
    if (was) setGot(was.reading);
    if (was?.marks === marks) { setWrong(''); return; }
    let on = true;
    const get = (round: number, by = '') => { const now = mark(round), key = JSON.stringify([now, by, need.where]), old = had.said.get(key); if (old) return old; for (const k of had.said.keys()) { const [m] = JSON.parse(k) as [string]; if (m !== now && m.split('.')[0] === String(round)) had.said.delete(k); } const p = desk<Results>(id, 'results', { round, where: need.where, ...(by ? { by } : {}) }); had.said.set(key, p); p.catch(() => had.said.delete(key)); return p; };
    // A moment, so a class that answers together doesn't ask again for each of them.
    const wait = window.setTimeout(async () => {
      try {
        const main = await get(need.round), split = need.by ? await get(need.round, need.by) : null, others = await Promise.all(need.rounds.map((n) => get(n)));
        if (!on) return;
        const next = readBoard({ main, split, others, by: need.rounds.length || board.compare === 'rounds' ? 'rounds' : need.by, rounds: state.rounds, names: Object.fromEntries(Object.entries(state.to.classes).map(([c, x]) => [c, x.name])) });
        had.shown.set(ask, { marks, reading: next }); if (had.shown.size > 40) had.shown.delete(had.shown.keys().next().value!); setGot(next); setWrong('');
      } catch (e) { if (on) setWrong(whyNot(e, TRY)); }
    }, had.said.size ? 400 : 0);
    return () => { on = false; window.clearTimeout(wait); };
  }, [id, ask, marks, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { reading, /** What is shown is still what was asked before. */ old: !!reading && !wrong && !!had.shown.size && had.shown.get(ask)?.reading !== reading, wrong, again: () => { forgetReadings(id); setWrong(''); setTurn((n) => n + 1); } };
}
