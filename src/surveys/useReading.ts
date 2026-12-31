import { useEffect, useMemo, useRef, useState } from 'react';
import { needsOf, readBoard, type Board, type Reading, type Results } from '../../functions/surveys/board.js';
import { desk, whyNot, type SurveyState } from './store';

// The totals a dashboard shows, asked from the server once for each round, comparison and filter, and kept while the page is open.

const TRY = 'We couldn’t get the answers. Check your connection and try again.';
export function useReading(id: string, state: SurveyState | null | undefined, board: Pick<Board, 'compare' | 'round' | 'where' | 'same'>) {
  const [reading, setReading] = useState<Reading | null>(null), [wrong, setWrong] = useState(''), [turn, setTurn] = useState(0), kept = useRef(new Map<string, Promise<Results>>());
  const need = useMemo(() => (state?.rounds.length ? needsOf(board as Board, state.rounds, state.anonymous) : null), [state, board.compare, board.round, board.same, JSON.stringify(board.where)]); // eslint-disable-line react-hooks/exhaustive-deps
  const ask = JSON.stringify(need), mark = (n: number) => { const r = state?.rounds.find((x) => x.n === n); return r ? `${r.n}.${r.count}.${r.form}.${r.open}${r.done ?? ''}${r.few ?? ''}.${state?.themed?.[r.n] ? state.themeV ?? 0 : ''}.${r.tr ? `${state?.into ?? ''}.${state?.tv ?? 0}` : ''}` : ''; };
  const marks = need ? [need.round, ...need.rounds].map(mark).join() : '';
  useEffect(() => {
    if (!need || !state) { setReading(null); return; }
    let on = true;
    const get = (round: number, by = '') => { const key = JSON.stringify([mark(round), by, need.where]), had = kept.current.get(key); if (had) return had; const p = desk<Results>(id, 'results', { round, where: need.where, ...(by ? { by } : {}) }); kept.current.set(key, p); p.catch(() => kept.current.delete(key)); return p; };
    // A moment, so a class that answers together doesn't ask again for each of them.
    const wait = window.setTimeout(async () => {
      try {
        const main = await get(need.round), split = need.by ? await get(need.round, need.by) : null, others = await Promise.all(need.rounds.map((n) => get(n)));
        if (!on) return;
        setReading(readBoard({ main, split, others, by: need.rounds.length || board.compare === 'rounds' ? 'rounds' : need.by, rounds: state.rounds, names: Object.fromEntries(Object.entries(state.to.classes).map(([c, x]) => [c, x.name])) })); setWrong('');
      } catch (e) { if (on) setWrong(whyNot(e, TRY)); }
    }, kept.current.size ? 400 : 0);
    return () => { on = false; window.clearTimeout(wait); };
  }, [id, ask, marks, turn]); // eslint-disable-line react-hooks/exhaustive-deps
  return { reading, wrong, again: () => { kept.current.clear(); setWrong(''); setTurn((n) => n + 1); } };
}
