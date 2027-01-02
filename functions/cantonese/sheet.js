// The owner's own list of phrases in a Google sheet: read into the app, and the practice written back (sheet-core.js has
// the rules). The app's own record is always written first and is the truth; the sheet is filled from it, and whatever
// couldn't be written is written next time.
//
// Exactly once: the lines of the practice log and a mark with the batch's own number go to Google in one request, which
// is done whole or not at all. When an answer is lost, the mark says next time whether those lines are in.
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { bareText, hasHan } from './jyutping.js';
import { sayingFrom, sayingsOf } from './levels.js';
import { say, useOne } from './owner.js';
import { cellsOf, change, fileOf, mayWrite, quotedRange, serviceEmail, topOf } from './sheet-google.js';
import { findColumns, guessColumns, LOG, LOG_HEAD, LOG_MOST, logHead, logRow, linkParts, mergeSheet, PARTNER, partnerLines, phrasesIn, planList, rowsIn, THREE } from './sheet-core.js';

const KEY = 'eltsuite-cantonese', BATCH = 'eltsuite-cantonese-batch', MOST_ROWS = 5000, MOST_LINES = 1000, DAY = 86400e3;
const READ_ONLY = 'We can read this sheet but not write in it. Share it with our address as Editor to keep your progress there.';
const zoneOf = z => { try { new Intl.DateTimeFormat('en-GB', { timeZone: z }); return typeof z === 'string' && z ? z : 'UTC'; } catch { return 'UTC'; } };
const tabsOf = file => (file.sheets ?? []).map(s => ({ ...s.properties, mark: s.developerMetadata?.find(m => m.metadataKey === KEY)?.metadataValue ?? '' }));

export async function sheetWork(db, uid, data, deps = {}) {
  const ways = { look, link, read, write, unlink, account }, how = Object.hasOwn(ways, data?.do ?? '') ? ways[data.do] : null;
  if (!how) throw say('invalid-argument', 'We don’t know what to do with the sheet.');
  const ctx = { db, uid, home: db.doc(`cantonese/${uid}`), kept: db.doc(`cantoneseUse/${uid}-sheet`), fetchImpl: deps.fetchImpl ?? globalThis.fetch, now: deps.now ?? Date.now, log: deps.log ?? console.error };
  if (data.do !== 'unlink') await useOne(db, uid, 'sheet', { now: ctx.now() });
  return how(ctx, data);
}
const account = async ({ fetchImpl }) => ({ email: await serviceEmail(fetchImpl) });
async function unlink({ home }) { await home.set({ sheet: null }, { merge: true }); return {}; }

async function look({ fetchImpl: f }, data) {
  const where = linkParts(data.link);
  if (!where) throw say('invalid-argument', 'This doesn’t look like a link to a Google sheet. Open the sheet and copy its address.');
  const file = await fileOf(f, where.id), tabs = tabsOf(file).filter(t => !t.mark && t.gridProperties);
  const wanted = Number.isInteger(data.tab) ? data.tab : where.tab;
  let tab = tabs.find(t => t.sheetId === wanted), top = tab ? await topOf(f, where.id, tab.title) : null;
  // The link may be to another tab: the list is the one with a Cantonese column.
  if (!tab || !Number.isInteger(data.tab) && guessColumns(top[0] ?? []).cantonese === null)
    for (const t of tabs.slice(0, 8)) { const x = await topOf(f, where.id, t.title); if (guessColumns(x[0] ?? []).cantonese !== null || !top) { tab = t; top = x; if (guessColumns(x[0] ?? []).cantonese !== null) break; } }
  if (!tab) throw say('failed-precondition', 'There is no list in this sheet.');
  const head = (top[0] ?? []).map(String);
  return { id: where.id, tab: tab.sheetId, title: file.properties?.title ?? '', tabTitle: tab.title, tabs: tabs.map(t => ({ id: t.sheetId, title: t.title })), columns: guessColumns(head), head, sample: top.slice(1, 6).map(r => r.map(String)), rows: Math.max(0, (await cellsOf(f, where.id, tab.title)).length - 1), editor: await mayWrite(f, where.id) };
}

