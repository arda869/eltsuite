// What a group is called, the same on the page, in emails and in notifications. A group nobody named goes by the
// first names of who is in it now. `usual` is the name it was given at the start: once somebody types another, the
// two differ, and a typed name is never changed.
const first = (n) => String(n ?? '').trim().split(/\s+/)[0];
const firsts = (keys, names) => keys.map((k) => first(names?.[k])).filter(Boolean);

/** @param {string[]} members @param {Record<string, string>} names */
export const usualGroupName = (members, names) => firsts(members, names).join(', ');

// Groups made before `usual` was kept: theirs is the first name of everyone who was ever in it (someone who leaves
// stays among the names), and nothing else.
function unnamed(g) {
  if (!g.title) return true;
  if (typeof g.usual === 'string') return g.title === g.usual;
  const said = g.title.split(', '), all = firsts(Object.keys(g.names ?? {}), g.names);
  return said.length > 1 && said.sort().join('\n') === all.sort().join('\n');
}

/** @param {{ title?: string; usual?: string; members?: string[]; names?: Record<string, string> }} g @returns {string} */
export const groupName = (g) => (unnamed(g) ? usualGroupName(g.members ?? [], g.names) : '') || g.title || 'Group';
