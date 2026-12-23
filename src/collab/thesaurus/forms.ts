// The form a word is in (walked, happier, children) and another word in the same form. Pure, and British.
export type Form = '' | 's' | 'ed' | 'en' | 'ing' | 'er' | 'est' | 'pl';
export type Pos = 'n' | 'v' | 'a' | 'r';
// Verbs people use whose past isn't -ed: the past, then the past participle where it differs.
const VERBS: Record<string, string> = Object.fromEntries(`be was been;have had;do did done;go went gone;say said;make made;take took taken;come came come;see saw seen;get got;give gave given;find found;think thought;tell told;become became become;leave left;feel felt;put put;bring brought;begin began begun;keep kept;hold held;write wrote written;stand stood;hear heard;let let;mean meant;set set;meet met;run ran run;pay paid;sit sat;speak spoke spoken;lie lay lain;lead led;read read;grow grew grown;lose lost;fall fell fallen;send sent;build built;understand understood;draw drew drawn;break broke broken;spend spent;cut cut;rise rose risen;drive drove driven;buy bought;wear wore worn;choose chose chosen;seek sought;throw threw thrown;catch caught;deal dealt;win won;teach taught;fight fought;sell sold;sing sang sung;eat ate eaten;drink drank drunk;sleep slept;fly flew flown;forget forgot forgotten;swim swam swum;ring rang rung;shake shook shaken;steal stole stolen;hide hid hidden;hit hit;hurt hurt;shut shut;cost cost;beat beat beaten;bite bit bitten;blow blew blown;bend bent;bind bound;bleed bled;breed bred;burst burst;cling clung;creep crept;dig dug;feed fed;flee fled;fling flung;forgive forgave forgiven;forbid forbade forbidden;freeze froze frozen;grind ground;hang hung;kneel knelt;know knew known;lay laid;lend lent;light lit;overcome overcame overcome;ride rode ridden;shine shone;shoot shot;shrink shrank shrunk;sink sank sunk;slide slid;spin spun;split split;spread spread;spring sprang sprung;stick stuck;sting stung;strike struck;strive strove striven;swear swore sworn;sweep swept;swing swung;tear tore torn;wake woke woken;weep wept;wind wound;withdraw withdrew withdrawn;retell retold;rewrite rewrote rewritten;undergo underwent undergone;undertake undertook undertaken;mistake mistook mistaken;foresee foresaw foreseen;uphold upheld;withhold withheld;overtake overtook overtaken;quit quit;bid bid;cast cast;broadcast broadcast;slay slew slain;tread trod trodden;stride strode stridden;arise arose arisen;awake awoke awoken;bear bore borne;behold beheld;ascertain ascertained`.split(';').map((v) => { const [b, ...f] = v.split(' '); return [b, f.join(' ')]; }));
const NOUNS: Record<string, string> = { child: 'children', man: 'men', woman: 'women', person: 'people', foot: 'feet', tooth: 'teeth', goose: 'geese', mouse: 'mice', ox: 'oxen', sheep: 'sheep', fish: 'fish', deer: 'deer', series: 'series', species: 'species', aircraft: 'aircraft', life: 'lives', wife: 'wives', knife: 'knives', leaf: 'leaves', loaf: 'loaves', half: 'halves', shelf: 'shelves', self: 'selves', thief: 'thieves', wolf: 'wolves', calf: 'calves', crisis: 'crises', analysis: 'analyses', basis: 'bases', thesis: 'theses', hypothesis: 'hypotheses', phenomenon: 'phenomena', criterion: 'criteria', potato: 'potatoes', tomato: 'tomatoes', hero: 'heroes', echo: 'echoes' };
const COMPARE: Record<string, [string, string]> = { good: ['better', 'best'], well: ['better', 'best'], bad: ['worse', 'worst'], far: ['further', 'furthest'], little: ['less', 'least'] };
const flip = (f: (b: string) => string[]) => (all: string[]) => { const m = new Map<string, string[]>(); for (const b of all) for (const x of f(b)) m.set(x, [...(m.get(x) ?? []), b]); return m; };
const PAST = flip((b) => [VERBS[b].split(' ')[0]])(Object.keys(VERBS)), PART = flip((b) => [VERBS[b].split(' ').pop()!])(Object.keys(VERBS)), PLURAL = flip((b) => [NOUNS[b]])(Object.keys(NOUNS));

