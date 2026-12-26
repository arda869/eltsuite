// Shared catalog for the model, import review and server validation. No arbitrary editor JSON.
const text=(min=0,max=5000)=>({type:'string',minLength:min,maxLength:max});
const str=text(),required=text(1),short=text(0,1000),word=text(1,200);
const number=(minimum=0,maximum=100)=>({type:'number',minimum,maximum});
const integer=(minimum=0,maximum=100)=>({type:'integer',minimum,maximum});
const bool={type:'boolean'};
const list=(items,minItems=0,maxItems=30)=>({type:'array',items,minItems,maxItems});
const choice=(...values)=>({type:'string',enum:values});
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
// A listening worksheet can be imported before its recording or answer key is supplied.
// Empty answers remain private, editable gaps for the teacher to complete later.
const answers=list(text(0,200),0,8),extras=list(word,0,20),options=list(word,2,12);
const records=list(obj({name:word,value:str}),0,30);
// Communicative activities use rich pickCard content. A picture can refer to a
// source illustration (picture:ref) or be left blank for the teacher to add.
const cardBase={title:short,text:str,picture:short,alt:short};
// The games on a grid: a card is a heading down the side (title) and one along the top (match).
const grid={gridPattern:choice('verbs','compare','collocation','place','own'),gridTense:choice('present','continuous','past','pastContinuous','perfect','goingTo','will','can','should','haveTo','used'),gridForm:choice('yes','not','ask')};
const communicativeFields={
 board:{cards:list(obj({...cardBase,special:choice('','start','finish','back','miss','again'),move:integer(1,99)}),4,100),boardStyle:choice('snake','ring','ladders'),boardCentre:text(0,60),mover:choice('die','coin')},
 bingo:{cards:list(obj({...cardBase,call:short}),10,50),gridSize:{...integer(3,5),enum:[3,4,5]},learnerCalls:choice('none','current','list')},
 dominoes:{cards:list(obj({...cardBase,match:short,matchPicture:short,matchAlt:short}),2,30)},
 memory:{cards:list(obj({...cardBase,match:short,matchPicture:short,matchAlt:short}),2,30),memoryLayout:choice('single','two')},
 strips:{cards:list(obj(cardBase),2,30)},
 // Cue cards: one card is the same for everyone; with two or more, each learner in a group gets a different one.
 cue:{cards:list(obj({...cardBase,cardType:choice('','character','secret','opinion','problem'),useful:short}),1,30)},
 survey:{cards:list(obj({...cardBase,question:short,followUp:short,options:list(word,2,12)}),1,20)},
 findSomeone:{cards:list(obj({...cardBase,question:short,followUp:short}),6,16)},
 ranking:{cards:list(obj(cardBase),4,12),layout:choice('list','grid','diamond')},
 opinion:{cards:list(obj(cardBase),1,30),lowLabel:short,highLabel:short},
 spot:{cards:list(obj(cardBase),2,2),differences:list(obj({x:number(),y:number(),radius:number(1,50),label:short}),0,30)},
 taboo:{cards:list(obj({...cardBase,taboo:list(word,0,5)}),1,30),seconds:integer(15,180)},
 languageMaze:{cards:list(obj(cardBase),4,64),mazeCols:integer(2,8),mazePath:list(integer(0,63),2,64),mazeDiagonal:bool},
 logicGrid:{cards:list(obj(cardBase),1,30),logicRows:list(word,2,8),logicColumns:list(word,2,8),logicSolution:list(integer(0,7),0,8)},
 formFill:{cards:list(obj({...cardBase,fieldKind:choice('short','long','tick','choice','rating','date'),options:list(word,0,12),accepted:list(short,0,8),required:bool,fullWidth:bool,question:short}),1,30),formTitle:short,formColumns:{...integer(1,2),enum:[1,2]}},
 guessChart:{cards:list(obj({...cardBase,title:text(1,160)}),4,40)},
 // Pairs, groups and teams: a sentence auction, two accounts to compare and halves to match by mingling.
 sealedBids:{cards:list(obj({...cardBase,verdict:choice('correct','incorrect'),correction:short,note:short}),1,30),budget:integer(1,100000),teamScoring:bool},
 compareAccounts:{cards:list(obj(cardBase),1,20)},
 findPartner:{cards:list(obj({...cardBase,match:short,matchPicture:short,matchAlt:short}),2,50)},
 // Team games: words the class explains to a guesser, and a crossword in two halves. The word is the card's title.
 backToBoard:{cards:list(obj(cardBase),1,30),teamScoring:bool},
 pairedCrossword:{cards:list(obj({...cardBase,clue:short}),1,30)},
 // Pass and write: optional opening lines (title), one story each. Four-sided tiles: one pair for each touching edge.
 passWrite:{cards:list(obj(cardBase),1,30),passLines:integer(2,12)},
 tiles:{cards:list(obj({...cardBase,match:short}),4,24),tileRows:{...integer(2,4),enum:[2,3,4]},tileCols:{...integer(2,4),enum:[2,3,4]}},
 // Snap and counters reuse the tiles and board card shapes, so the complete import schema stays in its budget.
 // Snap: each card is a group; match lists the other cards in it, separated by “;”. Counters: spaces in reading order.
 snap:{cards:list(obj({...cardBase,match:short}),4,24),snapPenalty:choice('card','wait','none')},
 // Go fish: four cards with the same match (the family’s name) make a family.
 goFish:{cards:list(obj({...cardBase,match:short}),4,32)},
 ships:{cards:list(obj({...cardBase,match:short}),5,8),...grid},
 secretPicture:{cards:list(obj({...cardBase,match:short}),5,13),...grid},
 counters:{cards:list(obj({...cardBase,special:choice('','start','finish','back','miss','again'),move:integer(1,99)}),4,100),counterCols:integer(2,6),counterOccupied:choice('block','share','bump'),counterWin:choice('finish','all','points'),counterAccept:choice('most','all','teacher')},
 // The timer has words of its own; last, so the activities above share one line of the instructions.
 speaking:{cards:list(obj(cardBase),1,30),seconds:integer(5,3600),timerDirection:choice('down','up'),timerFor:choice('class','individual','group'),timerSize:choice('large','inline')},
};
const communicativeLabels={board:'Board game',bingo:'Bingo',dominoes:'Dominoes',memory:'Pelmanism',strips:'Strip story',cue:'Cue cards',survey:'Communicative survey',findSomeone:'Find someone who',ranking:'Ranking',opinion:'Opinion line',spot:'Spot the difference',taboo:'Taboo cards',speaking:'Timer',guessChart:'Guess my answers',languageMaze:'Language maze',logicGrid:'Logic grid',formFill:'Real-world form completion',sealedBids:'Sealed bids',compareAccounts:'Compare two accounts',findPartner:'Find your partner',backToBoard:'Back to the board',pairedCrossword:'Paired crossword',passWrite:'Pass and write',tiles:'Four-sided tiles',snap:'Snap',counters:'Counters on a board',goFish:'Go fish',ships:'Battleships',secretPicture:'Secret picture'};
// The looks of a text box made for reading (src/editor/readingLooks.ts); how a source text is marked up for
// them is in material-contract.js. They share the boxedText kind, so the complete schema stays in its budget.
export const READING_LOOKS=['feature','cutting','interview','profiles','quiz','review','guide','postcard','ads','menu'];
const entries=[
 ['text','Text or reading','Keep a passage or instruction in its original place.',{text:required}],
 ['boxedText','Boxed text','Preserve a visibly bordered or shaded group of source text as an editable box, including its instructions and bullets.',{style:choice('box','info',...READING_LOOKS),tone:choice('grey','mist','sand','sage','sky','rose'),label:short,text:required}],
 ['dialogue','Dialogue','Keep speaker turns together. Use ___ for each answer gap and give its answer in the same turn, in order.',{layout:choice('stacked','side'),turns:list(obj({speaker:text(1,60),text:text(1,1000),answers:list(text(0,200),0,12)}),2,30)}],
 ['picture','Source illustration','Recreate only the illustration region from a supplied page, retaining every answer-critical detail.',{ref:text(1,60),sourceImage:integer(1,6),x:number(),y:number(),width:number(1,100),height:number(1,100),alt:text(1,300),recreationPrompt:text(1,1200),asset:text(0,64)}],
 ['gap','Text gap','Complete one blank with a word or phrase.',{answers}],
 ['shortAnswer','Short answer','Answer a question with a word, number or short phrase.',{answers}],
 ['lettergap','Letter gaps','A gap with one line per missing letter.',{answers,firstLetter:bool}],
 ['wordform','Word formation','Complete a gap using the supplied stem word.',{stem:word,answers}],
 ['radio','Multiple choice, as a list','Choose one option from a list.',{options,answer:text(0,200)}],
 ['dropdown','Multiple choice in line','Choose an option inside a sentence, at ___.',{options,answer:text(0,200)}],
 ['multi','Multiple selection','Select every correct option, not just one.',{options,answers:list(word,0,12)}],
 ['truefalse','True or false','Judge the statement against the source.',{answer:choice('','True','False')}],
 ['notgiven','True, false or not given','Distinguish contradiction from information not supplied.',{answer:choice('','True','False','Not given')}],
 ['match','Matching','Keep the left items and every right-side option. Put a known match in right; leave right empty when the source key is missing, and put its unpaired options in extras.',{pairs:list(obj({left:required,right:short}),2,20),extras}],
 ['drop','Drag-and-drop gap','Complete a ___ from the shared word bank. Leave answer empty when no source key is supplied.',{answer:short}],
 ['bank','Word bank','One shared bank for drag-and-drop gaps; extras are distractors.',{extras}],
 ['order','Word order','Rearrange all words into a complete sentence.',{sentence:required}],
 ['writing','Written response','Teacher-reviewed open writing or extended composition. Preserve word count, genre and marking criteria when supplied; use zero limits when none are stated.',{model:str,minWords:integer(0,5000),maxWords:integer(0,10000),genre:short,rubric:choice('none','cambridge','custom'),criteria:list(obj({name:word,max:integer(1,100)}),0,12)}],
 ['reflect','Self-reflection','Learners rate their own work.',{title:short,items:list(obj({type:choice('stars','scale','faces','choice','checklist','text'),prompt:required,options:extras,points:integer(2,10),low:short,high:short}),1,20)}],
 ['peer','Peer feedback','Learners give a classmate feedback.',{title:short,items:list(obj({type:choice('stars','scale','faces','choice','checklist','text'),prompt:required,options:extras,points:integer(2,10),low:short,high:short}),1,20)}],
 ['upload','File upload','Submit a document, picture, sound or video; not for an ordinary short answer.',{kinds:list(choice('documents','pictures','audio','video'),1,4),maxFiles:integer(1,10),maxMB:integer(1,20),note:short}],
 ['board','Message board','A classroom discussion where posts are shared.',{replies:bool,reactions:bool,anonymous:bool}],
 ['postits','Post-it wall','Collect short ideas on a shared wall.',{replies:bool,reactions:bool,anonymous:bool}],
 ['drawboard','Drawing board','Draw, annotate or sketch a response.',{}],
 ['collab','Shared document','Write a text together.',{title:short,start:str,scope:choice('class','group','solo')}],
 ['pq-fix','Find and fix the mistake','Select the wrong word(s), then supply a correction.',{sentence:required,wrong:word,fixes:answers}],
 ['pq-categorise','Categorise','Sort items into named categories.',{cats:list(obj({name:word,items:list(word,1,30)}),2,10)}],
 ['pq-transform','Key word transformation','Rewrite using a keyword, with before/after text and accepted gap answers.',{first:required,keyWord:word,before:short,after:short,answers,min:integer(0,50),max:integer(0,50)}],
 ['pq-highlight','Highlight','Highlight words in text or a dialogue. Keep dialogue turns on separate lines as Name: speech. Mark target words with {{double braces}}; learners select words, not type an essay.',{instruction:required,text:required,penalty:bool}],
 ['pq-sentences','Order sentences','Sentences/paragraphs supplied in the correct order, then shuffled for learners.',{items:list(required,2,20)}],
 ['pq-label','Label the image','Labels and percentage coordinates. Leave image empty and flag attachment if the source picture is unavailable.',{image:short,points:list(obj({x:number(),y:number(),label:word}),1,20),extras}],
 ['pq-odd','Odd one out','Choose the item that does not belong.',{words:options,odd:integer(0,11),reason:bool}],
 ['pq-gapped','Gapped text','Put removed sentences into {{1}}, {{2}}, etc. removed is in gap order; extras are distractors.',{text:required,removed:list(required,1,20),extras:list(required,0,10)}],
 ['pq-matching','Multiple matching','Match statements to labelled texts/options. Keep every source text in shared reading blocks. Use answer -1 for an unknown source key.',{options:list(word,2,12),names:extras,statements:list(obj({text:required,answer:integer(-1,11)}),1,30)}],
 ['pq-speaking','Speaking prompt','Oral discussion or photo comparison, with a timer. No written answer box.',{prompt:required,images:list(short,0,4),questions:list(required,0,12),timer:integer(0,600),pairs:bool}],
 ['pq-dictation','Dictation','The native speech tool reads supplied text; do not invent a missing recording transcript.',{sentence:required,replays:integer(1,10),accent:choice('RP','GA')}],
 ['pq-pairs','Minimal pairs','Hear a supplied target word and choose between similar-sounding words.',{items:list(obj({say:word,options}),1,20),accent:choice('RP','GA')}],
 ['pq-crossword','Crossword','Recreate a crossword from its answer words and clues.',{words:list(obj({word,clue:required}),2,30),from:short}],
 ['pq-wordsearch','Word search','Recreate a word search from its target words and clues.',{words:list(obj({word,clue:required}),2,30),from:short}],
 ['pq-snake','Word snake','A line of letters (often wavy) with words hidden in it. Give only the words to find; clues are optional. decoys are the other words printed between them.',{words:list(obj({word,clue:short}),2,20),decoys:text(0,300),from:short}],
 ['survey','Survey','Ratings, emoji, thumbs, choices, ranking and open answers.',{title:short,anonymous:bool,questions:list(obj({type:choice('scale','emoji','thumbs','single','multi','rank','text'),prompt:required,options:extras,max:integer(2,10),low:short,high:short}),1,20)}],
 ['survey-scored','Scored questionnaire','A quiz about the reader with points for each answer and a key to the totals. points: one per option, in order (scale: one per number up to max). results: each score range, its name and description. No points in the source: use survey.',{title:short,questions:list(obj({type:choice('single','multi','scale'),prompt:required,options:extras,points:list(integer(-99,99),0,20),max:integer(2,10),low:short,high:short}),1,20),results:list(obj({from:integer(-999,999),to:integer(-999,999),name:short,text:short}),1,8)}],
 ['flashdeck','Flashcards','Words and meanings as cards.',{cards:list(obj({front:word,back:required}),2,100)}],
  ['minigame','Minigame','Words and clues to play. bridge: spell. popup, maze, balloon, fruit: find it. sort: clue=group, 2-4. track, ladder, double: is | are | am (right first), clue She ... ill. safari: hear it, clue=similar words. drums: clue pho-TO-gra-pher. bugs: clue=with mistakes (UK and US). Clue optional: noughts (question, answer), odd (ham, *cup, egg; why), missing (things), potato (topic), train (sentence / other orders), echo (same, heard). Least: safari, track 2, popup, balloon, fruit, ladder, double 3, maze, sort 4, missing 6.',{game:choice('bridge','popup','maze','balloon','fruit','sort','safari','drums','potato','train','bugs','echo','noughts','odd','missing','track','ladder','double'),title:short,items:list(obj({word,clue:short}),1,60)}],
 ...['drawcard','wheel','boxes'].map((kind,i)=>[kind,['Draw a card','Spin the wheel','Open a box'][i],'Randomly reveal supplied prompts or role cards, never scored questions.',{repeat:bool,cards:list(obj({title:short,text:required}),2,30)}]),
 ['speaking','AI conversation','A roleplay with a defined learner role, partner role and speaking focus; teacher setup is required before learners can start.',{title:text(1,120),scenario:text(1,1500),focus:text(1,1000),learnerRole:text(1,200),partnerRole:text(1,200),level:choice('Pre-A1','A1','A2','B1','B2','C1','C2'),seconds:{...integer(60,300),enum:[60,120,180,240,300]}}],
 ['pronunciation','Pronunciation','Learners say word pairs, then record one sentence. Use it when the source asks learners to say words or a sentence aloud. pairs: two words that differ in one sound, written “live / leave”. text: the sentence. main: the word in it that is said the strongest, or empty.',{title:text(0,1000),pairs:list(text(1,200),0,12),text:text(1,600),main:text(0,1000),questions:list(text(1,200),0,8)}],
 ...Object.entries(communicativeFields).map(([kind,fields])=>['ca-'+kind,communicativeLabels[kind],kind==='speaking'?'A timer or stopwatch, not a communicative activity.':'Communicative activity. Put supplied prompts, roles and picture references in cards. Instruction may be empty; never invent a picture.',{instruction:str,...fields}]),
 ...['analysis','plan','observe','loop','rehearsal','exam','reflection'].map((kind,i)=>['tt-'+kind,['Language analysis','Lesson plan','Observation form','Loop input','Microteaching rehearsal','Exam practice debrief','Reflective inquiry'][i],'Teacher-training form only, not a language learner writing box. Preserve source prompts and use known native field names.',{title:required,mode:choice('model','complete'),fields:records}]),
 ['heading','Heading','A short heading inside the task, where the source has one between parts.',{text:text(1,200)}],
 ['list','List','A bulleted or numbered list that is not a set of questions. Keep the source order and numbering start.',{ordered:bool,start:integer(1,100),items:list(required,1,40)}],
 ['quote','Quote','A quotation or passage set apart from the main text.',{text:required}],
 ['reveal','Reveal box','Content hidden until the learner opens it: a hint, a model answer, a tip.',{label:text(1,80),text:required}],
 ['table','Table','A table with a header row. Put ___ in a cell for each answer gap and list known answers in reading order. Use [] when the source has gaps but no key; for a partly known key, include an empty string at each unknown position.',{headers:list(text(0,300),1,8),rows:list(list(text(0,500),1,8),1,30),answers:list(text(0,200),0,60)}],
 ['ipa','Phonemic transcription','A word or phrase with its phonemic transcription between slashes in the source.',{word:text(0,200),transcription:text(1,200),accent:choice('RP','GA')}],
 ['stress','Word stress','A word divided into syllables with its stressed syllable marked (index from 0).',{syllables:list(text(1,30),1,8),stressed:integer(0,7)}],
 ['subst','Substitution slot','Words that can each fill one place in a model sentence, shown stacked at ___ in the prompt.',{options:list(word,2,12)}],
 ['phonchart','Phonemic chart','The interactive phonemic chart, or one part of it.',{accent:choice('RP','GA'),part:choice('all','vowels','diphs','cons')}],
 ['phoncard','Sound card','One sound in IPA, with examples (sound) or how it is made (how).',{sound:text(1,8),accent:choice('RP','GA'),show:choice('sound','how')}],
 ['dictcut','Definition card','A word or phrase with a learner-level meaning, part of speech, example and pronunciation.',{word,pos:short,meaning:required,example:short,ipa:short}],
 ['chart','Chart','A bar chart, line graph, pie chart or data table drawn in the source. Copy every category and number exactly. One series per line, bar colour or pie; each series has one value per category.',{chart:choice('bars','lines','pie','table'),title:short,categories:list(text(1,120),1,40),series:list(obj({name:text(1,120),values:list(number(-1e9,1e9),1,40)}),1,12),unit:text(0,40),xLabel:text(0,120),yLabel:text(0,120),caption:short}],
 ['map','Map','A plan or map in the source: roads, rivers, buildings, rooms, fields, trees, letters and a key. Positions are fractions of the map (0 left/top, 1 right/bottom). Roads, rivers, paths, walls and areas (fields, L-shaped buildings) have points; places have x, y, w and h. style: road outline, main, grey or track; river band, waves or line; footpath single or double; marker circle, square, plain or here. pattern for buildings and areas: hatch, cross, dots or grey. Before and after: panels has two titles, each item a panel (0 or 1).',{title:short,panels:list(obj({title:short}),0,2),items:list(obj({kind:choice('road','river','footpath','wall','fence','bridge','area','building','room','zone','water','roundabout','tree','gate','tower','door','compass','icon','marker','label','key'),label:text(0,120),x:number(0,1),y:number(0,1),w:number(0,1),h:number(0,1),style:text(0,20),pattern:text(0,10),icon:text(0,30),dashed:{type:'boolean'},rotation:number(-360,360),panel:number(0,1),points:list(obj({x:number(0,1),y:number(0,1)}),0,40),entries:list(obj({sym:text(0,40),label:text(0,60)}),0,8)}),1,160),caption:short}],
 ['calendar','Calendar','A diary or calendar in the source. Undated week: day 0 is Monday. Times are whole or half hours like 09:00. A slot learners complete is blank with its answers (any of them counts); otherwise give its text.',{title:short,view:choice('day','week','month'),days:{...integer(5,7),enum:[5,7]},from:integer(0,23),to:integer(1,24),slots:list(obj({day:integer(0,34),time:text(0,5),text:short,blank:bool,answers:list(word,0,6)}),0,80)}],
 ['calendar-pair','Find a time together','Two learners each have a week and agree one time. Day 0 is Monday; times like 14:00. freeA and freeB are each learner\'s free times as day@HH:MM, with exactly one shared.',{title:short,days:{...integer(5,7),enum:[5,7]},from:integer(0,23),to:integer(1,24),freeA:list(word,1,80),freeB:list(word,1,80)}],
 ['clock','Clock','An analogue clock in the source. mode show: it shows a time; give time, like 7:30. mode set: learners draw or move the hands; give answer, like 3:45, or leave it empty when the source has no key. prompt is the line beside the clock, such as “Show half past three.”',{mode:choice('show','set'),time:text(0,5),prompt:short,answer:text(0,5)}],
 ['cuecards','Cue cards','Speaking prompt cards in the source (exam cue cards, role cards, “Card A / Card B”): a label, a topic, the prompt, the points to talk about, a last line (“and explain…”) and a small note such as preparation time. One card per object.',{cards:list(obj({kicker:short,title:short,text:required,points:list(text(1,200),0,8),close:short,note:short}),1,12)}],
 ['panels','Picture panels','A row of pictures, each with a time badge (7:30), a speech bubble or dialogue, and sometimes a “You” line for the learner’s reply. Describe each picture in alt. Put each spoken line in lines; mark a word learners write as [[answer]], e.g. “It’s [[half past seven]].”',{look:choice('panels','bubbles'),cols:integer(1,4),panels:list(obj({alt:short,badge:text(0,20),bubble:text(0,120),reply:{type:'boolean'},lines:list(text(1,300),0,6)}),1,12)}],
 ['linkcard','Link card','A YouTube video, audio file or web page whose full HTTPS address is printed in the source. Never invent an address.',{url:text(1,1000),title:text(1,200),note:short}],
 ['tt-custom','Custom training form','Preserve an uploaded teacher-training form with its actual labelled fields.',{title:required,fields:list(obj({label:required,kind:choice('short','long','rating','check'),hint:short,value:str}),1,30)}]
];
export const IMPORT_TYPES=entries.map(([kind,label,hint,fields])=>({kind,label,hint,dataSchema:obj(fields)}));
export const IMPORT_ELEMENT_SCHEMA={anyOf:IMPORT_TYPES.map(t=>obj({kind:choice(t.kind),prompt:str,reason:text(1,600),feedback:short,example:bool,needs:list(choice('picture','recording','transcript','classroomSetup'),0,4),data:t.dataSchema}))};
export const IMPORT_TYPE_BY_KIND=new Map(IMPORT_TYPES.map(t=>[t.kind,t]));
export function defaultSchemaValue(schema){
 if(schema.enum)return schema.enum[0];
 if(schema.type==='string')return '';
 if(schema.type==='boolean')return false;
 if(['number','integer'].includes(schema.type))return schema.minimum??0;
 if(schema.type==='array')return Array.from({length:schema.minItems??0},()=>defaultSchemaValue(schema.items));
 return Object.fromEntries(Object.entries(schema.properties??{}).map(([k,v])=>[k,defaultSchemaValue(v)]));
}
export function newImportElement(kind,prompt=''){
 const t=IMPORT_TYPE_BY_KIND.get(kind);if(!t)throw Error('Choose a supported inline task type.');
 return {kind,prompt,reason:'Selected during teacher review.',feedback:'',example:false,needs:[],data:defaultSchemaValue(t.dataSchema)};
}
