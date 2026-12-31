// A survey's dashboard: which blocks are on it, which totals they need, and those totals put side by side. Pure, and the same
// on the maker's page and on the server that draws it for somebody it is shared with. The blocks are kept with the file
// (sharedDocs/{id}.dash) and hold no answers; every number comes from results() in core.js.
import { languageName, viewWords } from './languages.js';
import { choicesOf, isWritten, pointsOf, questionsOf } from './model.js';
import { FEWEST, foldThemes, splitQuestion } from './results.js';

/** The ways each kind of question can be shown, the usual one first. Nothing else is offered. */
const LOOKS = {
  single: ['bars', 'columns', 'table'], picture: ['bars', 'columns', 'table'], multi: ['bars', 'columns', 'table'],
  yesno: ['whole', 'bars', 'table'], thumbs: ['whole', 'bars', 'table'], emoji: ['columns', 'bars', 'whole', 'table'],
  scale: ['columns', 'whole', 'number', 'line', 'table'], nps: ['columns', 'number', 'line', 'table'], number: ['columns', 'number', 'line', 'table'],
  date: ['columns', 'table'], grid: ['whole', 'table'], rank: ['order', 'table'], short: ['words', 'themes'], text: ['words', 'themes'],
  score: ['bars', 'number', 'line', 'table'], count: ['number'],
};
export const looksFor = type => LOOKS[type] ?? [];
export const MOST_BLOCKS = 80, WIDE = 4, TALL = 3, MOST_COMPARED = 6;

const text = (v, most) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, most) : '');
const isId = v => typeof v === 'string' && /^[\w-]{1,60}$/.test(v);
const whole = (v, a, b, or) => (Number.isInteger(v) ? Math.max(a, Math.min(b, v)) : or);
const WAY = /^(from|day|lang|q:[\w-]+(:\d+)?)$/;
/** What a block is about: a question of the survey, the score or how many answered. Null when the question has gone. */
export function aboutOf(def, block) {
  if (block.kind === 'text') return null;
  if (block.q === 'count') return { type: 'count' };
  if (block.q === 'score') return def.score?.on ? { type: 'score' } : null;
  const q = questionsOf(def).find(x => x.id === block.q);
  return q ? { type: q.type, q } : null;
}
/** Whatever was kept, made whole. Blocks about questions that have gone stay in the file, and are not drawn. */
export function cleanBoard(raw) {
  const used = new Set(), blocks = (Array.isArray(raw?.blocks) ? raw.blocks : []).slice(0, MOST_BLOCKS).flatMap((b, i) => {
    let id = isId(b?.id) ? b.id : `b${i}`; while (used.has(id)) id += 'x'; used.add(id);
    const size = { w: whole(b?.w, 1, WIDE, 2), h: whole(b?.h, 1, TALL, 1) };
    if (b?.kind === 'text') return [{ id, kind: 'text', text: text(b.text, 4000), ...(b.big === true ? { big: true } : {}), ...size }];
    if (!isId(b?.q)) return [];
    return [{ id, kind: 'chart', q: b.q, show: text(b.show, 12), ...(b.share === true || b.share === false ? { share: b.share } : {}), ...(text(b.title, 200).trim() ? { title: text(b.title, 200) } : {}), ...size }];
  });
  const where = (Array.isArray(raw?.where) ? raw.where : []).slice(0, 6).filter(w => WAY.test(w?.by ?? '')).map(w => (w.by === 'day' ? { by: 'day', ...(/^\d{4}-\d\d-\d\d$/.test(w.from) ? { from: w.from } : {}), ...(/^\d{4}-\d\d-\d\d$/.test(w.to) ? { to: w.to } : {}) } : { by: w.by, keys: (Array.isArray(w.keys) ? w.keys : []).slice(0, 40).map(k => text(String(k), 160)) }));
  return { v: 1, ...(raw?.auto === true ? { auto: true } : {}), blocks, compare: raw?.compare === 'rounds' || WAY.test(raw?.compare ?? '') ? raw.compare : '', ...(Number.isInteger(raw?.round) && raw.round > 0 ? { round: raw.round } : {}), ...(raw?.same === true ? { same: true } : {}), where };
}
/** The questions whose themes the maker has checked, in the round a dashboard shows. */
export const themedIn = (state, round) => { const all = state?.rounds ?? [], r = all.find(x => x.n === round) ?? all.at(-1); return Object.entries(state?.themed?.[r?.n] ?? {}).filter(([, x]) => x === 'checked').map(([q]) => q); };
/** The dashboard a survey has by itself: how many answered, the averages, then every question the way that suits it. Written
 *  answers show in their themes once those are checked. */
