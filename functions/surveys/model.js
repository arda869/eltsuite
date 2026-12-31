// Surveys: the one model of questions, answers, points and counts. It is shared by the Class survey in a lesson
// (src/lib/survey.ts, surveyScore.ts), the Surveys app (src/surveys) and the server (core.js). Pure: nothing here
// knows a browser, a database or a person.
//
// An answer is the place of a choice in the list people see (optionsOf), a list of places, a number or words.
// “Other…” is the place after the last choice, with its words beside it under `<question>:other`.

import { isLanguage } from './languages.js';
import { cleanLangs } from './translation.js';

export const FACES = ['Very unhappy', 'Unhappy', 'OK', 'Happy', 'Very happy'];
export const THUMBS = ['Not good', 'Not sure', 'Good'];
export const YESNO = ['Yes', 'No'];
/** The kinds a Class survey in a lesson has had from the start, then the ones the app adds. */
export const LESSON_TYPES = ['scale', 'emoji', 'thumbs', 'single', 'multi', 'rank', 'text'];
export const TYPES = [...LESSON_TYPES, 'short', 'number', 'date', 'grid', 'nps', 'yesno', 'picture'];
export const MOST = { questions: 100, sections: 20, options: 30, rows: 15, rules: 8, prompt: 600, help: 600, option: 240, text: 4000, short: 200, long: 2000 };

export const otherKey = id => `${id}:other`;
/** The choices people see for a question, in order. An answer is the place of a choice in this list. */
export function optionsOf(q) {
  if (q.type === 'scale') return Array.from({ length: q.max ?? 5 }, (_, i) => String(i + 1));
  if (q.type === 'nps') return Array.from({ length: 11 }, (_, i) => String(i));
  if (q.type === 'emoji') return FACES;
  if (q.type === 'thumbs') return THUMBS;
  if (q.type === 'yesno') return YESNO;
  // A picture may have no words: its place still counts.
  if (q.type === 'picture') return (q.options ?? []).map((o, i) => o.trim() || `Picture ${i + 1}`);
  return (q.options ?? []).filter(o => o.trim());
}
const ONE = ['scale', 'nps', 'emoji', 'thumbs', 'yesno', 'single', 'picture'];
/** One choice from a list, whatever the list looks like. */
export const isOne = q => ONE.includes(q.type);
export const isWritten = q => q.type === 'text' || q.type === 'short';
/** What a results filter can be made of. */
export const isChoice = q => isOne(q) || q.type === 'multi';
/** The choices in results: “Other” is one of them when it is offered. */
export const choicesOf = q => (q.type === 'grid' ? optionsOf({ ...q, type: 'single' }) : [...optionsOf(q), ...(q.other && (q.type === 'single' || q.type === 'multi') ? ['Other'] : [])]);

// ------------------------------------------------------------------ points

