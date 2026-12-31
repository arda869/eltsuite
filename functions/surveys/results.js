// What a survey's maker is shown, worked out from its answers. Pure.
//
// With names, anything goes: any filter, any comparison, everybody's own answers.
//
// Anonymous is a promise, and it is kept here, never on the screen:
//  - Nothing at all shows until FEWEST people have answered.
//  - Nothing shows while a round is open, and once it has shown it never opens again (core.js), so there are no two looks to
//    take from each other. Comparisons open with it.
//  - Every way of splitting a round puts each person in one part, and no part is smaller than FEWEST (`cut`). A choice
//    picked by fewer is put together with others until what is hidden is FEWEST people too.
//  - A second way of splitting is only allowed when both together still make no part smaller than FEWEST (`fits`). Whatever
//    is added to or taken from anything else, the answer is then always about whole parts, so subtracting two views never
//    gives fewer than FEWEST people. The ways a round has been split are kept with it.
//  - The same choices are put together wherever that question's answers are shown inside a group, so turning a table round
//    doesn't show them either.
//  - Where everybody in one part gave the same answer to a question, that question isn't compared at all: a class's average
//    of 1.0 says what each learner in it chose. The parts and the whole are both there, so it is hidden for every part.
//  - What somebody wrote is only shown for everyone together, each question in an order of its own. Beside a group, the
//    same words would tie one person's answers together. There is no table of people, and none in the download.
import { choicesOf, isChoice, isOne, isWritten, otherKey, pathOf, pointsOf, profileCounts, questionsOf, summarise, surveyScore, answered } from './model.js';

export const FEWEST = 5;

/** Which places of a list can stand alone, from how many people are in each. `hidden` are shown together or not at all;
 *  they are nobody's, or FEWEST people or more. Null when nothing can stand alone. */
export function release(counts) {
  const hidden = new Set(counts.flatMap((n, i) => (n > 0 && n < FEWEST ? [i] : [])));
  let sum = [...hidden].reduce((a, i) => a + counts[i], 0);
  const more = counts.map((n, i) => ({ n, i })).filter(x => x.n >= FEWEST).sort((a, b) => a.n - b.n || a.i - b.i);
  while (sum > 0 && sum < FEWEST && more.length) { const x = more.shift(); hidden.add(x.i); sum += x.n; }
  const shown = counts.flatMap((n, i) => (n >= FEWEST && !hidden.has(i) ? [i] : []));
  return shown.length ? { shown, hidden: [...hidden].sort((a, b) => a - b), n: sum } : null;
}

const mark = t => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };
/** What a written answer is known by in its themes: the same words are the same answer, and changed words are a new one. */
export const textKey = t => `${mark(t).toString(36)}.${mark('~' + t).toString(36)}`;
/** Written answers in an order that says nothing about who wrote them or when, the same each time. */
const mixed = (list, q) => [...list].sort((a, b) => mark(q + a) - mark(q + b) || (a < b ? -1 : 1));
/** The same, with what stands beside each of them (said.js). */
const mixedWith = (list, from, q) => { const at = list.map((t, i) => [t, from?.[i] ?? null]).sort(([a], [b]) => mark(q + a) - mark(q + b) || (a < b ? -1 : a > b ? 1 : 0)); return { list: at.map(x => x[0]), from: from ? at.map(x => x[1]) : null }; };

// ------------------------------------------------------------------ groups

/** by: 'from' (the class, colleagues or the link an answer came from), 'day', 'lang' (the language it was answered in), a question with one choice ('q:<id>'), a
 *  statement of a grid ('q:<id>:<its place>') or a choice people tick ('q:<id>:<its place>': ticked is '1', not is '0').
 *  Gives each person's part, '' for no answer, or null when nothing can be split that way. */
export function groupBy(def, by) {
  if (by === 'from') return r => r.f ?? '';
  if (by === 'lang') return r => r.l ?? def.lang ?? 'en';
  if (by === 'day') return r => r.d ?? '';
  const [, id, at] = /^q:([\w-]+)(?::(\d+))?$/.exec(by ?? '') ?? [], q = questionsOf(def).find(x => x.id === id), i = Number(at);
  if (!q) return null;
  if (isOne(q) && at === undefined) return r => (typeof r.answers[id] === 'number' ? String(r.answers[id]) : '');
  if (q.type === 'multi' && i < choicesOf(q).length) return r => (r.answers[id]?.includes(i) ? '1' : '0');
  if (q.type === 'grid' && i < q.rows.length) return r => (r.answers[id]?.[i] >= 0 ? String(r.answers[id][i]) : '');
  return null;
}
/** The question a split is made from, and the statement or choice in it. */
export const splitQuestion = (def, by) => { const [, id, at] = /^q:([\w-]+)(?::(\d+))?$/.exec(by ?? '') ?? []; const q = id && questionsOf(def).find(x => x.id === id); return q ? { q, at: at === undefined ? null : Number(at) } : null; };