export function autoBoard(def, themed = []) {
  const qs = questionsOf(def), blocks = [{ id: 'count', kind: 'chart', q: 'count', show: 'number', w: 1, h: 1 }];
  const add = (q, show, w, h, tag = '') => blocks.push({ id: `a-${q}${tag}`, kind: 'chart', q, show, w, h });
  if (def.score?.on) add('score', 'number', 1, 1, '-n');
  for (const q of qs.filter(x => ['scale', 'nps', 'number'].includes(x.type)).slice(0, def.score?.on ? 2 : 3)) add(q.id, 'number', 1, 1, '-n');
  // The first row is always full.
  blocks[0].w = [4, 2, 2, 1][blocks.length - 1]; if (blocks.length === 2) blocks[1].w = 2;
  const top = blocks.length;
  if (def.score?.on) add('score', 'bars', 2, 2);
  const big = q => q.type === 'grid' || isWritten(q), look = q => (themed.includes(q.id) ? 'themes' : looksFor(q.type)[0]);
  // Those that fill a row come after a pair, so no row is left half empty.
  let open = def.score?.on ? 1 : 0, later = [];
  for (const q of qs) {
    if (big(q)) { if (open % 2) later.push(q); else add(q.id, look(q), 4, 1); continue; }
    add(q.id, looksFor(q.type)[0], 2, 2); open++;
    if (open % 2 === 0) { for (const l of later) add(l.id, look(l), 4, 1); later = []; }
  }
  // So does one with nothing beside it at the end.
  if (open % 2) { const alone = blocks.findLastIndex((b, i) => i >= top && b.w === 2); if (alone >= 0) blocks[alone].w = 4; }
  for (const l of later) add(l.id, look(l), 4, 1);
  return cleanBoard({ blocks });
}
/** The dashboard as it is now. `auto`: nobody has changed its blocks, so it follows the questions. */
export const boardOf = (raw, def, themed) => { const b = cleanBoard(raw); return raw?.v === 1 && Array.isArray(raw.blocks) && !b.auto ? b : { ...b, auto: true, blocks: autoBoard(def, themed).blocks }; };

/** The rounds, the split and the filters a dashboard asks results() for. An anonymous survey has no filters. */
export function needsOf(board, rounds, anonymous) {
  const r = rounds.find(x => x.n === board.round) ?? rounds.at(-1);
  if (!r) return null;
  const where = anonymous ? [] : board.where.filter(w => w.by === 'day' ? w.from || w.to : w.keys.length), by = board.compare;
  if (by === 'rounds') {
    const all = rounds.filter(x => x.count > 0).map(x => x.n).slice(-MOST_COMPARED), same = board.same && !anonymous && all.length > 1;
    return { round: r.n, by: '', where: same ? [...where, { by: 'rounds', keys: all.map(String) }] : where, rounds: all, ...(same ? { same } : {}) };
  }
  return { round: r.n, by, where, rounds: [] };
}

