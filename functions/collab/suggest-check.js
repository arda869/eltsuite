// What somebody who can only suggest may change in a Collab document. Their page turns everything they do into a
// suggestion (src/collab/suggestMerge.ts); this checks the change itself before it is saved.
//
// The rule: take this person's own suggestions away from the text before and from the text after, and the two must be
// the same. Their suggested words are left out, words they crossed out are as they were, and a paragraph, a list or a
// line with nothing else in it is left out too. Everything that isn't the words of a tab (the page, the tabs, headers
// and footers, how things look, tables' shape) must be the same as it was. It works on the shared text as it is kept.
import * as Y from 'yjs';
import SHAPE from './shape.json' with { type: 'json' }; // made by scripts/sync-collab-shape.mjs

const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
const LINES = new Set(['paragraph', 'heading']);
const ITEMS = { bulletList: 'listItem', orderedList: 'listItem', taskList: 'taskItem' };
const PLAIN = new Set([...LINES, 'blockquote', ...Object.keys(ITEMS)]); // what a suggestion can add, beside words
const BREAKS = new Set(['hardBreak', 'docTab']);
export const MOST_BYTES = 1_000_000; // one change

// Values as text, whatever order their parts are in.
const flat = (v) => {
  if (v === undefined) return 'null';
  if (v instanceof Uint8Array) return `b[${Array.from(v).join()}]`;
  if (v === null || typeof v !== 'object') return JSON.stringify(v) ?? 'null';
  if (Array.isArray(v)) return `[${v.map(flat).join()}]`;
  return `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${flat(v[k])}`).join()}}`;
};
const items = (type) => { const out = []; for (let i = type._start; i; i = i.right) if (!i.deleted) out.push(i); return out; };
const entries = (type) => [...type._map].filter(([, i]) => !i.deleted).map(([k, i]) => [k, i.content instanceof Y.ContentType ? i.content.type : i.content.getContent()[i.length - 1]]);

// A setting that is what the editor takes when there is none is the same as none, and one it doesn't know isn't kept.
const setOf = (known, pairs) => pairs.filter(([k, v]) => v !== null && v !== undefined && (!known || (has(known, k) && flat(v) !== flat(known[k])))).sort(([a], [b]) => (a < b ? -1 : 1));
const looks = (formats) => [...formats].map(([key, v]) => { const name = key.replace(/--[a-zA-Z0-9+/=]{8}$/, ''); return { name, attrs: Object.fromEntries(setOf(SHAPE.marks[name]?.attrs, v && typeof v === 'object' ? Object.entries(v) : [])) }; });

/** Any shared part of the document, whole, as text. */
export function whole(type) {
  let formats = new Map(), run = '';
  const parts = [], put = (t) => { if (t) parts.push(t); }, end = () => { if (run) put(`${flat(looks(formats))}${JSON.stringify(run)}`); run = ''; };
  for (const { content } of items(type)) {
    if (content instanceof Y.ContentString) { run += content.str; continue; }
    if (content instanceof Y.ContentFormat) { end(); formats = new Map(formats); if (content.value === null) formats.delete(content.key); else formats.set(content.key, content.value); continue; }
    end();
    put(content instanceof Y.ContentType ? whole(content.type) : `${content.constructor === Y.ContentEmbed ? 'embed' : ''}${flat(content.getContent())}`);
  }
  end();
  const sets = entries(type).filter(([, v]) => v !== null && v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}=${v instanceof Y.AbstractType ? whole(v) : flat(v)}`);
  if (!parts.length && !sets.length && !type.nodeName) return '';
  return `${type.nodeName ?? ''}<${sets.join()}|${parts.join()}>`;
}