async function link(ctx, data) {
  const { db, home, kept, fetchImpl: f, now } = ctx, where = linkParts(data.link);
  if (!where) throw say('invalid-argument', 'This doesn’t look like a link to a Google sheet. Open the sheet and copy its address.');
  const file = await fileOf(f, where.id), tab = tabsOf(file).find(t => t.sheetId === data.tab && !t.mark);
  if (!tab) throw say('not-found', 'We can’t find this tab any more. Choose the list again.');
  const head = ((await topOf(f, where.id, tab.title, 1))[0] ?? []).map(String), columns = {};
  for (const k of THREE) { const c = data.columns?.[k]; if (c === null || c === undefined) columns[k] = null; else if (Number.isInteger(c) && c >= 0 && head[c]?.trim()) columns[k] = c; else throw say('invalid-argument', 'Each column needs a heading in the first row. Add one in the sheet, then try again.'); }
  const chosen = Object.values(columns).filter(c => c !== null);
  if (columns.cantonese === null) throw say('invalid-argument', 'Choose the column with the Cantonese.');
  if (new Set(chosen).size !== chosen.length) throw say('invalid-argument', 'Choose a different column for each one.');
  const editor = await mayWrite(f, where.id), was = (await home.get()).get('sheet'), before = (await kept.get()).data();
  // Another sheet gets the whole log from the start; the same one linked again goes on where it was.
  if (before?.id !== where.id) {
    for (;;) { const { docs } = await home.collection('events').where('logged', '>', '').limit(400).get(); if (!docs.length) break; const batch = db.batch(); for (const d of docs) batch.update(d.ref, { logged: '' }); await batch.commit(); }
    await kept.set({ id: where.id, next: 1, sessions: [], batch: null });
  }
  const sheet = { id: where.id, tab: tab.sheetId, title: file.properties?.title ?? '', tabTitle: tab.title, columns, heads: Object.fromEntries(THREE.map(k => [k, columns[k] === null ? '' : head[columns[k]]])), editor, progress: data.progress ?? was?.progress ?? true, readAt: 0, wroteAt: 0, problem: '' };
  await home.update({ sheet }).catch(() => home.set({ sheet }, { merge: true }));
  const { view } = await bringIn(ctx, now());
  return view;
}

const linked = async ({ home }) => { const d = (await home.get()).data() ?? {}; if (!d.sheet?.id) throw say('failed-precondition', 'No sheet is linked yet.', 'not-set-up'); return d; };
/** Keeps what went wrong where the page shows it, and passes it on. */
const keeping = async (ctx, work) => { try { return await work(); } catch (e) { if (e?.status || e?.problem) await ctx.home.set({ sheet: { problem: e.message } }, { merge: true }); throw e; } };
const problem = (message, why = 'access') => Object.assign(say('failed-precondition', message, why), { problem: true });

