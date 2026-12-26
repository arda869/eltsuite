// A little English for Bug hunt: other forms of a word that a learner might choose by mistake. Only forms that are
// spelt right for certain are given; where a form can't be known, none is.

/** Small words that are easily mixed up, together. */
const FAMILIES = [
  'a an the some any', 'in on at to for from with by of into', 'since for during ago', 'I me my mine myself', 'you your yours yourself',
  'he him his himself', 'she her hers herself', 'it its it’s itself', 'we us our ours ourselves', 'they them their theirs there',
  'this that these those', 'who which that whose where', 'what which how why when', 'much many more most', 'few little less fewer', 'too very so enough',
  'some any no every', 'someone anyone everyone no one', 'something anything everything nothing', 'and but so or because', 'although because so despite',
  'if when unless until', 'am is are was were been be', 'isn’t aren’t wasn’t weren’t', 'do does did doing', 'don’t doesn’t didn’t', 'have has had having',
  'haven’t hasn’t hadn’t', 'will would can could', 'should must may might', 'won’t wouldn’t can’t couldn’t', 'I’m I I’ve I’ll', 'you’re your you’ve', 'they’re their there', 'he’s his he',
  'good better best well', 'bad worse worst badly', 'far further farther', 'as than like that', 'yet already still just', 'always usually never often',
  'child children childs', 'man men mans', 'woman women womans', 'person people persons', 'fun funny funnier', 'interested interesting interest', 'bored boring bore', 'tired tiring', 'excited exciting excite',
  'say tell speak talk', 'said told spoke talked', 'make do take have', 'made did took had', 'look see watch', 'borrow lend', 'go come', 'other another others', 'also too either', 'both all each', 'over under above below', 'before after while',
].map((f) => f.split(' '));
// base, with he or she, past, after “have”, with -ing.
const VERBS = `be is was been being|become becomes became become becoming|begin begins began begun beginning|break breaks broke broken breaking|bring brings brought brought bringing|build builds built built building
|buy buys bought bought buying|catch catches caught caught catching|choose chooses chose chosen choosing|come comes came come coming|cost costs cost cost costing|cut cuts cut cut cutting|do does did done doing|draw draws drew drawn drawing
|drink drinks drank drunk drinking|drive drives drove driven driving|eat eats ate eaten eating|fall falls fell fallen falling|feel feels felt felt feeling|find finds found found finding|fly flies flew flown flying|forget forgets forgot forgotten forgetting
|get gets got got getting|give gives gave given giving|go goes went gone going|grow grows grew grown growing|have has had had having|hear hears heard heard hearing|hold holds held held holding|keep keeps kept kept keeping|know knows knew known knowing
|learn learns learnt learned learning|leave leaves left left leaving|lend lends lent lent lending|let lets let let letting|lose loses lost lost losing|make makes made made making|mean means meant meant meaning|meet meets met met meeting|pay pays paid paid paying
|put puts put put putting|read reads read read reading|ride rides rode ridden riding|run runs ran run running|say says said said saying|see sees saw seen seeing|sell sells sold sold selling|send sends sent sent sending|sing sings sang sung singing
|sit sits sat sat sitting|sleep sleeps slept slept sleeping|speak speaks spoke spoken speaking|spend spends spent spent spending|stand stands stood stood standing|swim swims swam swum swimming|take takes took taken taking|teach teaches taught taught teaching
|tell tells told told telling|think thinks thought thought thinking|understand understands understood understood understanding|wake wakes woke woken waking|wear wears wore worn wearing|win wins won won winning|write writes wrote written writing
|live lives lived lived living|like likes liked liked liking|love loves loved loved loving|move moves moved moved moving|use uses used used using|arrive arrives arrived arrived arriving|decide decides decided decided deciding|hope hopes hoped hoped hoping
|invite invites invited invited inviting|dance dances danced danced dancing|close closes closed closed closing|change changes changed changed changing|believe believes believed believed believing|agree agrees agreed agreed agreeing|smile smiles smiled smiled smiling
|stop stops stopped stopped stopping|plan plans planned planned planning|travel travels travelled travelled travelling|study studies studied studied studying|try tries tried tried trying|enjoy enjoys enjoyed enjoyed enjoying|play plays played played playing
|work works worked worked working|want wants wanted wanted wanting|need needs needed needed needing|visit visits visited visited visiting|walk walks walked walked walking|watch watches watched watched watching|wait waits waited waited waiting|help helps helped helped helping|start starts started started starting|talk talks talked talked talking|cook cooks cooked cooked cooking|look looks looked looked looking|listen listens listened listened listening|ask asks asked asked asking|call calls called called calling|clean cleans cleaned cleaned cleaning|finish finishes finished finished finishing|open opens opened opened opening|answer answers answered answered answering|rain rains rained rained raining`
  .replace(/\n/g, '').split('|').map((v) => v.split(' '));

