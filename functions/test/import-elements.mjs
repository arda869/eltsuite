import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { IMPORT_TYPES, READING_LOOKS, newImportElement } from '../ai/import-types.js';
import { nativeImportedElements } from '../ai/import-elements.js';
import { checkImportElements } from '../ai/import-validation.js';
import { checkImportPictures, resolveImportPictures, taskPictureIds } from '../ai/import-pictures.js';
import { nativeTask } from '../ai/activities.js';
import { importTask } from '../../test/ai/import-types-fixture.mjs';

// Every element a teacher can add by hand in the task editor, and the import kind (or import
// field) that makes it. Keep this in step with COMMANDS in src/editor/TaskEditor.tsx.
// Not importable on purpose: a PDF, a column break, a page break, recordings and videos
// (an import never invents media), and a survey from Surveys (survey-file: the teacher's own file).
const EDITOR_TO_IMPORT = {
  gap: 'gap', lettergap: 'lettergap', wordform: 'wordform', radio: 'radio', dropdown: 'dropdown', truefalse: 'truefalse',
  notgiven: 'notgiven', match: 'match', drop: 'drop', order: 'order', writing: 'writing', reflect: 'reflect', peer: 'peer',
  upload: 'upload', board: 'board', postits: 'postits', drawboard: 'drawboard', collab: 'collab', survey: 'survey',
  'mini-bridge': 'minigame', 'mini-popup': 'minigame', 'mini-maze': 'minigame', 'mini-balloon': 'minigame', 'mini-fruit': 'minigame', 'mini-sort': 'minigame', 'mini-safari': 'minigame', 'mini-drums': 'minigame', 'mini-potato': 'minigame', 'mini-train': 'minigame', 'mini-bugs': 'minigame', 'mini-echo': 'minigame', 'mini-noughts': 'minigame', 'mini-odd': 'minigame', 'mini-missing': 'minigame', 'mini-track': 'minigame', 'mini-ladder': 'minigame', 'mini-double': 'minigame',
  flashdeck: 'flashdeck', drawcard: 'drawcard', wheel: 'wheel', boxes: 'boxes', speaking: 'speaking', pronunciation: 'pronunciation', dialogue: 'dialogue', textbox: 'boxedText',
  ...Object.fromEntries(['box', 'exam', 'notebook', 'sticky', 'email', 'browser', 'message', ...READING_LOOKS].map((style) => ['read-' + style, 'boxedText'])),
  info: 'boxedText', heading: 'heading', list: 'list', numbered: 'list', quote: 'quote', reveal: 'reveal', table: 'table',
  ipa: 'ipa', stress: 'stress', subst: 'subst', phonchart: 'phonchart', phoncard: 'phoncard', phonhow: 'phoncard',
  dictcut: 'dictcut', linkcard: 'linkcard', image: 'picture', chart: 'chart', map: 'map', calendar: 'calendar', 'calendar-q': 'calendar', 'calendar-pair': 'calendar-pair', clock: 'clock', 'clock-show': 'clock', 'survey-scored': 'survey-scored', cuecards: 'cuecards', panels: 'panels', 'panels-bubbles': 'panels',
  'pq-fix': 'pq-fix', 'pq-categorise': 'pq-categorise', 'pq-transform': 'pq-transform', 'pq-highlight': 'pq-highlight',
  'pq-sentences': 'pq-sentences', 'pq-label': 'pq-label', 'pq-odd': 'pq-odd', 'pq-gapped': 'pq-gapped',
  'pq-matching': 'pq-matching', 'pq-speaking': 'pq-speaking', 'pq-dictation': 'pq-dictation', 'pq-pairs': 'pq-pairs',
  'pq-crossword': 'pq-crossword', 'pq-wordsearch': 'pq-wordsearch', 'pq-snake': 'pq-snake',
  'tt-analysis': 'tt-analysis', 'tt-plan': 'tt-plan', 'tt-loop': 'tt-loop', 'tt-rehearsal': 'tt-rehearsal', 'tt-exam': 'tt-exam', 'tt-observe': 'tt-observe',
  'tt-reflection': 'tt-reflection',
  ...Object.fromEntries(['board','bingo','dominoes','memory','strips','cue','survey','findSomeone','ranking','opinion','spot','taboo','speaking','guessChart','languageMaze','logicGrid','formFill','sealedBids','compareAccounts','findPartner','backToBoard','pairedCrossword','passWrite','tiles','snap','counters','goFish','ships','secretPicture'].map(kind=>['communicative-'+kind,'ca-'+kind])),
};