export const POINTS = { min: -99, max: 99 };
export const MAX_PROFILES = 8;
const SCORED = ['scale', 'nps', 'emoji', 'thumbs', 'yesno', 'single', 'multi', 'picture'];
/** Rankings, numbers and written answers have no points. */
export const isScoredType = type => SCORED.includes(type);
/** Points until the teacher changes them: 1, 2, 3… in order; each tick in “several choices” counts 1. */
export const standardPoints = (q, i) => (q.type === 'multi' ? 1 : q.type === 'nps' ? i : q.type === 'yesno' ? 1 - i : i + 1);
/** The points for the choice at this place in the teacher's own list (blank options included). */
export function pointAt(q, i) {
  const p = q.points?.[i];
  return typeof p === 'number' && Number.isFinite(p) ? Math.max(POINTS.min, Math.min(POINTS.max, Math.round(p))) : standardPoints(q, i);
}
/** Points for each choice a learner sees, in the same order as optionsOf(q). */
export function pointsOf(q) {
  if (!isScoredType(q.type) || q.unscored) return [];
  // A blank option is not shown to learners, so its points go with it.
  if (q.type === 'single' || q.type === 'multi') return (q.options ?? []).map((o, i) => ({ o, p: pointAt(q, i) })).filter(x => x.o.trim()).map(x => x.p);
  return optionsOf(q).map((_, i) => pointAt(q, i));
}
/** The points one answer earns. Null when the question has no points or has not been answered. */
export function questionScore(q, answer) {
  const pts = pointsOf(q);
  if (!pts.length) return null;
  if (q.type === 'multi') {
    // Ticking nothing is an answer too: it earns nothing.
    const picked = Array.isArray(answer) ? answer : typeof answer === 'number' ? [answer] : [];
    return [...new Set(picked)].reduce((sum, i) => sum + (pts[i] ?? 0), 0);
  }
  if (typeof answer !== 'number') return null;
  return pts[answer] ?? (q.other && answer === pts.length ? 0 : null);
}
/** The total, and whether every question with points has an answer (“several choices” may be left empty). */
export function surveyScore(questions, answers) {
  let score = 0, missing = 0;
  for (const q of questions) {
    if (!pointsOf(q).length && (q.unscored || !isScoredType(q.type))) continue;
    const got = questionScore(q, answers?.[q.id]);
    if (got === null) missing++;
    else score += got;
  }
  return { score, complete: missing === 0, missing };
}
const whole = (v, fallback) => {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.max(POINTS.min * 100, Math.min(POINTS.max * 100, Math.round(n))) : fallback;
};
/** Saved ranges, tidied: whole numbers, lowest first within a range, never more than eight. */
export function cleanProfiles(raw) {
  if (!Array.isArray(raw)) return [];
  return raw.filter(p => p && typeof p === 'object').slice(0, MAX_PROFILES).map((r, i) => {
    const a = whole(r.from, 0), b = whole(r.to, a);
    return { id: String(r.id || `r${i + 1}`), from: Math.min(a, b), to: Math.max(a, b), name: String(r.name ?? ''), text: String(r.text ?? '') };
  });
}
/** The range a total falls in: the first one that holds it. Null when none does. */
export const profileFor = (profiles, score) => profiles.find(p => score >= Math.min(p.from, p.to) && score <= Math.max(p.from, p.to)) ?? null;
/** How many people fall in each range. Totals outside every range are counted apart. */
export function profileCounts(profiles, scores) {
  const counts = profiles.map(() => 0);
  let none = 0;
  for (const s of scores) { const p = profileFor(profiles, s); if (p) counts[profiles.indexOf(p)]++; else none++; }
  return { counts, none, mean: scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null };
}

// ------------------------------------------------------------------ counts