/** Whether its last letter is doubled before an ending: stop, plan, travel, prefer. */
const TWICE = new Set('travel cancel label model level signal control patrol rebel compel propel excel quarrel fuel dial equal counsel marvel begin prefer refer defer occur recur incur admit commit permit submit omit transmit regret forget upset equip kidnap worship handicap'.split(' '));
const doubles = (w: string) => TWICE.has(w) || (/^[^aeiou]*(?:qu)?[aeiou][bdfgklmnprtvz]$/.test(w) && !/[^aeiou]y$/.test(w)) || /^(un|re|out|over)[^aeiou]+[aeiou][bdgmnpt]$/.test(w);
const add = (w: string, end: 'ed' | 'ing' | 'er' | 'est') => {
  if (end === 'ing') { if (/ie$/.test(w)) return w.slice(0, -2) + 'ying'; if (/[^aeoy]e$|ue$/.test(w)) return w.slice(0, -1) + 'ing'; return (doubles(w) ? w + w.slice(-1) : w) + 'ing'; }
  if (/e$/.test(w)) return w + end.slice(1);
  if (/[^aeiou]y$/.test(w)) return w.slice(0, -1) + 'i' + end;
  return (doubles(w) ? w + w.slice(-1) : w) + end;
};
const plural = (w: string) => NOUNS[w] ?? (/[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(?:s|x|z|ch|sh)$/.test(w) ? w + 'es' : /(?:wo)?man$/.test(w) && !/human$|german$/.test(w) ? w.slice(0, -2) + 'en' : w + 's');
const third = (w: string) => ({ be: 'is', have: 'has', do: 'does', go: 'goes', undergo: 'undergoes' })[w] ?? (/[^aeiou]y$/.test(w) ? w.slice(0, -1) + 'ies' : /(?:s|x|z|ch|sh|[^aeiou]o)$/.test(w) ? w + 'es' : w + 's');

/** The word in that form, or null where that isn't easy (more beautiful is given for er). */
export function inForm(word: string, form: Form, pos: Pos): string | null {
  if (!form) return word;
  // set off → setting off: the verb comes first; art teacher → art teachers: the noun last.
  const parts = word.split(' ');
  if (parts.length > 1) {
    if (pos === 'v') { const v = inForm(parts[0], form, pos); return v && [v, ...parts.slice(1)].join(' '); }
    if (pos === 'n') { if (/^(of|in|to|for|with|at)$/.test(parts[1])) return [plural(parts[0]), ...parts.slice(1)].join(' '); return [...parts.slice(0, -1), plural(parts[parts.length - 1])].join(' '); }
  }
  if (pos === 'n') return form === 'pl' || form === 's' ? plural(word) : null;
  if (pos === 'v') return form === 's' ? third(word) : form === 'ing' ? add(word, 'ing') : form === 'ed' ? (VERBS[word]?.split(' ')[0] ?? add(word, 'ed')) : form === 'en' ? (VERBS[word]?.split(' ').pop() ?? add(word, 'ed')) : null;
  if (form !== 'er' && form !== 'est') return null;
  if (COMPARE[word]) return COMPARE[word][form === 'er' ? 0 : 1];
  const beats = word.replace(/e$/, '').match(/[aeiouy]+/g)?.length ?? 1;
  if (pos === 'a' && !/ed$|ing$|ful$|ous$|ic$/.test(word) && (beats === 1 || (beats === 2 && /y$|le$|ow$|er$/.test(word)))) return add(word, form);
  return (form === 'er' ? 'more ' : 'most ') + word;
}

/** What a word may be a form of, the likeliest first. The word itself is always among them. */
export function basesOf(word: string): { base: string; form: Form; pos: Pos[] }[] {
  const w = word.toLowerCase(), out: { base: string; form: Form; pos: Pos[] }[] = [], put = (base: string, form: Form, ...pos: Pos[]) => { if (base.length > 1 && !out.some((o) => o.base === base && o.form === form)) out.push({ base, form, pos }); };
  for (const b of PAST.get(w) ?? []) put(b, b === w ? '' : 'ed', 'v');
  for (const b of PART.get(w) ?? []) if (!out.some((o) => o.base === b)) put(b, b === w ? '' : 'en', 'v');
  for (const b of PLURAL.get(w) ?? []) put(b, b === w ? '' : 'pl', 'n');
  for (const [b, [er, est]] of Object.entries(COMPARE)) if (w === er || w === est) put(b, w === er ? 'er' : 'est', 'a', 'r');
  if (({ is: 'be', has: 'have', does: 'do' } as Record<string, string>)[w]) put(({ is: 'be', has: 'have', does: 'do' } as Record<string, string>)[w], 's', 'v');
  // Each ending is taken off in every way, and kept only where putting it back gives the word again.
  const stems = (cut: number, ...ends: string[]) => ends.map((e) => w.slice(0, w.length - cut) + e);
  const tryAll = (list: string[], form: Form, ...pos: Pos[]) => { for (const b of list) for (const p of pos) if (inForm(b, form, p) === w) { put(b, form, ...pos); break; } };
  if (/s$/.test(w) && !/ss$/.test(w)) { const list = [...stems(1, ''), ...(/es$/.test(w) ? stems(2, '') : []), ...(/ies$/.test(w) ? stems(3, 'y') : [])]; tryAll(list, 's', 'v', 'n'); }
  if (/ed$/.test(w)) tryAll([...stems(2, ''), ...stems(1, ''), ...(/ied$/.test(w) ? stems(3, 'y') : []), ...(/(.)\1ed$/.test(w) ? stems(3, '') : [])], 'ed', 'v');
  if (/ing$/.test(w)) tryAll([...stems(3, '', 'e'), ...(/ying$/.test(w) ? stems(4, 'ie') : []), ...(/(.)\1ing$/.test(w) ? stems(4, '') : [])], 'ing', 'v');
  for (const [end, n] of [['er', 2], ['est', 3]] as const) if (w.endsWith(end)) tryAll([...stems(n, '', 'e'), ...(w.endsWith('i' + end) ? stems(n + 1, 'y') : []), ...(new RegExp('(.)\\1' + end + '$').test(w) ? stems(n + 1, '') : [])], end, 'a');
  return [...out.filter((o) => !o.form), { base: w, form: '' as Form, pos: ['n', 'v', 'a', 'r'] as Pos[] }, ...out.filter((o) => o.form)].filter((o, i, all) => all.findIndex((x) => x.base === o.base && x.form === o.form) === i);
}

/** With the capitals the old word had. */
export const caseLike = (was: string, now: string) => (was.length > 1 && was === was.toUpperCase() && was !== was.toLowerCase() ? now.toUpperCase() : /^\p{Lu}/u.test(was) ? now[0].toUpperCase() + now.slice(1) : now);
/** a or an, as the word sounds. */
export const articleFor = (word: string) => (/^(?:hour|honest|honour|heir)/i.test(word) || (/^[aeiou]/i.test(word) && !/^(?:uni(?!n)|use|usu|eu|one\b|once|ut[ei]|ubiq)/i.test(word)) ? 'an' : 'a');
