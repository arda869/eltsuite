// Makes the thesaurus (public/thesaurus) from WordNet 3.1's own files, in 256 small files.
// Its licence goes with it. Run once, by hand: node scripts/thesaurus-data.mjs <WordNet dict folder>
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import nspell from 'nspell';
import { bucketOf } from '../src/collab/thesaurus/bucket.js';
const from = process.argv[2], to = 'public/thesaurus';
if (!from) throw Error('Give the folder with WordNet’s data and index files.');
const POS = { n: 'noun', v: 'verb', a: 'adj', r: 'adv' }, text = (f) => readFile(`${from}/${f}`, 'latin1');
const sets = new Map(), order = new Map(), used = new Map(), total = new Map();
for (const [p, name] of Object.entries(POS)) {
  for (const line of (await text('data.' + name)).split('\n')) {
    if (!/^\d/.test(line)) continue;
    const [left, gloss = ''] = line.split(' | '), t = left.trim().split(' '), n = parseInt(t[3], 16), words = [], links = [];
    for (let i = 0; i < n; i++) words.push(t[4 + i * 2].replace(/\((?:p|a|ip)\)$/, '').replaceAll('_', ' '));
    const at = 4 + n * 2, count = Number(t[at]);
    for (let i = 0; i < count; i++) { const [kind, id, pos, where] = t.slice(at + 1 + i * 4, at + 5 + i * 4); links.push({ kind, id: (pos === 's' ? 'a' : pos) + id, from: parseInt(where.slice(0, 2), 16), to: parseInt(where.slice(2), 16) }); }
    const parts = gloss.trim().split(/;\s*(?=")/)[0];
    sets.set(p + t[0], { words, links, gloss: parts.replace(/`/g, '‘').replace(/'(?=\s|$|[),;.])/g, '’').replace(/'/g, '’').replace(/;\s*$/, '').trim() });
  }
  for (const line of (await text('index.' + name)).split('\n')) {
    if (!line || line[0] === ' ') continue;
    const t = line.trim().split(' '), n = Number(t[2]);
    order.set(p + ' ' + t[0].replaceAll('_', ' '), t.slice(-n));
  }
}
for (const line of (await text('index.sense')).split('\n')) {
  const [key, id, , count] = line.trim().split(' '); if (!key) continue;
  const [word, rest] = key.split('%'), p = { 1: 'n', 2: 'v', 3: 'a', 4: 'r', 5: 'a' }[rest[0]], w = word.replaceAll('_', ' ');
  used.set(p + id + ' ' + w, Number(count)); total.set(w, (total.get(w) ?? 0) + Number(count));
}
// British spellings: WordNet explains things in American ones.
const words_ = async (v) => nspell(await readFile(`public/spelling/${v}.aff`, 'utf8'), await readFile(`public/spelling/${v}.dic`, 'utf8'));
const gb = await words_('en-GB'), us = await words_('en-US'), told = new Map([['program', 'programme'], ['programs', 'programmes'], ['jewelry', 'jewellery'], ['gray', 'grey'], ['pajamas', 'pyjamas'], ['fetus', 'foetus'], ['airplane', 'aeroplane'], ['favor', 'favour'], ['fulfill', 'fulfil'], ['skillful', 'skilful'], ['meager', 'meagre'], ['practiced', 'practised'], ['practicing', 'practising']]);
const british = (w) => {
  if (told.has(w)) return told.get(w);
  let out = w;
  if (/^[a-z]{4,}$/.test(w) && !gb.correct(w) && us.correct(w)) out = [[/or/, 'our'], [/or(?=[a-z]*$)/, 'our'], [/er$/, 're'], [/ers$/, 'res'], [/ered$/, 'red'], [/ense/, 'ence'], [/yz/, 'ys'], [/iz/, 'is'], [/og$/, 'ogue'], [/ogs$/, 'ogues'], [/l(ed|ing|er|ers|ous)$/, 'll$1'], [/ll/, 'l'], [/e/, 'ae'], [/e/, 'oe'], [/p(ed|ing|er)$/, 'pp$1'], [/^mold/, 'mould'], [/^plow/, 'plough'], [/ck$/, 'que']].map(([a, b]) => w.replace(a, b)).find((x) => x !== w && gb.correct(x)) ?? w;
  told.set(w, out);
  return out;
};
const inBritish = (t) => t.replace(/[a-z]+/g, british);
// Nothing coarse, insulting or sexual is ever offered or explained: this is used with learners on the screen.
const RUDE = /ethnic slur|slur|vulgar|obscen|offensive|derogat|disparag|sexual|prostitut|coitus|genital|penis|vagina|masturbat|orgasm|copulat|fornicat|intercourse|excrement|excretory|defecat|buttocks|erotic|pornograph|homosexual|lesbian|rape\b|a person of (?:Black|Jewish)|negroid|mentally (?:retarded|deficient)|feces|urinat/i;
const labels = new Set([...sets].filter(([, s]) => s.words.some((w) => /^(ethnic slur|disparagement|vulgarism|obscenity|dirty word|derogation|depreciation)$/.test(w))).map(([id]) => id));
const rude = new Set([...sets].filter(([, s]) => RUDE.test(s.gloss) || s.links.some((l) => l.kind === ';u' && labels.has(l.id))).map(([id]) => id));
const never = new Set([...rude].flatMap((id) => sets.get(id).words.map((w) => w.toLowerCase())).filter((w) => { const ids = Object.keys(POS).flatMap((p) => (order.get(p + ' ' + w) ?? []).map((i) => p + i)); const bad = ids.filter((i) => rude.has(i)).reduce((t, i) => t + (used.get(i + ' ' + w) ?? 0), 0); return (total.get(w) ?? 0) < 6 || bad * 5 > total.get(w) || rude.has(ids[0]); }));
const good = (w, head) => /^[a-z][a-z' -]*$/.test(w) && w !== head && !never.has(w) && w.split(' ').length <= 3 && w !== 'white' && w !== 'black' && ((total.get(w) ?? 0) > 0 || (!w.includes(' ') && gb.correct(w)));
for (const w of 'bitch bitchy bitchiness bastard whore slut cunt fuck fucking shit shitty piss pissed crap crappy arse ass asshole arsehole tit tits boob boobs cock prick dick bugger sod wog wop spic kike dyke coon chink gook squaw midget cripple crippled retard retarded spastic negro negroid coloured colored mulatto savage savages heathen tranny queer fag faggot poof fairy hooker tart floozy slattern hussy wench nazi jap paki gyp jew shag bonk hump knocker fornicate lunatic nutter nutcase psycho cretin cretinous mongoloid moron moronic imbecile idiot idiotic halfwit darky darkie honky cracker frig wank screwing screw rape raped'.split(' ')) never.add(w);
const rank = (list, times = (w) => total.get(w) ?? 0) => [...new Set(list)].sort((a, b) => times(b) - times(a));
const brief = (g) => { let t = g.replace(/^\([^)]*\)\s*(?=\S)/, (m) => (/^\((?:often|usually|sometimes|used|followed)/.test(m) ? '' : m)); if (t.length > 90) t = t.split(/;\s/)[0]; return t.length > 100 ? t.slice(0, 99).replace(/[\s,;(]+\S*$/, '') + '…' : t; };
const files = new Map();
let words = 0;
for (const head of [...new Set([...order.keys()].map((k) => k.slice(2)))].sort()) {
  if (head.includes(' ') ? !total.get(head) : !(gb.correct(head) || us.correct(head) || total.get(head))) continue;
  if (!/^[a-z][a-z' -]*$/.test(head) || head.length < 2 || head.split(' ').length > 3 || never.has(head)) continue;
  const senses = [];
  for (const p of Object.keys(POS)) (order.get(p + ' ' + head) ?? []).forEach((off, i) => {
    const id = p + off, s = sets.get(id);
    if (!s || rude.has(id) || s.words.some((w) => w.toLowerCase() === head && w !== head)) return;
    const uk = (list) => [...new Set(list.map(inBritish))].filter((w) => w !== head && w !== inBritish(head));
    const same = uk(rank(s.words.filter((w) => good(w, head)), (w) => used.get(id + ' ' + w) ?? 0)), taken = new Set(same), mine = s.words.indexOf(head) + 1;
    const count = new Map(), linked = (kinds, own) => uk(rank(s.links.filter((l) => kinds.includes(l.kind) && !rude.has(l.id) && (!own || !l.from || l.from === mine)).flatMap((l) => { const o = sets.get(l.id)?.words ?? []; const put = l.to && own ? [o[l.to - 1]] : o.slice(0, 2); for (const w of put) count.set(w, Math.max(count.get(w) ?? 0, used.get(l.id + ' ' + w) ?? 0)); return put; }).filter((w) => w && good(w, head) && !taken.has(w)), (w) => count.get(w) ?? 0)).filter((w) => !taken.has(w));
    // Adjectives point to words like them; nouns and verbs to more exact ones, if people really use them.
    const near = linked(p === 'a' ? ['&', '^'] : ['~', '$']).filter((w) => p === 'a' || count.get(w) || (total.get(w) ?? 0) > 2).slice(0, 10);
    let opposite = linked(['!'], true);
    if (!opposite.length && p === 'a') opposite = uk(rank(s.links.filter((l) => l.kind === '&').flatMap((l) => sets.get(l.id).links.filter((x) => x.kind === '!').flatMap((x) => sets.get(x.id)?.words ?? [])).filter((w) => good(w, head))));
    if (same.length || near.length > 1 || opposite.length) senses.push({ p, n: used.get(id + ' ' + head) ?? 0, i, row: [p, brief(inBritish(s.gloss)), same.slice(0, 12), near, opposite.slice(0, 4)] });
  });
  if (!senses.length) continue;
  // The commonest meanings first; rare ones only where there is room.
  senses.sort((a, b) => b.n - a.n || a.i - b.i);
  const keep = senses.filter((s, i) => i < 3 || (s.n > 0 && i < 8)), key = bucketOf(head);
  if (!files.has(key)) files.set(key, {});
  files.get(key)[head] = keep.map((s) => { while (s.row.length > 3 && !s.row[s.row.length - 1].length) s.row.pop(); return s.row; });
  words++;
}
await rm(to, { recursive: true, force: true }); await mkdir(to, { recursive: true });
let size = 0, most = 0;
for (const [key, all] of files) { const s = JSON.stringify(all); size += s.length; most = Math.max(most, s.length); await writeFile(`${to}/${key}.json`, s); }
const licence = (await text('data.adj')).split('\n').filter((l) => l.startsWith('  ')).map((l) => l.replace(/^ {2}\d+ ?/, '').trimEnd()).join('\n');
await writeFile(`${to}/wordnet-license`, licence.trim() + '\n');
console.log(`${words} words in ${files.size} files, ${Math.round(size / 1024)} KB, the largest ${Math.round(most / 1024)} KB`);
