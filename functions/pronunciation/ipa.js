// A recording in IPA, for the teacher only: how it is usually said, and roughly how it sounded. Phrase by phrase, split at the
// learner's own pauses, because much of speech happens between words. The usual line is connected speech made by the rules
// here from our own word list (public/words), and careful speech is just as usual: a sound is picked out as different only
// when it fits neither. Nothing here decides what a learner is told.
import { plainWord, wordsOf } from './areas.js';
import { isVowel, mayBecome, mayGo, mayStart } from './joins.js';

/** The one place where the speech service's names for sounds become our symbols (British, as in a learner's dictionary). */
export const SYMBOL = {
  iy: 'iː', ih: 'ɪ', uh: 'ʊ', uw: 'uː', eh: 'e', ax: 'ə', er: 'ɜː', ao: 'ɔː', ae: 'æ', ah: 'ʌ', aa: 'ɑː', ey: 'eɪ', ay: 'aɪ', oy: 'ɔɪ', ow: 'əʊ', aw: 'aʊ',
  p: 'p', b: 'b', t: 't', d: 'd', k: 'k', g: 'ɡ', f: 'f', v: 'v', th: 'θ', dh: 'ð', s: 's', z: 'z', sh: 'ʃ', zh: 'ʒ', ch: 'tʃ', jh: 'dʒ', m: 'm', n: 'n', ng: 'ŋ', l: 'l', r: 'r', w: 'w', y: 'j', h: 'h',
};
const NAME = { ...Object.fromEntries(Object.entries(SYMBOL).map(([k, v]) => [v, k])), i: 'iy', u: 'uw', ɒ: 'aa', ɪə: 'ih', eə: 'eh', ʊə: 'uh' };
/** Every symbol the teacher can use for a sound. */
export const SOUND_SYMBOLS = Object.keys(NAME);
export const STRESS = 'ˈ', JOIN = '‿', PAUSE = '|';
// Symbols that stand for the same sound here. The service names American vowels, and a weak vowel can be ə or ɪ.
const ALIKE = { ɒ: ['aa', 'ao'], ɑː: ['aa', 'ae'], ɔː: ['ao', 'aa', 'ow'], i: ['iy', 'ih'], u: ['uw', 'uh', 'ax'], ə: ['ax', 'er', 'ih', 'ah', 'eh', 'uh'], ɪ: ['ih', 'ax'], ɪə: ['ih', 'iy'], eə: ['eh', 'ey', 'ae'], ʊə: ['uh', 'uw', 'ao'], ɜː: ['er'], ʌ: ['ah', 'ax'] };
/** `heard`: only what is the same to a listener, so a short vowel for a long one is still different. */
const alike = (symbol, name) => SYMBOL[name] === symbol || !!ALIKE[symbol]?.includes(name);
const sameHeard = (symbol, name, expected) => name === expected || SYMBOL[name] === symbol || (symbol === 'ə' && ['ax', 'er', 'ih', 'ah'].includes(name)) || (symbol === 'ɒ' && ['aa', 'ao'].includes(name)) || (symbol === 'i' && ['iy', 'ih'].includes(name)) || (symbol === 'u' && ['uw', 'uh', 'ax'].includes(name));

