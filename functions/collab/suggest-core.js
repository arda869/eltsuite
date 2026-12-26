// Saves what people who can only suggest write in a Collab document, once suggest-check.js has read it. The database's
// rules let only editors write the shared text themselves. Tests and the test stand-in use this with a store of their own.
import * as Y from 'yjs';
import { MOST_BYTES, compare, readFor, writersIn } from './suggest-check.js';

const KEY = '-0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz';
const goodKey = (v) => typeof v === 'string' && /^[A-Za-z0-9_~-]{1,150}$/.test(v);
const bytes = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const base64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
/** The first key a push made at `ms` could have: keys sort by the time they were made. */
export const keyAt = (ms) => { let out = ''; for (let i = 0; i < 8; i++) { out = KEY[ms % 64] + out; ms = Math.floor(ms / 64); } return out; };

// Whose page is here under that number, from what the page says about itself (y-protocols' awareness).
export function hereAs(row) {
  try {
    const b = bytes(row.a);
    let at = 0;
    const num = () => { let n = 0, m = 1; for (;;) { const x = b[at++]; if (x === undefined) throw Error('short'); n += (x & 127) * m; m *= 128; if (x < 128) return n; } };
    if (num() !== 1) return null;
    num(); num();
    const size = num(), state = JSON.parse(new TextDecoder().decode(b.subarray(at, at + size)));
    return typeof state?.user?.uid === 'string' ? state.user.uid : null;
  } catch { return null; }
}

// The lesson's starting text, as the editor keeps it (as toY in src/collab/runningStore.ts), and the size its words start at.
export function firstText({ content, pt }) {
  const doc = new Y.Doc();
  const made = (nodes = []) => {
    const out = [];
    let run = [];
    const flush = () => { if (!run.length) return; const t = new Y.XmlText(); t.applyDelta(run.map((n) => ({ insert: n.text, attributes: Object.fromEntries((n.marks ?? []).map((m) => [m.type, m.attrs ?? {}])) }))); out.push(t); run = []; };
    for (const n of nodes) {
      if (n.type === 'text') { if (n.text) run.push(n); continue; }
      flush();
      const e = new Y.XmlElement(n.type);
      for (const [k, v] of Object.entries(n.attrs ?? {})) if (v !== null && v !== undefined) e.setAttribute(k, v);
      e.insert(0, made(n.content));
      out.push(e);
    }
    flush();
    return out;
  };
  doc.transact(() => {
    if (pt) { doc.getMap('layout').set('pt', pt); doc.getMap('layout').set('sized', true); }
    if (content?.length) doc.getXmlFragment('default').insert(0, made(content));
  });
  return doc;
}

const KEPT = 20, KEPT_MS = 10 * 60_000, LATE_MS = 60_000, OFTEN = 180, LONG = 400;

/**
 * store: may(key, uid) → whether they may suggest there now; rows(key, from) → the changes from
 * that key on; snap(key); owner(key, id) → who the number belongs to; here(key, id) → that page's own row; save(key, row, ids) → the new row's key,
 * with the numbers that are now the person's; fold(key, whole, keys): the list in one, `whole` given the one there now;
 * begin(key, lesson) → what a document nobody has written in starts with, for whoever asks first, or null.
 */