test('every editor element maps to an import kind that exists', () => {
  const kinds = new Set(IMPORT_TYPES.map((t) => t.kind));
  for (const [editor, kind] of Object.entries(EDITOR_TO_IMPORT)) assert.ok(kinds.has(kind), `${editor} → ${kind} is not an import kind`);
});

test('a reading text comes in with its own look, its pieces and every word', () => {
  const box = (style, text) => {
    const element = newImportElement('boxedText', '');
    Object.assign(element.data, { style, tone: 'sky', label: 'The headline', text });
    assert.doesNotThrow(() => checkImportElements([element], false), style);
    return nativeImportedElements([element], 'r').content.find((n) => n.type === 'textBox');
  };
  const lines = (n) => n.content.map((c) => c.attrs?.as ?? c.type);
  for (const look of READING_LOOKS) {
    const b = box(look, '> An introduction\n# First piece\nIts words\n\n# Second piece\nMore words');
    assert.equal(b.attrs.style, look);
    assert.equal(b.attrs.label, 'The headline');
    assert.equal(b.attrs.more.intro, 'An introduction');
    for (const words of ['First piece', 'Its words', 'Second piece', 'More words']) assert.ok(JSON.stringify(b).includes(words), `${look}: ${words}`);
  }
  const menu = box('menu', '# Drinks\n- Tea | 2.00 | English breakfast\n- Coffee | 2.50');
  assert.deepEqual(lines(menu.content[0]), ['title', 'dish', 'price', 'desc', 'dish', 'price']);
  const quiz = box('quiz', '# A friend is late. You…\n- wait.\n- go home.\n= You are patient.');
  assert.deepEqual(quiz.content.map((p) => p.attrs.kind), ['item', 'result']);
  assert.deepEqual(lines(quiz.content[0]), ['title', 'option', 'option']);
  assert.deepEqual(lines(box('profiles', '# Joe\n~ 52 · Bus driver\nI like nights.').content[0]), ['title', 'note', 'paragraph']);
  assert.equal(box('postcard', 'Dear Gran,\n~ Mrs Morgan\n~ York').attrs.more.address, 'Mrs Morgan\nYork');
  assert.equal(box('review', 'I liked it.\n~ Sam\n= See it.').attrs.more.verdict, 'See it.');
});