const PARTS = [...SOUND_SYMBOLS].sort((a, b) => b.length - a.length);
/** IPA as a list of sounds: [{ t, stress }]. What isn't a sound (a full stop, a second stress) is left out. */
export function soundsIn(ipa) {
  const out = []; let stress = false, s = String(ipa ?? '').normalize('NFC').replace(/g/g, 'ɡ').replace(/ɛ/g, 'e').replace(/ɹ/g, 'r').replace(/:/g, 'ː').replace(/[']/g, STRESS);
  while (s) {
    if (s[0] === STRESS) { stress = true; s = s.slice(1); continue; }
    const p = PARTS.find(x => s.startsWith(x)) ?? (/\p{L}/u.test(s[0]) ? s[0] : '');
    if (p) { out.push({ t: p, ...(stress ? { stress } : {}) }); stress = false; }
    s = s.slice(p.length || 1);
  }
  return out;
}
const vowel = t => { const n = NAME[t]; return n ? isVowel(n) : false; };

// Small words, said weakly inside a phrase and fully at its end or when they are the word that matters: [weak, full].
const WEAK = {
  a: ['ə'], an: ['ən'], the: ['ðə'], and: ['ən', 'ænd'], or: ['ɔː'], but: ['bət', 'bʌt'], of: ['əv', 'ɒv'], to: ['tə', 'tuː'], for: ['fə', 'fɔː'], from: ['frəm', 'frɒm'], at: ['ət', 'æt'], as: ['əz', 'æz'], than: ['ðən'], that: ['ðət', 'ðæt'],
  can: ['kən', 'kæn'], could: ['kəd', 'kʊd'], would: ['wəd', 'wʊd'], should: ['ʃəd', 'ʃʊd'], must: ['məst', 'mʌst'], was: ['wəz', 'wɒz'], were: ['wə', 'wɜː'], are: ['ə', 'ɑː'], am: ['əm', 'æm'], is: ['ɪz'], be: ['bi', 'biː'], been: ['bɪn', 'biːn'],
  have: ['həv', 'hæv'], has: ['həz', 'hæz'], had: ['həd', 'hæd'], do: ['də', 'duː'], does: ['dəz', 'dʌz'], some: ['səm', 'sʌm'], there: ['ðə', 'ðeə'],
  he: ['hi', 'hiː'], she: ['ʃi', 'ʃiː'], we: ['wi', 'wiː'], me: ['mi', 'miː'], you: ['ju', 'juː'], your: ['jɔː'], her: ['hə', 'hɜː'], him: ['hɪm'], his: ['hɪz'], them: ['ðəm', 'ðem'], us: ['əs', 'ʌs'], our: ['aʊə'], they: ['ðeɪ'], their: ['ðeə'], my: ['maɪ'], i: ['aɪ'], it: ['ɪt'], its: ['ɪts'],
  in: ['ɪn'], on: ['ɒn'], by: ['baɪ'], with: ['wɪð'], if: ['ɪf'], so: ['səʊ'], this: ['ðɪs'], these: ['ðiːz'], those: ['ðəʊz'],
};
/** Lines two lists up: [[i, j]], with -1 where one has nothing. */
function lineUp(a, b, cost, gapA, gapB) {
  const m = [[0]], from = [['']];
  for (let i = 0; i <= a.length; i++) for (let j = 0; j <= b.length; j++) {
    if (!i && !j) continue;
    const by = [[i && j ? m[i - 1][j - 1] + cost(a[i - 1], b[j - 1]) : Infinity, 'both'], [i ? m[i - 1][j] + gapA(a[i - 1]) : Infinity, 'a'], [j ? m[i][j - 1] + gapB(b[j - 1]) : Infinity, 'b']].sort((x, y) => x[0] - y[0])[0];
    (m[i] ??= [])[j] = by[0]; (from[i] ??= [])[j] = by[1];
  }
  const out = [];
  for (let i = a.length, j = b.length; i || j;) { const f = from[i][j]; out.unshift([f === 'b' ? -1 : i - 1, f === 'a' ? -1 : j - 1]); if (f !== 'b') i--; if (f !== 'a') j--; }
  return out;
}

/** The sentence cut where the learner paused, or at its punctuation when nobody has listened yet: [[first word, last word]]. */
function cuts(shown, pauses) {
  const out = []; let from = 0;
  shown.forEach((w, i) => { if (i === shown.length - 1 || (pauses ? pauses.includes(i) : /[,;:.!?–—]["”’)]*$/.test(w))) { out.push([from, i]); from = i + 1; } });
  return out;
}

/**
 * phrasesOf({ text, dict, main, heard }) → [{ from, to, start?, end?, words, usual, heard }]
 * `dict`: IPA by word. `heard`: what the server kept (`soundsOf` below), or nothing. In each line a word is { i, segs, join }:
 * `segs` are [{ t, stress?, diff?, ask? }], `join` is what stands before the next word ('' for a space).
 * `heard` is null where the service has no names for the sounds: then only the usual line shows.
 */
export function phrasesOf({ text, dict = {}, main = '', heard }) {
  const list = wordsOf(text), said = heard?.words?.length === list.length ? heard : null;
  const any = !!said?.words.some(w => w.sounds?.length);
  return cuts(list.map(w => w.shown), said ? said.pauses ?? [] : null).map(([from, to]) => {
    const words = list.slice(from, to + 1).map((w, k) => {
      const word = w.word, forms = WEAK[word], last = k === to - from, isMain = word === main, ipa = dict[word];
      const base = soundsIn(forms ? (last || isMain ? forms.at(-1) : forms[0]) : ipa ?? '');
      const segs = base.map((s, at) => ({ ...s, at, name: NAME[s.t] ?? '' }));
      if (segs.length && !segs.some(s => s.stress) && (!forms || isMain) && segs.some(s => vowel(s.t))) segs[0].stress = true;
      return { i: from + k, word, small: !!forms && !isMain, segs, full: segs.map(s => ({ ...s })), join: '', other: forms ? soundsIn(forms[last || isMain ? 0 : forms.length - 1]) : [], known: segs.length > 0 };
    });
    // Usual, connected.
    words.forEach((w, k) => {
      const n = words[k + 1], end = w.segs.at(-1), start = n?.segs[0];
      if (!end || !start) return;
      const toVowel = vowel(start.t), sound = end.name, before = w.segs.at(-2)?.name ?? '';
      if (w.word === 'the' && toVowel) { end.t = 'i'; end.name = 'iy'; }
      if (vowel(end.t)) {
        if (!toVowel) return;
        if (/r(e|’s|'s)?$/.test(w.word) && /(ə|ɔː|ɑː|ɜː)$/.test(end.t)) w.join = 'r' + JOIN;
        else if (/(iː|i|ɪ)$/.test(end.t)) w.join = JOIN + 'ʲ';
        else if (/(uː|u|ʊ)$/.test(end.t)) w.join = JOIN + 'ʷ';
        return;
      }
      if ((sound === 't' || sound === 'd') && before && !isVowel(before) && !['h', 'y', 'w', 'r', 'l'].includes(start.name) && !(before === 'n' || before === 'l') && mayGo(sound, before, start.name)) { w.segs.pop(); return; }
      if (toVowel || start.name === sound) { w.join = JOIN; return; }
      if (sound === 'n') { const to = mayBecome('n', start.name)[0]; if (to) { end.t = SYMBOL[to]; end.name = to; } }
    });
    const mainAt = words.find(w => w.word === main)?.i ?? words.filter(w => !w.small && w.known).at(-1)?.i;
    words.forEach(w => { if (w.i === mainAt) w.main = true; });
    const usual = words.map(w => ({ i: w.i, segs: w.segs, join: w.join, ...(w.main ? { main: true } : {}), ...(w.known ? {} : { spelled: list[w.i].word }) }));
    const times = said ? said.words.slice(from, to + 1).filter(w => w.end > w.start) : [];
    return { from, to, words: list.slice(from, to + 1).map(w => w.shown), ...(times.length ? { start: times[0].start, end: times.at(-1).end } : {}), usual, heard: any ? heardLine(words, said, usual) : null };
  });
}

/** What was heard of one phrase. Marks on `usual` which of its sounds were different. */
function heardLine(words, said, usual) {
  const lines = words.map((w, k) => {
    const h = said.words[w.i], u = usual[k], prev = words[k - 1], next = words[k + 1];
    const nextFirst = next ? said.words[next.i]?.sounds?.find(s => s.expected)?.expected ?? '' : '', prevLast = prev ? said.words[prev.i]?.sounds?.filter(s => s.expected).at(-1)?.expected ?? '' : '';
    const line = { i: w.i, segs: [], join: '', ...(said.strong === w.i ? { main: true } : {}) };
    if (h?.missing) { u.segs.forEach(s => { s.diff = true; }); return { ...line, missing: true }; }
    if (!h?.sounds?.length || h.bad) return { ...line, unclear: true };
    const expected = h.sounds.filter(s => s.expected), pairs = lineUp(w.full, expected, (a, b) => (alike(a.t, b.expected) ? 0 : isVowel(b.expected) === vowel(a.t) ? (vowel(a.t) ? 0.4 : 0.9) : 1.6), () => 0.6, s => (s.expected === 'r' ? 0.1 : 0.6));
    const mark = at => { const s = u.segs.find(x => x.at === at); if (s) s.diff = true; };
    let stress = false, r = false;
    const put = (t, more = {}) => { line.segs.push({ t, ...(stress ? { stress } : {}), ...more }); stress = false; };
    pairs.forEach(([a, b], n) => {
      const full = a < 0 ? null : w.full[a], s = b < 0 ? null : expected[b];
      // Sounds that were added stand where they were heard.
      const from = s ? h.sounds.indexOf(s) : -1;
      for (let x = from - 1; x >= 0 && !h.sounds[x].expected; x--) if (SYMBOL[h.sounds[x].heard] && !h.sounds[x].ask) { if (x || !k || !['y', 'w', 'r'].includes(h.sounds[x].heard)) put(SYMBOL[h.sounds[x].heard], { diff: true }); else line.glide = h.sounds[x].heard; }
      if (full?.stress) stress = true;
      if (!s) { if (full) put(full.t); return; }
      if (!full) { if (s.expected === 'r' && s.heard === 'r' && n === pairs.length - 1) r = true; return; }
      if (!s.ask && sameHeard(full.t, s.heard, s.expected)) return put(full.t);
      if (w.small && s.heard && (['ax', 'ih'].includes(s.heard) && isVowel(s.expected) || w.other.some(o => SYMBOL[s.heard] === o.t))) return put(SYMBOL[s.heard]);
      const isFirst = b === 0, isLast = b === expected.length - 1, before = expected[b - 1]?.expected ?? '';
      if (s.ask) return put('?', { ask: true });
      if ((isLast && (s.heard === '' ? mayGo(s.expected, before, nextFirst) : mayBecome(s.expected, nextFirst).includes(s.heard))) || (isFirst && mayStart(s.expected, prevLast).includes(s.heard)) || (isFirst && w.small && s.expected === 'h' && !s.heard && k > 0)) {
        if (s.heard) put(SYMBOL[s.heard]); else if (isLast) line.gone = before && !isVowel(before) ? 'group' : 'one';
        return;
      }
      // In the middle of three, almost everyone drops it: “asked for”.
      if (!s.heard && !isFirst && !isLast && !isVowel(s.expected) && !isVowel(before) && !isVowel(expected[b + 1].expected)) return;
      mark(full.at);
      if (s.heard) put(SYMBOL[s.heard], { diff: true });
    });
    const tail = h.sounds.at(-1);
    if (tail && !tail.expected && SYMBOL[tail.heard] && !tail.ask) { if (next && ['y', 'w', 'r'].includes(tail.heard)) line.after = tail.heard; else put(SYMBOL[tail.heard], { diff: true }); }
    if (stress && line.segs.length) line.segs[0].stress = true;
    if (Number.isInteger(h.part)) moveStress(line.segs, h.part);
    return { ...line, r, last: expected.at(-1), start: h.start, end: h.end, first: expected[0] };
  });
  // Joins, only where something shows one: a sound that went or changed into the next, one heard between, or no gap at all.
  return lines.map((w, k) => {
    const n = lines[k + 1], out = { i: w.i, segs: w.segs, join: '', ...(w.main ? { main: true } : {}), ...(w.missing ? { missing: true } : {}), ...(w.unclear ? { unclear: true } : {}) };
    if (!n || !w.last || !n.first) return out;
    const toVowel = isVowel(n.first.expected), fromVowel = isVowel(w.last.expected) || (w.last.expected === 'r'), tight = Number.isFinite(n.start) && Number.isFinite(w.end) && n.start - w.end <= 0.02;
    const between = w.after ?? n.glide;
    if (toVowel && fromVowel) {
      const british = words[k].segs.at(-1)?.t ?? '';
      if (between === 'r' || (w.r && vowel(british) && tight)) out.join = 'r' + JOIN; else if (between === 'y') out.join = JOIN + 'ʲ'; else if (between === 'w') out.join = JOIN + 'ʷ';
    } else if (toVowel && w.last.heard && tight) out.join = JOIN;
    else if (w.last.expected === n.first.expected && w.gone !== 'group' && (w.gone || n.first.heard === '' || tight)) out.join = JOIN;
    return out;
  });
}
function moveStress(segs, part) {
  const vowels = segs.flatMap((s, i) => (vowel(s.t) ? [i] : []));
  if (vowels[part] === undefined) return;
  segs.forEach(s => { delete s.stress; });
  const v = vowels[part], at = v > 0 && !vowel(segs[v - 1].t) ? v - 1 : v;
  segs[at].stress = true; segs[at].diff = true;
}
/** One line as text, without slashes. */
export const lineText = line => line.map((w, k) => (w.spelled ?? (w.missing ? '' : w.unclear ? '…' : w.segs.map(s => (s.stress ? STRESS : '') + s.t).join(''))) + (k < line.length - 1 ? w.join || ' ' : '')).join('').replace(/ {2,}/g, ' ').trim();

/** What the teacher wrote, against the usual line: the same shape as a heard line, with one “word” of sounds for each space. */
export function typedLines(phrases, written) {
  const parts = String(written ?? '').split(PAUSE).map(x => x.trim()).filter(Boolean);
  const together = parts.length === phrases.length;
  const groups = together ? phrases.map((p, k) => [[p], parts[k]]) : [[phrases, parts.join(` ${PAUSE} `)]];
  return groups.map(([ps, mine]) => {
    const usual = ps.flatMap(p => p.usual.map(w => ({ ...w, segs: w.segs.map(({ diff: _, ...s }) => ({ ...s })) }))), flat = usual.flatMap(w => w.segs);
    const pieces = mine.split(/(\s+|r?‿[ʲʷ]?)/).filter(Boolean).map(x => (/^(\s+|r?‿[ʲʷ]?)$/.test(x) ? { gap: x.trim() || ' ' } : { segs: soundsIn(x), bar: x === PAUSE })), said = pieces.flatMap(p => p.segs ?? []);
    for (const [a, b] of lineUp(flat, said, (x, y) => (x.t === y.t ? 0 : fits(x, y) ? 0.05 : vowel(x.t) === vowel(y.t) ? 0.7 : 1.6), () => 0.8, () => 0.8)) {
      if (a >= 0 && b >= 0 && (flat[a].t === said[b].t || fits(flat[a], said[b]))) continue;
      if (a >= 0) flat[a].diff = true; if (b >= 0) said[b].diff = true;
    }
    // Careful speech is as usual as connected speech: a t or d that the usual line leaves out, or n before p, is no difference.
    const careful = said.filter(s => s.diff && ['t', 'd'].includes(s.t));
    careful.forEach(s => { const at = said.indexOf(s), next = said[at + 1]; if (next && at && !vowel(said[at - 1].t) && !vowel(next.t) && flat.every(f => !f.diff)) delete s.diff; });
    return { phrases: ps, usual, heard: pieces };
  });
}
const fits = (u, s) => (u.t === 'm' && s.t === 'n') || (u.t === 'ŋ' && s.t === 'n') || (u.t === 'ə' && ['ɪ', 'ʌ', 'æ', 'ɒ', 'ʊ', 'e'].includes(s.t)) || (u.t === 'ɪ' && s.t === 'ə') || ['i|iː', 'i|ɪ', 'u|uː', 'u|ʊ'].includes(u.t + '|' + s.t);

/** What the server keeps for this, from a speech service's answer: the sounds, their times, the pauses and the strongest word. */
export function soundsOf(analysis, { smooth = () => true, parts = {} } = {}) {
  const words = analysis.words.map(w => {
    if (w.missing) return { missing: true };
    const list = (w.sounds ?? []).map(s => ({ expected: s.expected, heard: s.heard, ...(s.expected !== s.heard && (s.close || (s.confidence ?? 0) < 0.5) ? { ask: true } : {}) }));
    const sure = (w.sounds ?? []).map(s => s.confidence ?? 0).sort((a, b) => a - b), bad = !smooth(w) || (sure.length > 0 && sure[sure.length >> 1] < 0.35 && (w.confidence ?? 0) < 0.35), part = parts[plainWord(w.word)];
    return { ...(Number.isFinite(w.start) ? { start: w.start, end: w.end } : {}), ...(bad ? { bad } : {}), ...(Number.isInteger(part) ? { part } : {}), sounds: list };
  });
  const s = analysis.strongest;
  return { words, pauses: (analysis.pauses ?? []).map(p => p.after), ...(s && (s.confidence ?? 0) >= 0.8 ? { strong: s.index } : {}) };
}
/** What a teacher may write: symbols, stress, joins and pauses. */
export const cleanWritten = v => String(v ?? '').normalize('NFC').replace(/[/[\]]/g, '').replace(/[^\p{L}\p{M}ˈˌː.:'‿ʲʷ|?… ]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 600);