// Verbs and adjectives that take the usual endings, so a word is never taken for one it only looks like (“suggest” is no “-est”).
const REGULAR = new Set(`suggest interest test request rest protest invest arrest focus depend increase decrease reduce improve explain describe discuss compare consider continue contain create develop encourage expect explore express follow happen include indicate influence introduce involve
join laugh learn measure mention notice offer order pass produce promise prove provide pollute reach receive recommend remain remember remind remove repeat reply report represent require respond result return seem share show solve support suppose surprise tend thank touch train turn
apply argue assess assume avoid base cause claim collect complain concern conclude connect consist cover damage demonstrate destroy divide double earn enter establish estimate examine exist fail fill identify illustrate imagine investigate last maintain manage occur own paint perform persuade
prevent protect publish push pull raise realise refer reflect refuse relate relax rely replace reveal save score select serve smell sound spell state suffer supply switch taste throw tie treat trust view vote warn wash wish wonder worry carry marry copy cry dry hurry marry add affect attend attract
believe belong borrow breathe brush burn check climb collect compete complete cough count dream dress end escape fix guess hate hunt invent jump kick kiss knock land lie lift link lock mark match mix name note pack park phone pick point post practise pray prepare press print pronounce reach rush
sail search shout sign ski smoke snow sort stay stress thank tour type wait walk`.split(/\s+/).filter((w) => !['throw', 'show', 'occur', 'refer', 'ski', 'tie', 'lie', 'double', 'relax', 'fix', 'mix', 'last', 'learn'].includes(w)));
const ADJECTIVES = new Set(`big small long short tall high low old young new cold hot warm cool hard soft fast slow early late easy busy happy sad funny heavy light dark bright clean dirty dry wet cheap rich poor strong weak wide narrow deep thick thin fat great nice fine large safe close clear quiet loud noisy quick
simple gentle clever friendly lonely healthy hungry thirsty tidy ugly pretty lucky lazy angry sunny cloudy rainy windy foggy near full kind mild rude sharp smooth steep tight tough wise brave calm fair fit flat fresh green red blue black white grey brown pale rare ripe rough sweet sour tiny silly scary spicy tasty`.split(/\s+/));
/** “bigger” and “biggest” are “big”, when that is a word that has them. */
function adjective(w: string): { base: string; er: string; est: string } | null {
  const stem = w.replace(/(er|est)$/, ''), base = [stem, stem + 'e', stem.replace(/(.)\1$/, '$1'), stem.replace(/i$/, 'y')].find((b) => ADJECTIVES.has(b));
  return base && stem !== w ? { base, er: stem + 'er', est: stem + 'est' } : null;
}

const low = (w: string) => w.toLocaleLowerCase('en').replace(/'/g, '’');
/** Endings for a word whose plain form is known. */
function formsOf(base: string): string[] {
  if (!/^[a-z]{2,}$/.test(base)) return [];
  const y = /[^aeiou]y$/.test(base), s = y ? base.slice(0, -1) + 'ies' : /(s|sh|ch|x|z|o)$/.test(base) ? base + 'es' : base + 's';
  // One short vowel and one consonant at the end may double it. That can't be known from the letters: no form is given.
  const unsure = /[^aeiou][aeiou][bdgklmnprtvz]$/.test(base);
  if (unsure) return [s];
  const e = base.endsWith('e');
  return [s, y ? base.slice(0, -1) + 'ied' : e ? base + 'd' : base + 'ed', /ee$|ye$|oe$/.test(base) ? base + 'ing' : /ie$/.test(base) ? '' : e ? base.slice(0, -1) + 'ing' : base + 'ing'].filter(Boolean);
}
/** The plain form of a word that ends in -s, when it is sure. */
function withoutS(w: string): string {
  if (/[^aeiou]ies$/.test(w)) return w.slice(0, -3) + 'y';
  if (/(sh|ch|x|ss|zz)es$/.test(w)) return w.slice(0, -2);
  return /[^siu]s$/.test(w) && w.length > 3 && !/(oes|ses|zes)$/.test(w) ? w.slice(0, -1) : '';
}
/** Other words somebody might choose in place of `right`, the likeliest first. `wrong`: what stands there now. */
export function mixUps(right: string, wrong = ''): string[] {
  const r = low(right), x = low(wrong), out: string[] = [];
  const add = (list: string[]) => { for (const w of list) if (w && low(w) !== r && low(w) !== x && !out.some((o) => low(o) === low(w))) out.push(w); };
  for (const w of [r, x]) VERBS.filter((v) => v.includes(w)).forEach(add);
  for (const w of [r, x]) FAMILIES.filter((f) => f.some((o) => low(o) === w)).forEach((f) => add(f));
  const known = VERBS.some((v) => v.includes(r));
  if (!known && r) {
    const bases = [x, withoutS(r), r].filter((b) => b && (b === r || b === withoutS(r) || formsOf(b).includes(r)));
    const adj = adjective(r), verb = [r, x, withoutS(r), withoutS(x)].find((b) => b && REGULAR.has(b) && [b, ...formsOf(b)].some((f) => f === r || f === x));
    if (adj) add(r === adj.er ? [adj.est, 'more ' + r, adj.base] : [adj.er, 'most ' + r, adj.base]);
    else if (verb) add([verb, ...formsOf(verb)]);
    else if (/(ed|ing)$/.test(r) && bases[0] === r) add(r.endsWith('ed') ? ['is ' + r, 'to be ' + r] : ['to be ' + r, 'been ' + r]);
    else if (/(ed|ing)$/.test(x) && bases.length) add(formsOf(bases[bases.length - 1]));
    // One or more than one: what could be mistaken for it is the other, or the one with an apostrophe.
    else if (!/ly$/.test(r)) { const one = withoutS(r) || r; if (/^[a-z]{3,}$/.test(one) && (one !== r || formsOf(one)[0] === x || one + '’s' === x)) add([one, ...formsOf(one).slice(0, 1), one + '’s']); }
    if (/ly$/.test(r) && r.length > 4) add(['more ' + r, 'most ' + r]);
  }
  return out;
}