/** Reads the whole list and puts what changed into the app. */
async function bringIn(ctx, now, { entered = false } = {}) {
  const { db, home, fetchImpl: f } = ctx;
  return keeping(ctx, async () => {
    const settings = await linked(ctx), s = settings.sheet, file = await fileOf(f, s.id), tabs = tabsOf(file), tab = tabs.find(t => t.sheetId === s.tab);
    if (!tab) throw problem('We can’t find the tab with your list. It may have been deleted. Link the sheet again.');
    const [values, raw, editor] = await Promise.all([cellsOf(f, s.id, tab.title), entered ? cellsOf(f, s.id, tab.title, true) : null, s.editor ? true : mayWrite(f, s.id)]);
    const at = findColumns(values[0] ?? [], s);
    if (at.cantonese === null) throw problem(`We can’t find the column “${s.heads?.cantonese || 'Cantonese'}”. Give it its heading back, or link the sheet again.`);
    if (values.length > MOST_ROWS) throw problem(`This list has more than ${MOST_ROWS.toLocaleString('en-GB')} rows, which is too long for us to read.`, 'full');
    const { rows, odd } = rowsIn(values, at), groups = phrasesIn(rows), docs = (await home.collection('phrases').get()).docs, phrases = docs.map(d => ({ id: d.id, ...d.data() }));
    const merged = mergeSheet(groups, phrases, { now, learn: settings.learn === true }), ids = new Set(phrases.map(p => p.id));
    // The same row always gets the same name, so a list read twice at once is never in the app twice.
    for (const p of merged.add) { const base = 's' + createHash('sha256').update(`${p.text}|${p.jyutping}`).digest('hex').slice(0, 20); let id = base; for (let n = 2; ids.has(id); n++) id = `${base}-${n}`; ids.add(id); p.id = id; }
    const todo = [...merged.add.map(({ id, ...p }) => ({ id, make: p })), ...merged.set.map(x => ({ id: x.id, fields: x.fields }))];
    for (let i = 0; i < todo.length; i += 400) { const batch = db.batch(); for (const x of todo.slice(i, i + 400)) { const ref = home.collection('phrases').doc(x.id); if (x.make) batch.set(ref, x.make); else batch.update(ref, x.fields); } await batch.commit(); }
    const byId = new Map(phrases.map(p => [p.id, p])); for (const x of merged.set) Object.assign(byId.get(x.id), x.fields); for (const p of merged.add) byId.set(p.id, p);
    const all = [...byId.values()], fresh = { title: file.properties?.title ?? '', tabTitle: tab.title, editor, readAt: now, problem: editor ? '' : READ_ONLY, columns: { ...Object.fromEntries(THREE.map(k => [k, at[k]])), tags: at.tags, characters: at.characters } };
    await home.set({ sheet: fresh }, { merge: true });
    const view = { added: merged.add.length, changed: merged.set.filter(x => x.edited).length, gone: merged.gone.length, filling: all.filter(p => p.row && !p.row.gone && !p.hidden && p.state !== 'ready' && !(p.jyutping && p.english)).map(p => p.id), odd: odd.slice(0, 50) };
    return { view, sheet: { ...s, ...fresh }, file, tabs, tab, values: raw, at, links: merged.links, phrases: all };
  });
}
async function read(ctx) { return (await bringIn(ctx, ctx.now())).view; }

/** Saying and hearing had one record at first (speak), and the app parts them when it is next opened. Until then it is done here,
 *  in the same way (levels.js), and kept nowhere. */
function studyOf([say, hear, read, speak, numbers], phrases) {
  const old = say?.from ? {} : speak?.cards ?? {}, said = {};
  for (const p of phrases) { const x = old[p.id] && sayingFrom(old[p.id], sayingsOf(p)); if (x) said[p.id] = x; }
  return { say: { ...said, ...say?.cards }, hear: { ...old, ...hear?.cards }, read: read?.cards ?? {}, numbers: numbers ?? {} };
}

async function write(ctx, data) {
  const { db, kept, home, fetchImpl: f, now } = ctx, settings = await linked(ctx), nothing = { written: 0, rows: 0, wroteAt: settings.sheet.wroteAt ?? 0 };
  if (!settings.sheet.progress) return nothing;
  // One at a time: two pages that finish together would each add the same new rows.
  const mine = randomUUID(), free = await db.runTransaction(async tx => { const d = await tx.get(kept), t = now(); if ((d.get('busy')?.until ?? 0) > t) return false; tx.set(kept, { id: settings.sheet.id, next: 1, sessions: [], batch: null, ...d.data(), busy: { mine, until: t + 120e3 } }); return true; });
  if (!free) throw say('resource-exhausted', 'Your progress is being written already. Wait a moment.', 'busy');
  try {
    const zone = zoneOf(data.zone), records = await Promise.all(['say', 'hear', 'read', 'speak', 'numbers'].map(async k => (await home.collection('study').doc(k).get()).data()));
    let study = null;
    let list = null, trouble = null, got = null, stop = null;
    for (let go = 0; go < 2 && !list; go++) {
      got = await bringIn(ctx, now(), { entered: true });
      if (!got.sheet.editor) return { ...nothing, problem: READ_ONLY };
      study ??= studyOf(records, got.phrases);
      try { list = await writeList(ctx, got, study, zone); if (!list) trouble = say('unavailable', 'The sheet was being sorted while we wrote. We’ll try again next time.'); }
      catch (e) { trouble = e; break; }
    }
    // A list we can't write in doesn't stop the log, and a log that fails doesn't undo the list.
    let lines = 0;
    try { lines = await writeLog(ctx, got, study, zone); } catch (e) { stop = e; }
    const failed = (list ? null : trouble) ?? stop, wroteAt = now();
    if (failed?.status === 403) await home.set({ sheet: { editor: false, problem: READ_ONLY } }, { merge: true });
    else await home.set({ sheet: { ...(failed ? {} : { wroteAt }), problem: failed?.message ?? '' } }, { merge: true });
    if (failed) throw failed;
    return { written: lines, rows: list.rows, wroteAt };
  } finally { await db.runTransaction(async tx => { const d = await tx.get(kept); if (d.get('busy')?.mine === mine) tx.update(kept, { busy: null }); }).catch(() => {}); }
}

