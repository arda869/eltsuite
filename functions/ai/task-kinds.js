// Which kinds of question a new task is likely to need. The answer format for all of them is about 60,000 characters, and
// most of it is for things nobody asked for, so only the likely ones are sent: the everyday kinds, the ones that suit what
// the task is for and its level, and any the teacher named. Plain code, so it costs nothing and nobody waits for it.
import { IMPORT_TYPES } from './import-types.js';

/** What a task can be for, as the window offers it. */
export const TASK_AIMS = ['reading', 'listening', 'speaking', 'writing', 'grammar', 'vocabulary', 'pronunciation', 'game'];
export const LEVELS = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

export const COMMON_KINDS = ['text', 'gap', 'shortAnswer', 'radio', 'dropdown', 'multi', 'truefalse', 'match', 'drop', 'bank', 'writing', 'pq-categorise', 'pq-speaking'];
const FOR = {
  reading: ['notgiven', 'pq-matching', 'pq-gapped', 'pq-sentences', 'table'],
  listening: ['notgiven', 'table', 'dialogue', 'pq-matching'],
  speaking: ['ca-cue', 'ca-ranking', 'ca-findSomeone', 'cuecards', 'wheel'],
  writing: ['collab', 'peer', 'table'],
  grammar: ['order', 'wordform', 'pq-fix', 'table', 'dialogue'],
  vocabulary: ['wordform', 'pq-odd', 'flashdeck', 'dictcut', 'pq-crossword'],
  pronunciation: ['pronunciation', 'pq-pairs', 'stress', 'ipa', 'phoncard', 'pq-odd'],
  game: ['ca-board', 'ca-bingo', 'ca-memory', 'ca-taboo', 'ca-findSomeone', 'wheel', 'pq-crossword'],
};
const ABOUT = {
  reading: /\b(?:read(?:ing)?|text|article|passage|story|blog|review|comprehension)\b/i,
  listening: /\b(?:listen(?:ing)?|recording|podcast|audio|interview)\b/i,
  speaking: /\b(?:speak(?:ing)?|talk(?:ing)?|discuss(?:ion)?|debate|role ?-?plays?|conversation|interview|pairs?|groups?|warm-?(?:er|up)|lead-?in|communicat\w+)\b/i,
  writing: /\b(?:writ(?:e|ing)|essay|e-?mail|letter|paragraph|report|summary)\b/i,
  grammar: /\b(?:grammar|tenses?|past|present|future|perfect|continuous|passive|conditionals?|modals?|articles?|comparatives?|superlatives?|prepositions?|reported speech|questions? forms?|relative clauses?|gerunds?|infinitives?|forms?)\b/i,
  vocabulary: /\b(?:vocab(?:ulary)?|words?|collocations?|phrasal verbs?|idioms?|lexis|phrases?)\b/i,
  pronunciation: /\b(?:pronunciation|pronounce|sounds?|stress(?:ed)?|intonation|phonemic|ipa|minimal pairs?|schwa)\b/i,
  game: /\b(?:games?|fun|play)\b/i,
};
// What a teacher might call a kind, beside its own name.
const CALLED = {
  heading: /\bheadings?\b/, list: /\b(?:bullet(?:ed)?|numbered) lists?\b/, quote: /\bquot(?:e|ation)s?\b/, reveal: /\b(?:reveal|hints?|model answers?)\b/,
  boxedText: /\b(?:box(?:ed)?|magazine|news(?:paper)?|menu|postcards?|adverts?|ads?|brochure|leaflet)\b/, dialogue: /\bdialog(?:ue)?s?|conversations?\b/,
  notgiven: /\bnot given\b/, lettergap: /\b(?:letter gaps?|missing letters?|first letters?|spelling)\b/, wordform: /\b(?:word[- ]?form(?:ation)?|word[- ]?building|prefix(?:es)?|suffix(?:es)?)\b/,
  order: /\b(?:word order|jumbled?|unjumble|unscramble|reorder|put .{0,30}in(?:to)? (?:the )?(?:right |correct )?order)\b/, reflect: /\b(?:reflect(?:ion)?|self-?assess\w*|can-?do|exit ticket)\b/, peer: /\b(?:peer|classmate)\b/,
  upload: /\bupload|\b(?:record|film) (?:yourself|themselves|a video)\b/, board: /\bmessage board\b/, postits: /\b(?:post-?its?|sticky notes?|brainstorm)\b/, drawboard: /\bdraw(?:ing)?\b/, collab: /\b(?:shared document|write (?:it )?together|collaborative)\b/,
  'pq-fix': /\b(?:mistakes?|errors?|correct(?:ion|ing)|wrong)\b/, 'pq-transform': /\b(?:key ?word|transform(?:ation)?s?|rewrite|rephrase|paraphrase)\b/, 'pq-highlight': /\b(?:highlight|underline|find the words)\b/,
  'pq-sentences': /\border (?:the )?(?:sentences|paragraphs|events)|\bsequenc\w+|\b(?:events|sentences|paragraphs) in(?:to)? (?:the )?(?:right |correct )?order\b/, 'pq-label': /\blabel(?:led|ling|s)?\b/, 'pq-odd': /\bodd (?:one|word) out\b/, 'pq-gapped': /\bgapped text|removed (?:sentences|paragraphs)|missing (?:sentences|paragraphs)\b/,
  'pq-matching': /\b(?:multiple matching|headings?|who (?:says|said|thinks))\b/, 'pq-dictation': /\bdictat\w+\b/, 'pq-pairs': /\bminimal pairs?\b/, 'pq-crossword': /\bcross ?words?\b/, 'pq-wordsearch': /\bword ?search\w*\b/, 'pq-snake': /\bword ?snakes?\b/,
  survey: /\b(?:surveys?|questionnaires?|polls?|vote)\b/, flashdeck: /\bflash ?cards?\b/, drawcard: /\b(?:draw|pick) a card\b/, wheel: /\b(?:spin|wheel)\b/, boxes: /\b(?:open (?:a|the) box|mystery box)\b/, speaking: /\b(?:ai conversation|(?:talk|speak) (?:to|with) (?:an |the )?ai|chatbot)\b/,
  pronunciation: /\b(?:say|repeat) (?:the )?(?:words?|sentences?|pairs)\b/, table: /\b(?:tables?|timetables?|grids?|notes?)\b/, ipa: /\b(?:ipa|phonemic|transcription)\b/, stress: /\b(?:word )?stress\b|\bsyllables?\b/, subst: /\bsubstitution\b/, phonchart: /\bphonemic chart\b/, phoncard: /\bsound cards?\b/, dictcut: /\b(?:definitions?|dictionary|glossary)\b/,
  chart: /\b(?:bar |line |pie )?(?:charts?|graphs?)\b|\btask 1\b/, map: /\b(?:maps?|floor ?plan|directions)\b/, calendar: /\b(?:calendars?|diary|diaries|schedule)\b/, cuecards: /\bcue cards?|long turn|part 2\b/, panels: /\b(?:comic|cartoon|speech bubbles?|storyboard)\b/,
  'ca-board': /\bboard ?games?\b|\bsnakes and ladders\b/, 'ca-bingo': /\bbingo\b/, 'ca-dominoes': /\bdomino(?:e?s)?\b/, 'ca-memory': /\b(?:pelmanism|memory|pairs game)\b/, 'ca-strips': /\bstrips?\b/, 'ca-cue': /\b(?:role ?-?plays?|role ?cards?|cue cards?|information gap)\b/, 'ca-survey': /\b(?:class survey|mingl\w+|communicative survey)\b/,
  'ca-findSomeone': /\bfind some(?:one|body) who\b|\bmingl\w+/, 'ca-ranking': /\brank(?:ing)?\b|\bdiamond\b|\bprioriti[sz]\w+/, 'ca-opinion': /\b(?:opinion line|agree or disagree|cline)\b/, 'ca-spot': /\bspot the differences?\b/, 'ca-taboo': /\btaboo\b/, 'ca-languageMaze': /\bmaze\b/, 'ca-logicGrid': /\blogic\b/, 'ca-formFill': /\bform[- ]fill\w*|\bfill in (?:a|the) form|\bapplication form\b/,
  'ca-guessChart': /\bguess my\b/, 'ca-sealedBids': /\b(?:auction|bids?)\b/, 'ca-compareAccounts': /\b(?:two accounts|compare accounts|alibi)\b/, 'ca-findPartner': /\bfind (?:your|a) partner\b/, 'ca-backToBoard': /\bback(?:s)? to the board\b|\bhot ?seat\b/, 'ca-pairedCrossword': /\b(?:paired|half|split) crossword\b/, 'ca-passWrite': /\bpass (?:and|the)\b|\bconsequences\b|\bchain story\b/, 'ca-tiles': /\btiles?\b|\btarsia\b/, 'ca-speaking': /\btimers?\b/,
};
const NAMES = IMPORT_TYPES.map(t => [t.kind, t.label.toLowerCase()]).filter(([, label]) => label.length > 5 && !['text or reading'].includes(label));
// Past this many the request is really for everything, so everything is sent.
const MANY = 36;