const HIDDEN = '~';
/** Each person's part when an anonymous round is split, in the order of `rows`: small parts are together in one, HIDDEN.
 *  Null when there is nothing to compare. */
export function cut(def, rows, by) {
  const of = groupBy(def, by);
  if (!of || rows.length < 2 * FEWEST) return null;
  const mine = rows.map(of);
  if (by === 'day') {
    // Days next to each other go together until there are enough people in them.
    const days = [...new Set(mine)].sort(), parts = [];
    let keys = [], n = 0;
    for (const d of days) { keys.push(d); n += mine.filter(x => x === d).length; if (n >= FEWEST) { parts.push(keys); keys = []; n = 0; } }
    if (keys.length) parts.at(-1).push(...keys);
    return parts.length > 1 ? mine.map(d => { const p = parts.find(k => k.includes(d)); return `${p[0]}..${p.at(-1)}`; }) : null;
  }
  const keys = [...new Set(mine)].sort(), out = release(keys.map(k => mine.filter(x => x === k).length));
  if (!out || out.shown.length + (out.hidden.length ? 1 : 0) < 2) return null;
  const gone = new Set(out.hidden.map(i => keys[i]));
  return mine.map(k => (gone.has(k) ? HIDDEN : k));
}
/** Whether an anonymous round can be split this way too, after the ways it has been split already. */
export function fits(def, rows, by, already = []) {
  const cuts = [...new Set([...already, by])].map(b => cut(def, rows, b));
  if (cuts.some(c => !c)) return false;
  // Answers from a link could be the maker's own, so they never make up the number for people who signed in.
  const parts = new Map(), known = new Map(), one = (m, k) => m.set(k, (m.get(k) ?? 0) + 1);
  rows.forEach((r, i) => { const k = cuts.map(c => c[i]).join('\u0001'); one(parts, k); if (r.f !== 'link') one(known, k); });
  return [...parts.values(), ...known.values()].every(n => n >= FEWEST);
}

// ------------------------------------------------------------------ views

const scoreOf = (def, rows) => {
  if (!def.score?.on) return null;
  const totals = rows.map(r => surveyScore(pathOf(def, r.answers).questions, r.answers)).filter(t => t.complete).map(t => t.score);
  const { counts, none, mean } = profileCounts(def.score.profiles, totals);
  return { counts: [...counts, none], n: totals.length, ...(mean !== null ? { mean } : {}) };
};
/** Everything, for a survey with names. */
export const openView = (def, rows) => {
  const questions = summarise(questionsOf(def), rows), asked = {};
  for (const r of rows) for (const q of pathOf(def, r.answers).questions) asked[q.id] = (asked[q.id] ?? 0) + 1;
  // Somebody whose answers led past a question wasn't asked it: they are not somebody who left it out.
  for (const id of Object.keys(questions)) questions[id].asked = asked[id] ?? 0;
  return { n: rows.length, questions, ...(def.score?.on ? { score: scoreOf(def, rows) } : {}) };
};

const FEW = { few: true };
/** Everyone together, for an anonymous round: the people in it were let in FEWEST or more at a time. */
export function wholeView(def, rows) {
  if (rows.length < FEWEST) return null;
  const sums = summarise(questionsOf(def), rows), questions = {};
  for (const q of questionsOf(def)) {
    const r = sums[q.id];
    // A question only a few were asked says nothing until more have answered it.
    if (r.n > 0 && r.n < FEWEST) { questions[q.id] = FEW; continue; }
    if (isWritten(q)) { const { list, from } = mixedWith(r.texts, r.from, q.id); questions[q.id] = { n: r.n, texts: list, ...(from ? { from } : {}) }; }
    else if (q.type === 'number') { const { min: _a, max: _b, ...rest } = r; questions[q.id] = rest; }
    else if (q.type === 'grid') questions[q.id] = { ...r, rows: r.rows.map(x => (x.n > 0 && x.n < FEWEST ? FEW : x)) };
    else if (r.other) { const { list, from } = mixedWith(r.other, r.otherFrom, q.id); questions[q.id] = { ...r, other: list, ...(from ? { otherFrom: from } : {}) }; }
    else questions[q.id] = r;
  }
  const score = scoreOf(def, rows);
  return { n: rows.length, questions, ...(score ? { score: score.n > 0 && score.n < FEWEST ? FEW : score } : {}) };
}