const empty = v => v === undefined || v === null || v === '' || (Array.isArray(v) && (!v.length || v.every(x => x === null || x < 0)));
export const answered = v => !empty(v);
const STEPS = [1, 2, 5];
/** Columns for a chart of numbers: at most ten, each as wide as a round number. */
export function binsOf(values) {
  if (!values.length) return [];
  const lo = Math.min(...values), hi = Math.max(...values), whole = values.every(Number.isInteger);
  let step = 1;
  for (let p = Math.floor(Math.log10((hi - lo || 1) / 10)); ; p++) { const s = STEPS.map(x => x * 10 ** p).find(x => (Math.floor(hi / x) - Math.floor(lo / x) + 1) <= 10 && (!whole || x >= 1)); if (s) { step = s; break; } }
  const first = Math.floor(lo / step), n = Math.floor(hi / step) - first + 1, tidy = x => Number((x * step).toPrecision(12));
  const bins = Array.from({ length: n }, (_, i) => ({ from: tidy(first + i), to: whole ? tidy(first + i + 1) - 1 : tidy(first + i + 1), n: 0 }));
  for (const v of values) bins[Math.min(n - 1, Math.max(0, Math.floor(v / step) - first))].n++;
  return bins;
}
/** Written answers, and beside each what said.js knows of it: what was really written, or why it isn't translated. */
function writtenFrom(responses, key) {
  const list = responses.flatMap(r => { const t = r.answers?.[key]; return typeof t === 'string' && t.trim() ? [[t.trim(), r.answers[`${key}:from`] ?? null]] : []; });
  return { texts: list.map(x => x[0]), from: list.some(x => x[1] !== null) ? list.map(x => x[1]) : null };
}
/** Every question's counts, from answers. No names, and nobody's answers kept together. */
export function summarise(questions, responses) {
  const out = {};
  for (const q of questions) {
    const vals = responses.map(r => r.answers?.[q.id]).filter(answered);
    if (isWritten(q)) { const { texts, from } = writtenFrom(responses, q.id); out[q.id] = { texts, n: vals.length, ...(from ? { from } : {}) }; }
    else if (q.type === 'rank') {
      const sums = optionsOf(q).map(() => 0);
      vals.forEach(v => v.forEach((opt, pos) => (sums[opt] += pos + 1)));
      out[q.id] = { avgRank: sums.map(x => (vals.length ? x / vals.length : 0)), n: vals.length };
    } else if (q.type === 'number') {
      const mean = vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : undefined;
      out[q.id] = { n: vals.length, bins: binsOf(vals), ...(vals.length ? { mean, min: Math.min(...vals), max: Math.max(...vals) } : {}) };
    } else if (q.type === 'date') {
      const by = {};
      for (const v of vals) by[String(v).slice(0, 7)] = (by[String(v).slice(0, 7)] ?? 0) + 1;
      out[q.id] = { n: vals.length, months: Object.keys(by).sort().map(m => ({ m, n: by[m] })) };
    } else if (q.type === 'grid') {
      const k = choicesOf(q).length;
      out[q.id] = { n: vals.length, rows: (q.rows ?? []).map((_, r) => {
        const got = vals.map(v => v[r]).filter(x => typeof x === 'number' && x >= 0 && x < k), counts = Array.from({ length: k }, () => 0);
        got.forEach(x => counts[x]++);
        return { counts, n: got.length, ...(got.length ? { mean: got.reduce((a, b) => a + b + 1, 0) / got.length } : {}) };
      }) };
    } else {
      const counts = choicesOf(q).map(() => 0);
      vals.forEach(v => (Array.isArray(v) ? v : [v]).forEach(x => typeof x === 'number' && counts[x] !== undefined && counts[x]++));
      const mean = (q.type === 'scale' || q.type === 'nps') && vals.length ? vals.reduce((s, v) => s + v + (q.type === 'scale' ? 1 : 0), 0) / vals.length : undefined;
      const other = q.other ? writtenFrom(responses, otherKey(q.id)) : null;
      out[q.id] = { counts, n: vals.length, ...(mean !== undefined ? { mean } : {}), ...(other?.texts.length ? { other: other.texts, ...(other.from ? { otherFrom: other.from } : {}) } : {}) };
    }
  }
  return out;
}

// ------------------------------------------------------------------ a whole survey

const text = (v, most) => (typeof v === 'string' ? v.replace(/\u0000/g, '').slice(0, most) : '');
const isId = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v);
export const questionsOf = s => (s?.sections ?? []).flatMap(x => x.questions ?? []);
const PLACE = ['is', 'not'], AMOUNT = ['over', 'under'], ANY = ['any', 'none'];
/** What can be asked about a question's answer in “Show this question when…”. */
export const testsOf = q => (q.type === 'multi' || isOne(q) ? [...PLACE, ...(q.type === 'scale' || q.type === 'nps' ? AMOUNT : []), ...ANY] : q.type === 'number' ? [...AMOUNT, ...ANY] : ANY);
/** The number a rule about “more than” compares. */
const amount = (q, v) => (typeof v !== 'number' ? null : q.type === 'scale' ? v + 1 : v);