test('AI import and Create with AI convert every communicative kind into editable native cards', () => {
  const kinds=['board','bingo','dominoes','memory','strips','cue','survey','findSomeone','ranking','opinion','spot','taboo','speaking','guessChart','languageMaze','logicGrid','formFill','sealedBids','compareAccounts','findPartner','backToBoard','pairedCrossword','passWrite','tiles','snap','counters','goFish','ships','secretPicture'];
  for(const kind of kinds){
    const element=newImportElement('ca-'+kind,'');
    element.data.instruction='';
    element.data.cards=element.data.cards.map((card,n)=>({
      ...card,title:`Card ${n+1}`,text:`Talk about card ${n+1}.`,
      ...('match'in card?{match:`Pair ${n+1}`}:{}),
      ...('options'in card?{options:['Yes','No']}:{}),
    }));
    if(kind==='languageMaze'){element.data.mazeCols=2;element.data.mazePath=[0,1,3];}
    if(kind==='logicGrid'){element.data.logicRows=['Mia','Leo'];element.data.logicColumns=['Cinema','Beach'];element.data.logicSolution=[0,1];}
    if(kind==='tiles'){element.data.tileRows=2;element.data.tileCols=2;element.data.cards=element.data.cards.slice(0,4);}
    if(kind==='snap')element.data.cards.forEach((card,n)=>{card.match=`match ${n}; pair ${n}`;});
    if(['ships','secretPicture'].includes(kind))element.data.cards.forEach((card,n)=>{card.match=`verb ${n+1}`;});
    if(kind==='goFish')element.data.cards.forEach((card,n)=>{card.match=`Set ${Math.floor(n/4)+1}`;});
    if(kind==='counters'){element.data.cards=Array.from({length:6},(_,n)=>({title:n===0?'Start':n===5?'Finish':'Say a word '+n,text:'',picture:'',alt:'',special:n===0?'start':n===5?'finish':'',move:1}));element.data.counterCols=3;}
    if(kind==='spot'){
      element.data.cards.forEach((card,n)=>{card.picture=`https://example.com/picture-${n}.png`;card.alt=`Picture ${n+1}`;});
      element.data.differences=[{x:30,y:40,radius:5,label:'Changed object'}];
    }
    assert.doesNotThrow(()=>checkImportElements([element],false),kind);
    const result=nativeImportedElements([element],'ca');
    const activity=Object.values(result.activities)[0];
    assert.ok(activity,kind);
    assert.equal(result.content[0].attrs.sealed,true,'learner content is a sealed placeholder');
    assert.equal(activity.attrs.kind,kind);
    assert.equal(activity.attrs.instruction,'');
    assert.equal(activity.content.length,element.data.cards.length);
    assert.ok(activity.content.every(card=>card.type==='pickCard'&&card.attrs.activityItemId));
    const task=nativeTask(importTask([element]),0,'roundtrip');
    assert.equal(Object.values(task.activities)[0].attrs.kind,kind,'private card content survives full task creation');
    assert.equal(task.content.content.find(node=>node.type==='communicativeActivity')?.attrs.sealed,true);
  }
});

test('communicative cards preserve source picture references, teacher instructions and speaking timer settings',()=>{
  const e=newImportElement('ca-speaking');
  e.data.instruction='Describe the image to your partner.';
  e.data.cards=[{title:'',text:'',picture:'picture:scene',alt:'A crowded station'}];
  e.data.seconds=95;e.data.timerDirection='up';e.data.timerFor='individual';
  const picture=newImportElement('picture');picture.data={ref:'scene',sourceImage:1,x:0,y:0,width:100,height:100,alt:'A crowded station',recreationPrompt:'A station',asset:'a'.repeat(64)};
  const rebuilt={tasks:[{inlineElements:[picture,e],subTasks:[]}]};
  assert.doesNotThrow(()=>checkImportPictures(rebuilt));
  assert.deepEqual(taskPictureIds(rebuilt.tasks[0],[picture.data]),[picture.data.asset]);
  const activity=Object.values(nativeImportedElements([e],'ca').activities)[0];
  assert.equal(activity.attrs.instruction,e.data.instruction);
  assert.deepEqual([activity.attrs.settings.seconds,activity.attrs.settings.timerDirection,activity.attrs.settings.timerFor],[95,'up','individual']);
  const resolved=resolveImportPictures(activity,[picture.data],{[picture.data.asset]:'https://example.com/resolved.png'});
  assert.equal(resolved.content[0].content[0].content[0].attrs.src,'https://example.com/resolved.png');
});

test('prepared Create with AI pictures are inserted into rich communicative card content',()=>{
 const e=newImportElement('ca-spot');
 e.data.cards=[{title:'A',text:'',picture:'',alt:''},{title:'B',text:'',picture:'',alt:''}];
 e.data.differences=[{x:40,y:60,radius:5,label:'Extra window'}];
 const task=importTask([e]);
 task.preparedMedia=[{kind:'image',mediaId:'one',alt:'Before'},{kind:'image',mediaId:'two',alt:'After'}];
 const native=nativeTask(task,0,'prepared');
 const cards=Object.values(native.activities)[0].content;
 assert.equal(native.content.content.filter(node=>node.type==='paragraph'&&node.content?.some(child=>child.type==='picture')).length,0,'prepared images are not duplicated outside the cards');
 assert.deepEqual(cards.map(card=>card.content[0].content[0].attrs.src),['media:one','media:two']);
 assert.deepEqual(cards.map(card=>card.attrs.picture.src),['media:one','media:two']);
});