/** The kinds named in what the teacher wrote. */
export function kindsNamed(words) {
  const said = String(words ?? '').toLowerCase();
  return [...new Set([...NAMES.filter(([, label]) => said.includes(label)).map(([kind]) => kind), ...Object.entries(CALLED).filter(([, called]) => called.test(said)).map(([kind]) => kind)])];
}
export const aimsIn = words => TASK_AIMS.filter(aim => ABOUT[aim].test(String(words ?? '')));

/**
 * `all`: every kind this place can use. `near`: kinds the task being changed has already. Returns them in the order of the
 * catalogue, and `full` when it is simply all of them.
 */
export function chooseKinds({ direction = '', aim = '', level = '', near = [], picked = [], all }) {
  const wanted = new Set([...COMMON_KINDS, ...near, ...picked, ...kindsNamed(direction)]), named = aimsIn(direction);
  // What the teacher chose comes first; what they wrote can add one or two more aims, not every one that a word touches.
  for (const one of [...new Set([...(TASK_AIMS.includes(aim) ? [aim] : []), ...named])].slice(0, 3)) FOR[one].forEach(kind => wanted.add(kind));
  if (!aim && !named.length) for (const kind of ['notgiven', 'order', 'table', 'pq-odd', 'pq-fix']) wanted.add(kind);
  if (['B2', 'C1', 'C2'].includes(level)) for (const kind of ['pq-transform', 'wordform', 'notgiven']) wanted.add(kind);
  if (['Pre-A1', 'A1'].includes(level)) for (const kind of ['notgiven', 'pq-gapped']) if (!near.includes(kind) && !picked.includes(kind) && !kindsNamed(direction).includes(kind)) wanted.delete(kind);
  const kinds = all.filter(kind => wanted.has(kind));
  const anything = /\b(?:any|every|all) (?:kinds?|types?) of|\bvariety of (?:games|activities|question|tasks)|\bas many (?:different )?kinds\b/i.test(direction);
  return anything || kinds.length > MANY ? { kinds: [...all], full: true } : { kinds, full: false };
}

const every = node => [node, ...(node?.content ?? []).flatMap(every)];
/** The kinds an existing task is made of, so a version of it can keep them. */
export function kindsIn(content) {
  const kinds = new Set(), nodes = { textBox: 'boxedText', cueCards: 'cuecards', dialogue: 'dialogue', table: 'table', order: 'order', writing: 'writing', match: 'match', dropgap: 'drop', wordbank: 'bank', board: 'board', heading: 'heading', chart: 'chart', map: 'map', calendar: 'calendar' };
  for (const { type, attrs = {} } of content ? every(content) : []) {
    if (nodes[type]) kinds.add(nodes[type]);
    else if (type === 'gap') { if (attrs.stem) kinds.add('wordform'); if (attrs.letters) kinds.add('lettergap'); }
    else if (type === 'pq') kinds.add('pq-' + attrs.kind);
    else if (type === 'communicativeActivity') kinds.add('ca-' + attrs.kind);
    else if (type === 'reflect') kinds.add(attrs.about === 'peer' ? 'peer' : 'reflect');
    else if (type === 'survey') kinds.add('survey');
  }
  return IMPORT_TYPES.map(t => t.kind).filter(kind => kinds.has(kind));
}