function cleanCond(raw) {
  const rules = (Array.isArray(raw?.rules) ? raw.rules : []).filter(r => isId(r?.q) && [...PLACE, ...AMOUNT, ...ANY].includes(r.is)).slice(0, MOST.rules)
    .map(r => ({ q: r.q, is: r.is, ...(ANY.includes(r.is) ? {} : { a: r.a === 'other' ? 'other' : Number.isFinite(r.a) ? r.a : 0 }) }));
  return rules.length ? { any: raw.any === true, rules } : null;
}
const num = v => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e9 ? v : undefined);
function cleanQuestion(raw, id) {
  const type = TYPES.includes(raw?.type) ? raw.type : 'text', lists = ['single', 'multi', 'rank', 'picture', 'grid'].includes(type);
  const options = lists ? (Array.isArray(raw.options) ? raw.options : []).slice(0, MOST.options).map(o => text(o, MOST.option)) : null, cond = cleanCond(raw.showIf);
  const least = num(raw.least), most = num(raw.most);
  return {
    id, type, prompt: text(raw.prompt, MOST.prompt),
    ...(text(raw.help, MOST.help).trim() ? { help: text(raw.help, MOST.help) } : {}),
    ...(options ? { options } : {}),
    ...(type === 'picture' ? { pictures: options.map((_, i) => ({ src: text(raw.pictures?.[i]?.src, 500), alt: text(raw.pictures?.[i]?.alt, 300) })) } : {}),
    ...(type === 'scale' ? { max: Math.max(2, Math.min(10, Math.round(num(raw.max) ?? 5))) } : {}),
    ...(['scale', 'nps', 'grid'].includes(type) ? { low: text(raw.low, 80), high: text(raw.high, 80) } : {}),
    ...(type === 'grid' ? { rows: (Array.isArray(raw.rows) ? raw.rows : []).slice(0, MOST.rows).map(r => text(r, MOST.option)) } : {}),
    ...(type === 'number' ? { ...(least !== undefined ? { least } : {}), ...(most !== undefined ? { most } : {}), ...(text(raw.unit, 30).trim() ? { unit: text(raw.unit, 30) } : {}) } : {}),
    ...(raw.needed === true ? { needed: true } : {}),
    ...(raw.other === true && (type === 'single' || type === 'multi') ? { other: true } : {}),
    ...(raw.mixed === true && ['single', 'multi', 'picture'].includes(type) ? { mixed: true } : {}),
    ...(isScoredType(type) && Array.isArray(raw.points) ? { points: raw.points.slice(0, MOST.options).map(p => (Number.isFinite(p) ? p : 0)) } : {}),
    ...(raw.unscored === true ? { unscored: true } : {}),
    ...(cond ? { showIf: cond } : {}),
  };
}
export const LAYOUTS = ['one', 'section', 'all'];
/** How a survey looks, and the picture that goes with it. Anything else that is sent is left out, and the survey is Professional. */
export const LOOKS = ['professional', 'paper', 'bold', 'letter'];
export const ARTS = ['mountain', 'signpost', 'boat', 'houses', 'birds', 'tools', 'hills'];
/** Only how it looks: its colour, look and picture. It can change at any time, because nothing anybody answers depends on it. */
export const dressOf = raw => ({ ...(isId(raw?.colour) ? { colour: raw.colour } : {}), ...(LOOKS.includes(raw?.look) ? { look: raw.look } : {}), ...(ARTS.includes(raw?.art) ? { art: raw.art } : {}) });
/** These questions, looking as the file does now. */
export const dressed = (form, raw) => { const { colour: _c, look: _l, art: _a, ...rest } = form; return { ...rest, ...dressOf(raw) }; };
/** Whatever was kept or sent, made whole and kept within its limits. */
export function cleanSurvey(raw) {
  const used = new Set(), idFor = (v, i) => { let id = isId(v) ? v : `q${i}`; while (used.has(id)) id += 'x'; used.add(id); return id; };
  let left = MOST.questions, n = 0;
  const from = Array.isArray(raw?.sections) && raw.sections.length ? raw.sections : [{ id: 's1', questions: [] }];
  const sections = from.slice(0, MOST.sections).map((s, i) => {
    const questions = (Array.isArray(s?.questions) ? s.questions : []).slice(0, left).map(q => cleanQuestion(q, idFor(q?.id, ++n)));
    left -= questions.length;
    const next = (Array.isArray(s?.next) ? s.next : []).slice(0, MOST.rules).map(j => ({ when: cleanCond(j?.when), to: j?.to === 'end' || isId(j?.to) ? j.to : '' })).filter(j => j.when && j.to);
    return { id: idFor(s?.id, `s${i}`), title: text(s?.title, 200), text: text(s?.text, MOST.text), questions, ...(next.length ? { next } : {}) };
  });
  return {
    v: 1, intro: text(raw?.intro, MOST.text), layout: LAYOUTS.includes(raw?.layout) ? raw.layout : 'one', anonymous: raw?.anonymous === true, sections, ...dressOf(raw),
    end: { title: text(raw?.end?.title, 200), text: text(raw?.end?.text, MOST.text) },
    // The language it is written in, the others, and what written answers are translated into ('off': not at all).
    ...(isLanguage(raw?.lang) ? { lang: raw.lang } : {}), ...(cleanLangs(raw?.langs).length ? { langs: cleanLangs(raw.langs) } : {}), ...(raw?.translate === 'off' || isLanguage(raw?.translate) ? { translate: raw.translate } : {}),
    ...(raw?.score?.on === true ? { score: { on: true, show: raw.score.show !== false, profiles: cleanProfiles(raw.score.profiles).map(p => ({ ...p, name: p.name.slice(0, 200), text: p.text.slice(0, 1000) })) } } : {}),
  };
}

