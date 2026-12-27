// Pick a learner: everyone has a turn before anyone comes up twice. Who has had one is kept with the live lesson
// (`turns` in lib/live), so it is the same after the tools close, on another task and for a second teacher.

export type Turner = { id: string; name: string };

/** Who comes up next from those there now, and who has had a turn in this round after it, the latest last. Somebody who
 *  came late simply hasn't had one yet. Never the same person twice running, unless they are alone. */
export function nextTurn(pool: Turner[], had: string[] = [], random: () => number = Math.random): { winner: Turner; had: string[] } | null {
  if (!pool.length) return null;
  const waiting = pool.filter((p) => !had.includes(p.id)), last = had.at(-1);
  const others = pool.filter((p) => p.id !== last), from = waiting.length ? waiting : others.length ? others : pool;
  const winner = from[Math.floor(random() * from.length)];
  return { winner, had: [...(waiting.length ? had : []), winner.id] };
}