/** One list of choices inside each part. `at` gives a person's place in it, -1 for no answer, or a list of places.
 *  Every part shows the same choices: those that can stand alone for the whole round. */
function listIn(all, parts, at, k, many, meanAt, told = () => false) {
  const none = r => (many ? at(r).length === 0 : at(r) === -1), blank = all.filter(none).length;
  const total = Array.from({ length: k }, (_, i) => all.filter(r => (many ? at(r).includes(i) : at(r) === i)).length);
  if (many) {
    // Each choice is ticked or not, and both have to be enough people.
    const ok = total.map((n, i) => n === 0 || n === all.length || ((n >= FEWEST && all.length - n >= FEWEST) && !told(i))), base = blank === 0 || blank >= FEWEST;
    return parts.map(l => ({ counts: total.map((_, i) => (ok[i] ? l.filter(r => at(r).includes(i)).length : null)), ...(base ? { n: l.filter(r => !none(r)).length } : {}), ...(ok.every(Boolean) ? {} : { hidden: ok.flatMap((x, i) => (x ? [] : [i])) }) }));
  }
  const out = release([...total, blank]);
  if (!out) return parts.map(() => FEW);
  const gone = new Set(out.hidden);
  return parts.map(l => {
    const counts = total.map((_, i) => (gone.has(i) ? null : l.filter(r => at(r) === i).length)), n = l.filter(r => !none(r)).length;
    // Without every choice in sight there is no average either: it would give them away.
    if (gone.size) return { counts, hidden: out.hidden.filter(i => i < k), hiddenN: l.filter(r => gone.has(at(r) === -1 ? k : at(r))).length, ...(gone.has(k) ? {} : { n }) };
    return { counts, n, ...(meanAt !== undefined && n ? { mean: counts.reduce((a, c, i) => a + c * (i + meanAt), 0) / n } : {}) };
  });
}

/** An anonymous round split one way, one view for each part that can be shown. The caller has asked `fits` first. */
export function groupedView(def, rows, by) {
  const mine = cut(def, rows, by);
  if (!mine) return null;
  const keys = [...new Set(mine)].sort(), partOf = k => rows.filter((_, i) => mine[i] === k), every = keys.map(partOf);
  const shown = keys.filter(k => k !== HIDDEN && k !== ''), parts = shown.map(partOf), out = shown.map((key, i) => ({ key, n: parts[i].length, questions: {} }));
  // Fewer than FEWEST answers from any part, also from one that isn't shown: the others taken away from the whole would show them.
  const sparse = answers => every.some(l => { const n = l.filter(answers).length; return n > 0 && n < FEWEST; });
  // Everybody in one part said the same: their part would say what each of them answered.
  const alike = said => every.some(l => { const all = l.map(said).filter(x => x !== null); return all.length > 0 && all.every(x => x === all[0]); });
  const from = splitQuestion(def, by);
  let whole = true; // whether every list with points is in full, so that a total gives nothing away
  for (const q of questionsOf(def)) {
    const put = list => list.forEach((r, i) => { out[i].questions[q.id] = r; }), a = r => r.answers[q.id];
    const list = (at, k, many, meanAt) => (sparse(r => (many ? at(r).length > 0 : at(r) !== -1)) || (!many && alike(r => (at(r) === -1 ? null : at(r)))) ? parts.map(() => FEW) : listIn(rows, parts, at, k, many, meanAt, many ? i => every.some(l => l.every(r => at(r).includes(i))) : undefined));
    const blank = rows.filter(r => !answered(a(r))).length;
    if (q.id === from?.q.id && q.type !== 'grid') { put(parts.map(() => ({ self: true }))); if (q.type === 'multi' && pointsOf(q).length) whole = false; }
    else if (isWritten(q) || q.type === 'date') put(parts.map(() => ({ together: true })));
    else if (q.type === 'grid') {
      const lists = q.rows.map((_, i) => (q.id === from?.q.id && i === from.at ? parts.map(() => ({ self: true })) : list(r => (a(r)?.[i] >= 0 ? a(r)[i] : -1), choicesOf(q).length, false, 1)));
      put(parts.map((_, i) => ({ rows: lists.map(l => l[i]) })));
    } else if (q.type === 'number' || q.type === 'rank') {
      if (sparse(r => answered(a(r))) || (blank > 0 && blank < FEWEST) || alike(r => (answered(a(r)) ? JSON.stringify(a(r)) : null))) put(parts.map(() => FEW));
      else put(parts.map(l => { const r = summarise([q], l)[q.id]; return q.type === 'rank' ? r : { n: r.n, ...(r.n ? { mean: r.mean } : {}) }; }));
    } else {
      const lists = q.type === 'multi' ? list(r => a(r) ?? [], choicesOf(q).length, true) : list(r => a(r) ?? -1, choicesOf(q).length, false, q.type === 'scale' ? 1 : q.type === 'nps' ? 0 : undefined);
      if (pointsOf(q).length && lists.some(l => l.few || l.hidden || l.n === undefined)) whole = false;
      put(lists);
    }
  }
  if (def.score?.on) {
    const place = new Map(rows.map(r => { const x = scoreOf(def, [r]); return [r, x.n ? x.counts.indexOf(1) : -1]; })), at = r => place.get(r);
    const lists = !whole || sparse(r => at(r) !== -1) || alike(r => (at(r) === -1 ? null : at(r))) ? null : listIn(rows, parts, at, def.score.profiles.length + 1, false);
    out.forEach((x, i) => { x.score = !lists || lists[i].few || lists[i].hidden ? FEW : { ...lists[i], ...(lists[i].n ? { mean: scoreOf(def, parts[i]).mean } : {}) }; });
  }
  return { groups: out, hidden: keys.includes(HIDDEN) };
}