test('every import kind becomes editor content', () => {
  for (const t of IMPORT_TYPES) {
    if (t.kind.startsWith('tt-')) continue;
    const e = newImportElement(t.kind, ['gap', 'lettergap', 'wordform', 'drop', 'dropdown', 'subst'].includes(t.kind) ? 'Before ___ after.' : 'Prompt.');
    assert.doesNotThrow(() => nativeImportedElements([e], 'test'), t.kind);
  }
});

test('a table with gaps keeps its answers in the key', () => {
  const e = newImportElement('table');
  e.data = { headers: ['Verb', 'Past'], rows: [['go', '___'], ['see', '___']], answers: ['went', 'saw'] };
  checkImportElements([e], false);
  const r = nativeImportedElements([e], 't');
  assert.deepEqual(Object.values(r.key).map((k) => k.answers[0]), ['went', 'saw']);
  assert.ok(!JSON.stringify(r.content).includes('went'), 'answers must not reach learners');
});

test('a listening worksheet without a key keeps its questions and flags review', () => {
  const gap = newImportElement('gap', 'The train leaves at ___.');
  gap.needs = ['recording'];
  const choice = newImportElement('radio', 'Where does the train stop?');
  choice.data = { options: ['London', 'York', 'Leeds'], answer: '' };
  choice.needs = ['recording'];
  const required = checkImportElements([gap, choice], false);
  const result = nativeImportedElements([gap, choice], 'listening');
  assert.ok(required.some(x => x.includes('missing answer key')));
  assert.ok(required.some(x => x.includes('original recording')));
  assert.deepEqual(result.key.listening_e0.answers, []);
  assert.equal(result.key.listening_e1.correct, -1);
  assert.ok(JSON.stringify(result.content).includes('Where does the train stop?'));
});

test('a supplied answer key remains private and does not trigger a missing-key warning', () => {
  const gap = newImportElement('gap', 'The train leaves at ___.');
  gap.data.answers = ['nine'];
  const required = checkImportElements([gap], false);
  const result = nativeImportedElements([gap], 'keyed');
  assert.ok(!required.some(x => x.includes('missing answer key')));
  assert.deepEqual(result.key.keyed_e0.answers, ['nine']);
  assert.ok(!JSON.stringify(result.content).includes('nine'));
});

test('unknown listening answers survive validation without becoming guessed keys', () => {
  const drop = newImportElement('drop', 'The booking is for ___.');
  drop.data.answer = '';
  drop.needs = ['recording'];
  const table = newImportElement('table');
  table.data = { headers: ['Item', 'Price'], rows: [['Tea', '___'], ['Cake', '___']], answers: [] };
  table.needs = ['recording'];
  const dialogue = newImportElement('dialogue');
  dialogue.data = { layout: 'stacked', turns: [{ speaker: 'Guest', text: 'I would like ___, please.', answers: [] }, { speaker: 'Server', text: 'Of course.', answers: [] }] };
  dialogue.needs = ['recording'];
  const match = newImportElement('match', 'Match each person to a room.');
  match.data = { pairs: [{ left: 'Alice', right: '' }, { left: 'Ben', right: '' }], extras: ['Room A', 'Room B'] };
  match.needs = ['recording'];
  const statements = newImportElement('pq-matching');
  statements.data = { options: ['A', 'B'], names: [], statements: [{ text: 'The guest orders tea.', answer: -1 }] };
  statements.needs = ['recording'];
  const elements = [drop, table, dialogue, match, statements];
  const required = checkImportElements(elements, false);
  assert.ok(required.some(x => x.includes('missing answer key')));
  assert.ok(required.some(x => x.includes('original recording')));
  const result = nativeImportedElements(elements, 'unknown');
  assert.equal(result.key.unknown_e0.answer, '');
  assert.deepEqual([result.key.unknown_e1_cell0.answers, result.key.unknown_e1_cell1.answers], [[], []]);
  assert.deepEqual(result.key.unknown_e2_gap0_0.answers, []);
  assert.deepEqual(result.key.unknown_e3.map, [-1, -1]);
  assert.deepEqual(result.key.unknown_e4.k.map, [-1]);
  const matchNode = result.content.find(node => node.type === 'match');
  assert.deepEqual(new Set(matchNode.attrs.right), new Set(['Room A', 'Room B']));
  assert.ok(!JSON.stringify(result.content).includes('answer:'));
});