const month = t => new Date(t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const day = d => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const langName = v => viewWords(v, languageName);
export const roundName = r => `Round ${r.n}, ${month(r.at)}`;
export const placeName = (f, names) => names[f] ?? (f === 'link' ? 'By link' : f === 'people' ? 'Colleagues' : 'A class');
/** A part of the answers, in words. */
export function partName(def, by, key, names) {
  if (by === 'from') return placeName(key, names);
  if (by === 'lang') return langName(key);
  if (by === 'day') { const [a, b] = key.split('..'); return b && b !== a ? `${day(a)} to ${day(b)}` : day(a); }
  const s = splitQuestion(def, by);
  if (!s) return key;
  if (s.q.type === 'multi') return key === '1' ? choicesOf(s.q)[s.at] : `Not ${choicesOf(s.q)[s.at]}`;
  return choicesOf(s.q)[Number(key)] ?? key;
}
/** Puts what results() gave side by side. main: the round shown, everyone together. split: the same round split one way.
 *  others: every round compared. A question whose wording or choices changed between two rounds is never compared. */
export function readBoard({ main, split = null, others = [], by = '', rounds, names = {} }) {
  const out = { n: main.view?.n ?? 0, count: main.count, ...(main.left ? { left: main.left } : {}), ...(main.least ? { least: main.least } : {}), anonymous: main.anonymous, form: main.form, langs: main.langs ?? [], ...(main.said ? { said: main.said } : {}), ...(main.spoken ? { spoken: main.spoken } : {}), why: main.view ? '' : main.why ?? (main.count ? 'few' : 'none'), all: main.view, groups: [], changed: {}, compare: '' };
  if (by === 'rounds') {
    const got = others.filter(x => x.view);
    if (got.length < 2) return { ...out, compare: 'one' };
    out.compare = 'rounds';
    out.groups = got.map(x => ({ key: String(x.round), name: roundName(rounds.find(r => r.n === x.round)), n: x.view.n, view: { ...x.view, questions: Object.fromEntries(Object.entries(x.view.questions).filter(([id]) => x.sigs[id] === main.sigs[id])) } }));
    for (const id of Object.keys(main.sigs)) { const no = got.filter(x => x.sigs[id] !== main.sigs[id]).map(x => x.round); if (no.length) out.changed[id] = no; }
    // A score is only the same thing when every question that makes it is.
    const mark = x => JSON.stringify([questionsOf(x.form).filter(q => pointsOf(q).length).map(q => [q.id, x.sigs[q.id], pointsOf(q)]), x.form.score?.profiles.map(p => [p.from, p.to]) ?? null]);
    const no = got.filter(x => mark(x) !== mark(main)).map(x => x.round);
    if (no.length) { out.changed.score = no; out.groups = out.groups.map(g => (no.includes(Number(g.key)) ? { ...g, view: { ...g.view, score: undefined } } : g)); }
  } else if (by) {
    if (!split?.view?.groups?.length) return { ...out, compare: split?.why ?? 'none' };
    out.compare = 'parts'; out.hidden = split.view.hidden === true; out.from = splitQuestion(split.form, by)?.q.prompt ?? '';
    out.groups = split.view.groups.map(g => ({ key: g.key, name: partName(split.form, by, g.key, names), n: g.n, view: g }));
  }
  return out;
}

// ------------------------------------------------------------------ for somebody it is shared with

/** The questions as a dashboard needs them: no points, no rules, no pictures, and only those that are on it. */
export function boardForm(def, ids) {
  const has = q => ids.has(q.id);
  return {
    v: 1, intro: '', layout: 'one', anonymous: def.anonymous, ...(def.colour ? { colour: def.colour } : {}), end: { title: '', text: '' },
    sections: [{ id: 's', title: '', text: '', questions: questionsOf(def).filter(has).map(({ id, type, prompt, options, max, low, high, rows, other, unit }) => ({ id, type, prompt, ...(options ? { options } : {}), ...(max ? { max } : {}), ...(low ? { low } : {}), ...(high ? { high } : {}), ...(rows ? { rows } : {}), ...(other ? { other } : {}), ...(unit ? { unit } : {}) })) }],
    ...(def.score?.on && ids.has('score') ? { score: { on: true, show: false, profiles: def.score.profiles.map(p => ({ ...p, text: '' })) } } : {}),
  };
}
const FEW = { few: true };
/** One view for other eyes: only the questions on the dashboard, words only when the maker said so, and nothing about fewer
 *  than five people, whether the survey is anonymous or not. */
export function sharedView(view, ids, words) {
  if (!view || view.n < FEWEST) return null;
  const one = r => {
    if (r.few || r.self || r.together) return r;
    if (r.n !== undefined && r.n > 0 && r.n < FEWEST) return FEW;
    const { texts, other, more, from: _from, otherFrom: _otherFrom, min: _min, max: _max, asked: _asked, themes, ...rest } = r, folded = themes && foldThemes(themes);
    return { ...rest, ...(r.rows ? { rows: r.rows.map(one) } : {}), ...(words && texts ? { texts } : {}), ...(words && other ? { other } : {}), ...(words && more ? { more } : {}), ...(!words && texts ? { kept: true } : {}), ...(folded ? { themes: { ...folded, list: folded.list.map(({ texts: said, ...t }) => (words ? { ...t, texts: said } : t)) } } : {}) };
  };
  return { ...view, questions: Object.fromEntries(Object.entries(view.questions).filter(([id]) => ids.has(id)).map(([id, r]) => [id, one(r)])), ...(view.score && ids.has('score') ? { score: view.score.n < FEWEST && view.score.n > 0 ? FEW : view.score } : { score: undefined }) };
}
