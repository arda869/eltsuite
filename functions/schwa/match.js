// Matches a question to what Schwa knows: the written answers (answers.js) and an entry for each thing in the app
// (known.js). The app uses it on the teacher's own device, where a sure match is answered at once and nothing is sent;
// the server uses it to choose the facts a model may answer from. It never decides that a question isn't about ELT Suite.
import { ANSWERS } from './answers.js';
import { KNOWN } from './known.js';
import { SHORT } from './short.js';

const STOP = new Set('a an the is are was be been am i you he she it we they me my your our their her his him this that these those do does did can could will would should may might must to of in on at for from with by as if and or but yes so what where when why how which there here have has had get got put please pls help want need like some any all just about into out up down over then than us its ive im id tell show know way thing things something someone one use using used make makes making made go going possible anyone hi hello thanks thank mr ms suite elt s t u ur give gives giving set sets setting see let whats wheres hows theres'.split(' '));
// Said as two or more words, meant as one.
const JOINED = [
  // The teacher’s own name, never a learner’s, a class’s or a file’s: “my name”, “the name my learners see”.
  [/\bmy\s+((own|display|full|real|first|last|profile|teacher)\s+)*name\b|\b(the\s+)?name\s+((that|which|do)\s+)?((my|the|our)\s+)?(learner|student|pupil|kid|child)(s|ren)?\s+(can\s+)?(see|call\s+me)(\s+(me\s+as|for\s+me))?\b|\bmy\s+picture\s+or\s+name\b/g, (m) => (/picture/.test(m) ? ' picture myname ' : ' myname ')],
  // The order of these words matters: “what learners see” is As a learner, “get learners to see this” isn’t, and “see an answer” isn’t showing one.
  [/\b(get|let|have|help|make|how\s+(do|can|will))\s+((my|the|a|all|our)\s+)*(learner|student|pupil|kid|child)(s|ren)?\s+(to\s+)?(see|find|open|get|have)\s+(this|it|that|((the|my|a|this)\s+)?lesson)\b/g, ' forlearners '],
  [/^\W*((how|where)\s+(do|can)\s+i\s+|can\s+i\s+|i\s+want\s+to\s+)?(see|find|read|look\s+at)\s+((an?|the|my|their|all)\s+)*((learner|student|pupil)s?\s+)?answers?\W*$/g, ' theiranswers '],
  [/\b(gap|blank)[\s-]*fill(s|ed|ing)?\b|\bfill(ing)?[\s-]*in[\s-]*the[\s-]*(gaps?|blanks?)\b/g, ' gapfill '], [/\bword[\s-]*search(es)?\b/g, ' wordsearch '], [/\bmulti(ple)?[\s-]*choi[cs]es?\b|\bmcqs?\b/g, ' multiplechoice '], [/\btrue[\s/-]*(or[\s-]*)?false\b|\bt\/f\b/g, ' truefalse '], [/\b(log|sign)(ging|ing)?[\s-]*(in|on)\b|\blogin\b/g, ' signin '], [/\b(log|sign)(ging|ing)?[\s-]*(out|off)\b|\blogout\b/g, ' signout '], [/\bfull[\s-]*screen\b/g, ' fullscreen '], [/\bflash[\s-]*cards?\b/g, ' flashcard '], [/\btime[\s-]*lines?\b/g, ' timeline '], [/\bmini[\s-]*games?\b/g, ' minigame '], [/\bhand(ed|ing|s)?[\s-]*in\b/g, ' handin '], [/\bpower[\s-]*points?\b/g, ' powerpoint '], [/\bself[\s-]*practi[cs]e\b/g, ' homework '], [/\bwhite[\s-]*boards?\b/g, ' whiteboard '], [/\bbreak[\s-]*out( rooms?)?\b/g, ' breakout '], [/\be[\s-]?mails?\b/g, ' email '], [/\bco[\s-]*teach(er|ers|ing)\b/g, ' coteacher '], [/\brole[\s-]*plays?\b/g, ' roleplay '], [/\bmind[\s-]*maps?\b/g, ' mindmap '], [/\bflow[\s-]*charts?\b/g, ' flowchart '], [/\bcross[\s-]*words?\b/g, ' crossword '], [/\bvideo[\s-]*calls?\b/g, ' videocall '], [/\bface[\s-]*(to|2)[\s-]*face\b|\bf2f\b/g, ' facetoface '], [/\bdue[\s-]*dates?\b/g, ' duedate '], [/\bfind and replace\b/g, ' findreplace '], [/\bword[\s-]*(files?|doc(ument)?s?)\b/g, ' wordfile '], [/\bdeleted\b/g, ' wasdeleted '], [/\bby (mistake|accident)\b|\baccidentall?y\b/g, ' bymistake ']];
