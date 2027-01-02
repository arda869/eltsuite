// The owner's Google sheet, in plain code: what is in its rows, what changed since last time, and what may be written.
// Nothing here talks to Google or to the database. The rules the owner set:
//   Reading   the sheet's Jyutping and English win over AI's; a row taken out is marked in the app, never deleted.
//   Writing   only empty cells, and cells that still hold exactly what we wrote there. Rows are never deleted or moved.
import { bareText, hasHan, isJyutping, pairUp, syllablesOf, tidyJyutping } from './jyutping.js';
import { bothLevel, didWords, LEVELS, levelOf, sayLevel } from './levels.js';
import { hardForms, KIND_WORDS, KINDS, levelIn as numberLevel, rangeWords } from './numbers.js';
import { soundWords } from './sounds.js';

const words = v => String(v ?? '').replace(/\s+/g, ' ').trim();
const small = v => words(v).toLowerCase();
export const blank = v => v === undefined || v === null || v === '';

/* ---- Where things are ------------------------------------------------------------------------------------------- */
export const THREE = ['cantonese', 'jyutping', 'english'];
/** Our own columns, in the order they are added: a new one goes last, so that none of the others moves. Tags and Characters are shared with the owner; the rest only we fill. */
export const OURS = { tags: 'Tags', characters: 'Characters', known: 'How well I know it', last: 'Last practised', next: 'Next practice', times: 'Times practised', clear: 'Clear out of last 5', trouble: 'Trouble with', reading: 'Reading the characters', saying: 'Saying it', hearing: 'Following it by ear', replies: 'Replies people give', used: 'Used with someone' };
const SHARED = ['tags', 'characters'], PROGRESS = Object.keys(OURS).filter(k => !SHARED.includes(k)), DATES = ['last', 'next'];