/** A question with its choices in a new order: `order` lists the old places. Its points and pictures go with them, and
 *  every rule that names one of its choices keeps naming the same one; a rule about a choice that has gone, goes. */
export function reorder(survey, id, order, options) {
  const q = questionsOf(survey).find(x => x.id === id);
  if (!q) return survey;
  const at = new Map(order.map((old, i) => [old, i])), pick = (list, blank) => order.map(old => (old >= 0 ? list[old] ?? blank : blank));
  const next = { ...q, options: options ?? pick(q.options ?? [], ''), ...(q.points ? { points: order.map(old => (old >= 0 ? pointAt(q, old) : 0)) } : {}), ...(q.pictures ? { pictures: pick(q.pictures, { src: '', alt: '' }) } : {}) };
  if (next.points) order.forEach((old, i) => { if (old < 0) next.points[i] = standardPoints(q, i); });
  const cond = c => {
    if (!c) return c;
    const rules = c.rules.flatMap(r => (r.q !== id || !PLACE.includes(r.is) || r.a === 'other' ? [r] : at.has(r.a) ? [{ ...r, a: at.get(r.a) }] : []));
    return rules.length ? { ...c, rules } : null;
  };
  return { ...survey, sections: survey.sections.map(s => {
    const jumps = s.next?.map(j => ({ ...j, when: cond(j.when) })).filter(j => j.when);
    const out = { ...s, questions: s.questions.map(x => {
      const y = x.id === id ? next : x;
      if (!y.showIf) return y;
      const c = cond(y.showIf), { showIf: _was, ...rest } = y;
      return c ? { ...rest, showIf: c } : rest;
    }) };
    if (jumps?.length) out.next = jumps; else delete out.next;
    return out;
  }) };
}

/** The survey as people get it: blank choices, blank statements and questions with nothing written go, and the rules follow. */
export function readySurvey(raw) {
  let s = cleanSurvey(raw);
  for (const q of questionsOf(s)) if (['single', 'multi', 'rank', 'grid'].includes(q.type)) {
    const keep = q.options.map((o, i) => (o.trim() ? i : -1)).filter(i => i >= 0);
    if (keep.length < q.options.length) s = reorder(s, q.id, keep);
  } else if (q.type === 'picture') {
    const keep = q.options.map((o, i) => (o.trim() || q.pictures[i]?.src ? i : -1)).filter(i => i >= 0);
    if (keep.length < q.options.length) s = reorder(s, q.id, keep);
  }
  return { ...s, sections: s.sections.map(x => ({ ...x, questions: x.questions.map(q => (q.rows ? { ...q, rows: q.rows.filter(r => r.trim()) } : q)).filter(q => q.prompt.trim() && enough(q)) })).filter((x, i) => i === 0 || x.questions.length || x.title.trim() || x.text.trim()) };
}
/** Whether a question has what it needs to be answered. */
export function enough(q) {
  if (q.type === 'grid') return choicesOf(q).length >= 2 && (q.rows ?? []).some(r => r.trim());
  if (q.type === 'picture') return (q.options ?? []).filter((o, i) => o.trim() || q.pictures?.[i]?.src).length >= 2;
  return !['single', 'multi', 'rank'].includes(q.type) || optionsOf(q).length + (q.other ? 1 : 0) >= 2;
}