const keep = async ({ db, home }, all) => { for (let i = 0; i < all.length; i += 400) { const batch = db.batch(); for (const [id, fields] of all.slice(i, i + 400)) batch.update(home.collection('phrases').doc(id), fields); await batch.commit(); } };
/** The list's own tab. null when its rows moved under us: what was written is taken back, and the caller reads again. */
async function writeList(ctx, got, study, zone) {
  const { sheet, tab, values, at, links } = got, f = ctx.fetchImpl, known = new Set([...links.values()].map(p => p.id));
  const grid = { columns: tab.gridProperties?.columnCount ?? 26 }, fresh = got.phrases.filter(p => !known.has(p.id) && !p.row);
  const plan = planList({ tab: sheet.tab, grid, values, at, links, fresh, zone, study });
  if (!plan.requests.length) return plan;
  const byId = new Map(got.phrases.map(p => [p.id, p])), rowOf = (id, more) => { const p = byId.get(id); return { n: 0, text: p.text, jyutping: '', english: '', tags: '', learn: '', gone: false, added: false, ...p.row, ...more() }; };
  // First what we are about to write, so that after a lost answer we still know which cells are ours. A phrase we add has no row
  // yet: if the answer is lost, it is found by its characters, whether it went in or not.
  await keep(ctx, [...plan.saved].map(([id, x]) => [id, x.added ? { adding: x.writing } : { row: rowOf(id, () => ({ wrote: x.wrote, writing: x.writing })) }]));
  const answer = await change(f, sheet.id, plan.requests, { includeSpreadsheetInResponse: true, responseIncludeGridData: true, responseRanges: [quotedRange(tab.title, at.cantonese)] });
  // The answer shows the Cantonese column as it was when we wrote. If rows had just been sorted, our cells are beside the wrong phrases.
  const seen = answer.updatedSpreadsheet?.sheets?.find(s => s.properties?.sheetId === sheet.tab)?.data?.[0]?.rowData;
  const entered = c => { const v = c?.values?.[0]?.userEnteredValue ?? {}; return String(v.formulaValue ?? v.stringValue ?? v.numberValue ?? v.boolValue ?? ''); };
  if (seen && values.some((r, n) => n && hasHan(r[at.cantonese]) && bareText(r[at.cantonese]) !== bareText(entered(seen[n])))) { if (plan.undo.length) await change(f, sheet.id, plan.undo); return null; }
  await keep(ctx, [...plan.saved].map(([id, x]) => [id, { row: rowOf(id, () => ({ ...x.seen, wrote: x.writing, writing: {}, ...(x.added ? { added: true } : {}) })), ...(x.added ? { adding: null } : {}) }]));
  return plan;
}