test('a separate worksheet and answer-key file stay labelled and within import limits', async () => {
  const built = await build({ entryPoints: [new URL('../../src/materials/combineSource.ts', import.meta.url).pathname], bundle: true, platform: 'node', format: 'esm', write: false });
  const { combineMaterialSources } = await import('data:text/javascript;base64,' + Buffer.from(built.outputFiles[0].text).toString('base64'));
  const worksheet = { name: 'Listening.pdf', text: 'What did the guest order?', images: ['data:image/jpeg;base64,/9j/'], imageLabels: ['PDF page 1'], warnings: [] };
  const key = { name: 'Key.pdf', text: '1. Tea', images: ['data:image/jpeg;base64,/9j/'], imageLabels: ['PDF page 2'], warnings: [] };
  const joined = combineMaterialSources(worksheet, key);
  assert.equal(joined.name, 'Listening.pdf');
  assert.match(joined.text, /\[Answer key: Key.pdf\][\s\S]*1\. Tea/);
  assert.deepEqual(joined.imageLabels, ['PDF page 1', 'Answer key · Key.pdf · PDF page 2']);
  assert.deepEqual(joined.images, [worksheet.images[0], key.images[0]]);
  assert.equal(joined.answerKeyImageStart, 1, 'worksheet image indices remain before key pages');
  assert.throws(() => combineMaterialSources({ ...worksheet, images: Array(6).fill(worksheet.images[0]) }, key), /six pages/);
});

test('new element checks', () => {
  const table = newImportElement('table');
  table.data = { headers: ['A'], rows: [['___'], ['___']], answers: ['one'] };
  assert.throws(() => checkImportElements([table], false));
  const link = newImportElement('linkcard');
  link.data = { url: 'http://example.com', title: 'x', note: '' };
  assert.throws(() => checkImportElements([link], false));
  const stress = newImportElement('stress');
  stress.data = { syllables: ['to', 'day'], stressed: 3 };
  assert.throws(() => checkImportElements([stress], false));
});

test('sealed bids, compare two accounts, find your partner and case conference import ready to start', async () => {
  const { configFromNode, validateActivity, importRequirements } = { ...(await import('../communicative/engine.js')), ...(await import('../ai/import-elements.js')) };
  const make = (kind, data) => { const e = newImportElement('ca-' + kind, ''); e.data = { ...e.data, instruction: '', ...data }; return e; };
  const card = (title, extra = {}) => ({ title, text: '', picture: '', alt: '', ...extra });
  const elements = {
    sealedBids: make('sealedBids', { budget: 200, teamScoring: true, cards: [card('She’s lived here since 2019.', { verdict: 'correct', correction: '', note: '' }), card('He suggested to take a taxi.', { verdict: 'incorrect', correction: 'He suggested taking a taxi.', note: 'suggest + -ing' })] }),
    compareAccounts: make('compareAccounts', { cards: [card('What time did you meet?'), card('Where did you go?')] }),
    findPartner: make('findPartner', { cards: [card('fall', { match: 'asleep', matchPicture: '', matchAlt: '' }), card('catch', { match: 'a cold', matchPicture: '', matchAlt: '' })] }),
  };
  for (const [kind, element] of Object.entries(elements)) {
    assert.doesNotThrow(() => checkImportElements([element], false), kind);
    assert.deepEqual(importRequirements([element]), [], kind);
    const node = Object.values(nativeImportedElements([element], 'pair').activities)[0];
    const config = configFromNode(node);
    assert.deepEqual(validateActivity(config).map(i => i.message), [], kind);
    assert.equal(config.settings.mode, kind === 'compareAccounts' ? 'groups' : 'class', kind);
  }
  const bids = configFromNode(Object.values(nativeImportedElements([elements.sealedBids], 'pair').activities)[0]);
  assert.deepEqual([bids.settings.budget, bids.settings.teamScoring, bids.items[1].verdict, bids.items[1].correction, bids.items[1].note], [200, true, 'incorrect', 'He suggested taking a taxi.', 'suggest + -ing']);
  // What a teacher still has to finish is named, not guessed.
  const missing = make('sealedBids', { budget: 100, teamScoring: false, cards: [card('He suggested to take a taxi.', { verdict: 'incorrect', correction: '', note: '' })] });
  assert.match(importRequirements([missing]).join(' '), /correct version of each incorrect sentence/);
});