// ------------------------------------------------------------------ the way through

function holds(rule, byId, given) {
  const q = byId.get(rule.q), v = given[rule.q], has = answered(v);
  if (!q) return false;
  if (rule.is === 'any') return has;
  if (rule.is === 'none') return !has;
  if (AMOUNT.includes(rule.is)) { const n = amount(q, v); return n !== null && (rule.is === 'over' ? n > rule.a : n < rule.a); }
  const place = rule.a === 'other' ? optionsOf(q).length : rule.a, on = Array.isArray(v) ? v.includes(place) : v === place;
  // “Is not” is about an answer too: somebody who left the question out hasn't said anything else.
  return has && (rule.is === 'is' ? on : !on);
}
export const meets = (cond, byId, given) => !cond || (cond.any ? cond.rules.some(r => holds(r, byId, given)) : cond.rules.every(r => holds(r, byId, given)));

/** What somebody with these answers is asked, in order. An answer to a question they are not asked counts for nothing. */
export function pathOf(survey, answers) {
  const byId = new Map(questionsOf(survey).map(q => [q.id, q])), given = {}, steps = [];
  for (let i = 0; i < survey.sections.length; ) {
    const s = survey.sections[i], questions = [];
    for (const q of s.questions) if (meets(q.showIf, byId, given)) { questions.push(q); if (answered(answers?.[q.id])) given[q.id] = answers[q.id]; }
    if (questions.length || (s.text.trim() && s.questions.length === 0)) steps.push({ section: s, questions });
    const jump = s.next?.find(j => meets(j.when, byId, given));
    if (jump?.to === 'end') break;
    const at = jump ? survey.sections.findIndex(x => x.id === jump.to) : -1;
    i = at > i ? at : i + 1; // only ever onwards
  }
  return { steps, questions: steps.flatMap(x => x.questions) };
}

/** One answer, checked against its question. Undefined when it is not an answer to it. */
export function cleanAnswer(q, v) {
  const k = optionsOf(q).length, top = k + (q.other ? 1 : 0), place = x => Number.isInteger(x) && x >= 0 && x < top;
  if (isOne(q)) return place(v) ? v : undefined;
  if (q.type === 'multi') { const l = Array.isArray(v) ? [...new Set(v.filter(place))].sort((a, b) => a - b) : []; return l.length ? l : undefined; }
  if (q.type === 'rank') return Array.isArray(v) && v.length === k && new Set(v.filter(place)).size === k ? v : undefined;
  if (q.type === 'grid') { const c = choicesOf(q).length, l = (q.rows ?? []).map((_, i) => (Number.isInteger(v?.[i]) && v[i] >= 0 && v[i] < c ? v[i] : -1)); return l.some(x => x >= 0) ? l : undefined; }
  if (q.type === 'number') return typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= 1e12 && !(v < q.least) && !(v > q.most) ? v : undefined;
  if (q.type === 'date') return typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().slice(0, 10) === v ? v : undefined;
  if (typeof v !== 'string') return undefined;
  return text(v, q.type === 'short' ? MOST.short : MOST.long).trim() || undefined;
}
/** Answers as they are kept: only to the questions this person was asked, each one checked. */
export function cleanAnswers(survey, raw) {
  const checked = {};
  for (const q of questionsOf(survey)) {
    const v = cleanAnswer(q, raw?.[q.id]);
    if (v === undefined) continue;
    checked[q.id] = v;
    if (q.other && [v].flat().includes(optionsOf(q).length)) { const o = text(raw?.[otherKey(q.id)], MOST.short).trim(); if (o) checked[otherKey(q.id)] = o; }
  }
  const { questions } = pathOf(survey, checked), answers = {};
  for (const q of questions) for (const k of [q.id, otherKey(q.id)]) if (checked[k] !== undefined) answers[k] = checked[k];
  const missing = questions.filter(q => q.needed && (answers[q.id] === undefined || (q.type === 'grid' && answers[q.id].includes(-1)))).map(q => q.id);
  return { answers, missing, asked: questions };
}

// ------------------------------------------------------------------ checks for the maker