// ------------------------------------------------------------------ themes

const THEME_TEXTS = 50; // answers that travel with one theme
/** A question's answers in the themes its maker checked (`kept`: { themes, of }). `rest` are in none: not sure, or new.
 *  `texts`: the answers, or [what each is known by, the answer]. */
export function themesIn(q, texts, kept, anonymous) {
  const at = new Map(kept.themes.map(t => [t.id, []]));
  let rest = 0;
  for (const x of texts) { const [k, t] = Array.isArray(x) ? x : [textKey(x), x], l = at.get(kept.of[k]); if (l) l.push(t); else rest++; }
  const out = { list: kept.themes.map(t => ({ ...t, n: at.get(t.id).length, texts: mixed(at.get(t.id), q + t.id).slice(0, THEME_TEXTS) })).filter(t => t.n).sort((a, b) => b.n - a.n), rest };
  return anonymous ? foldThemes(out) : out;
}
/** The same with nothing about fewer than FEWEST people: small themes go in with the rest, also when that takes one more. */
export function foldThemes(t) {
  const out = release([...t.list.map(x => x.n), t.rest]), all = t.list.reduce((a, x) => a + x.n, t.rest), list = out ? t.list.filter((_, i) => out.shown.includes(i)) : [];
  return { list, rest: all - list.reduce((a, x) => a + x.n, 0) };
}

// ------------------------------------------------------------------ a spreadsheet

/** A cell that a spreadsheet reads as words, never as a sum to work out. */
export const csvCell = v => { let s = String(v ?? '').replace(/\r\n?/g, '\n'); if (/^[\s]*[=+\-@\t\r|%]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s)) s = `'${s}`; return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const csv = rows => rows.map(r => r.map(csvCell).join(',')).join('\r\n');
/** One answer in words, for the table and the spreadsheet. */
export function inPlainWords(q, answers) {
  const v = answers?.[q.id];
  if (!answered(v)) return '';
  const names = choicesOf(q), said = i => (q.other && i === names.length - 1 && answers[otherKey(q.id)] ? answers[otherKey(q.id)] : names[i] ?? '');
  if (q.type === 'scale') return String(v + 1);
  if (isOne(q)) return said(v);
  if (q.type === 'multi') return v.map(said).join('; ');
  if (q.type === 'rank') return v.map(i => names[i]).join(' > ');
  if (q.type === 'grid') return v.map((x, i) => (x >= 0 ? `${q.rows[i]}: ${names[x]}` : '')).filter(Boolean).join('; ');
  return String(v);
}
export const NOT_ASKED = 'Not asked';
/** A survey with names as a spreadsheet: a line for each person, and a column for each thing they were asked: each statement,
 *  each choice people can tick and each item they put in order has its own. No answer is empty; a question their answers led
 *  past says so. `zone` is the maker's own, and the heading names it. */
