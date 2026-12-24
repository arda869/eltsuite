// Flashcards race in Teach live: teams on the classroom screen, questions on learners' phones. The
// rules of the race, free of browser code, so test/flash-class.test.mjs can check them. The live
// state is kept in the Realtime Database (raceLive.ts): only the teacher writes it, and each learner
// writes only their own answers.

export type RaceWho = 'own' | 'team';
export type RaceTeam = { name: string; color: string; members: string[] }; // members are learner ids
// What phones are sent: the card, what it shows and the answers to choose from. Which answer is
// right is not sent until the teacher's screen shows it.
export type RaceQuestion = { card: string; prompt: string; pic?: string; options: string[] };
// l is the learner who answered, as their phone says; the teacher's screen counts it only for a
// learner on the class list who is in a team.
export type RaceAnswer = { v: string; t: number; l?: string };
export type RaceState = {
  id: string;             // one race: each learner's answers are saved once under it
  deckKey: string;        // the flashcard records the answers go to (deck.ts)
  itemId: string;
  title: string;
  who: RaceWho;           // each learner on their own phone, or one device for each team
  ask: 'back' | 'front';
  teams: Record<string, RaceTeam>;
  n?: number;             // how many teams the teacher asked for: more open as learners join
  qs: RaceQuestion[];
  i: number;
  phase: 'lobby' | 'question' | 'reveal' | 'end';
  startedAt: number;      // when the question on screen started
  seconds: number;
  at: number;             // the last change: a race left open is over after RACE_STALE
  right?: string | null;  // the right answer of the question shown, once it is revealed
  scores?: Record<string, number>;
  gained?: Record<string, number>;
  times?: Record<string, number>; // the time each team took over its right answers: the faster team wins a tie
  answers?: Record<string, Record<string, RaceAnswer>>; // by uid, then by question number ("q0")
};

// No red or green for teams: those mean right and wrong.
export const TEAM_COLORS = ['#c9772f', '#2f5fa8', '#7a4a86', '#b8860b', '#4f6272', '#2f2e2d'];
export const TEAM_NAMES = ['Orange', 'Blue', 'Purple', 'Gold', 'Slate', 'Ink'];
export const RACE_SECONDS = [10, 15, 20, 30];
export const RACE_MAX = 12;
export const RACE_STALE = 45 * 60_000;
export const qKey = (i: number) => 'q' + i;
export const raceIsOn = (r: RaceState | null | undefined, now = Date.now()): r is RaceState => !!r && !!r.id && now - (r.at ?? 0) < RACE_STALE;

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
export function shuffled<T>(list: T[], rand: () => number = Math.random): T[] {
  const b = [...list];
  for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; }
  return b;
}

// Teams of nearly equal size, mixed. With fewer learners than teams, there is a team for each learner.
export function makeTeams(learnerIds: string[], n: number, rand: () => number = Math.random): Record<string, RaceTeam> {
  const count = Math.max(1, Math.min(n, TEAM_NAMES.length, learnerIds.length || 1));
  const out: Record<string, RaceTeam> = {};
  for (let i = 0; i < count; i++) out['t' + i] = { name: TEAM_NAMES[i], color: TEAM_COLORS[i], members: [] };
  shuffled(learnerIds, rand).forEach((id, i) => out['t' + (i % count)].members.push(id));
  return out;
}
// Learners who join the lesson after the teams were made: each opens a team while there are fewer than n, else goes
// to the smallest one. Nobody changes team.
export function joinTeams(teams: Record<string, RaceTeam>, learnerIds: string[], n = 0): Record<string, RaceTeam> {
  const out = Object.fromEntries(Object.entries(teams).map(([id, t]) => [id, { ...t, members: [...(t.members ?? [])] }]));
  for (const id of learnerIds) {
    if (teamOf({ teams: out }, id)) continue;
    const list = Object.values(out).sort((a, b) => a.members.length - b.members.length), i = list.length;
    if (i && (!list[0].members.length || i >= Math.min(n, TEAM_NAMES.length))) list[0].members.push(id);
    else out['t' + i] = { name: TEAM_NAMES[i], color: TEAM_COLORS[i], members: [id] };
  }
  return out;
}
export const teamOf = (r: Pick<RaceState, 'teams'> | null | undefined, learnerId: string): [string, RaceTeam] | undefined =>
  Object.entries(r?.teams ?? {}).find(([, t]) => (t.members ?? []).includes(learnerId));

// The cards a race can ask about: something to show, an answer to choose, and at least one other
// card's answer to choose it from.
export type RaceCard = { id: string; prompt: string; answer: string; pic?: string };
export function raceQuestions(cards: RaceCard[], max = RACE_MAX, rand: () => number = Math.random): { qs: RaceQuestion[]; key: Record<string, string> } {
  const usable = cards.filter((c) => (c.prompt.trim() || c.pic) && c.answer.trim());
  const key: Record<string, string> = {};
  const qs: RaceQuestion[] = [];
  for (const c of shuffled(usable, rand)) {
    const others = [...new Map(usable.filter((o) => o.id !== c.id && !same(o.answer, c.answer)).map((o) => [o.answer.trim().toLowerCase(), o.answer.trim()])).values()];
    if (!others.length) continue;
    qs.push({ card: c.id, prompt: c.prompt.trim(), ...(c.pic ? { pic: c.pic } : {}), options: shuffled([c.answer.trim(), ...shuffled(others, rand).slice(0, 3)], rand) });
    key[c.id] = c.answer.trim();
    if (qs.length >= max) break;
  }
  return { qs, key };
}