export function suggestionKeeper(store, { now = Date.now, log = () => {} } = {}) {
  const kept = new Map(), lines = new Map(), often = new Map();

  const add = (d, rows) => { for (const [k, v] of Object.entries(rows ?? {})) if (!d.seen.has(k)) { d.seen.add(k); d.was = null; if (typeof v?.u === 'string') Y.applyUpdate(d.doc, bytes(v.u)); } };
  const load = async (key) => {
    // The changes first, then the snapshot: somebody may fold one into the other in between.
    const upTo = now(), rows = await store.rows(key, null), snap = await store.snap(key), d = { doc: new Y.Doc(), seen: new Set(), owners: new Map(), folded: 0, upTo, at: upTo, was: null, fresh: true };
    if (snap?.s) Y.applyUpdate(d.doc, bytes(snap.s));
    add(d, rows);
    return d;
  };
  // An editor's page folds a long list of changes into one when it opens the document (provider.ts). Where only people who
  // suggest ever come, nobody would, so it is done here.
  const fold = async (key, d) => {
    if (d.seen.size - d.folded <= LONG) return;
    const keys = [...d.seen];
    try { await store.fold(key, (was) => base64(was ? Y.mergeUpdates([bytes(was), Y.encodeStateAsUpdate(d.doc)]) : Y.encodeStateAsUpdate(d.doc)), keys); d.folded = d.seen.size; } catch (e) { log(String(e?.message ?? e)); }
  };
  const forget = (key) => { kept.get(key)?.doc.destroy(); kept.delete(key); };
  const open = async (key) => {
    const d = kept.get(key);
    if (!d || now() - d.at > KEPT_MS) { forget(key); return load(key); }
    // What came since the last look: keys go by the time a page thinks it is, so a little from before that too.
    const upTo = now();
    add(d, await store.rows(key, keyAt(d.upTo - LATE_MS)));
    d.upTo = upTo;
    d.fresh = false;
    return d;
  };
  const keep = (key, d) => {
    kept.delete(key); kept.set(key, d);
    while (kept.size > KEPT) forget(kept.keys().next().value);
  };

  // Whose numbers the change is written under: theirs, or new ones that nobody else has.
  const claim = async (key, d, before, writers, uid) => {
    const news = [];
    for (const id of writers) {
      if (!d.owners.has(id)) d.owners.set(id, (await store.owner(key, id)) ?? null);
      const owner = d.owners.get(id) ?? before.people.ids.get(id) ?? null;
      if (owner === uid) continue;
      if (owner || before.clocks.has(id)) return null;
      const here = hereAs(await store.here(key, id));
      if (here && here !== uid) return null;
      news.push(id);
    }
    return news;
  };
  const attempt = async (key, d, u, uid, client) => {
    // Somebody writing on alone: their text after the last change is the text before this one.
    const before = d.was?.uid === uid ? d.was.read : readFor(d.doc, uid);
    let writers, made = null, why, after;
    try { writers = new Set([client, ...writersIn(u, before.clocks)]); } catch { return { why: 'It can’t be read.' }; }
    const news = await claim(key, d, before, writers, uid);
    if (!news) return { why: 'It is written under somebody else’s number.' };
    const first = (x) => { made ??= x; };
    d.doc.on('update', first);
    try { Y.applyUpdate(d.doc, u); after = readFor(d.doc, uid); why = compare(before, after, (id) => writers.has(id) || before.people.ids.get(id) === uid); } catch { why = 'It can’t be read.'; }
    d.doc.off('update', first);
    d.was = { uid, read: after };
    return { why, made, news };
  };

  // The text kept from the last change is tried first. When it doesn't fit there, everything is read again and that decides.
  const one = async (uid, key, u, client) => {
    for (;;) {
      const d = await open(key), { why, made, news } = await attempt(key, d, u, uid, client).catch((e) => { forget(key); throw e; });
      if (why) {
        forget(key);
        if (!d.fresh) continue;
        log(why);
        return 'refused';
      }
      if (made) {
        try { d.seen.add(await store.save(key, { u: base64(made), by: uid, c: client }, news)); } catch (e) { forget(key); throw e; }
        news.forEach((id) => d.owners.set(id, uid));
        await fold(key, d);
      }
      keep(key, d);
      return 'ok';
    }
  };

  // One at a time in a document, in the order they came.
  const inTurn = (key, run) => {
    const turn = (lines.get(key) ?? Promise.resolve()).then(run).catch((e) => { log(String(e?.message ?? e)); return 'again'; });
    lines.set(key, turn);
    void turn.then(() => { if (lines.get(key) === turn) lines.delete(key); });
    return turn;
  };

  /** 'ok', 'refused', or 'again' (try again in a moment). With `start` instead of a change: the document's first text. */
  return async (uid, data) => {
    const { key, update, client, start } = data ?? {};
    if (!goodKey(key) || !goodKey(uid)) return 'refused';
    if (start !== undefined) {
      if (typeof start !== 'string' || (start && !goodKey(start))) return 'refused';
      return inTurn(key, async () => {
        if (!(await store.may(key, uid))) return 'refused';
        // Begun means there is something in it: a page also saves who is writing, which can come first.
        const { doc: there } = await load(key), begun = there.getXmlFragment('default').length > 0 || there.getMap('layout').size > 0;
        there.destroy();
        if (begun) return 'ok';
        const first = await store.begin(key, start);
        if (first) { const doc = firstText(first); await store.save(key, { u: base64(Y.encodeStateAsUpdate(doc)), by: 'start', c: doc.clientID }, []); forget(key); }
        return 'ok';
      });
    }
    if (typeof update !== 'string' || !update || update.length > MOST_BYTES * 1.4 || !Number.isSafeInteger(client) || client < 0) return 'refused';
    if (update.length % 4 || !/^[A-Za-z0-9+/]+={0,2}$/.test(update)) return 'refused';
    const u = bytes(update);
    if (u.length > MOST_BYTES) return 'refused';
    const minute = Math.floor(now() / 60_000), count = often.get(uid);
    if (often.size > 2000) often.clear();
    often.set(uid, count?.minute === minute ? { minute, n: count.n + 1 } : { minute, n: 1 });
    if (often.get(uid).n > OFTEN) return 'again';
    return inTurn(key, async () => ((await store.may(key, uid)) ? one(uid, key, u, client) : 'refused'));
  };
}