/** The practice log and the page for an AI partner: each in a tab of its own, which carries our mark. */
async function writeLog(ctx, got, study, zone) {
  const { db, home, kept, fetchImpl: f, now } = ctx, id = got.sheet.id, file = await fileOf(f, id), tabs = tabsOf(file), state = (await kept.get()).data(), t = now();
  const mark = file.developerMetadata?.find(m => m.metadataKey === BATCH);
  // The last time ended without an answer: are its lines in?
  if (state.batch) {
    if (mark?.metadataValue === state.batch.id) await logged(ctx, state.batch.events, id);
    else if (t - state.batch.at < 90e3) throw say('unavailable', 'We’re still waiting for Google Sheets. Your practice is safe, and we’ll try again in a minute.');
    await kept.update({ batch: null });
  }
  const waiting = (await home.collection('events').where('logged', '==', '').limit(MOST_LINES).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(e => Number.isFinite(e.at)).sort((a, b) => a.at - b.at || (a.id < b.id ? -1 : 1));
  // Sessions are numbered in the order they come in.
  let next = state.next ?? 1; const sessions = new Map(state.sessions?.map(x => [x.id, x.n]));
  for (const e of waiting) if (e.session && !sessions.has(e.session)) sessions.set(e.session, next++);
  const titles = new Set(tabs.map(x => x.title)), free = name => { let n = name; for (let k = 2; titles.has(n); k++) n = `${name} (${k})`; titles.add(n); return n; };
  const requests = [], make = (title, value, grid) => { let sheetId; do sheetId = randomInt(1, 2 ** 31 - 1); while (tabs.some(x => x.sheetId === sheetId)); requests.push({ addSheet: { properties: { sheetId, title, gridProperties: grid } } }, { createDeveloperMetadata: { developerMetadata: { metadataKey: KEY, metadataValue: value, location: { sheetId }, visibility: 'DOCUMENT' } } }); return { sheetId, title }; };
  const logs = tabs.map(x => ({ ...x, n: Number(/^log:(\d+)$/.exec(x.mark)?.[1] ?? 0) })).filter(x => x.n).sort((a, b) => b.n - a.n);
  let log = logs[0];
  if (!log || (log.gridProperties?.rowCount ?? 0) + waiting.length > LOG_MOST) {
    const n = (log?.n ?? 0) + 1;
    log = make(free(n > 1 ? `${LOG} ${n}` : LOG), `log:${n}`, { rowCount: 2, columnCount: LOG_HEAD.length, frozenRowCount: 1 });
    requests.push({ updateCells: { start: { sheetId: log.sheetId, rowIndex: 0, columnIndex: 0 }, rows: [logHead()], fields: 'userEnteredValue,userEnteredFormat.textFormat.bold' } });
  }
  if (waiting.length) requests.push({ appendCells: { sheetId: log.sheetId, rows: waiting.map(e => logRow(e, e.session ? sessions.get(e.session) : '')), fields: 'userEnteredValue,userEnteredFormat.numberFormat' } });
  const recent = (await home.collection('events').where('at', '>=', t - 30 * DAY).limit(8000).get()).docs.map(d => d.data()).filter(e => typeof e.logged === 'string');
  const lines = partnerLines({ phrases: got.phrases, study, events: recent, zone, now: t, log: log.title });
  const page = tabs.find(x => x.mark === 'partner'), rows = Math.max(lines.length, page?.gridProperties?.rowCount ?? 0);
  const partner = page ?? make(free(PARTNER), 'partner', { rowCount: lines.length, columnCount: 6 });
  if (page && lines.length > (page.gridProperties?.rowCount ?? 0)) requests.push({ appendDimension: { sheetId: page.sheetId, dimension: 'ROWS', length: lines.length - page.gridProperties.rowCount } });
  requests.push({ updateCells: { range: { sheetId: partner.sheetId, startRowIndex: 0, endRowIndex: rows, startColumnIndex: 0, endColumnIndex: 1 }, rows: lines.map(l => ({ values: [l ? { userEnteredValue: { stringValue: l } } : {}] })), fields: 'userEnteredValue' } });
  const batch = { id: randomUUID(), at: t, events: waiting.map(e => e.id) };
  requests.push(mark ? { updateDeveloperMetadata: { dataFilters: [{ developerMetadataLookup: { metadataId: mark.metadataId } }], developerMetadata: { metadataValue: batch.id }, fields: 'metadataValue' } } : { createDeveloperMetadata: { developerMetadata: { metadataKey: BATCH, metadataValue: batch.id, location: { spreadsheet: true }, visibility: 'DOCUMENT' } } });
  await kept.update({ batch: waiting.length ? batch : null, next, sessions: [...sessions].slice(-200).map(([sid, n]) => ({ id: sid, n })) });
  try { await change(f, id, requests); } catch (e) { if (e?.sure) await kept.update({ batch: null }); throw e; }
  await logged(ctx, batch.events, id);
  await kept.update({ batch: null });
  return waiting.length + (waiting.length === MOST_LINES ? await writeLog(ctx, got, study, zone) : 0);
}
async function logged({ db, home }, events, id) {
  for (let i = 0; i < events.length; i += 400) { const batch = db.batch(), docs = await db.getAll(...events.slice(i, i + 400).map(e => home.collection('events').doc(e))); for (const d of docs) if (d.exists) batch.update(d.ref, { logged: id }); await batch.commit(); }
}
