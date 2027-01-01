// A small Firestore in memory for the Cantonese tests: documents, collections, merges, batches and transactions, and
// nothing else. test/cantonese/server-emulator.mjs asks the real one. Like the real one, it takes no `undefined`.
export function memoryDb(start = {}) {
  const all = new Map(Object.entries(structuredClone(start)));
  const shot = ref => { const v = all.get(ref.path); return { id: ref.id, ref, exists: v !== undefined, data: () => structuredClone(v), get: k => k.split('.').reduce((o, x) => o?.[x], structuredClone(v)) }; };
  const merge = (a, b) => { const out = { ...a }; for (const [k, v] of Object.entries(b)) out[k] = v && typeof v === 'object' && !Array.isArray(v) && out[k] && typeof out[k] === 'object' && !Array.isArray(out[k]) ? merge(out[k], v) : v; return out; };
  const whole = (v, at = '') => { if (v === undefined) throw Error('undefined at ' + at); if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) whole(x, `${at}.${k}`); };
  const put = (ref, v, o) => void whole(v, ref.path) ?? void all.set(ref.path, structuredClone(o?.merge && all.has(ref.path) ? merge(all.get(ref.path), v) : v));
  const change = (ref, v) => { whole(v, ref.path); if (!all.has(ref.path)) throw Error('No document to update: ' + ref.path); const was = structuredClone(all.get(ref.path)); for (const [k, x] of Object.entries(v)) { const keys = k.split('.'), last = keys.pop(); let o = was; for (const key of keys) o = o[key] ??= {}; o[last] = structuredClone(x); } all.set(ref.path, was); };
  const doc = path => { const ref = { path, id: path.split('/').at(-1), get parent() { return collection(path.split('/').slice(0, -1).join('/')); }, collection: c => collection(`${path}/${c}`), get: async () => shot(ref), set: async (v, o) => put(ref, v, o), update: async v => change(ref, v), delete: async () => void all.delete(path) }; return ref; };
  const query = (path, asks = []) => ({
    doc: id => doc(`${path}/${id}`), add: async v => { const ref = doc(`${path}/new${all.size}`); put(ref, v); return ref; },
    where: (k, how, v) => query(path, [...asks, { k, how, v }]), orderBy: (k, way = 'asc') => query(path, [...asks, { order: k, way }]), limit: n => query(path, [...asks, { most: n }]),
    get: async () => {
      let docs = [...all.keys()].filter(k => k.startsWith(path + '/') && !k.slice(path.length + 1).includes('/')).map(k => shot(doc(k)));
      for (const a of asks) {
        if (a.k) docs = docs.filter(d => { const x = d.get(a.k); return x !== undefined && { '==': x === a.v, '>': x > a.v, '>=': x >= a.v, '<': x < a.v }[a.how]; });
        if (a.order) docs = docs.filter(d => d.get(a.order) !== undefined).sort((x, y) => (x.get(a.order) < y.get(a.order) ? -1 : x.get(a.order) > y.get(a.order) ? 1 : 0) * (a.way === 'desc' ? -1 : 1));
        if (a.most) docs = docs.slice(0, a.most);
      }
      return { docs, empty: !docs.length, size: docs.length };
    },
  });
  const collection = path => query(path);
  const writer = () => { const todo = [], w = { set: (...a) => (todo.push(() => put(...a)), w), update: (...a) => (todo.push(() => change(...a)), w), delete: ref => (todo.push(() => all.delete(ref.path)), w), create: (...a) => (todo.push(() => put(...a)), w) }; return { w, run: () => todo.forEach(f => f()) }; };
  let turn = Promise.resolve();
  return {
    all, doc, collection, getAll: async (...refs) => refs.map(shot),
    batch: () => { const { w, run } = writer(); return Object.assign(w, { commit: async () => run() }); },
    runTransaction: work => { const next = turn.then(async () => { const { w, run } = writer(), out = await work({ ...w, get: async r => (r.path && !r.where ? shot(r) : r.get()), getAll: async (...r) => r.map(shot) }); run(); return out; }); turn = next.catch(() => {}); return next; },
  };
}