export const isRight = (given: string | undefined | null, right: string) => !!given && same(given, right);

// The question just asked, scored. Each learner on their own phone: a team gains the share of its
// members who were right (out of 100), so a big team and a small one are equal. One device for each
// team: the team's first answer is its answer. uidOf maps who answered to a learner on the class
// list, so an answer from anyone else counts for nothing. here: who is in the lesson now. A learner who
// has left doesn't hold their team's share down.
export function scoreQuestion(r: RaceState, right: string, learnerOf: (uid: string) => string | undefined, here?: Set<string>): { gained: Record<string, number>; scores: Record<string, number>; times: Record<string, number>; results: Record<string, boolean> } {
  const k = qKey(r.i);
  const gained: Record<string, number> = {}, times = { ...(r.times ?? {}) }, results: Record<string, boolean> = {};
  const given = Object.entries(r.answers ?? {}).map(([uid, a]) => ({ uid, learnerId: learnerOf(uid), a: a?.[k] })).filter((x): x is { uid: string; learnerId: string; a: RaceAnswer } => !!x.learnerId && !!x.a);
  for (const [tid, team] of Object.entries(r.teams)) {
    const members = team.members ?? [];
    const mine = given.filter((x) => members.includes(x.learnerId)).sort((a, b) => a.a.t - b.a.t);
    const took = (x: { a: RaceAnswer }) => Math.max(0, Math.min(r.seconds * 1000, x.a.t - r.startedAt));
    if (r.who === 'team') {
      const first = mine[0];
      const ok = !!first && isRight(first.a.v, right);
      if (first) results[first.uid] = ok;
      gained[tid] = ok ? 100 : 0;
      if (ok) times[tid] = (times[tid] ?? 0) + took(first);
    } else {
      // One answer for each learner, however many devices they used: their first.
      const byLearner = new Map<string, typeof mine[number]>();
      for (const x of mine) if (!byLearner.has(x.learnerId)) byLearner.set(x.learnerId, x);
      let ok = 0;
      for (const x of byLearner.values()) { const yes = isRight(x.a.v, right); results[x.uid] = yes; if (yes) { ok++; times[tid] = (times[tid] ?? 0) + took(x); } }
      const racing = members.filter((m) => !here || here.has(m) || byLearner.has(m)).length;
      gained[tid] = racing ? Math.round((ok / racing) * 100) : 0;
    }
  }
  const scores = { ...(r.scores ?? {}) };
  for (const tid of Object.keys(r.teams)) scores[tid] = (scores[tid] ?? 0) + (gained[tid] ?? 0);
  return { gained, scores, times, results };
}

// The teams in order: the highest score first; with the same score, the team that answered faster.
export function standing(r: Pick<RaceState, 'teams' | 'scores' | 'times'>): { id: string; team: RaceTeam; score: number; place: number }[] {
  const rows = Object.entries(r.teams).map(([id, team]) => ({ id, team, score: r.scores?.[id] ?? 0, time: r.times?.[id] ?? 0 }));
  rows.sort((a, b) => b.score - a.score || a.time - b.time || a.id.localeCompare(b.id));
  let place = 0;
  return rows.map((x, n) => {
    if (n === 0 || rows[n - 1].score !== x.score || rows[n - 1].time !== x.time) place = n + 1;
    return { id: x.id, team: x.team, score: x.score, place };
  });
}
// How far along the track a team is, from 0 to 1.
export const progressOf = (r: Pick<RaceState, 'qs' | 'scores'>, teamId: string) => (r.qs.length ? Math.min(1, (r.scores?.[teamId] ?? 0) / (r.qs.length * 100)) : 0);
export const placeLabel = (n: number) => (n === 1 ? '1st' : n === 2 ? '2nd' : n === 3 ? '3rd' : `${n}th`);

// How many of the learners who can answer have answered the question on screen.
export function answeredCount(r: RaceState, learnerOf: (uid: string) => string | undefined, here?: Set<string>): { answered: number; of: number } {
  const k = qKey(r.i);
  const learners = new Set<string>(), gave = new Set<string>();
  for (const [uid, a] of Object.entries(r.answers ?? {})) { const l = learnerOf(uid); if (l && a?.[k] && teamOf(r, l)) { gave.add(l); learners.add(r.who === 'team' ? teamOf(r, l)![0] : l); } }
  const racing = Object.values(r.teams).map((t) => (t.members ?? []).filter((m) => !here || here.has(m) || gave.has(m)).length);
  const of = r.who === 'team' ? racing.filter(Boolean).length : racing.reduce((n, x) => n + x, 0);
  return { answered: learners.size, of };
}