/** The answers worth trying for a question that rules ask about. */
function triesOf(q, rules) {
  const about = rules.filter(r => r.q === q.id), out = [undefined], k = choicesOf(q).length;
  if (isOne(q)) out.push(...Array.from({ length: k }, (_, i) => i));
  else if (q.type === 'multi') {
    const named = [...new Set(about.filter(r => PLACE.includes(r.is)).map(r => (r.a === 'other' ? optionsOf(q).length : r.a)))].slice(0, 6), rest = Array.from({ length: k }, (_, i) => i).find(i => !named.includes(i));
    for (let m = 0; m < 2 ** named.length; m++) { const l = named.filter((_, i) => m & (1 << i)); if (l.length) out.push(l.sort((a, b) => a - b)); }
    if (rest !== undefined) out.push([rest]);
  } else if (q.type === 'number') out.push(...[...new Set(about.filter(r => AMOUNT.includes(r.is)).flatMap(r => [r.a - 1, r.a - 0.5, r.a, r.a + 0.5, r.a + 1]).concat(q.least ?? 0))].filter(v => cleanAnswer(q, v) !== undefined));
  else out.push(q.type === 'rank' ? optionsOf(q).map((_, i) => i) : q.type === 'grid' ? (q.rows ?? []).map(() => 0) : q.type === 'date' ? '2026-01-01' : 'x');
  return q.needed ? out.slice(1) : out;
}
/** Questions nobody can reach, whatever they answer. `sure` is false when there are too many ways to try them all. */
export function unreachable(survey, most = 20000) {
  const all = questionsOf(survey), rules = [...all.flatMap(q => q.showIf?.rules ?? []), ...survey.sections.flatMap(s => (s.next ?? []).flatMap(j => j.when.rules))];
  const asked = new Set(rules.map(r => r.q)), reached = new Set(), byId = new Map(all.map(q => [q.id, q])), seen = new Set();
  let tried = 0;
  const go = (si, qi, given) => {
    if (reached.size === all.length || tried > most) return;
    const s = survey.sections[si];
    if (!s) return;
    if (qi === 0 || asked.has(s.questions[qi - 1]?.id)) { const key = `${si}.${qi}.${JSON.stringify(given)}`; if (seen.has(key)) return; seen.add(key); tried++; }
    for (let i = qi; i < s.questions.length; i++) {
      const q = s.questions[i];
      if (!meets(q.showIf, byId, given)) continue;
      reached.add(q.id);
      if (!asked.has(q.id)) continue;
      for (const v of triesOf(q, rules)) go(si, i + 1, v === undefined ? given : { ...given, [q.id]: v });
      return;
    }
    const jump = s.next?.find(j => meets(j.when, byId, given));
    if (jump?.to === 'end') return;
    const at = jump ? survey.sections.findIndex(x => x.id === jump.to) : -1;
    go(at > si ? at : si + 1, 0, given);
  };
  go(0, 0, {});
  const sure = tried <= most || reached.size === all.length;
  return { ids: sure ? all.filter(q => !reached.has(q.id)).map(q => q.id) : [], sure };
}
/** Rules that can't work as they stand: about a question that has gone or comes later, or leading backwards. */
export function brokenRules(survey) {
  const out = [], before = new Set();
  survey.sections.forEach((s, i) => {
    for (const q of s.questions) { if (q.showIf?.rules.some(r => !before.has(r.q))) out.push({ question: q.id }); before.add(q.id); }
    for (const j of s.next ?? []) if ((j.to !== 'end' && survey.sections.findIndex(x => x.id === j.to) <= i) || j.when.rules.some(r => !before.has(r.q))) { out.push({ section: s.id }); break; }
  });
  return out;
}

