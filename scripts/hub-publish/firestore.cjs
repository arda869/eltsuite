// Stands in for firebase/firestore when the release publishes to the Resource Hub (scripts/hub-publish.mjs).
// It has only what loading and publishing use. Reads come from the database and from what this run has
// written so far; writes wait here. commit() then saves them all at once, or none of them, after checking
// that nothing it read has changed. There is no delete: anything that would remove something stops the run.
'use strict';
const { randomBytes } = require('node:crypto');

/** Where reads come from. get(path) gives { data, version } or null; list(path, filters) gives rows with their paths. */
let source = null;
let serverTime = () => new Date();
/** What was read, and its version then (null: it wasn't there). */
let seen = new Map();
let waiting = new Map();
/** Ids to give new documents of a collection, in order, before making new ones up. */
let ids = new Map();

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const autoId = () => Array.from(randomBytes(20), byte => LETTERS[byte % LETTERS.length]).join('');
const refuse = what => { throw new Error(`The release doesn’t ${what}.`); };
const plain = value => !!value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype;

/** A copy as the database keeps it: keys in its order, and nothing it can't hold. */
function kept(value, where = '', inList = false) {
  if (value === undefined) throw new Error(`${where || 'A document'} has no value.`);
  if (Array.isArray(value)) {
    if (inList) throw new Error(`${where} is a list inside a list, which the database can’t keep.`);
    return value.map((item, index) => kept(item, `${where}[${index}]`, true));
  }
  if (!plain(value)) return value;
  return Object.fromEntries(Object.keys(value).sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b))).map(key => [key, kept(value[key], where ? `${where}.${key}` : key)]));
}

const pathOf = (from, parts) => [from?.path, ...parts].filter(Boolean).join('/');
const docRef = path => {
  if (path.split('/').length % 2) throw new Error(`${path} isn’t a document.`);
  return { type: 'document', path, id: path.slice(path.lastIndexOf('/') + 1), parent: { type: 'collection', path: path.slice(0, path.lastIndexOf('/')) } };
};
const collection = (from, ...parts) => ({ type: 'collection', path: pathOf(from, parts) });
const doc = (from, ...parts) => docRef(from.type === 'collection' && !parts.length ? `${from.path}/${ids.get(from.path)?.shift() ?? autoId()}` : pathOf(from, parts));

const snapshot = (path, data) => {
  const own = data ? kept(data) : undefined;
  return { id: path.slice(path.lastIndexOf('/') + 1), ref: docRef(path), exists: () => !!own, data: () => own, get: field => field.split('.').reduce((at, key) => at?.[key], own) };
};
async function read(path) {
  if (waiting.has(path)) return waiting.get(path);
  const found = await source.get(path);
  const version = found?.version ?? null;
  if (seen.has(path) && String(seen.get(path)) !== String(version)) throw new Error('Something changed while the release was working.');
  seen.set(path, version);
  return found?.data ?? null;
}
const getDoc = async ref => snapshot(ref.path, await read(ref.path));

const where = (field, op, value) => ['==', 'array-contains'].includes(op) ? { field, op, value } : refuse(`search with ${op}`);
const query = (from, ...filters) => ({ type: 'query', path: from.path, filters: [...(from.filters ?? []), ...filters.map(filter => filter?.op ? filter : refuse('sort or limit a list'))] });
const fits = (data, { field, op, value }) => op === '==' ? data[field] === value : Array.isArray(data[field]) && data[field].includes(value);
async function getDocs(from) {
  const filters = from.filters ?? [];
  const rows = new Map((await source.list(from.path, filters)).map(row => [row.path, row.data]));
  for (const [path, data] of waiting) if (docRef(path).parent.path === from.path) { if (filters.every(filter => fits(data, filter))) rows.set(path, data); else rows.delete(path); }
  const docs = [...rows].sort(([a], [b]) => a < b ? -1 : 1).map(([path, data]) => snapshot(path, data));
  return { docs, size: docs.length, empty: !docs.length, forEach: each => docs.forEach(each) };
}

function put(ref, data, options) {
  if (options) refuse('merge into a document');
  waiting.set(ref.path, kept(data));
}
async function change(ref, patch) {
  const now = await read(ref.path);
  if (!now) throw new Error(`${ref.path} isn’t there to change.`);
  if (Object.keys(patch).some(key => key.includes('.'))) refuse('change part of a field');
  waiting.set(ref.path, kept({ ...now, ...patch }));
}
const setDoc = async (ref, data, options) => put(ref, data, options);
const updateDoc = change;
const noDelete = () => refuse('delete anything');
function writeBatch() {
  const jobs = [];
  return { set: (...args) => { jobs.push(() => put(...args)); }, update: (...args) => { jobs.push(() => change(...args)); }, delete: noDelete, commit: async () => { for (const job of jobs) await job(); } };
}
async function runTransaction(_db, work) {
  const jobs = [];
  const result = await work({ get: getDoc, set: (...args) => { jobs.push(() => put(...args)); }, update: (...args) => { jobs.push(() => change(...args)); }, delete: noDelete });
  for (const job of jobs) await job();
  return result;
}

const store = {
  /** Starts again with nothing waiting. */
  start(from, options = {}) { source = from; serverTime = options.serverTime ?? serverTime; seen = new Map(); waiting = new Map(); ids = new Map(Object.entries(options.ids ?? {}).map(([path, list]) => [path, [...list]])); },
  /** What would be written: each path with its data, and whether it is there already. */
  async writes() {
    const rows = [];
    for (const [path, data] of waiting) {
      if (!seen.has(path)) seen.set(path, (await source.get(path))?.version ?? null);
      rows.push({ path, data, existed: seen.get(path) !== null });
    }
    return rows;
  },
  /** Everything read, with its version, for commit to check again. */
  seen: () => new Map(seen),
};

/** The same functions, for the script to use beside the app's code. */
store.api = { collection, doc, getDoc, getDocs, setDoc };

module.exports = {
  store, collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc, writeBatch, runTransaction,
  serverTimestamp: () => serverTime(), deleteDoc: noDelete, deleteField: noDelete,
};