/** The words of one tab without `uid`'s suggestions, as text; `own` collects those suggestions' marks. */
function without(root, uid, seen) {
  // The words in an element, in order: each run with its looks, and each element among them.
  const words = (nodes, out, place) => {
    let any = false;
    for (const type of nodes) {
      if (type._map.size && entries(type).length) seen.odd++;
      let formats = new Map(), last = null;
      const text = (str) => {
        last ??= looks(formats);
        const ins = last.filter((m) => m.name === 'suggestIns'), del = last.find((m) => m.name === 'suggestDel' && m.attrs.by === uid);
        const mine = ins.some((m) => m.attrs.by === uid) || last.some((m) => m.name === 'suggestDel' && m.attrs.over?.by === uid);
        for (const m of last) {
          if ((m.name === 'suggestIns' || m.name === 'suggestDel') && m.attrs.by === uid) seen.marks.add(flat(m.attrs.over ? { ...m.attrs, over: null } : m.attrs));
          if (mine && (!has(SHAPE.marks, m.name) || SHAPE.marks[m.name].need?.some((k) => !has(m.attrs, k)))) seen.odd++;
        }
        // Somebody else’s mark on them (their words too, or crossed out by them) isn’t this person’s to put there.
        if (mine && last.some((m) => (m.name === 'suggestIns' || m.name === 'suggestDel') && m.attrs.by !== uid)) seen.shared += str.length;
        if (mine) { if (!place) seen.odd++; return; }
        // Whose suggestions they are once this person's crossing-out is taken away: `over` says whose words they were.
        // Words two people changed at the same moment can carry several marks, so it is who that counts, not how it is written.
        const by = [...ins.map((m) => m.attrs.by), ...last.filter((m) => m.name === 'suggestDel').map((m) => m.attrs.over?.by)].filter(Boolean).sort()[0] ?? '';
        const gone = [...new Set(last.filter((m) => m.name === 'suggestDel' && m !== del && m.attrs.by !== uid).map((m) => m.attrs.by))].sort();
        for (const m of last) if (m.name === 'suggestIns' || m.name === 'suggestDel') for (const a of [m.attrs, m.attrs.over]) if (a && a.by !== uid) seen.names.add(flat([a.by, a.name, a.color]));
        const key = `${by || gone.length ? flat([by, gone]) : ''}${last.filter((m) => m.name !== 'suggestIns' && m.name !== 'suggestDel').map((m) => m.name + flat(m.attrs)).sort().join()}`;
        if (out.last?.key === key) out.last.str += str; else out.push((out.last = { key, str }));
        any = true;
      };
      for (const { content } of items(type)) {
        if (content instanceof Y.ContentString) text(content.str);
        else if (content instanceof Y.ContentFormat) { formats = new Map(formats); last = null; if (content.value === null) formats.delete(content.key); else formats.set(content.key, content.value); }
        else { out.push({ other: content instanceof Y.ContentType ? whole(content.type) : flat(content.getContent()) }); out.last = null; any = true; }
      }
    }
    return any;
  };
  const asText = (list) => list.map((p) => (p.other === undefined ? `${p.key}${JSON.stringify(p.str)}` : p.other)).join();
  // What is in an element. `loose`: lines, quotes and lists with nothing in them but this person's are left out.
  const inside = (type, loose, only) => {
    const parts = [];
    let texts = [], empty = true, any = false;
    const flush = () => { if (!texts.length) return; const list = []; if (words(texts, list, !!SHAPE.nodes[type.nodeName]?.words)) { parts.push(asText(list)); empty = false; } texts = []; };
    for (const { content } of items(type)) {
      const t = content instanceof Y.ContentType ? content.type : null;
      if (t instanceof Y.XmlText) { texts.push(t); any = true; continue; }
      // A break this person put in isn't there; the words on either side of it are one run.
      if (t instanceof Y.XmlElement && BREAKS.has(t.nodeName) && SHAPE.nodes[type.nodeName]?.words && entries(t).some(([k, v]) => k === 'sg' && v === uid) && !items(t).length) { any = true; continue; }
      flush();
      any = true;
      if (!(t instanceof Y.XmlElement)) { parts.push(t ? whole(t) : flat(content.getContent())); empty = false; continue; }
      const kept = element(t, loose && (only ? t.nodeName === only : PLAIN.has(t.nodeName)));
      if (kept !== null) { parts.push(kept); empty = false; }
    }
    flush();
    return { text: parts.join(), empty, bare: !any };
  };
  const element = (type, canGo) => {
    const name = type.nodeName, known = SHAPE.nodes[name], item = ITEMS[name];
    const holds = !!item || !!known?.holds, { text, empty, bare } = inside(type, holds, item);
    if (bare && holds) seen.hollow++;
    if (canGo && empty) return null;
    return `${name}<${setOf(known?.attrs, entries(type).map(([k, v]) => [k, v instanceof Y.AbstractType ? whole(v) : v])).map(([k, v]) => `${k}=${flat(v)}`).join()}|${text}>`;
  };
  return inside(root, true).text;
}

const listOf = (type) => (type ? items(type).flatMap((i) => (i.content instanceof Y.ContentType ? [i.content.type] : i.content.getContent())) : []);
/** The names of the document's tabs in the shared text. */
export const tabsOf = (doc) => new Set(['default', ...listOf(doc.share.get('tabList')).filter((t) => typeof t?.id === 'string').map((t) => `tab-${t.id}`)]);