// A survey never asks for something that lets somebody into an account or takes their money, and an anonymous one never
// asks who they are. Only a question that people type into can collect it: “Do you use a password manager?” with Yes and
// No is a fair thing to ask.
const SECRET = /pass\s?-?(word|code|phrase)|\bpwd\b|\bpin\b(?!\s*board)|\bcvv2?\b|\bcvc2?\b|security (code|number)|card (number|details)|(credit|debit) card|bank (account|details|login)|sort code|\biban\b|account number|one.?time code|verification code|(log|sign).?in (details|code)|contrase(ñ|n)a|mot de passe|passwort|kennwort|kreditkarte|senha|parola(n|yı)|şifre|sifre|wachtwoord|haslo|hasło|пароль|كلمة (المرور|السر)|密码|密碼|パスワード|비밀번호|mật khẩu|tarjeta de crédito|carte bancaire|kart numara/iu;
const ASKED = /(enter|type|give|send|write|tell|confirm|check|verify|share|need)\b[^.!?\n]{0,60}/iu;
const WHO = /\b(your|full|first|last|family|sur) ?-?name\b|\bname and (surname|class)\b|\byour e-?mail\b|\be-?mail address\b|\bphone number\b|\bmobile number\b|\bstudent (number|id)\b|\bwho are you\b|\bhome address\b/iu;
const collects = q => isWritten(q) || q.type === 'number' || q.type === 'date' || !!q.other;
/** What has to change before anyone can be asked: [{ id, why }]. */
export function refused(survey, title = '') {
  const out = [];
  for (const q of questionsOf(survey)) {
    const said = [q.prompt, q.help ?? '', ...(q.options ?? [])].join(' \n ');
    if (collects(q) && SECRET.test(said)) out.push({ id: q.id, why: 'secret' });
    else if (survey.anonymous && collects(q) && WHO.test(q.prompt)) out.push({ id: q.id, why: 'who' });
  }
  const prose = [title, survey.intro, survey.end.title, survey.end.text, ...survey.sections.flatMap(s => [s.title, s.text])].join('\n');
  const typed = questionsOf(survey).some(collects);
  if (typed && prose.split(/[.!?\n]/).some(p => SECRET.test(p) && ASKED.test(p))) out.push({ id: '', why: 'secret' });
  return out;
}

// ------------------------------------------------------------------ rounds

/** What a question asks. Two rounds are compared only where this is the same. */
export const sameAs = q => JSON.stringify([q.type, q.prompt.trim().replace(/\s+/g, ' '), ['grid', 'single', 'multi', 'rank', 'picture'].includes(q.type) ? q.options : [], q.max ?? 0, q.low ?? '', q.high ?? '', q.rows ?? [], !!q.other, (q.pictures ?? []).map(p => p.src), q.unit ?? '']);
/** Whether only words have changed, so answers already in still fit: the same questions, kinds, choices and rules. */
export const sameShape = (a, b) => {
  const shape = s => JSON.stringify([s.anonymous, s.sections.map(x => [x.id, x.next ?? [], x.questions.map(q => [q.id, q.type, q.options?.length ?? 0, q.rows?.length ?? 0, q.max ?? 0, !!q.other, !!q.needed, q.showIf ?? null, q.least ?? null, q.most ?? null])])]);
  return shape(a) === shape(b);
};

/** What somebody answering gets: the questions as they see them. No points, no ranges, nothing about the maker. */
export function forAnswerer(survey) {
  return {
    intro: survey.intro, layout: survey.layout, anonymous: survey.anonymous, end: survey.end, ...dressOf(survey), ...(survey.lang ? { lang: survey.lang } : {}),
    sections: survey.sections.map(s => ({ ...s, questions: s.questions.map(({ points: _p, unscored: _u, ...q }) => q) })),
  };
}
/** What their total means, when the maker shows it. */
export function resultFor(survey, answers) {
  if (!survey.score?.on || !survey.score.show) return null;
  const asked = pathOf(survey, answers).questions, t = surveyScore(asked, answers);
  if (!t.complete) return null;
  const p = profileFor(survey.score.profiles, t.score);
  return { score: t.score, name: p?.name ?? '', text: p?.text ?? '' };
}

/** The most an organisation lets its teachers send a survey to: 'class', 'org' or 'anyone'. */
/** Whether AI may sort what people write in this organisation's surveys. Off until its admins turn it on. */
export const themesAllowed = org => !org || org.policy?.surveyThemes === true;
export const surveyPolicy = org => (['class', 'org', 'anyone'].includes(org?.policy?.surveys) ? org.policy.surveys : org?.policy?.docLinks === 'org' || org?.outside === 'org' ? 'org' : 'anyone');
