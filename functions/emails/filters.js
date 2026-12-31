// Who one of the owner's own emails goes to: filters on what we already hold about a teacher, in groups. A filter is data,
// checked here (cleanGroup), read out as words (saysGroup) and answered (holds). The app and our server both use this file.
//
//   Group   { q: 'all' | 'any' | 'none', of: (Rule | Group)[] }        no filters: every teacher
//   Rule    { f: field, op, n?, u?: 'day' | 'week' | 'month', v? }
//
// We never guess. When we don't hold a fact about a teacher, a filter on it is neither true nor false, so it can't bring
// that teacher in, not even through “none of these”. Where a teacher lives is something we don't hold.
export const MOST_RULES = 30, MOST_DEEP = 3;
export const UNITS = { hour: 36e5, day: 864e5, week: 7 * 864e5, month: 30 * 864e5 };
export const PLAN_WORDS = { free: 'Free', teacher: 'Teacher', ai: 'Teacher with AI', video: 'Teacher with video', school: 'School' };
export const MADE_WORDS = { flash: 'a flashcard set', doc: 'a Collab document', pdf: 'a PDF', minigame: 'a minigame', survey: 'a survey', lesson: 'a lesson in My Files' };

const AGO = [['within', 'in the last'], ['before', 'more than']], MANY = [['least', 'at least'], ['most', 'at most'], ['is', 'exactly']], ONE = [['is', 'is'], ['not', 'isn’t']], YES = [['yes', 'has'], ['no', 'hasn’t']];
// need: what our server has to look up for it (people.js).
export const FIELDS = [
  { k: 'joined', label: 'Joined ELT Suite', kind: 'ago', ops: AGO, need: 'profile' },
  { k: 'active', label: 'Last opened ELT Suite', kind: 'ago', ops: AGO, need: 'visit', about: 'The day a teacher last opened ELT Suite, from the record of visits.' },
  { k: 'classes', label: 'Number of classes', kind: 'many', ops: MANY, of: ['class', 'classes'], need: 'classes', about: 'Classes of their own that they teach now. The demo class and archived classes don’t count.' },
  { k: 'learners', label: 'Number of learners', kind: 'many', ops: MANY, of: ['learner', 'learners'], need: 'classes', about: 'In all their classes together.' },
  { k: 'lessons', label: 'Number of lessons', kind: 'many', ops: MANY, of: ['lesson', 'lessons'], need: 'lessons', about: 'Lessons in their classes and in My Files.' },
  { k: 'taught', label: 'Taught a lesson live', kind: 'yes', ops: YES, need: 'taught', about: 'We look at the classes they have now.' },
  { k: 'made', label: 'Made something', kind: 'made', ops: YES, need: 'files', about: 'Files in My Files that they haven’t deleted.' },
  { k: 'plan', label: 'Plan', kind: 'plan', ops: ONE, need: 'account' },
  { k: 'org', label: 'Organisation', kind: 'org', ops: [['any', 'is in an organisation'], ['none', 'isn’t in an organisation'], ...ONE], need: 'account' },
  { k: 'tz', label: 'Time zone', kind: 'tz', ops: ONE, need: 'profile', about: 'The time zone their browser last told us. It isn’t where they live, and some teachers have none.' },
];
export const FIELD = Object.fromEntries(FIELDS.map((f) => [f.k, f]));
export const isGroup = (x) => !!x && typeof x === 'object' && Array.isArray(x.of);
const wants = (f, op) => (f.kind === 'ago' ? ['n', 'u'] : f.kind === 'many' ? ['n'] : f.kind === 'org' ? (op === 'is' || op === 'not' ? ['v'] : []) : f.kind === 'yes' ? [] : ['v']);
/** A new filter on a field, ready to be changed. */
export const freshRule = (k) => { const f = FIELD[k], op = f.ops[0][0], w = wants(f, op); return { f: k, op, ...(w.includes('n') ? { n: f.kind === 'ago' ? 7 : 1 } : {}), ...(w.includes('u') ? { u: 'day' } : {}), ...(w.includes('v') ? { v: f.kind === 'plan' ? 'free' : f.kind === 'made' ? 'flash' : '' } : {}) }; };

