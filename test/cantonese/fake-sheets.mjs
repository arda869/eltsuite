// A stand-in for Google Sheets: one file, its tabs and cells, and the few requests our server makes. A change is done whole
// or not at all, as Google's is. Everything in it is made up.
const letter = s => [...s].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export const ID = 'made-up-sheet-for-tests-0001', LINK = `https://docs.google.com/spreadsheets/d/${ID}/edit#gid=7`;
export function fakeSheets({ rows = [], title = 'My phrases', role = 'editor', more = [] } = {}) {
  const val = v => (v === '' || v === undefined || v === null ? null : { v });
  const tab = (sheetId, name, cells) => ({ sheetId, title: name, rowCount: Math.max(cells.length, 30), columnCount: 8, frozen: 0, cells: cells.map(r => r.map(val)), marks: [], formats: [] });
  const file = { title, tabs: [tab(7, 'List', rows), ...more.map((t, i) => tab(20 + i, t.title, t.rows))], marks: [] }, log = [];
  let metadataId = 1;
  const self = { file, log, role, apiOff: false, fail: null, before: null, tab: name => file.tabs.find(t => t.title === name), values: name => self.tab(name).cells.map(r => Array.from(r, c => c?.v ?? '')), sort: (name, f) => { const t = self.tab(name); t.cells = [t.cells[0], ...t.cells.slice(1).sort(f)]; } };
  const reply = (status, body) => new Response(JSON.stringify(body), { status });
  const plain = c => (c ? (typeof c.v === 'string' && c.v.startsWith('=') && !c.raw ? 'sum' : String(c.v)) : '');
  const trim = (list, empty) => { const out = [...list]; while (out.length && empty(out.at(-1))) out.pop(); return out; };
  const grid = (t, show) => trim(t.cells.map(r => trim(Array.from(r, show), v => v === '')), r => !r.length);
  const write = (t, r, c, cell, fields) => {
    if (r >= t.rowCount || c >= t.columnCount) throw Error('Out of the grid: ' + t.title + ' ' + [r, c]);
    while (t.cells.length <= r) t.cells.push([]);
    if (t.locked?.(r, c)) throw Error('You are trying to edit a protected cell or object.');
    if (fields.includes('userEnteredValue')) { const v = cell.userEnteredValue; t.cells[r][c] = v ? { v: v.stringValue ?? v.numberValue, raw: true, ...(cell.userEnteredFormat?.numberFormat ? { format: cell.userEnteredFormat.numberFormat.type } : {}) } : null; }
  };
  const one = (f, q) => {
    const [kind, x] = Object.entries(q)[0], at = id => { const t = f.tabs.find(s => s.sheetId === id); if (!t) throw Error('No such tab'); return t; };
    if (kind === 'addSheet') { const p = x.properties; if (f.tabs.some(t => t.title === p.title || t.sheetId === p.sheetId)) throw Error('A tab with this name is there'); f.tabs.push({ sheetId: p.sheetId, title: p.title, rowCount: p.gridProperties.rowCount, columnCount: p.gridProperties.columnCount, frozen: p.gridProperties.frozenRowCount ?? 0, cells: [], marks: [] }); }
    else if (kind === 'appendDimension') { const t = at(x.sheetId); t[x.dimension === 'ROWS' ? 'rowCount' : 'columnCount'] += x.length; }
    else if (kind === 'updateCells') {
      const r0 = x.start?.rowIndex ?? x.range.startRowIndex, c0 = x.start?.columnIndex ?? x.range.startColumnIndex, t = at(x.start?.sheetId ?? x.range.sheetId);
      x.rows.forEach((r, i) => r.values.forEach((c, j) => write(t, r0 + i, c0 + j, c, x.fields)));
      if (x.range) for (let r = r0 + x.rows.length; r < x.range.endRowIndex; r++) if (t.cells[r]) t.cells[r][c0] = null;
    } else if (kind === 'appendCells') { const t = at(x.sheetId), start = trim(t.cells, r => !r.some(Boolean)).length; t.rowCount = Math.max(t.rowCount, start + x.rows.length); x.rows.forEach((r, i) => r.values.forEach((c, j) => { if (c.userEnteredValue) write(t, start + i, j, c, x.fields); })); }
    else if (kind === 'createDeveloperMetadata') { const m = x.developerMetadata; (m.location.spreadsheet ? f : at(m.location.sheetId)).marks.push({ metadataId: metadataId++, metadataKey: m.metadataKey, metadataValue: m.metadataValue }); }
    else if (kind === 'updateDeveloperMetadata') { const m = f.marks.find(k => k.metadataId === x.dataFilters[0].developerMetadataLookup.metadataId); if (!m) throw Error('No such mark'); m.metadataValue = x.developerMetadata.metadataValue; }
    else throw Error('The server should never ask for ' + kind);
  };
  self.fetch = async (url, o = {}) => {
    url = decodeURIComponent(String(url));
    if (url.includes('metadata.google.internal')) { if (url.endsWith('/email')) return new Response('made-up@example.com'); if (!url.includes('scopes=https://www.googleapis.com/auth/spreadsheets')) throw Error('Wrong scope'); return reply(200, { access_token: 'made-up', expires_in: 3600 }); }
    const m = /^https:\/\/sheets\.googleapis\.com\/v4\/spreadsheets\/([\w-]+)(.*)$/.exec(url);
    if (!m) throw Error('Not expected: ' + url);
    log.push(`${o.method ?? 'GET'} ${m[2].slice(0, 40)}`);
    if (self.apiOff) return reply(403, { error: { message: 'Google Sheets API has not been used in project 1 before or it is disabled.', details: [{ reason: 'SERVICE_DISABLED' }] } });
    if (m[1] !== ID) return reply(404, { error: {} });
    if (self.role === 'none' || self.role === 'viewer' && o.method === 'POST') return reply(403, { error: { message: 'The caller does not have permission' } });
    if (m[2].startsWith('?fields')) return reply(200, { properties: { title: file.title }, developerMetadata: file.marks, sheets: file.tabs.map((t, index) => ({ properties: { sheetId: t.sheetId, title: t.title, index, gridProperties: { rowCount: t.rowCount, columnCount: t.columnCount } }, developerMetadata: t.marks })) });
    if (m[2] === '/values:batchUpdate') { if (JSON.parse(o.body).data.length) throw Error('Nothing is written this way'); return reply(200, {}); }
    const v = /^\/values\/'(.*?)'(?:!(\d+):(\d+))?\?(.*)$/.exec(m[2]);
    if (v) { const t = self.tab(v[1].replace(/''/g, "'")), all = grid(t, v[4].includes('FORMULA') ? c => c?.v ?? '' : plain); return reply(200, { values: v[2] ? all.slice(v[2] - 1, Number(v[3])) : all }); }
    if (m[2] === ':batchUpdate') {
      const body = JSON.parse(o.body), fail = self.fail; self.fail = null;
      if (fail === 'busy') return reply(429, { error: {} });
      self.before?.(body); self.before = null;
      const copy = structuredClone({ ...file, tabs: file.tabs.map(({ locked: _, ...t }) => t) }); copy.tabs.forEach((t, i) => { t.locked = file.tabs[i].locked; });
      try { body.requests.forEach(q => one(copy, q)); } catch (e) { return reply(400, { error: { message: e.message } }); }
      if (fail !== 'lost-before') Object.assign(file, copy);
      if (fail) throw Error('The connection was lost');
      const range = /^'(.*)'!([A-Z]+):/.exec(body.responseRanges?.[0] ?? ''), t = range && self.tab(range[1]);
      return reply(200, t ? { updatedSpreadsheet: { sheets: [{ properties: { sheetId: t.sheetId }, data: [{ rowData: t.cells.map(r => { const c = r[letter(range[2])]; return c ? { values: [{ userEnteredValue: typeof c.v === 'number' ? { numberValue: c.v } : { stringValue: c.v } }] } : {}; }) }] }] } } : {});
    }
    throw Error('Not expected: ' + url);
  };
  return self;
}