test('case conference is never offered by import, and one that is named becomes cue cards', async () => {
  const { configFromNode, validateActivity, importRequirements } = { ...(await import('../communicative/engine.js')), ...(await import('../ai/import-elements.js')) };
  assert.ok(!IMPORT_TYPES.some((t) => /caseConference/.test(t.kind)), 'import still offers a case conference');
  assert.ok(!JSON.stringify(IMPORT_TYPES).includes('Case conference'));
  assert.throws(() => newImportElement('ca-caseConference', ''));
  const card = (title, text, cardType) => ({ title, text, picture: '', alt: '', cardType });
  // What an older lesson file or draft holds.
  const old = { kind: 'ca-caseConference', prompt: 'Read the case.', reason: 'From the source.', feedback: '', example: false, needs: [], data: { instruction: 'Agree on one decision.', caseQuestion: 'Who should get the job?', caseOptions: ['Hire Maya', 'Hire Tom'], cards: [card('Interview notes', 'Maya has café work. Tom speaks three languages.', 'evidence'), card('Café owner', 'You need weekend staff.', 'role'), card('Head chef', 'You want someone calm.', 'role')] } };
  assert.deepEqual(importRequirements([old]), []);
  const made = nativeImportedElements([old], 'case');
  const text = JSON.stringify(made.content);
  for (const kept of ['Read the case.', 'Interview notes: Maya has café work. Tom speaks three languages.', 'Who should get the job? Options: Hire Maya, Hire Tom.']) assert.ok(text.includes(kept), kept);
  const node = Object.values(made.activities)[0], config = configFromNode(node);
  assert.equal(config.kind, 'cue');
  assert.deepEqual(config.items.map((i) => i.title), ['Café owner', 'Head chef']);
  assert.deepEqual(validateActivity(config).map((i) => i.message), []);
  assert.ok(!text.includes('caseConference') && !JSON.stringify(node).includes('caseConference'));
});

test('back to the board and paired crossword import ready to start', async () => {
  const { configFromNode, validateActivity, importRequirements } = { ...(await import('../communicative/engine.js')), ...(await import('../ai/import-elements.js')) };
  const make = (kind, data) => { const e = newImportElement('ca-' + kind, ''); e.data = { ...e.data, instruction: '', ...data }; return e; };
  const card = (title, extra = {}) => ({ title, text: '', picture: '', alt: '', ...extra });
  const elements = {
    backToBoard: make('backToBoard', { teamScoring: true, cards: [card('umbrella'), card('library'), card('pharmacy')] }),
    pairedCrossword: make('pairedCrossword', { cards: [card('airport', { clue: 'A place where planes land.' }), card('train', { clue: 'It runs on rails.' }), card('port', { clue: 'Ships stop here.' })] }),
  };
  const modes = { backToBoard: 'class', pairedCrossword: 'groups' };
  for (const [kind, element] of Object.entries(elements)) {
    assert.doesNotThrow(() => checkImportElements([element], false), kind);
    assert.deepEqual(importRequirements([element]), [], kind);
    const config = configFromNode(Object.values(nativeImportedElements([element], 'game').activities)[0]);
    assert.deepEqual(validateActivity(config).map(i => i.message), [], kind);
    assert.equal(config.settings.mode, modes[kind], kind);
  }
  const board = configFromNode(Object.values(nativeImportedElements([elements.backToBoard], 'game').activities)[0]);
  assert.deepEqual([board.settings.teamScoring, board.items.map(i => i.title)], [true, ['umbrella', 'library', 'pharmacy']]);
  const crossword = configFromNode(Object.values(nativeImportedElements([elements.pairedCrossword], 'game').activities)[0]);
  assert.equal(crossword.items[1].clue, 'It runs on rails.');
  // What a teacher still has to finish is named, not guessed.
  assert.match(importRequirements([make('pairedCrossword', { cards: [card('a'), card('b')] })]).join(' '), /at least two words/);
});