/** The filters with nothing in them but what filters can have. `no(words)` is called when one can't be used; a draft keeps it. */
export function cleanGroup(g, no, { draft = false } = {}) {
  let n = 0;
  const group = (x, deep) => {
    if (!isGroup(x) || !['all', 'any', 'none'].includes(x.q) || deep > MOST_DEEP) return no('We couldn’t read the filters. Open the page again.');
    const of = x.of.slice(0, MOST_RULES + 1).map((y) => (isGroup(y) ? group(y, deep + 1) : rule(y)));
    if (!of.length && deep > 1 && !draft) return no('One group of filters is empty. Add a filter to the group or remove it.');
    return { q: x.q, of };
  };
  const rule = (r) => {
    const f = Object.hasOwn(FIELD, r?.f ?? '') ? FIELD[r.f] : null;
    if (++n > MOST_RULES) return no(`An email can have up to ${MOST_RULES} filters.`);
    if (!f || !f.ops.some(([k]) => k === r.op)) return no('We couldn’t read one of the filters. Remove the filter and add it again.');
    const w = wants(f, r.op), out = { f: f.k, op: r.op };
    if (w.includes('n')) { const x = Math.floor(Number(r.n)), least = f.kind === 'ago' ? 1 : 0; if (!(x >= least && x <= 9999)) { if (!draft) return no(`“${f.label}” needs a number${least ? ', 1 or more' : ''}.`); out.n = least; } else out.n = x; }
    if (w.includes('u')) out.u = ['day', 'week', 'month'].includes(r.u) ? r.u : 'day';
    if (w.includes('v')) {
      const v = typeof r.v === 'string' ? r.v.slice(0, 100) : '';
      if ((f.kind === 'plan' && !Object.hasOwn(PLAN_WORDS, v)) || (f.kind === 'made' && !Object.hasOwn(MADE_WORDS, v)) || !v) { if (!draft) return no(`Choose something for “${f.label}”.`); }
      out.v = v;
    }
    return out;
  };
  return group(g ?? { q: 'all', of: [] }, 1);
}

/** What has to be looked up to answer these filters. */
export const needsOf = (g) => new Set((g?.of ?? []).flatMap((x) => (isGroup(x) ? [...needsOf(x)] : [FIELD[x.f].need])));

function answers(r, facts, now) {
  const f = FIELD[r.f], x = facts[r.f];
  if (x === undefined || (x === null && f.kind !== 'org')) return null; // we don't hold it
  if (f.kind === 'ago') { const old = now - x > r.n * UNITS[r.u]; return r.op === 'within' ? !old : old; }
  if (f.kind === 'many') return r.op === 'least' ? x >= r.n : r.op === 'most' ? x <= r.n : x === r.n;
  if (f.kind === 'yes') return r.op === 'yes' ? x === true : x === false;
  if (f.kind === 'made') return x.includes(r.v) === (r.op === 'yes');
  if (f.kind === 'org' && r.op !== 'is' && r.op !== 'not') return !!x === (r.op === 'any');
  return (x === r.v) === (r.op === 'is');
}
/** true, false, or null when we don't hold what it needs. */
export function answer(g, facts, now) {
  const all = g.of.map((x) => (isGroup(x) ? answer(x, facts, now) : answers(x, facts, now)));
  if (g.q === 'all') return all.includes(false) ? false : all.includes(null) ? null : true;
  if (!all.length) return true;
  const any = all.includes(true) ? true : all.includes(null) ? null : false;
  return g.q === 'any' ? any : any === null ? null : !any;
}
export const holds = (g, facts, now) => answer(g, facts, now) === true;

// ------------------------------------------------------------------ in words

const count = (n, [one, many]) => `${n} ${n === 1 ? one : many}`, UNIT = { hour: ['hour', 'hours'], day: ['day', 'days'], week: ['week', 'weeks'], month: ['month', 'months'] };
export const span = (n, u) => count(n, UNIT[u]);
/** One filter about “they”: “have no classes”. `names`: organisations by id. */
export function saysRule(r, names = {}) {
  const f = FIELD[r.f];
  if (f.k === 'joined') return r.op === 'within' ? `joined in the last ${span(r.n, r.u)}` : `joined more than ${span(r.n, r.u)} ago`;
  if (f.k === 'active') return r.op === 'within' ? `opened ELT Suite in the last ${span(r.n, r.u)}` : `last opened ELT Suite more than ${span(r.n, r.u)} ago`;
  if (f.kind === 'many') return r.n === 0 && r.op !== 'least' ? `have no ${f.of[1]}` : `have ${{ least: 'at least ', most: 'at most ', is: 'exactly ' }[r.op]}${count(r.n, f.of)}`;
  if (f.k === 'taught') return r.op === 'yes' ? 'have taught a lesson live' : 'have never taught a lesson live';
  if (f.k === 'made') return `${r.op === 'yes' ? 'have made' : 'haven’t made'} ${MADE_WORDS[r.v] ?? '…'}`;
  if (f.k === 'plan') return `${r.op === 'is' ? 'have' : 'don’t have'} the ${PLAN_WORDS[r.v] ?? '…'} plan`;
  if (f.k === 'org') return r.op === 'any' ? 'are in an organisation' : r.op === 'none' ? 'aren’t in an organisation' : `${r.op === 'is' ? 'are' : 'aren’t'} at ${r.v ? names[r.v] ?? 'an organisation that has gone' : '…'}`;
  return `${r.op === 'is' ? 'have' : 'don’t have'} the time zone ${r.v ? zoneName(r.v) : '…'}`;
}
export const zoneName = (z) => z.replace(/_/g, ' ');
/** “have no classes, and joined more than 3 days ago”. '' when there are no filters. */
export function saysGroup(g, names = {}, inside = false) {
  if (!g?.of?.length) return '';
  const bits = g.of.map((x) => (isGroup(x) ? saysGroup(x, names, true) : saysRule(x, names))).filter(Boolean), many = bits.length > 1;
  const line = bits.join(g.q === 'all' ? ', and ' : ', or ');
  if (g.q === 'none') return `match none of these: ${bits.join('; ')}`;
  return inside && many ? `(${line})` : line;
}
