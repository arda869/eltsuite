import { DEF } from './formsShown';
import { field, nameKey } from './syntax';
import type { Attrs, Form, Setting } from './types';

// Inside a line: how a word sounds, small pictures and signs, and formatting that Markdown has no sign for.

const ICONS: [string, string[]][] = [
  ['smile', []], ['grin', ['big smile']], ['wink', []], ['love', ['love it']], ['neutral', ['not sure']], ['think', ['thinking']], ['wow', ['surprised']], ['sad', []], ['laugh', ['laughing']], ['cool', []],
  ['thumbsup', ['thumbs up']], ['thumbsdown', ['thumbs down']], ['clap', ['well done']], ['wave', ['hello']], ['check', ['tick']], ['cross', []], ['question', []], ['exclaim', ['important']], ['star', []], ['heart', []], ['fire', ['on fire']], ['trophy', []], ['idea', []],
  ['book', ['read']], ['pen', ['write']], ['speak', []], ['listen', []], ['pair', ['pairs', 'work in pairs']], ['group', ['groups', 'group work']], ['clock', ['time']], ['search', ['look up']], ['target', ['goal']], ['flag', []],
  ['home', []], ['globe', ['world']], ['plane', ['travel']], ['food', []], ['coffee', []], ['music', []], ['camera', []], ['gift', []], ['sun', ['sunny']], ['rain', ['rainy']], ['money', []], ['phone', []],
];
const icon = (text: string) => ICONS.find(([k, also]) => [k, ...also].includes(nameKey(text)))?.[0];
const TONE: Setting = { n: 'colour', p: 'tone', t: { 'text colour': 'ink', 'class colour': 'accent', grey: 'soft' } };
const ACCENT: Setting = { n: 'accent', p: 'accent', t: { British: 'RP', American: 'GA' }, bare: true };
/** Formatting: the words after the colon, with one mark more. */
const mark = (type: string, n: string, also: string[], eg: string, settings: Setting[] = [], tell?: string): Form => ({
  n, also, type: 'mark:' + type, inline: true, settings, eg, tell, base: () => ({ type: 'text', text: '', attrs: {} }),
  read: (it, node, r) => { const attrs = { ...node.attrs }; if (type === 'definition') { const { ...data } = attrs; for (const k of Object.keys(attrs)) delete attrs[k]; attrs.data = data; } return r.inline(it.main).map((x) => ({ ...x, marks: [...(x.marks ?? []).filter((m) => m.type !== type), { type, ...(Object.keys(attrs).length ? { attrs } : {}) }] })); },
});
const LINKS: Attrs = { linking: 'link', 'linking j': 'j', 'linking w': 'w', 'linking r': 'r', 'short pause': 'pause', 'long pause': 'stop' };