test('a minigame comes in as the game with its words, and says what is missing', async () => {
  const { importRequirements } = await import('../ai/import-elements.js');
  const make = (game, items) => ({ ...newImportElement('minigame', 'Play the game.'), data: { game, title: 'Food', items } });
  const element = make('bridge', [{ word: 'ice cream', clue: 'A cold sweet food.' }]);
  assert.deepEqual(checkImportElements([element], false), []);
  const { content, key } = nativeImportedElements([element], 'g');
  const node = content.find((n) => n.type === 'miniGame');
  assert.deepEqual([node.attrs.mini.game, node.attrs.mini.title, node.attrs.mini.items], ['bridge', 'Food', [{ w: 'ice cream', c: 'A cold sweet food.' }]]);
  assert.deepEqual(key, {}, 'a game has no marks, so it has no answer key');
  assert.match(importRequirements([make('maze', [{ word: 'tea', clue: 'A hot drink.' }])]).join(' '), /at least 4 words/);
  assert.match(importRequirements([make('bridge', [{ word: 'tea', clue: '' }])]).join(' '), /a clue for each word/);
  const words = (...groups) => groups.map((clue, i) => ({ word: 'word' + 'abcdef'[i], clue }));
  for (const game of ['balloon', 'fruit']) {
    assert.deepEqual(checkImportElements([make(game, words('One.', 'Two.', 'Three.'))], false), []);
    assert.match(importRequirements([make(game, words('One.', 'Two.'))]).join(' '), /at least 3 words/);
  }
  // Speed sort: the clue is the word's group, and there are two to four of them.
  const sort = make('sort', words('Noun', 'Verb', 'noun ', 'Verb'));
  assert.deepEqual(checkImportElements([sort], false), []); assert.deepEqual(importRequirements([sort]), importRequirements([make('popup', words('1', '2', '3', '4'))]));
  assert.match(importRequirements([make('sort', words('Noun', 'noun', ' Noun', 'NOUN'))]).join(' '), /two, three or four groups/);
  assert.match(importRequirements([make('sort', words('1', '2', '3', '4', '5'))]).join(' '), /two, three or four groups/);
  assert.match(importRequirements([make('sort', words('Noun', 'Verb', '', 'Verb'))]).join(' '), /a group for each word/);
});

test('a sound game comes in ready to play, and says what is missing', async () => {
  const { importRequirements } = await import('../ai/import-elements.js');
  const make = (game, ...items) => ({ ...newImportElement('minigame', 'Play the game.'), data: { game, title: '', items: items.map(([word, clue]) => ({ word, clue })) } });
  const ready = importRequirements([make('bridge', ['tea', 'A hot drink.'])]);
  for (const element of [make('safari', ['ship', 'sheep'], ['bed', 'bad, bird']), make('drums', ['photographer', 'pho-TO-gra-pher'], ['cat', 'CAT']), make('potato', ['Things in a kitchen', ''])]) {
    assert.deepEqual(checkImportElements([element], false), []);
    assert.deepEqual(importRequirements([element]), ready, element.data.game);
  }
  assert.match(importRequirements([make('safari', ['ship', 'sheep'])]).join(' '), /at least 2 words/);
  assert.match(importRequirements([make('safari', ['ship', 'sheep'], ['bed', ''])]).join(' '), /a similar word for each word/);
  for (const clue of ['', 'pho-to-gra-pher']) assert.match(importRequirements([make('drums', ['photographer', clue])]).join(' '), /the strong one in capitals/, clue);
});