// Who wrote with which number: the document keeps it for “Who wrote what” (Y.PermanentUserData). Somebody's own page
// adds to their own entry only.
function people(doc, uid) {
  const users = doc.share.get('users'), ids = new Map(), own = { ids: [], ds: [], ok: true };
  if (!users) return { rest: '', ids, own };
  const rest = [];
  for (const [who, entry] of entries(users).sort(([a], [b]) => (a < b ? -1 : 1))) {
    const parts = entry instanceof Y.AbstractType ? Object.fromEntries(entries(entry)) : null;
    const list = (t) => (t instanceof Y.AbstractType ? listOf(t) : []);
    if (parts) list(parts.ids).forEach((id) => ids.set(id, who));
    if (who !== uid) { rest.push(`${JSON.stringify(who)}=${entry instanceof Y.AbstractType ? whole(entry) : flat(entry)}`); continue; }
    own.ok = !!parts && Object.keys(parts).every((k) => k === 'ids' || k === 'ds') && !items(entry).length && parts.ids instanceof Y.AbstractType && parts.ds instanceof Y.AbstractType;
    own.ids = list(parts?.ids); own.ds = list(parts?.ds);
  }
  if (items(users).length) rest.push(whole(users));
  return { rest: rest.join(), ids, own };
}

/** The document as the check compares it. */
export function readFor(doc, uid) {
  const tabs = tabsOf(doc), texts = new Map(), rest = [], seen = { marks: new Set(), names: new Set(), odd: 0, hollow: 0, shared: 0 };
  for (const [name, type] of [...doc.share].sort(([a], [b]) => (a < b ? -1 : 1))) {
    if (name === 'users') continue;
    if (tabs.has(name) && !(type._map.size && entries(type).length)) { const t = without(type, uid, seen); if (t) texts.set(name, t); } else { const t = whole(type); if (t) rest.push(`${JSON.stringify(name)}:${t}`); }
  }
  return { texts, rest: rest.join('\n'), seen, people: people(doc, uid), waiting: [doc.store.pendingStructs, doc.store.pendingDs].map((p) => (p ? flat(p.update ?? p) : '')).join('|'), clocks: Y.decodeStateVector(Y.encodeStateVector(doc)) };
}

const deletions = (bytes) => { try { Y.decodeSnapshot(Uint8Array.from([...bytes, 0])); return true; } catch { return false; } };
const markOk = (text) => { const m = JSON.parse(text); return typeof m.name === 'string' && m.name.length <= 200 && typeof m.color === 'string' && /^#[0-9a-f]{3,8}$/i.test(m.color) && (m.block ?? true) === true; };

/** The numbers (Yjs client ids) an update adds something under that `clocks` doesn't have yet. */
export function writersIn(update, clocks) {
  const out = new Set();
  for (const s of Y.decodeUpdate(update).structs) if (!(s instanceof Y.Skip) && s.id.clock + s.length > (clocks.get(s.id.client) ?? 0)) out.add(s.id.client);
  return [...out];
}

/** Why `after` isn't `before` with only `uid`'s suggestions changed, or '' when it is. `owned(id)`: the number is theirs. */
export function compare(before, after, owned) {
  if (after.waiting !== before.waiting) return 'It builds on something that isn’t there.';
  if (after.rest !== before.rest || after.people.rest !== before.people.rest) return 'More than the words of a tab changed.';
  for (const name of new Set([...before.texts.keys(), ...after.texts.keys()])) if ((before.texts.get(name) ?? '') !== (after.texts.get(name) ?? '')) return 'More than this person’s suggestions changed.';
  if (after.seen.odd > before.seen.odd || after.seen.hollow > before.seen.hollow) return 'It isn’t text the editor makes.';
  if (after.seen.shared > before.seen.shared) return 'Words carry somebody else’s mark.';
  for (const m of after.seen.marks) if (!before.seen.marks.has(m) && !markOk(m)) return 'A suggestion doesn’t say whose it is.';
  for (const n of after.seen.names) if (!before.seen.names.has(n)) return 'Somebody else’s suggestion says something else about them.';
  const { own } = after.people, had = new Set(before.people.own.ids);
  if (!own.ok || own.ids.some((id) => !had.has(id) && !owned(id)) || own.ds.some((d) => !(d instanceof Uint8Array) || !deletions(d))) return 'Who wrote what doesn’t add up.';
  return '';
}

/** For tests and stand-ins: the whole check on a document in one go. */
export function checkSuggestion(state, update, uid, ownerOf = () => null) {
  const doc = new Y.Doc();
  if (state) Y.applyUpdate(doc, state);
  const before = readFor(doc, uid);
  let writers;
  try { writers = writersIn(update, before.clocks); Y.applyUpdate(doc, update); } catch { return 'It can’t be read.'; }
  const owner = (id) => ownerOf(id) ?? before.people.ids.get(id) ?? null;
  for (const id of writers) if (owner(id) ? owner(id) !== uid : before.clocks.has(id)) return 'It is written under somebody else’s number.';
  return compare(before, readFor(doc, uid), (id) => writers.includes(id) || owner(id) === uid);
}