export function peopleTable(def, rows, { place, zone, into = '', langs = null }) {
  let how = { timeZone: zone || 'UTC' };
  try { new Intl.DateTimeFormat('sv-SE', how); } catch { how = { timeZone: 'UTC' }; }
  const clock = new Intl.DateTimeFormat('sv-SE', { ...how, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }), city = how.timeZone === 'UTC' ? 'UTC' : `${how.timeZone.split('/').at(-1).replace(/_/g, ' ')} time`;
  const columns = questionsOf(def).flatMap(q => {
    const names = choicesOf(q), one = (name, get) => ({ q, name: name ? `${q.prompt}: ${name}` : q.prompt, get });
    if (q.type === 'grid') return q.rows.map((r, i) => one(r, v => (v[i] >= 0 ? names[v[i]] : '')));
    if (q.type === 'multi') return names.map((c, i) => one(c, (v, a) => (!v.includes(i) ? 'No' : q.other && i === names.length - 1 ? a[otherKey(q.id)] || 'Yes' : 'Yes')));
    if (q.type === 'rank') return names.map((c, i) => one(c, v => v.indexOf(i) + 1));
    return [one('', (v, a) => (q.type === 'scale' ? v + 1 : ['nps', 'number'].includes(q.type) ? v : inPlainWords(q, a)))];
  }).flatMap(c => {
    // What AI translated stands in one column and what was written in the next.
    const k = isWritten(c.q) ? c.q.id : c.q.other && !(c.q.type === 'multi' && !c.name.endsWith(': Other')) ? otherKey(c.q.id) : '', from = `${k}:from`;
    if (!into || !k || !rows.some(x => typeof x.answers[from] === 'string')) return [c];
    return [{ ...c, name: `${c.name} (in ${into}, translated by AI)` }, { ...c, name: `${c.name} (as written)`, get: (v, a) => (typeof a[from] === 'string' ? a[from] : c.get(v, a)) }];
  });
  return [['Name', 'From', `Answered (${city})`, ...(langs ? ['Language'] : []), ...columns.map(c => c.name)], ...rows.map(x => {
    const asked = new Set(pathOf(def, x.answers).questions.map(q => q.id));
    return [x.n ?? '', place(x.f), clock.format(new Date(x.t)).replace(',', ''), ...(langs ? [langs(x)] : []), ...columns.map(c => { const v = x.answers[c.q.id]; return answered(v) ? c.get(v, x.answers) : asked.has(c.q.id) ? '' : NOT_ASKED; })];
  })];
}
/** An anonymous round as a spreadsheet: totals, then what was written, never a line for a person. */
export function totalsTable(def, view, into = '') {
  const both = Object.values(view.questions).some(r => r.from || r.otherFrom), out = [['Question', into ? `Answer (what people wrote is in ${into}, some of it translated by AI)` : 'Answer', 'How many', 'Of', ...(both ? ['As written'] : [])]], row = (q, a, n, of, was) => out.push([q, a, n ?? '', of ?? '', ...(both ? [was ?? ''] : [])]);
  for (const q of questionsOf(def)) {
    const r = view.questions[q.id];
    if (!r || r.few) { row(q.prompt, 'Fewer than five people answered this', '', ''); continue; }
    if (r.wait) { row(q.prompt, 'AI is still translating these answers'); continue; }
    if (r.texts) r.texts.forEach((t, i) => row(q.prompt, t, '', '', r.from?.[i]));
    else if (r.rows) r.rows.forEach((x, i) => (x.few ? row(`${q.prompt} ${q.rows[i]}`, 'Fewer than five people answered this') : choicesOf(q).forEach((c, j) => row(`${q.prompt} ${q.rows[i]}`, c, x.counts[j], x.n))));
    else if (r.bins) { r.bins.forEach(b => row(q.prompt, b.from === b.to ? b.from : `${b.from} to ${b.to}`, b.n, r.n)); if (r.mean !== undefined) row(q.prompt, 'Average', Number(r.mean.toFixed(2)), r.n); }
    else if (r.months) r.months.forEach(m => row(q.prompt, m.m, m.n, r.n));
    else if (r.avgRank) choicesOf(q).forEach((c, i) => row(q.prompt, `${c} (average place)`, Number((r.avgRank[i] ?? 0).toFixed(2)), r.n));
    else { choicesOf(q).forEach((c, i) => row(q.prompt, c, r.counts[i], r.n)); (r.other ?? []).forEach((t, i) => row(q.prompt, `Other: ${t}`, '', '', r.otherFrom?.[i])); }
  }
  return out;
}
