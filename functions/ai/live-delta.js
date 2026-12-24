// What changed between two versions of the page a teacher is watching, as short edits: text that grew is sent
// as its new ending only. Used on the server to send and in the browser to put the page together.
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

export function changesBetween(before, after, path = [], out = []) {
  if (before === after) return out;
  if (typeof before === 'string' && typeof after === 'string' && before && after.startsWith(before)) { out.push({ p: path, a: after.slice(before.length) }); return out; }
  if (Array.isArray(before) && Array.isArray(after)) {
    if (after.length < before.length) out.push({ p: path, n: after.length });
    after.forEach((v, i) => i < before.length ? changesBetween(before[i], v, [...path, i], out) : out.push({ p: [...path, i], v }));
    return out;
  }
  // A node that became another kind of node is replaced whole, not mended piece by piece.
  if (isObject(before) && isObject(after) && before.type === after.type) {
    for (const key of Object.keys(before)) if (after[key] === undefined) out.push({ p: [...path, key], d: 1 });
    for (const key of Object.keys(after)) if (after[key] !== undefined) before[key] === undefined ? out.push({ p: [...path, key], v: after[key] }) : changesBetween(before[key], after[key], [...path, key], out);
    return out;
  }
  out.push({ p: path, v: after });
  return out;
}

/** The next version. Never changes the one given, so a screen can compare the two. */
export function applyChanges(value, changes) {
  for (const change of changes) value = put(value, change.p, change);
  return value;
}
function put(value, path, change) {
  if (!path.length) {
    if ('v' in change) return change.v;
    if ('a' in change) return (typeof value === 'string' ? value : '') + change.a;
    if ('n' in change) return Array.isArray(value) ? value.slice(0, change.n) : value;
    return value;
  }
  const [key, ...rest] = path;
  if (key === '__proto__' || key === 'constructor') return value;
  const copy = Array.isArray(value) ? [...value] : { ...(isObject(value) ? value : {}) };
  if (!rest.length && change.d) delete copy[key];
  else copy[key] = put(copy[key], rest, change);
  return copy;
}