export const wordForms: Form[] = [
  {
    n: 'word stress', also: ['stress', 'stressed syllable'], type: 'stress', inline: true, base: () => ({ type: 'stress', attrs: { syllables: [] } }),
    settings: [{ n: 'shown as', also: ['style'], p: 'style', t: 'text' }],
    read: (it, node) => {
      const parts = field(it.main).split(/\s*[·•.]\s*|(?<=\p{L})-(?=\p{L})/u).filter(Boolean), up = parts.findIndex((x) => /\p{L}/u.test(x) && x === x.toUpperCase() && x !== x.toLowerCase() && (x.length > 1 || parts.some((y) => y !== y.toUpperCase()))), tick = parts.findIndex((x) => /^[ˈ']/.test(x));
      const at = tick >= 0 ? tick : Math.max(0, up), whole = parts.every((x) => x === x.toUpperCase());
      node.attrs!.syllables = parts.map((x, i) => { const y = x.replace(/^[ˈ']/, ''); return i === at && tick < 0 && up >= 0 && !(whole && parts.length > 1) ? y.toLowerCase() : y; });
      node.attrs!.stressed = at;
    },
    // A capital in the word itself (“LonDON”) is kept by the sign ˈ instead of capitals.
    write: (node, w) => { const s = (node.attrs?.syllables ?? []) as string[], at = node.attrs?.stressed ?? 0, plain = s.every((x) => x === x.toLowerCase()); return { main: w.field(s.map((x, i) => (i === at ? (plain ? x.toUpperCase() : 'ˈ' + x) : x)).join('-')) }; },
    eg: '{word stress: PHO-to-graph}', tell: 'the syllables with - between them, the strong one in capitals',
  },
  { n: 'IPA', also: ['ipa transcription', 'phonemic script', 'transcription', 'phonetic'], type: 'ipa', inline: true, base: () => ({ type: 'ipa', attrs: { text: '' } }), main: { n: 'sounds', p: 'text', t: 'text', read: (t) => field(t).replace(/^\/(.*)\/$/, '$1') }, settings: [{ n: 'reads aloud', also: ['word', 'say', 'listen'], p: '__say', t: 'text', write: () => null }, ACCENT, { n: 'accent shown', p: 'showAccent', t: 'flag' }], read: (_, node) => { const a = node.attrs!; if (a.__say !== undefined) { a.listen = 'voice'; a.say = a.__say; } delete a.__say; }, write: (node, w) => (node.attrs?.listen === 'voice' ? { after: `; reads aloud: ${w.field(node.attrs.say)}` } : {}), eg: '{IPA: ˈfəʊtəɡrɑːf; reads aloud: photograph}' },
  { n: 'phonemic chart', also: ['sound chart', 'ipa chart'], type: 'phonChart', inline: true, base: () => ({ type: 'phonChart', attrs: {} }), settings: [{ n: 'part', p: 'part', t: { all: 'all', vowels: 'vowels', diphthongs: 'diphs', consonants: 'cons' }, bare: true }, ACCENT], eg: '{phonemic chart; vowels}' },
  { n: 'how a sound is made', also: ['mouth position'], type: 'phonCard', inline: true, is: (a) => a.kind === 'how', base: () => ({ type: 'phonCard', attrs: { kind: 'how' } }), main: { n: 'sound', p: 'sound', t: 'text' }, settings: [ACCENT], eg: '{how a sound is made: θ}' },
  { n: 'sound card', type: 'phonCard', inline: true, base: () => ({ type: 'phonCard', attrs: { kind: 'sound' } }), main: { n: 'sound', p: 'sound', t: 'text' }, settings: [ACCENT], eg: '{sound card: iː}' },
  { n: 'substitution', also: ['substitution slot', 'slot', 'substitution table'], type: 'subst', inline: true, base: () => ({ type: 'subst', attrs: { options: [] } }), main: { n: 'words', p: 'options', t: 'list' }, settings: [{ n: 'lines', p: 'lines', t: { both: 'both', none: 'none', left: 'left', right: 'right' } }], eg: '{substitution: Lisbon / Istanbul / Hong Kong}', tell: 'words that can all fill one place in the sentence' },
  { n: 'icon', type: 'icon', inline: true, base: () => ({ type: 'icon', attrs: { name: 'smile' } }), main: { n: 'name', p: 'name', t: 'text', read: icon }, settings: [TONE], read: (it, _n, r) => { if (it.main) r.note(it.line, `We don’t have an icon called “${field(it.main)}”. Try ${['smile', 'star', 'pair', 'listen', 'book', 'idea'].join(', ')}.`); }, eg: '{icon: star}' },
  { n: 'symbol', also: ['sign', 'grammar symbol'], type: 'sym', inline: true, base: () => ({ type: 'sym', attrs: { text: '+' } }), main: { n: 'sign', p: 'text', t: 'text' }, settings: [{ n: 'shape', p: 'shape', t: { box: 'box', circle: 'circle', none: 'none', underline: 'underline' } }, TONE], eg: '{symbol: V; shape: circle}' },
  ...Object.entries(LINKS).map(([n, k]): Form => ({ n, also: k === 'link' ? ['link sound', 'connected speech'] : k === 'pause' ? ['pause'] : [], type: 'plink', inline: true, is: (a) => (a.k ?? 'link') === k, base: () => ({ type: 'plink', attrs: { k } }), settings: [{ n: 'arc above', p: 's', t: 'flag', read: () => 'over', write: (v) => (v === 'over' ? '' : null) }], eg: `{${n}}` })),
  { n: 'new line', also: ['line break'], type: 'hardBreak', inline: true, base: () => ({ type: 'hardBreak' }), eg: '{new line}' },
  mark('underline', 'underline', ['underlined'], '{underline: these words}'),
  mark('highlight', 'highlighted', ['highlighter', 'highlighted words'], '{highlighted: these words; colour: green}', [{ n: 'colour', p: 'color', t: 'text' }]),
  mark('textColor', 'coloured', ['colored', 'text colour', 'coloured text'], '{coloured: these words; colour: blue}', [{ n: 'colour', p: 'color', t: 'text' }]),
  mark('definition', 'define', ['word with a definition', 'word meaning', 'gloss'], '{define: reluctant; meaning: not wanting to do something}', DEF(''), 'learners press the word and see its meaning'),
  mark('inton', 'intonation', ['tone'], '{intonation: are you ready; rising}', [{ n: 'tone', p: 't', t: { falling: 'fall', rising: 'rise', 'fall-rise': 'fallrise', 'rise-fall': 'risefall', level: 'level' }, bare: true, always: true }, { n: 'as a line', p: 's', t: 'flag', read: () => 'line', write: (v) => (v === 'line' ? '' : null) }]),
  mark('sstress', 'sentence stress', ['stressed word', 'stressed'], '{sentence stress: never}', [{ n: 'how strong', p: 'l', t: { strong: 'strong', weak: 'weak', second: 'second' } }, { n: 'shown as', p: 's', t: 'text' }]),
  mark('speechSound', 'sound change', ['dropped sound', 'silent sound'], '{sound change: t; dropped}', [{ n: 'what happens', p: 'k', t: { dropped: 'drop', changed: 'change', weak: 'weak' }, bare: true }, { n: 'becomes', p: 'to', t: 'text' }, { n: 'shown as', p: 's', t: 'text' }]),
  mark('glabel', 'grammar label', ['label on words'], '{grammar label: has finished; label: V}', [{ n: 'label', p: 'text', t: 'text' }, { n: 'shape', p: 'shape', t: 'text' }, { n: 'colour', p: 'tone', t: { 'text colour': 'ink', 'class colour': 'accent', grey: 'soft' } }, { n: 'below', p: 'at', t: 'flag', read: () => 'below', write: (v) => (v === 'below' ? '' : null) }]),
  // Anything with no words of its own to write: a link to another task, a drawing, something from an older lesson.
  {
    n: 'element', type: 'element', inline: true, base: () => ({ type: 'paragraph' }), eg: '{element: Class game}', main: { n: 'name', p: '__name', t: 'text' },
    read: (it, node, r) => { delete node.attrs!.__name; if (it.kept) return; r.note(it.line, 'This element isn’t in this lesson, so it stayed as text. Copy it from its own lesson, or add it again.'); return {}; },
  },
];
