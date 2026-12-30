// A rule that ends in a list, “.card :is(.name, .note)”, is tried by the browser on everything on the page: it files a rule
// under one name, and a list has none. The app has hundreds of those, and each time something changes a phone tried them
// all, on everything that had changed, before it could draw. Here each such rule is written out as the page is built, one
// selector for each name (“.card .name, .card .note”), so it is only tried where it can fit. What it means, how much it
// weighs and where it stands stay exactly the same: test/plain-selectors.test.mjs. Our stylesheets stay as they are written.

const skip = (s, i) => { // past a bracket, a string or an escape that starts at i
  const c = s[i];
  if (c === '\\') return i + 2;
  if (c === '"' || c === "'") { for (i++; i < s.length && s[i] !== c; i++) if (s[i] === '\\') i++; return i + 1; }
  if (c === '(' || c === '[') { const end = c === '(' ? ')' : ']'; for (i++; i < s.length && s[i] !== end;) i = skip(s, i); return i + 1; }
  return i + 1;
};
/** What is between the commas, where none is inside a bracket. */
export function parts(list) {
  const out = [];
  let from = 0;
  for (let i = 0; i < list.length;) { if (list[i] === ',') { out.push(list.slice(from, i).trim()); from = ++i; } else i = skip(list, i); }
  return [...out, list.slice(from).trim()];
}
/** Where the last thing in a selector starts: after its last space, >, + or ~. */
function lastAt(sel) {
  let at = 0;
  for (let i = 0; i < sel.length;) { if (/[\s>+~]/.test(sel[i])) at = ++i; else i = skip(sel, i); }
  return at;
}
const NAME = /^(?:[\w-]|[^\x00-\x7f]|\\.)+/;
/** The pieces of one thing: a tag, .classes, #ids, [attributes], :states and ::parts. Null: something else is in it. */
function pieces(one) {
  const out = [];
  for (let i = 0; i < one.length;) {
    const c = one[i], from = i;
    if (c === '*') { i++; out.push({ k: '*', s: '*' }); continue; }
    if (c === '[') { i = skip(one, i); out.push({ k: '[', s: one.slice(from, i) }); continue; }
    const mark = c === ':' && one[i + 1] === ':' ? '::' : /[.#:]/.test(c) ? c : '';
    const name = one.slice(i + mark.length).match(NAME)?.[0];
    if (!name) return null;
    i += mark.length + name.length;
    let inside;
    if (one[i] === '(') { const end = skip(one, i); inside = one.slice(i + 1, end - 1); i = end; }
    out.push({ k: mark || 'tag', s: one.slice(from, i), name: name.toLowerCase(), inside });
  }
  return out;
}
// States we use, and know how to weigh. A list may hold one a browser has never heard of; written out, it would take the whole rule with it.
const LISTS = /^(is|not|has)$/, STATES = /^(hover|focus|focus-visible|focus-within|active|disabled|enabled|checked|indeterminate|first-child|last-child|only-child|first-of-type|last-of-type|only-of-type|nth-child|nth-last-child|nth-of-type|nth-last-of-type|empty|root|link|visited|target|required|optional|invalid|valid|read-only|read-write|placeholder-shown|lang|dir|open)$/;
const OLD_PARTS = /^(before|after|first-line|first-letter)$/;
const more = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
const most = (all) => all.reduce((a, b) => (more(a, b) >= 0 ? a : b), [0, 0, 0]);
/** How much a selector weighs: ids, classes, tags. Null: not known. */
export function weight(sel) {
  const sum = [0, 0, 0];
  for (let from = 0, i = 0; i <= sel.length;) {
    if (i < sel.length && !/[\s>+~]/.test(sel[i])) { i = skip(sel, i); continue; }
    const one = sel.slice(from, i), all = one ? pieces(one) : [];
    if (!all) return null;
    for (const p of all) {
      if (p.k === '#') sum[0]++;
      else if (p.k === '.' || p.k === '[') sum[1]++;
      else if (p.k === 'tag' || p.k === '::') sum[2]++;
      else if (p.k === ':') {
        if (p.name === 'where') { if (parts(p.inside).some((x) => !weight(x))) return null; }
        else if (LISTS.test(p.name)) {
          const inner = parts(p.inside).map((x) => weight(x.replace(/^[>+~]\s*/, '')));
          if (inner.includes(null)) return null;
          most(inner).forEach((n, k) => { sum[k] += n; });
        } else if (STATES.test(p.name) && !(p.inside && /\bof\b/.test(p.inside))) sum[1]++;
        else if (OLD_PARTS.test(p.name)) sum[2]++;
        else return null;
      }
    }
    from = ++i;
  }
  return sum;
}
// A name the browser files a rule under.
const named = (p) => p.k === '.' || p.k === '#' || p.k === 'tag' || p.k === '[';
const fits = (sel) => { const all = pieces(sel.slice(lastAt(sel))); return !!all && all.some((p) => named(p) || (p.k === ':' && /^(is|where)$/.test(p.name) && parts(p.inside).every(fits))); };
// Nothing fits these, so not being one of them is always true; they only add weight.
const filler = (w) => ':not(#_)'.repeat(w[0]) + ':not(._)'.repeat(w[1]) + ':not(_)'.repeat(w[2]);
const MOST = 80;

/** One selector as the several it stands for, or itself. */
export function plain(sel, room = MOST) {
  const at = lastAt(sel), all = pieces(sel.slice(at));
  if (!all || sel.includes('&') || all.some((p) => p.k === '.' || p.k === '#')) return [sel];
  // One thing in the brackets is filed by its own name; it may hold a list of its own.
  const one = all.findIndex((p) => p.k === ':' && /^(is|where)$/.test(p.name) && parts(p.inside).length === 1);
  if (one >= 0 && !all.some((p) => p.k === 'tag')) {
    const put = (x) => sel.slice(0, at) + all.map((p, i) => (i === one ? `:${p.name}(${x})` : p.s)).join('');
    return plain(all[one].inside, room).map(put);
  }
  const n = all.findIndex((p) => p.k === ':' && /^(is|where)$/.test(p.name) && ((list) => list.every((x) => x && weight(x)) && list.some(fits))(parts(p.inside)));
  if (n < 0) return [sel];
  const { name, inside } = all[n], list = parts(inside), rest = [...all.slice(0, n), ...all.slice(n + 1)].filter((p) => p.k !== '*');
  if (list.length > room || (rest.some((p) => p.k === 'tag') && !list.every((x) => pieces(x.slice(lastAt(x))).some((p) => p.k === '.' || p.k === '#')))) return [sel];
  const heavy = most(list.map(weight)), before = sel.slice(0, at), tag = rest.filter((p) => p.k === 'tag').map((p) => p.s).join(''), end = rest.findIndex((p) => p.k === '::' || (p.k === ':' && OLD_PARTS.test(p.name)));
  const states = rest.slice(0, end < 0 ? undefined : end).filter((p) => p.k !== 'tag').map((p) => p.s).join(''), tail = end < 0 ? '' : rest.slice(end).map((p) => p.s).join('');
  const out = list.map((x) => {
    const same = name === 'is' && !more(weight(x), heavy), alone = !lastAt(x), has = alone && pieces(x);
    // As it is, when it is one thing that weighs as much as the list did, and only one of the two has a tag.
    if (same && alone && !(tag && has.some((p) => p.k === 'tag' || p.k === '*'))) return before + tag + x + states + tail;
    return before + tag + (name === 'where' ? `:where(${x})` : same ? `:is(${x})` : `:where(${x})${filler(heavy)}`) + states + tail;
  });
  return out.flatMap((x) => plain(x, Math.floor(room / list.length)));
}
export const plainSelectors = { postcssPlugin: 'plain-selectors', OnceExit: (root) => root.walkRules((rule) => {
  if (/keyframes/.test(rule.parent?.name ?? '') || !/:(is|where)\(/.test(rule.selector)) return;
  rule.selectors = rule.selectors.flatMap((s) => plain(s));
}) };