export function linkParts(link) {
  const m = /^\s*(?:https?:\/\/docs\.google\.com\/spreadsheets\/(?:u\/\d+\/)?d\/)([A-Za-z0-9_-]{20,120})(?:[/?#]|\s*$)/.exec(String(link ?? ''));
  const tab = /[#&?]gid=(\d{1,12})/.exec(String(link ?? ''));
  return m ? { id: m[1], tab: tab ? Number(tab[1]) : null } : null;
}
/** The three columns, by their headings. null for one that isn't there. */
export const guessColumns = head => Object.fromEntries(THREE.map(k => { const at = head.findIndex(h => small(h) === k); return [k, at < 0 ? null : at]; }));
/** Every column now: the three by the headings they had when the sheet was linked, ours by our own. A column that moved is found again. */
export function findColumns(head, { columns = {}, heads = {} } = {}) {
  const at = (name, before) => { if (!small(name)) return null; if (small(head[before]) === small(name)) return before; const i = head.findIndex(h => small(h) === small(name)); return i < 0 ? null : i; };
  return { ...Object.fromEntries(THREE.map(k => [k, columns[k] === null || columns[k] === undefined ? null : at(heads[k] ?? k, columns[k])])), ...Object.fromEntries(Object.entries(OURS).map(([k, name]) => [k, at(name)])) };
}

/* ---- Reading ---------------------------------------------------------------------------------------------------- */
export const tagsIn = cell => [...new Set(String(cell ?? '').split(/[,;，；、\n]/).map(words).filter(Boolean).map(t => t.slice(0, 40)))].slice(0, 12);
const learnIn = cell => /^(y|yes|true|x|✓|✔|1|是)$/i.test(words(cell));
export const learnCell = learn => (learn ? 'yes' : '');

/** The rows with a phrase in them. `odd`: rows we can't use, with what is the matter. */
export function rowsIn(values, at) {
  const rows = [], odd = [];
  values.slice(1).forEach((cells, k) => {
    const n = k + 2, cell = key => (at[key] === null ? '' : words(cells[at[key]])), text = cell('cantonese').slice(0, 200);
    if (!text) return;
    if (!hasHan(text)) { odd.push({ n, what: 'cantonese' }); return; }
    const typed = cell('jyutping').slice(0, 400), tidy = tidyJyutping(typed), fits = typed && isJyutping(tidy) && pairUp(text, tidy).fits;
    if (typed && !fits) odd.push({ n, what: 'jyutping' });
    rows.push({ n, text, jyutping: fits ? tidy : '', typed, english: cell('english').slice(0, 300), tags: cell('tags'), learn: cell('characters') });
  });
  return { rows, odd };
}
/** Rows for the same phrase, together: the same characters, and no two Jyutping readings that differ. */
export function phrasesIn(rows) {
  const groups = [];
  for (const r of rows) {
    const same = groups.filter(g => g.key === bareText(r.text)), g = same.find(x => !r.jyutping || !x.jyutping || x.jyutping === r.jyutping);
    if (g) { g.rows.push(r); for (const k of ['jyutping', 'typed', 'english', 'tags', 'learn']) if (!g[k]) g[k] = r[k]; }
    else groups.push({ key: bareText(r.text), ...r, rows: [r] });
  }
  return groups;
}

const seenOf = g => ({ n: g.n, text: g.text, jyutping: g.typed, english: g.english, tags: g.tags, learn: g.learn, gone: false });
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
/**
 * What the sheet changes in the app. phrases: [{ id, ...document }].
 * → { add: [document], set: [{ id, fields }], gone: [id], links: Map(group → id or document), filling }
 */
export function mergeSheet(groups, phrases, { now, learn = false }) {
  const left = new Set(phrases), links = new Map(), add = [], set = [];
  const take = (g, p) => { links.set(g, p); left.delete(p); };
  const open = () => groups.filter(g => !links.has(g));
  const keys = p => [bareText(p.text), bareText(p.row?.text)].filter(Boolean), reads = (g, p) => !g.jyutping || !p.jyutping || tidyJyutping(p.jyutping) === g.jyutping;
  // The same characters, first with the same reading, then with any.
  for (const fits of [reads, () => true])
    for (const g of open()) { const p = [...left].find(x => keys(x).includes(g.key) && fits(g, x)); if (p) take(g, p); }
  // The characters themselves were changed in the sheet: the same row, with the same meaning or the same Jyutping as before.
  for (const g of open()) { const p = [...left].find(x => x.row && !x.row.gone && x.row.n === g.n && (g.english && g.english === x.row.english || g.typed && g.typed === x.row.jyutping)); if (p) take(g, p); }

  for (const g of groups) {
    const p = links.get(g), tags = tagsIn(g.tags);
    if (!p) {
      const ready = !!(g.jyutping && g.english);
      const doc = { text: g.text, jyutping: g.jyutping, english: g.english, note: '', typed: g.text, better: null, unsure: [], tags, tagsAt: now, learn: g.learn ? learnIn(g.learn) : learn, learnAt: now, own: { text: 'sheet', ...(g.jyutping ? { jyutping: 'sheet' } : {}), ...(g.english ? { english: 'sheet' } : {}) }, state: ready ? 'ready' : 'waiting', problem: '', row: { ...seenOf(g), added: false }, made: now, changed: now, tries: [] };
      add.push(doc); links.set(g, doc);
      continue;
    }
    const was = p.row, own = { ...p.own }, fields = {};
    // Other characters in the same row: the sheet is what the owner means now.
    if (was && bareText(g.text) !== bareText(p.text) && bareText(g.text) !== bareText(was.text)) {
      Object.assign(fields, { text: g.text, typed: g.text, jyutping: '', ...(own.note ? {} : { note: '' }), better: null, unsure: [] }); own.text = 'sheet'; delete own.jyutping;
      if (!g.english && own.english === 'sheet') { fields.english = ''; delete own.english; }
    }
    for (const k of ['jyutping', 'english']) {
      if (g[k] && own[k] !== 'hand') { own[k] = 'sheet'; if (p[k] !== g[k]) { fields[k] = g[k]; if (k === 'jyutping') fields.unsure = []; } else delete fields[k]; }
      else if (!g[k] && own[k] === 'sheet') delete own[k]; // emptied in the sheet: what is known stays, and AI may change it
    }
    // The latest change wins. A cell that is as we last saw it hasn't changed; one that has wins, because nobody knows when.
    if (g.tags !== (was?.tags ?? '') && !same(tags, p.tags ?? [])) Object.assign(fields, { tags, tagsAt: now });
    if (g.learn !== (was?.learn ?? '') && learnIn(g.learn) !== !!p.learn) Object.assign(fields, { learn: learnIn(g.learn), learnAt: now });
    const next = { ...p, ...fields }, waiting = !next.hidden && !(next.jyutping && next.english);
    if (waiting && p.state === 'ready') fields.state = 'waiting';
    if (!waiting && p.state !== 'ready') Object.assign(fields, { state: 'ready', problem: '' });
    if (!same(own, p.own ?? {})) fields.own = own;
    const edited = Object.keys(fields).length > 0, row = { added: false, ...(!was && p.adding ? { added: true, wrote: {}, writing: p.adding } : {}), ...was, ...seenOf(g) };
    if (!same(row, was)) fields.row = row;
    if (Object.keys(fields).length) set.push({ id: p.id, fields: { ...fields, ...(edited ? { changed: now } : {}) }, edited });
  }
  const gone = [...left].filter(p => p.row && !p.row.gone);
  for (const p of gone) set.push({ id: p.id, fields: { row: { ...p.row, gone: true } }, edited: false });
  return { add, set, gone: gone.map(p => p.id), links };
}

/* ---- Writing the list ------------------------------------------------------------------------------------------- */
const DAY = 86400e3;
/** A day as a sheet keeps it: days since 30 December 1899. */
export const daySerial = day => Math.round(Date.parse(`${day}T00:00:00Z`) / DAY) + 25569;
const parts = {};
/** A moment in the owner's own time zone: { day: 'YYYY-MM-DD', time: part of the day }. */
export function momentIn(at, zone) {
  let f; try { f = parts[zone] ??= new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); } catch { f = parts.UTC ??= new Intl.DateTimeFormat('en-CA', { timeZone: 'UTC', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
  const p = Object.fromEntries(f.formatToParts(at).map(x => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: (Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second)) / 86400 };
}

/** One try, in a word for each syllable that didn't come through. */
const troubles = t => [...(t.tones ?? []).map(x => ({ i: x.i, syllable: x.syllable, words: x.as ? `comes out like tone ${x.as}` : `tone ${x.tone ?? ''} isn’t clear`.replace('  ', ' ') })), ...(t.sounds ?? []).map(x => ({ i: x.i, all: soundWords(x) })), ...(t.missed ?? []).filter(i => !(t.sounds ?? []).some(x => x.i === i)).map(i => ({ i, words: 'isn’t clear' })), ...(t.stops ?? []).map(i => ({ i, stop: true, words: 'a pause after it' }))];
export function troubleWith(p) {
  const tries = (p.tries ?? []).slice(0, 5), all = syllablesOf(p.jyutping), count = new Map();
  for (const t of tries) for (const x of troubles(t)) { const key = x.all ?? `${x.syllable ?? all[x.i] ?? ''} ${x.words}`; count.set(key, (count.get(key) ?? 0) + 1); }
  return [...count].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} (${n} of ${tries.length})`).join('; ');
}
/** When the owner said it to somebody, the last time first: “3 times, last on 5 January 2027: She understood”. */
export function usedWords(p, zone) {
  const all = [...(p.used ?? [])].sort((a, b) => b.at - a.at); if (!all.length) return '';
  const note = words(all.find(u => u.note)?.note);
  return `${all.length === 1 ? 'Once, on' : `${all.length} times, last on`} ${dateWords(momentIn(all[0].at, zone).day)}${note ? `: ${note}` : ''}`;
}
const dateWords = day => new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(Date.parse(`${day}T00:00:00Z`));
/** What stands in our columns for a phrase. Empty for one that was never practised. */
export function progressOf(p, { say, hear, read, zone }) {
  const tries = (p.tries ?? []).slice(0, 5), last = Math.max(say?.last ?? 0, hear?.last ?? 0, read?.last ?? 0, tries[0]?.at ?? 0), day = at => (at ? daySerial(momentIn(at, zone).day) : ''), due = [say, hear].filter(x => x?.seen).map(x => x.due);
  return {
    known: say?.seen || hear?.seen || tries.length ? LEVELS[Math.max(1, bothLevel(say, hear))] : '', last: day(last), next: due.length ? day(Math.min(...due)) : '', times: (say?.seen || 0) + (hear?.seen || 0) || '',
    clear: tries.length ? `${tries.filter(t => t.clear).length} of ${tries.length}` : '', trouble: troubleWith(p), reading: read?.seen ? LEVELS[levelOf(read)] : '',
    saying: say?.seen || tries.length ? LEVELS[Math.max(1, sayLevel(say))] : '', hearing: hear?.seen ? LEVELS[levelOf(hear)] : '',
    replies: (p.replies ?? []).map(r => `${r.text} (${r.jyutping}): ${r.english}`).join('; '), used: usedWords(p, zone),
  };
}
/** Everything that is kept about one phrase's practice. */
const knownOf = (study, id) => ({ say: study.say?.[id], hear: study.hear?.[id], read: study.read?.[id] });

const cellOf = (v, key) => (v === '' ? {} : typeof v === 'number' ? { userEnteredValue: { numberValue: v }, ...(DATES.includes(key) ? { userEnteredFormat: { numberFormat: { type: 'DATE', pattern: 'd mmm yyyy' } } } : {}) } : { userEnteredValue: { stringValue: v } });
const FIELDS = 'userEnteredValue,userEnteredFormat.numberFormat';
const put = (tab, row, column, cells, fields = FIELDS) => ({ updateCells: { start: { sheetId: tab, rowIndex: row, columnIndex: column }, rows: [{ values: cells }], fields } });

/**
 * What to write into the list. values: every cell as it was entered (a formula as its words), so that a cell counts as empty
 * only when it is. → { requests, undo, rows, phrases: Map(id → { wrote, writing, seen }), heads }
 */
export function planList({ tab, grid, values, at, links, fresh, zone, study }) {
  const head = values[0] ?? [], requests = [], undo = [], saved = new Map(), columns = { ...at };
  const used = Math.max(head.length, ...values.map(r => { let n = r.length; while (n && blank(r[n - 1])) n--; return n; })), missing = Object.keys(OURS).filter(k => columns[k] === null);
  missing.forEach((k, i) => { columns[k] = used + i; });
  const need = used + missing.length, width = Math.max(grid.columns, need);
  if (need > grid.columns) requests.push({ appendDimension: { sheetId: tab, dimension: 'COLUMNS', length: need - grid.columns } });
  if (missing.length) { requests.push(put(tab, 0, used, missing.map(k => ({ userEnteredValue: { stringValue: OURS[k] }, userEnteredFormat: { textFormat: { bold: true } } })), 'userEnteredValue,userEnteredFormat.textFormat.bold')); }

  let rows = 0;
  for (const [g, p] of links) {
    if (p.hidden) continue;
    const progress = progressOf(p, { ...knownOf(study, p.id), zone }), wrote = p.row?.wrote ?? {}, writing = p.row?.writing ?? {}, before = {}, next = {}, seen = {};
    for (const r of g.rows) {
      const now = values[r.n - 1] ?? [], cells = new Map(), want = (key, v) => { const c = now[columns[key]] ?? ''; if (c !== v) cells.set(columns[key], { key, v, was: c }); };
      for (const key of PROGRESS) {
        const c = now[columns[key]] ?? '';
        // A cell is ours while it is empty or holds what we wrote there: this time or the time before, if that one was cut off.
        const mine = blank(c) || c === wrote[key] || c === writing[key];
        if (!mine) continue;
        before[key] = c; next[key] = progress[key]; want(key, progress[key]);
      }
      for (const [key, has] of [['jyutping', p.jyutping], ['english', p.english]]) if (columns[key] !== null && blank(now[columns[key]]) && has && p.state === 'ready') { want(key, has); seen[key] = has; }
      // Changed in the app since the sheet was last read: the cell still holds what we saw then.
      const tags = (p.tags ?? []).join(', '), learn = learnCell(p.learn);
      if (!same(tagsIn(now[columns.tags]), p.tags ?? [])) { want('tags', tags); seen.tags = tags; }
      if (learnIn(now[columns.characters]) !== !!p.learn) { want('characters', learn); seen.learn = learn; }
      if (!cells.size) continue;
      rows++;
      // Cells side by side go together.
      const order = [...cells.keys()].sort((a, b) => a - b);
      for (let i = 0; i < order.length;) {
        let j = i; while (order[j + 1] === order[j] + 1) j++;
        const run = order.slice(i, j + 1).map(c => cells.get(c));
        requests.push(put(tab, r.n - 1, order[i], run.map(x => cellOf(x.v, x.key)))); undo.push(put(tab, r.n - 1, order[i], run.map(x => cellOf(x.was, x.key)), 'userEnteredValue'));
        i = j + 1;
      }
    }
    saved.set(p.id, { wrote: before, writing: next, seen });
  }
  const added = fresh.filter(p => !p.hidden && p.state === 'ready' && hasHan(p.text) && p.jyutping && p.english);
  if (added.length && columns.cantonese !== null) {
    requests.push({ appendCells: { sheetId: tab, fields: FIELDS, rows: added.map(p => {
      const progress = progressOf(p, { ...knownOf(study, p.id), zone }), cells = Array.from({ length: width }, () => ({})), tags = (p.tags ?? []).join(', '), learn = learnCell(p.learn);
      const all = { cantonese: p.text, jyutping: p.jyutping, english: p.english, tags, characters: learn, ...progress };
      for (const [key, v] of Object.entries(all)) if (columns[key] !== null) cells[columns[key]] = cellOf(v, key);
      saved.set(p.id, { wrote: {}, writing: progress, seen: { text: p.text, jyutping: columns.jyutping === null ? '' : p.jyutping, english: columns.english === null ? '' : p.english, tags, learn }, added: true });
      return { values: cells };
    }) } });
  }
  return { requests, undo, rows: rows + added.length, saved, columns, added: added.length };
}

/* ---- The practice log ------------------------------------------------------------------------------------------- */
export const LOG = 'Practice log', PARTNER = 'For my AI partner', LOG_MOST = 50000; // rows, then a second log is started
export const LOG_HEAD = ['Date', 'Time', 'Session', 'Cantonese', 'Jyutping', 'English', 'What I did', 'Result', 'What was difficult', 'Seconds spent', 'How well I know it afterwards'];
const RESULT = { again: 'Not yet', nearly: 'Nearly', 'got it': 'Knew it', right: 'Right', wrong: 'Wrong', clear: 'Clear', 'some parts unclear': 'Some parts unclear', recorded: 'Recorded, not checked' };
const hardWords = h => (['sound', 'other'].includes(h.what) && h.as ? soundWords(h) : `${h.syllable ?? ''} ${{ tone: h.as ? `came out like tone ${h.as}` : 'tone wasn’t clear', sound: 'wasn’t clear', other: 'wasn’t clear', missing: 'wasn’t heard', stop: 'had a pause after it' }[h.what] ?? 'wasn’t clear'}`.trim());
export const resultWords = e => {
  const all = syllablesOf(e.jyutping).length, off = new Set((e.hard ?? []).filter(h => h.what !== 'stop').map(h => h.i)).size;
  return ['clear', 'some parts unclear'].includes(e.result) && all ? `${Math.max(0, all - off)} of ${all} syllables clear` : RESULT[e.result] ?? '';
};
const SIDE = { say: 'Saying: ', hear: 'Following by ear: ', read: 'Reading: ' };
const LOG_CELL = { date: 'd mmm yyyy', time: 'hh:mm' };
export function logRow(e, session) {
  const { day, time } = momentIn(Number(e.at) || 0, e.zone), t = Number(e.times) > 1 ? ` ${Math.round(e.times)} times` : '', v = s => (s === '' || s === undefined ? {} : { userEnteredValue: typeof s === 'number' ? { numberValue: s } : { stringValue: String(s) } });
  const as = (n, type, pattern) => ({ userEnteredValue: { numberValue: n }, userEnteredFormat: { numberFormat: { type, pattern } } });
  return { values: [as(daySerial(day), 'DATE', LOG_CELL.date), as(time, 'TIME', LOG_CELL.time), v(session), v(words(e.text)), v(words(e.jyutping)), v(words(e.english)), v(didWords(e) + t), v(resultWords(e)), v(e.number?.given ? `I heard ${words(e.number.given)}` : (e.hard ?? []).map(hardWords).slice(0, 6).join('; ')), v(Math.max(0, Math.round(Number(e.seconds) || 0))), v(e.phrase && Number.isInteger(e.level) ? (SIDE[e.side ?? (e.read ? 'read' : '')] ?? '') + (LEVELS[e.level] ?? '') : '')] };
}
export const logHead = () => ({ values: LOG_HEAD.map(h => ({ userEnteredValue: { stringValue: h }, userEnteredFormat: { textFormat: { bold: true } } })) });

/* ---- For my AI partner ------------------------------------------------------------------------------------------ */
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const long = secs => { const m = Math.round(secs / 60); return m < 1 ? 'less than a minute' : m < 60 ? many(m, 'minute') : `${many(Math.floor(m / 60), 'hour')}${m % 60 ? ` ${many(m % 60, 'minute')}` : ''}`; };
const show = p => `${p.text} (${p.jyutping}): ${p.english}`, when = p => { const notes = [p.mine, p.note].map(words).filter(Boolean).map(n => (/[.?。？]$/.test(n) ? n : n + '.')); return notes.length ? `${/[.?)]$/.test(p.english) ? '' : '.'} ${notes.join(' ')}` : ''; };
/** What was done since `from`, from the app's own record. */
export function sumUp(events, from) {
  const all = events.filter(e => e.at >= from), done = all.filter(e => e.phrase || e.did === 'number'), kinds = new Map(), levels = new Map();
  // A finished session's own line holds the same seconds again, so only the lines of phrases and visits are added up.
  const seconds = all.filter(e => e.did !== 'session').reduce((n, e) => n + (Number(e.seconds) || 0), 0);
  for (const e of done) { const w = didWords(e); kinds.set(w, (kinds.get(w) ?? 0) + (Number(e.times) || 1)); }
  for (const e of done.filter(e => e.phrase).sort((a, b) => a.at - b.at)) if (Number.isInteger(e.level) && !e.read && e.side !== 'read') { const key = `${e.phrase} ${e.reply ?? ''} ${e.side ?? ''}`, l = levels.get(key); if (l) l.to = e.level; else levels.set(key, { from: e.level, to: e.level, e }); }
  const moved = way => [...levels.values()].filter(l => Math.sign(l.to - l.from) === way).map(l => `${l.e.text} (${{ say: 'saying, ', hear: 'following by ear, ' }[l.e.side] ?? ''}${LEVELS[l.from]} to ${LEVELS[l.to]})`);
  return { seconds, sessions: new Set(done.map(e => e.session)).size, days: new Set(done.map(e => momentIn(e.at, e.zone).day)).size, phrases: new Set(done.map(e => e.phrase).filter(Boolean)).size, kinds: [...kinds].sort((a, b) => b[1] - a[1]), better: moved(1), worse: moved(-1) };
}
const some = (list, n = 8) => list.slice(0, n).join('; ') + (list.length > n ? `; and ${list.length - n} more` : '');
/** The page for an AI the owner talks with, line by line. Every figure comes from the app's own record. */
export function partnerLines({ phrases, study, events, zone, now, log, most = 25 }) {
  const list = phrases.filter(p => !p.hidden && !p.row?.gone && p.text && p.jyutping), last = (k, p) => study[k]?.[p.id]?.last ?? 0;
  const says = p => Math.max(p.tries?.length ? 1 : 0, sayLevel(study.say?.[p.id])), hears = p => levelOf(study.hear?.[p.id]), at = (level, n) => list.filter(p => level(p) === n);
  const can = [...at(says, 3), ...at(says, 2)], learning = at(says, 1).sort((a, b) => Math.max(last('say', b), b.tries?.[0]?.at ?? 0) - Math.max(last('say', a), a.tries?.[0]?.at ?? 0)), follow = list.filter(p => hears(p) >= 2 && says(p) < 2), split = level => `${at(level, 3).length} well known, ${at(level, 2).length} known, ${at(level, 1).length} learning, ${at(level, 0).length} not practised yet`;
  const marked = list.filter(p => p.learn), { day, time } = momentIn(now, zone), clock = `${String(Math.floor(time * 24 + 1e-9)).padStart(2, '0')}:${String(Math.floor((time * 1440 + 1e-6) % 60)).padStart(2, '0')}`;
  const tones = new Map(), sounds = new Map(), unclear = new Map();
  for (const p of list) for (const t of (p.tries ?? []).slice(0, 5)) {
    for (const x of t.tones ?? []) { const tone = x.tone ?? Number(String(x.syllable ?? '').at(-1)), key = `Tone ${tone}${x.as ? ` often comes out like tone ${x.as}` : ' isn’t clear yet'}`, o = tones.get(key) ?? { n: 0, like: new Set() }; o.n++; o.like.add(`${x.syllable} in ${p.text}`); tones.set(key, o); }
    for (const x of t.sounds ?? []) { const key = soundWords(x), o = sounds.get(key) ?? { n: 0, like: new Set() }; o.n++; o.like.add(p.text); sounds.set(key, o); }
    for (const i of (t.missed ?? []).filter(i => !(t.sounds ?? []).some(x => x.i === i))) { const s = syllablesOf(p.jyutping)[i]; if (s) { const o = unclear.get(s) ?? { n: 0, like: new Set() }; o.n++; o.like.add(p.text); unclear.set(s, o); } }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1].n - a[1].n).slice(0, n), hard = list.filter(p => troubleWith(p)).sort((a, b) => (a.tries.filter(t => t.clear).length / a.tries.length) - (b.tries.filter(t => t.clear).length / b.tries.length));
  const date = dateWords(day), used = list.filter(p => p.used?.length).sort((a, b) => Math.max(...b.used.map(u => u.at)) - Math.max(...a.used.map(u => u.at))), answered = [...can, ...learning].filter(p => p.replies?.length);
  const numbers = study.numbers ?? {}, hardNow = hardForms(numbers), kinds = KINDS.filter(k => numbers.kinds?.[k]?.seen), missed = [...new Set(events.filter(e => e.did === 'number' && e.result === 'wrong' && e.at > now - 30 * DAY).sort((a, b) => b.at - a.at).map(e => `${e.english} (${e.jyutping})${e.number?.given ? `, which I took for ${e.number.given}` : ''}`))];
  const spell = (name, days) => {
    const s = sumUp(events, now - days * DAY);
    return ['', name, ...(s.kinds.length ? [`${long(s.seconds)} in ${many(s.sessions, 'session')} on ${many(s.days, 'day')}${s.phrases ? `, with ${many(s.phrases, 'phrase')}` : ''}.`, `What I did: ${s.kinds.map(([k, n]) => `${k}, ${n === 1 ? 'once' : `${n} times`}`).join('; ')}.`, ...(s.better.length ? [`Got better: ${some(s.better)}.`] : []), ...(s.worse.length ? [`Got harder: ${some(s.worse)}.`] : [])] : ['No practice.'])];
  };
  return [
    'For my AI partner', `Updated ${date} at ${clock} (${zone}). ELT Suite writes column A again after each practice. Anything in other columns stays.`,
    '', 'About me', 'I’m learning to speak Hong Kong Cantonese. I speak and listen first. I don’t write.', 'Use spoken Cantonese, not formal written Chinese. Give Jyutping with tone numbers and the meaning in English.',
    marked.length ? `I learn to recognise characters only as whole chunks, and only for these phrases: ${some(marked.map(p => p.text), 30)}.` : 'I’m not learning to read characters now, so always give Jyutping.',
    '', 'How to practise with me',
    'Use the phrases I can say as often as you like, and build on them.',
    'For a phrase I’m learning to say, set up a real situation in which I need it. Don’t say the phrase first. Wait and give me time.',
    'Say the phrases I can follow in your own turns, and see whether I understand without English.',
    'Correct one thing at a time: the one that most gets in the way. Say it once, then let me try again.',
    'Add only one or two new words at a time.',
    '', 'Where I am', `${many(list.length, 'phrase')} in my list.`, `Saying them: ${split(says)}.`, `Following them by ear: ${split(hears)}.`,
    ...(can.length ? ['', 'What I can say', ...can.slice(0, most).map(show)] : []),
    ...(follow.length ? ['', 'What I can follow by ear but not say well yet', ...follow.slice(0, most).map(show)] : []),
    ...(learning.length ? ['', 'What I’m learning to say now', ...learning.slice(0, most).map(p => show(p) + when(p))] : []),
    ...(tones.size + sounds.size + unclear.size + hard.length ? ['', 'What gives me trouble', ...top(tones, 5).map(([k, o]) => `${k}: ${some([...o.like], 3)}.`), ...top(sounds, 5).map(([k, o]) => `${k[0].toUpperCase()}${k.slice(1)}, in ${some([...o.like], 3)}.`), ...top(unclear, 5).map(([s, o]) => `${s} isn’t clear yet, for example in ${some([...o.like], 3)}.`), ...hard.slice(0, 10).map(p => `${p.text} (${p.jyutping}): ${troubleWith(p)}`)] : []),
    ...(used.length ? ['', 'What I have said to somebody', 'I said these to real people. Help me use them again, in other situations.', ...used.slice(0, most).map(p => `${p.text} (${p.jyutping}): ${usedWords(p, zone)}`)] : []),
    ...(answered.length ? ['', 'What people say back to me', 'After I say one of these, answer as a person in Hong Kong would, in Cantonese only. See whether I followed it, and let me say something back.', ...answered.slice(0, most).map(p => `${p.text} (${p.jyutping}): ${p.replies.map(r => `${r.text} (${r.jyutping}), ${r.english}`).join('; ')}`)] : []),
    ...(kinds.length ? ['', 'Numbers I hear', `What I can follow now: ${kinds.map(k => `${KIND_WORDS[k].toLowerCase()} ${rangeWords(k, numberLevel(numbers, k))}`).join('; ')}.`, ...(hardNow.length ? [`Hard for me: ${hardNow.slice(0, 5).map(h => h.words).join('; ')}.`] : []), ...(missed.length ? [`Missed lately: ${some(missed, 6)}.`] : []), 'Put prices, times and numbers in what you say, and ask me what I heard.'] : []),
    ...spell('The last 7 days', 7), ...spell('The last 30 days', 30),
    '', 'The practice log', `The tab “${log}” has one line for everything I do, the newest at the end.`, `Its columns are: ${LOG_HEAD.join(', ')}.`, 'A session is one sitting. Seconds count only while I’m really practising. Lines with no phrase are visits to the app and finished sessions.', 'In my list, an empty “How well I know it” means I haven’t practised that phrase yet. “Saying it” and “Following it by ear” have their own levels, and “How well I know it” is the lower of the two.',
  ];
}