test('a sentence game comes in ready to play, and says what is missing', async () => {
  const { importRequirements } = await import('../ai/import-elements.js');
  const make = (game, ...items) => ({ ...newImportElement('minigame', 'Play the game.'), data: { game, title: '', items: items.map(([word, clue]) => ({ word, clue })) } });
  const ready = importRequirements([make('bridge', ['tea', 'A hot drink.'])]), long = 'One two three four five six seven eight nine ten eleven twelve thirteen.';
  for (const element of [make('train', ['She often reads at home. / At home she often reads.', '']), make('echo', ['She lives in Rome.', '']), make('bugs', ['She goes home.', 'She go home.'])]) {
    assert.deepEqual(checkImportElements([element], false), []);
    assert.deepEqual(importRequirements([element]), ready, element.data.game);
  }
  for (const game of ['train', 'echo']) { assert.match(importRequirements([make(game, [long, ''])]).join(' '), /up to 12 words/); assert.match(importRequirements([make(game, ['Hello.', ''])]).join(' '), /two words or more/); }
  for (const clue of ['', 'She goes home.']) assert.match(importRequirements([make('bugs', ['She goes home.', clue])]).join(' '), /with a mistake/);
});

test('a classroom game comes in ready to play, and says what is missing', async () => {
  const { importRequirements } = await import('../ai/import-elements.js');
  const make = (game, ...items) => ({ ...newImportElement('minigame', 'Play the game.'), data: { game, title: '', items: items.map(([word, clue = '']) => ({ word, clue })) } });
  const ready = importRequirements([make('bridge', ['tea', 'A hot drink.'])]), things = ['a cup', 'a key', 'a map', 'a pen', 'a hat', 'a coin'].map((w) => [w]);
  for (const element of [make('noughts', ['go', 'went'], ['Say your name.']), make('odd', ['ham, *cup, egg', 'You can’t eat it.']), make('missing', ...things), make('track', ['is | are', 'She … tired.'], ['are | is', 'We … early.']), ...['ladder', 'double'].map((g) => make(g, ['is | are | am', 'She … tired.'], ['are | is', 'We … early.'], ['am | is', 'I … late.']))]) {
    assert.deepEqual(checkImportElements([element], false), []);
    assert.deepEqual(importRequirements([element]), ready, element.data.game);
  }
  assert.deepEqual(nativeImportedElements([make('odd', ['ham, *cup, egg', 'You can’t eat it.'])], 'o').content.find((n) => n.type === 'miniGame').attrs.mini.items, [{ w: 'ham, *cup, egg', c: 'You can’t eat it.' }]);
  for (const set of ['ham, cup, egg', '*ham, egg', '*ham, *cup, *egg']) assert.match(importRequirements([make('odd', [set, ''])]).join(' '), /a star before the odd one/, set);
  assert.match(importRequirements([make('track', ['is | are', 'She … tired.'])]).join(' '), /at least 2 words/);
  assert.match(importRequirements([make('track', ['is | are', 'She … tired.'], ['are | is'])]).join(' '), /a clue for each word/);
  assert.match(importRequirements([make('ladder', ['is | are', 'She … tired.'], ['are | is', 'We … early.'])]).join(' '), /at least 3 words/);
  assert.match(importRequirements([make('missing', ...things.slice(0, 5))]).join(' '), /at least 6 words/);
});

test('a hangman in an older draft or lesson file comes in as the game Word bridge, with every word and clue', () => {
  // The kind is no longer offered, but a draft made before that still names it.
  const element = { ...newImportElement('minigame', 'Play in pairs.'), kind: 'ca-hangman', data: { instruction: 'Guess the word.', lives: 8, cards: [{ title: 'airport', text: '', picture: '', alt: '', clue: 'A place where planes land.' }, { title: 'ice cream', text: 'It is cold.', picture: '', alt: '', clue: '' }] } };
  assert.deepEqual(checkImportElements([element], false), []);
  const { content } = nativeImportedElements([element], 'h');
  assert.deepEqual(content.find((n) => n.type === 'miniGame').attrs.mini.items, [{ w: 'airport', c: 'A place where planes land.' }, { w: 'ice cream', c: 'It is cold.' }]);
  for (const words of ['Play in pairs.', 'Guess the word.']) assert.ok(JSON.stringify(content).includes(words), words);
});