// Other words teachers use for ours.
const SAME = Object.fromEntries(Object.entries({
  type: 'kind kinds types sort', find: 'finding locate', not: 'no cant cannot dont doesnt isnt didnt wont never without nobody', learner: 'student students pupil pupils kid kids child children studnet studnets learners', colleague: 'teacher teachers colleagues', picture: 'photo photos image images pic pics pictures',
  sound: 'audio mp3 sounds', calendar: 'timetable schedule', delete: 'remove erase deleting', bin: 'trash', copy: 'duplicate', homework: 'assignment assignments hw', attendance: 'register roll', result: 'marks scores grades score grade gradebook',
  word: 'vocab vocabulary', task: 'exercise exercises question questions activity activities', document: 'doc docs', powerpoint: 'slides slide ppt pptx', group: 'team teams pair pairs groups', easier: 'simpler simplify easy weaker', offline: 'wifi internet',
  phonemic: 'phonetic phonetics ipa phoneme', microphone: 'mic', share: 'send', print: 'handout photocopy printing printer', announcement: 'notice', dark: 'night', signin: 'login', youtube: 'yt', mobile: 'phone phones smartphone', tablet: 'ipad', wordfile: 'docx', organisation: 'organization school', colour: 'color', wheel: 'spinner', mute: 'silence', bigger: 'larger enlarge big', restore: 'recover undelete', permanent: 'forever', exam: 'test assessment', categorise: 'categories category', gapfill: 'cloze gaps blanks', plan: 'planning', stopwatch: 'countdown', hidden: 'invisible',
}).flatMap(([to, from]) => from.split(' ').map((w) => [w, to])));
export const stem = (w) => (w.length > 4 ? w.replace(/ies$/, 'y').replace(/(ing|ed|es|s)$/, '').replace(/e$/, '').replace(/([^aeiouls])\1$/, '$1') : w.length > 3 ? w.replace(/s$/, '') : w);
const word = (w) => stem(SAME[w] ?? SAME[w.replace(/s$/, '')] ?? w);
const plainText = (t) => t.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '').replace(/[’'‘`]/g, '');
export const wordsOf = (t) => { let s = plainText(t); for (const [from, to] of JOINED) s = s.replace(from, to); return s.split(/[^\p{L}\p{N}]+/u).filter((w) => w && !STOP.has(w)).map(word); };

const count = (rows, of) => { const n = new Map(); for (const r of rows) for (const w of of(r)) n.set(w, (n.get(w) ?? 0) + 1); return n; };
const rowOf = (e, written) => ({ e, written, own: new Set(wordsOf(written ? e.q : e.name)), keys: new Set(wordsOf(e.keys)), text: new Set(wordsOf(`${e.a} ${e.more ?? ''}`)), phrases: (written ? (SHORT[e.id] ?? '').split(',') : [e.name, ...e.keys.split(',')]).map((k) => [...new Set(wordsOf(k))].sort().join(' ')).filter(Boolean) });
const ROWS = [...ANSWERS.map((a) => rowOf(a, true)), ...KNOWN.map((e) => rowOf(e, false))];
const inHow = count(ROWS, (r) => new Set([...r.own, ...r.keys]));
const TEXT = count(ROWS, (r) => r.text);
const COMMON = new Set(wordsOf('add new day night long good best write read talk time work open start change people words page app class lesson task learner who not find type'));
const rare = (w) => Math.log(1 + ROWS.length / (inHow.get(w) ?? (TEXT.has(w) ? 40 : 4))) * (COMMON.has(w) ? 0.35 : 1);
const knows = (w) => inHow.has(w) || TEXT.has(w);

// One slip of the finger is forgiven in a word nobody here has: “simbols”, “studnet”, “croswords”.
const LONG = [...inHow.keys()].filter((w) => w.length > 4);
const near1 = (a, b) => {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
};
const fix = (w) => (w.length < 5 || knows(w) ? w : LONG.find((x) => x[0] === w[0] && near1(w, x)) ?? w);
const said = (question) => [...new Set(wordsOf(question).map(fix))];
const line = (t) => plainText(t).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// A written answer comes before an entry with the same question.
const EXACT = new Map([...ROWS].reverse().map((r) => [line(r.e.q), r.e]));

/** Everything Schwa knows, the nearest to the question first. */
function rank(ws) {
  const whole = ws.reduce((n, w) => n + (knows(w) ? rare(w) : 3), 0) || 1, key = [...ws].sort().join(' ');
  const wantsKey = ws.includes('shortcut') || ws.includes('hotkey') || ws.includes('key');
  return ROWS.map((r) => {
    const hit = ws.reduce((n, w) => n + rare(w) * (r.own.has(w) ? 1.2 : r.keys.has(w) ? 1 : r.text.has(w) ? 0.45 : 0), 0);
    const mine = [...r.own].reduce((n, w) => n + rare(w), 0) || 1, met = ws.reduce((n, w) => n + (r.own.has(w) ? rare(w) : 0), 0);
    const all = ws.every((w) => r.own.has(w) || r.keys.has(w) || r.text.has(w));
    // The thing's own name, or a teacher's whole word for it, and nothing else asked.
    const named = r.phrases.includes(key) ? (r.written ? 0.6 : r.phrases[0] === key ? 0.5 : 0.25) : 0;
    const off = (r.e.id.startsWith('key:') && !wantsKey) || (r.e.id === 'import:kinds' && !ws.includes('import')) ? 0.5 : 0;
    return { r, all, named, met: met / mine, share: hit / whole, score: hit / whole + 0.35 * (met / mine) + named + (r.written ? 0.06 : 0) - off };
  }).sort((x, y) => y.score - x.score);
}
/** A written answer that covers the whole question comes before the bare entry of a button for the same thing. */
function settle(rows) {
  const top = rows[0];
  if (!top || top.r.written || (top.named >= 0.5 && /^(add|app):/.test(top.r.e.id) && !rows.some((x) => x.r.written && x.named))) return rows;
  const own = rows.find((x) => x.r.written && x.named) ?? rows.find((x) => x.r.written && x.all && x.met >= 0.6 && x.share >= 0.85);
  // What is left of the lead is how far it is from the other written answers.
  return own ? [own, ...rows.filter((x) => x !== own && x.r.written)] : rows;
}
/** For the measure script: what the two nearest were. */
export const look = (question) => settle(rank(said(question))).slice(0, 3).map((r) => `${r.r.e.id} ${r.all ? '' : 'part '}${r.share.toFixed(2)}/${r.score.toFixed(2)}`).join(', ');
// A question that leans on the one before it: “and on paper?”, “how do I delete it?”, “why?”.
const LEANS = /^(and|but|or|also|so|then|ok|okay|what about|how about|why|why not|really|is that|are they|which one)\b|\b(it|its|them|that|this|those|these|there|one)\b/i;
export const leans = (question) => LEANS.test(question.trim()) || said(question).length === 0;

/**
 * On the device: the answer when one is sure, else the nearest few. `after`: there was a question before this one, so
 * one that leans on it is for the server.
 */
export function match(question, { after = false } = {}) {
  const exact = EXACT.get(line(question));
  if (exact) return { kind: 'answer', answer: exact };
  const ws = said(question), rows = ws.length ? rank(ws) : [];
  const near = rows.filter((r) => r.share >= 0.3 && !r.r.e.id.startsWith('key:') && (r.r.written || EXACT.get(line(r.r.e.q)) === r.r.e || !rows.some((x) => x.r.written && x.r.e.q === r.r.e.q))).slice(0, 3).map((r) => r.r.e);
  const [first, second] = settle(rows), ask = { kind: 'near', near };
  if (!first || (!first.all && !first.named) || (after && leans(question))) return ask;
  // Who, why and when ask for more than the name of a button.
  if (!first.r.written && /^(who|why|when|which|does|do|did|is it|are|can (they|my|parents|learners|students))\b/i.test(question.trim())) return ask;
  const gap = first.score - second.score;
  const same = second && first.r.e.name && first.r.e.name === second.r.e.name; // one name in two places: either is right
  const sure = first.r.written ? (first.named > 0 && gap >= 0.02) || first.met >= 0.5 && ((first.share >= 0.72 && gap >= 0.1) || (first.share >= 0.95 && gap >= 0.04)) : first.named > 0 && (same || gap >= 0.05) || (first.met === 1 && first.share >= 1 && gap >= 0.12);
  return sure ? { kind: 'answer', answer: first.r.e } : ask;
}

/** On the server: the entries nearest to the question, for the model to answer from. `before`: the question before. */
export function facts(question, before = '', most = 40) {
  const ws = said(question), old = before ? said(before) : [], out = rank(ws).filter((r) => r.score > 0);
  if (!old.length) return out.slice(0, most).map((r) => r.r.e);
  const both = rank([...new Set([...ws, ...old])]).filter((r) => r.score > 0), ids = new Set(), list = [];
  for (let i = 0; list.length < most && (i < out.length || i < both.length); i++) for (const x of [both[i], out[i]]) if (x && !ids.has(x.r.e.id) && list.length < most) { ids.add(x.r.e.id); list.push(x.r.e); }
  return list;
}
/** The questions most like an answer, for the quiet rows under it: for a thing to add, near things of its group, or none; else answers about the same thing. */
const PLAIN = new Set(['add', 'box', 'grid', 'chart', 'picture', 'break', 'board', 'secret', 'communicativ', 'card', 'tim', 'game', 'text', 'word', 'reading', 'form', 'chang', 'show', 'see', 'open', 'work', 'find', 'lesson', 'learner', 'task', 'clas', 'question', 'not', 'colleagu']);
const groupOf = (e) => e.more?.match(/^In the group [^.]+\./)?.[0];
export function related(id, most = 2) {
  const me = ROWS.find((r) => r.e.id === id);
  if (!me) return [];
  const group = groupOf(me.e), of = (r, w) => (r.own.has(w) ? 1 : r.keys.has(w) ? 0.4 : 0), key = me.e.show.join('|');
  const pool = group ? ROWS.filter((r) => groupOf(r.e) === group && !r.e.id.includes('/')) : ROWS.filter((r) => r.written);
  return pool.filter((r) => r.e.id !== id && (group ? !id.startsWith(r.e.id + '/') : true)).map((r) => {
    // Two things of one group are near when they share a word of their names, or two words teachers use for both.
    const shared = [...new Set([...me.own, ...(group ? me.keys : [])])].filter((w) => !PLAIN.has(w)).reduce((t, w) => t + (group ? (r.own.has(w) ? 2 : r.keys.has(w) ? (me.own.has(w) ? 2 : 1) : 0) : r.own.has(w) ? 2 : 0), 0) > 1;
    const n = [...new Set([...me.own, ...me.keys])].reduce((t, w) => t + (PLAIN.has(w) ? 0.1 : 1) * rare(w) * of(me, w) * of(r, w), 0);
    return { e: r.e, n: (shared || (!group && key.startsWith('@') && r.e.show.slice(0, 2).join('|') === me.e.show.slice(0, 2).join('|')) ? n + 0.01 : 0) / Math.sqrt(r.own.size + r.keys.size) };
  }).filter((r) => r.n > 0).sort((x, y) => y.n - x.n).slice(0, most).map((r) => r.e);
}
