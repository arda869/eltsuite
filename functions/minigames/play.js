// What a player without an account is given of a minigame. Plain code with nothing of the server in it, so the
// browser tests' stand-in (test/mock/functions.ts) runs the same.
export const MOST_ITEMS = 60;
export const isId = value => typeof value === 'string' && /^[\w-]{1,150}$/.test(value);
export const text = (value, most) => (typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/g, ' ').slice(0, most) : '');

/** The game inside a task's content: the element with this id that holds a game (its words are `items`). */
export function gameIn(node, gameId) {
  if (!node || typeof node !== 'object') return null;
  const a = node.attrs;
  if (a && a.id === gameId) {
    const game = a.mini ?? a.game;
    if (game && typeof game === 'object' && Array.isArray(game.items)) return game;
    if (Array.isArray(a.items) && typeof a.game === 'string') return a;
  }
  for (const child of Array.isArray(node.content) ? node.content : []) { const found = gameIn(child, gameId); if (found) return found; }
  return null;
}

// What a player gets: named one by one, so nothing added to a game later goes out by accident.
const wordKey = value => text(value, 300);
// These can be played with their second part left empty (`optional` in src/minigames/model.ts).
const ALONE = new Set(['potato', 'train', 'echo', 'noughts', 'odd', 'missing', 'track']);
const PICTURES = 8; // the most one line can have
const picture = value => (typeof value === 'string' && value.length <= 2000 && (/^media:[\w-]{1,150}$/.test(value) || /^https:\/\/[^\s"'<>]+$/.test(value)) ? value : '');
const PICTURED = new Set(['bridge', 'popup', 'maze', 'balloon', 'fruit', 'track', 'train', 'echo', 'ladder', 'double']); // a picture can be the whole clue: CLUED in src/minigames/dress.ts
const pictures = value => { const p = (Array.isArray(value) ? value.slice(0, PICTURES) : []).map(picture); return p.some(Boolean) ? p : null; };
/** What a line's pictures show, and whether their words stand with them. */
function about(value, had) {
  const out = {};
  for (const [side, list] of had) (list ?? []).forEach((p, k) => { const a = value?.[side + k]; if (!p || !a || typeof a !== 'object') return; const one = { ...(text(a.alt, 200) ? { alt: text(a.alt, 200) } : {}), ...(typeof a.words === 'boolean' ? { words: a.words } : {}), ...(text(a.credit, 300) ? { credit: text(a.credit, 300) } : {}) }; if (Object.keys(one).length) out[side + k] = one; });
  return Object.keys(out).length ? out : null;
}
/** The words of a field with their marks: names, words, numbers and nothing else. The player reads them as strictly (dress.ts). */
function marked(doc) {
  let left = 400;
  const plain = v => (typeof v === 'string' ? v.slice(0, 60) : typeof v === 'boolean' || Number.isFinite(v) ? v : Array.isArray(v) ? v.slice(0, 12).filter(x => typeof x === 'string').map(x => x.slice(0, 24)) : undefined);
  const attrs = a => Object.fromEntries(Object.entries(a && typeof a === 'object' ? a : {}).filter(([k]) => /^[a-z]{1,20}$/i.test(k)).slice(0, 12).map(([k, v]) => [k, plain(v)]).filter(([, v]) => v !== undefined));
  const type = v => (typeof v === 'string' && /^[a-z]{1,20}$/i.test(v) ? v : '');
  const read = (n, deep) => {
    if (!n || typeof n !== 'object' || deep > 5 || !type(n.type) || left-- <= 0) return [];
    const marks = (Array.isArray(n.marks) ? n.marks.slice(0, 12) : []).filter(m => type(m?.type)).map(m => ({ type: m.type, ...(m.attrs ? { attrs: attrs(m.attrs) } : {}) }));
    if (n.type === 'text') return typeof n.text === 'string' && n.text ? [{ type: 'text', text: n.text.slice(0, 700), ...(marks.length ? { marks } : {}) }] : [];
    return [{ type: n.type, ...(n.attrs ? { attrs: attrs(n.attrs) } : {}), ...(Array.isArray(n.content) ? { content: n.content.flatMap(c => read(c, deep + 1)) } : {}) }];
  };
  return doc?.type === 'doc' ? read(doc, 0)[0] : null;
}
/** look: how the class's games are dressed, when the teacher hasn't chosen for this one. */
export function forGuest(game, title, look) {
  const items = (Array.isArray(game.items) ? game.items : []).map(i => {
    const p = pictures(i?.p), cp = pictures(i?.cp), said = about(i?.about, [['w', p], ['c', cp]]), w = marked(i?.rich?.w), c = marked(i?.rich?.c);
    return { w: text(i?.w, 600), c: text(i?.c, 300), ...(p ? { p } : {}), ...(cp ? { cp } : {}), ...(said ? { about: said } : {}), ...(w || c ? { rich: { ...(w ? { w } : {}), ...(c ? { c } : {}) } } : {}) };
  }).filter(i => i.w && (i.c || ALONE.has(game.game) || (PICTURED.has(game.game) && i.cp?.[0]))).slice(0, MOST_ITEMS);
  const settings = Object.fromEntries(Object.entries(game.settings ?? {}).filter(([k, v]) => /^[a-z]{1,20}$/i.test(k) && (typeof v === 'boolean' || Number.isFinite(v))).slice(0, 20));
  // The one setting that is words: the sentence a missing thing goes into.
  if (game.game === 'missing' && text(game.settings?.frame, 120)) settings.frame = text(game.settings.frame, 120);
  const dressed = [game.look, look].find(l => l === 'young' || l === 'adult' || l === 'simple');
  // A sentence is heard as it is written first; its other orders stand after a slash (sentences.ts).
  const said = new Set(items.flatMap(i => [i.w, i.c, i.w.split(/\s+\/\s+/)[0].trim()]));
  const sounds = (Array.isArray(game.sounds) ? game.sounds : []).filter(s => isId(s?.audioId) && said.has(wordKey(s.say))).map(s => ({ say: wordKey(s.say), audioId: s.audioId, by: s.by === 'own' ? 'own' : 'voice' })).slice(0, MOST_ITEMS * 2);
  return { game: text(game.game, 20), title: text(title, 120), items, settings, ...(dressed ? { look: dressed } : {}), ...(sounds.length ? { sounds } : {}) };
}

// What a minigame says aloud, for the app and the server (functions/speech/spoken-words-call.js). A sentence is heard
// as it is written first. Each is what the AI voice is asked for: a word that is told apart from others names them.
const first = value => text(value, 600).split(/\s+\/\s+/)[0].trim();
const HEARD = {
  safari: i => ({ text: text(i.w, 600), against: text(i.c, 300).split(/[,;/]+/).map(x => x.trim()).filter(Boolean) }),
  // pho-TO-gra-pher: where the strong syllable is, for a word such as “record”.
  drums: i => { const parts = text(i.c, 300).split(/[-·•.|/\s]+/).filter(Boolean), at = parts.map(p => p !== p.toLowerCase() && p === p.toUpperCase()).lastIndexOf(true); return { text: text(i.w, 600), ...(at >= 0 && parts.length > 1 ? { stress: at } : {}) }; },
  train: i => ({ text: first(i.w) }), bugs: i => ({ text: first(i.w) }), echo: i => ({ text: first(i.w) }),
};
/** Everything a game can say, each once. Nothing for a game that says nothing. */
export function saysOf(game) {
  const says = Object.hasOwn(HEARD, game?.game) ? HEARD[game.game] : null, had = new Set();
  return says ? (Array.isArray(game.items) ? game.items : []).slice(0, MOST_ITEMS).map(i => says(i ?? {})).filter(x => x.text && !had.has(x.text) && had.add(x.text)) : [];
}
