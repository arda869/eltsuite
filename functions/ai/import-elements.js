import { splitKey } from './import-question-core.js';
import { IMPORT_TYPE_BY_KIND, READING_LOOKS } from './import-types.js';
const textNodes=text=>String(text||'').split('\n').flatMap((line,i)=>[...(i?[{type:'hardBreak'}]:[]),...(line?[{type:'text',text:line}]:[])]);
const p=text=>({type:'paragraph',content:textNodes(text)});
// A line with [[answer]] or [[answer/other answer]] gaps in it.
const answerLine=(text,id)=>{const content=[];let k=0;String(text||'').split(/(\[\[[^\]]+\]\])/).forEach(part=>{const m=/^\[\[([^\]]+)\]\]$/.exec(part);if(m)content.push({type:'gap',attrs:{id:`${id}_g${k++}`,answers:m[1].split('/').map(x=>x.trim()).filter(Boolean),caseSensitive:false}});else if(part)content.push({type:'text',text:part});});return {type:'paragraph',content};};
const paragraphs=text=>String(text||'').split(/\n\s*\n/).filter(Boolean).map(p);
const communicativePicture=(src,alt)=>src?{src,alt:alt||'Activity picture'}:undefined;
// Snap cards arrive as a card and the cards that match it (“;” between them); counters use the board card shape.
const snapCards=cards=>cards.map(card=>[card.title,...String(card.match??'').split(';')].map(x=>String(x??'').trim()).filter(Boolean));
const fishReady=cards=>{const sets={};for(const card of cards){const name=String(card.match??'').trim().toLowerCase();sets[name]=(sets[name]??0)+1;}return !sets['']&&Object.keys(sets).length>=4&&Object.values(sets).every(n=>n===4);};
// Battleships and Secret picture: enough different headings down the side and along the top.
const gridReady=cards=>['title','match'].every(f=>{const all=cards.map(card=>String(card[f]??'').trim().toLowerCase()).filter(Boolean);return all.length>=5&&new Set(all).size===all.length;});
function communicativeCard(card,id,kind,index){
 if(kind==='snap')card={...card,options:String(card.match??'').split(';').map(x=>x.trim()).filter(Boolean),match:''};
 if(['goFish','ships','secretPicture'].includes(kind))card={...card,text:''};
 if(kind==='counters'){const {move,...rest}=card;card={...rest,special:['start','finish'].includes(card.special)?card.special:''};}
 const {title,text,picture,alt,matchPicture,matchAlt,...extra}=card;
 const content=[...paragraphs(text)];
 if(picture)content.push({type:'paragraph',content:[{type:'picture',attrs:{src:picture,alt:alt||title||'Activity picture',size:'m',mark:''}}]});
 if(!content.length)content.push(p(''));
 const attrs={title,activityItemId:id+'_card'+index};
 for(const [key,value] of Object.entries(extra))if(value!==''&&!(Array.isArray(value)&&!value.length))attrs[key]=value;
 if(matchPicture)attrs.matchPicture=communicativePicture(matchPicture,matchAlt||'Matching picture');
 if(kind==='spot'&&picture)attrs.picture=communicativePicture(picture,alt||title||'Comparison picture');
 return {type:'pickCard',attrs,content};
}
// A coursebook's own question number before the gap (“me, ¹ ___” or “me, (1) ___”) is left out: ELT Suite numbers the questions.
const noSourceNumber=t=>String(t).replace(/\s*(?:[⁰¹²³⁴⁵⁶⁷⁸⁹]+|\(\d{1,3}\))\s*$/,' ');
const gapLine=(prompt,node)=>{const [rawBefore,after]=prompt.includes('___')?prompt.split('___'):[prompt+' ',''];const before=noSourceNumber(rawBefore);return {type:'paragraph',content:[...textNodes(before),node,...textNodes(after)]};};
function letterPattern(answer,firstLetter){let start=true;return Array.from(answer.trim()).map(ch=>{const letter=/[\p{L}\p{N}]/u.test(ch),out=letter?(firstLetter&&start?ch:'_'):ch;start=!letter&&!/['’-]/.test(ch)?true:letter?false:start;return out;}).join('');}
// Case conference is no longer offered. A lesson file or older draft that names one becomes cue cards: one
// card for each role, with the evidence and the question as text before the cards. Nothing is lost.
// A draft made before the board shapes were cut to three is brought up to date the same way: the nearest shape
// (boardStyleOf in src/communicative/model.ts). A single cue card stays single: it is the same for everyone.
const FROM_RETIRED=new WeakSet();
const OLD_BOARD_STYLE={spiral:'snake',path:'snake',track:'ring',circles:'ring',border:'ring'};
export function withoutRetiredKinds(elements=[]){
 return elements.map(e=>{
  if(e?.kind==='ca-board'&&typeof e.data?.boardStyle==='string'&&Object.hasOwn(OLD_BOARD_STYLE,e.data.boardStyle))return {...e,data:{...e.data,boardStyle:OLD_BOARD_STYLE[e.data.boardStyle]}};
  // Hangman became the minigame Word bridge: the same words and clues, spelled letter by letter.
  if(e?.kind==='ca-hangman'){
   const items=(Array.isArray(e.data?.cards)?e.data.cards:[]).map(card=>({word:String(card?.title??'').trim().slice(0,200),clue:String(card?.clue||card?.text||'').trim().slice(0,1000)})).filter(x=>x.word);
   if(items.length)return {...e,kind:'minigame',prompt:[e.prompt,e.data?.instruction].map(x=>String(x??'').trim()).filter(Boolean).join('\n\n'),data:{game:'bridge',title:'',items}};
  }
  if(e?.kind!=='ca-caseConference')return e;
  const d=e.data??{},cards=Array.isArray(d.cards)?d.cards:[];
  const line=card=>[card.title,card.text].map(x=>String(x??'').trim()).filter(Boolean).join(': ');
  const evidence=cards.filter(card=>card.cardType==='evidence').map(line).filter(Boolean);
  const question=[String(d.caseQuestion??'').trim(),(d.caseOptions??[]).length?'Options: '+d.caseOptions.join(', ')+'.':''].filter(Boolean).join(' ');
  const roles=cards.filter(card=>card.cardType!=='evidence').map(({cardType,...card})=>({title:'',text:'',picture:'',alt:'',...card,cardType:'character',useful:''}));
  const {caseQuestion,caseOptions,...rest}=d;
  const cue={...e,kind:'ca-cue',prompt:[e.prompt,...evidence,question].map(x=>String(x??'').trim()).filter(Boolean).join('\n\n'),data:{...rest,cards:[...roles,...Array.from({length:Math.max(0,2-roles.length)},()=>({title:'',text:'',picture:'',alt:'',cardType:'',useful:''}))]}};
  FROM_RETIRED.add(cue);
  return cue;
 });
}
export function importRequirements(elements=[]){
 return [...new Set(withoutRetiredKinds(elements).flatMap(e=>{
  const explicit=(e.needs??[]).map(kind=>({picture:'Attach the source picture before making this task visible.',recording:'Attach the original recording before making this task visible.',transcript:'Add the missing source transcript before making this task visible.',classroomSetup:'Complete the Classroom setup before making this task visible.'})[kind]).filter(Boolean);
  const d=e.data??{};
  const missingKey=['gap','shortAnswer','lettergap','wordform'].includes(e.kind)&&!d.answers?.some(a=>a.trim())
   ||['radio','dropdown','truefalse','notgiven','drop'].includes(e.kind)&&!String(d.answer??'').trim()
   ||e.kind==='multi'&&!d.answers?.length
   ||e.kind==='match'&&d.pairs?.some(pair=>!pair.right.trim())
   ||e.kind==='pq-matching'&&d.statements?.some(statement=>statement.answer<0)
   ||e.kind==='dialogue'&&d.turns?.some(turn=>{const gaps=(turn.text.match(/___/g)||[]).length;return gaps>0&&(turn.answers.length!==gaps||turn.answers.some(a=>!a.trim()));})
   ||e.kind==='table'&&(()=>{const gaps=[d.headers,...d.rows].flat().join('\n').split('___').length-1;return gaps>0&&(d.answers?.length!==gaps||d.answers.some(a=>!a.trim()));})();
  if(missingKey)explicit.push('Add the missing answer key before making this task visible.');
  if(e.kind==='picture'&&!e.data.asset)return [...explicit,'Recreate and review the source illustration before making this task visible.'];
  if(e.kind==='pq-label'&&e.data.image.startsWith('picture:'))return [...explicit,'Check label positions on the recreated illustration in the task editor before making it visible.'];
  if(e.kind==='pq-label'&&!e.data.image)return [...explicit,'Label the image: attach the source picture and check label positions before making this task visible.'];
  if(e.kind==='speaking')return [...explicit,'AI conversation: open the editor and save its Classroom speaking setup before making this task visible.'];
  if(e.kind.startsWith('ca-')){
   const kind=e.kind.slice(3),cards=d.cards??[];
   if(kind==='spot'&&(cards.length!==2||cards.some(card=>!card.picture)||!d.differences?.length))return [...explicit,'Spot the difference: add both pictures and mark differences before starting.'];
   if(kind!=='passWrite'&&!['ships','secretPicture'].includes(kind)&&cards.some(card=>!card.title?.trim()&&!card.text?.trim()&&!card.picture))return [...explicit,'Complete the empty communicative cards before starting.'];
   if(kind==='snap'&&(snapCards(cards).flat().length<6||!snapCards(cards).some(group=>group.length>1)))return [...explicit,'Snap: add at least six cards, with at least two that match, before starting.'];
   if(kind==='goFish'&&!fishReady(cards))return [...explicit,'Go fish: use at least four families of four cards. Give the cards of a family the same family name.'];
   if(['ships','secretPicture'].includes(kind)&&!gridReady(cards))return [...explicit,`${kind==='ships'?'Battleships':'Secret picture'}: write at least five different headings down the side and five along the top before starting.`];
   if(kind==='counters'&&(cards.length>36||!cards.some(card=>card.special==='start')||(d.counterWin!=='points'&&!cards.some(card=>card.special==='finish'))))return [...explicit,'Counters on a board: use up to 36 spaces, with a Start space and a Finish space, before starting.'];
   if(kind==='tiles'){const rows=d.tileRows??3,cols=d.tileCols??3,need=rows*(cols-1)+(rows-1)*cols;if(cards.length!==need||cards.some(card=>!card.title?.trim()||!card.match?.trim()))return [...explicit,`Four-sided tiles: a ${rows} × ${cols} grid needs ${need} complete pairs before starting.`];}
   if(['dominoes','memory','findPartner'].includes(kind)&&cards.some(card=>!card.match&&!card.matchPicture))return [...explicit,'Add the matching half of each pair before starting.'];
   if(kind==='bingo'&&cards.length<=d.gridSize*d.gridSize)return [...explicit,'Add more Bingo items than spaces on the card before starting.'];
   if(kind==='languageMaze'&&(!d.mazePath?.length||d.mazePath.some(n=>n<0||n>=cards.length)))return [...explicit,'Language maze: choose the correct path from Start to Finish before starting.'];
   if(kind==='logicGrid'&&(!(d.logicRows?.length>=2)||!(d.logicColumns?.length>=2)))return [...explicit,'Logic grid: add at least two row labels and two column labels before starting.'];
   if(kind==='formFill'&&cards.some(card=>['tick','choice'].includes(card.fieldKind)&&card.options?.length<2))return [...explicit,'Form completion: give choice and tick-box fields at least two options.'];
   if(kind==='survey'&&cards.some(card=>card.options.length<2||card.options.some(option=>!option.trim())))return [...explicit,'Give each survey question at least two answers before starting.'];
   if(kind==='sealedBids'&&cards.some(card=>card.verdict==='incorrect'&&!card.correction?.trim()))return [...explicit,'Sealed bids: give the correct version of each incorrect sentence before starting.'];
   if(kind==='pairedCrossword'&&cards.filter(card=>String(card.title??'').replace(/[^\p{L}]/gu,'').length>=2).length<2)return [...explicit,'Paired crossword: add at least two words that share a letter before starting.'];
  }
  if(e.kind==='minigame'){
    const least={popup:3,maze:4,balloon:3,fruit:3,sort:4,safari:2,missing:6,track:2,ladder:3,double:3}[d.game]??1,words=(d.items??[]).filter(x=>/\p{L}/u.test(x.word));
    if(words.length<least)return [...explicit,least===1?'Minigame: write a word before starting.':`Minigame: this game needs at least ${least} words before starting.`];
   // The same as beatsOf() in src/minigames/soundRules.ts: syllables with hyphens, the strong one in capitals.
   if(d.game==='drums'&&words.some(x=>{const parts=x.clue.split(/[-·•.|/\s]+/).filter(Boolean);return !parts.length||parts.length>1&&!parts.some(p=>p===p.toLocaleUpperCase('en')&&p!==p.toLocaleLowerCase('en'));}))return [...explicit,'Minigame: write the syllables of each word with hyphens, and the strong one in capitals, before starting.'];
   if(d.game==='safari'&&d.items.some(x=>!x.clue.trim()))return [...explicit,'Minigame: write a similar word for each word before starting.'];
   // The same limits as lineProblem() in src/minigames/sentences.ts: each word has to be readable and pressed on a phone.
   if(['train','bugs','echo'].includes(d.game)){
    const count=t=>t.split(/\s+\/\s+/)[0].split(/\s+/).filter(x=>/[\p{L}\p{N}]/u.test(x)).length,sizes=words.map(x=>Math.max(count(x.word),d.game==='bugs'?count(x.clue):0));
    if(sizes.some(n=>n>12))return [...explicit,'Minigame: use sentences of up to 12 words before starting.'];
    if(d.game!=='bugs'&&sizes.some(n=>n<2))return [...explicit,'Minigame: write sentences of two words or more before starting.'];
    if(d.game==='bugs'&&words.some(x=>!x.clue.trim()||x.clue.trim()===x.word.trim()))return [...explicit,'Minigame: write each sentence again with a mistake in it before starting.'];
   }
   // The same as goodSet() in src/minigames/classicRules.ts: three things or more, with a star before the odd one.
   if(d.game==='odd'&&words.some(x=>{const parts=x.word.split(x.word.includes('|')?'|':',').map(y=>y.trim()).filter(Boolean),odd=parts.filter(y=>y.startsWith('*'));return parts.length<3||!odd.length||odd.length===parts.length;}))return [...explicit,'Minigame: write three things or more in each set, with a star before the odd one, before starting.'];
   // In these an example or a clue can be left out.
   if(!['potato','train','echo','bugs','noughts','odd','missing'].includes(d.game)&&d.items.some(x=>!x.clue.trim()))return [...explicit,`Minigame: write a ${d.game==='sort'?'group':'clue'} for each word before starting.`];
   // The same groups as groupsOf() in src/minigames/more.ts.
   if(d.game==='sort'){const groups=new Set(words.map(x=>x.clue.normalize('NFC').trim().replace(/\s+/g,' ').toLocaleLowerCase('en'))).size;if(groups<2||groups>4)return [...explicit,'Minigame: sort the words into two, three or four groups before starting.'];}
  }
  if(e.kind==='calendar-pair'&&d.freeA.filter(x=>d.freeB.includes(x)).length!==1)return [...explicit,'Find a time together: give both learners free times, with exactly one time when both are free, before making this task visible.'];
  if(e.kind==='collab'&&e.data.scope==='group')return [...explicit,'Shared document: create the class groups or choose whole-class collaboration before making this task visible.'];
  return explicit;
 }))];
}
// A text box in one of the reading looks, as the editor saves it (src/editor/readingLooks.ts). The marks at the
// start of a line say what it is: > introduction, # a new piece (a question, person, place, ad or menu
// section), ~ a small line, - an answer or “dish | price | description”, = a quiz result or a verdict.
const PIECED=new Set(['interview','profiles','quiz','guide','ads','menu']);
function readingBox(d){
 const words=t=>t?{content:[{type:'text',text:t}]}:{},line=(as,t)=>({type:'boxLine',attrs:{as},...words(t)});
 const content=[],more={},pieced=PIECED.has(d.style),small=[];let part=null;
 const open=(kind='item')=>{part={type:'textBoxPart',attrs:{kind,src:'',alt:''},content:[]};content.push(part);return part.content;};
 for(const raw of d.text.split('\n')){
  const [,mark,t]=/^\s*([>#~=-]?)\s*(.*)$/.exec(raw);
  if(!t.trim())continue;
  if(mark==='>'){more.intro=more.intro?more.intro+' '+t:t;continue;}
  if(mark==='='&&d.style==='review'){more.verdict=t;continue;}
  if(mark==='='&&d.style==='quiz'){open('result').push({type:'paragraph',...words(t)});continue;}
  if(mark==='#'&&pieced){open().push(line('title',t));continue;}
  if(mark==='~'&&!pieced){small.push(t);continue;}
  const into=pieced?part?.content??open():content;
  if(mark==='~'&&!['quiz','menu','interview'].includes(d.style))into.push(line('note',t));
  else if(mark==='-'&&d.style==='quiz')into.push(line('option',t));
  else if(mark==='-'&&d.style==='menu'){const [dish,price='',about='']=t.split('|').map(x=>x.trim());into.push(line('dish',dish),line('price',price),...(about?[line('desc',about)]:[]));}
  else into.push({type:'paragraph',...words(mark==='-'?'– '+t:mark==='#'||!mark||mark==='~'?t:mark+' '+t)});
 }
 if(small.length)more[d.style==='postcard'?'address':'byline']=small.join(d.style==='postcard'?'\n':' · ');
 if(d.style==='quiz'&&!content.some(n=>n.attrs?.kind==='result'))more.results=false;
 return {type:'textBox',attrs:{style:d.style,tone:d.tone,label:d.label,meta:'',side:'left',symbol:'',numbering:'none',width:'full',src:'',more:Object.keys(more).length?more:null},content:content.length?content:[{type:'paragraph'}]};
}

export function nativeImportedElements(elements=[],prefix='import',{addBank=true}={}){
 const content=[],notes=[];
 for(const [i,e] of withoutRetiredKinds(elements).entries()){
  const id=prefix+'_e'+i,d=e.data,attrs={id,feedback:e.feedback||'',example:e.example===true};
  notes.push(`${IMPORT_TYPE_BY_KIND.get(e.kind)?.label||e.kind}: ${e.reason}${e.feedback?'\nFeedback: '+e.feedback:''}`);
  let nodes=[];
  if(['gap','shortAnswer','lettergap','wordform','drop'].includes(e.kind)){
   const node=e.kind==='drop'?{type:'dropgap',attrs:{...attrs,answer:d.answer}}:{type:'gap',attrs:{...attrs,answers:d.answers,stem:e.kind==='wordform'?d.stem:'',letters:e.kind==='lettergap',firstLetter:d.firstLetter===true,pattern:e.kind==='lettergap'&&d.answers[0]?letterPattern(d.answers[0],d.firstLetter):''}};
   nodes=[gapLine(e.prompt,node)];
  }else if(['radio','dropdown','multi','truefalse','notgiven'].includes(e.kind)){
   const options=e.kind==='truefalse'?['True','False']:e.kind==='notgiven'?['True','False','Not given']:d.options;
   const node={type:'choice',attrs:{...attrs,options,multi:e.kind==='multi',display:e.kind==='dropdown'?'dropdown':'radio',correct:e.kind==='multi'?d.answers.map(x=>options.indexOf(x)):options.indexOf(d.answer)}};
   nodes=e.kind==='dropdown'?[gapLine(e.prompt,node)]:[...paragraphs(e.prompt),{type:'paragraph',content:[node]}];
  }else if(e.kind==='picture')nodes=[...paragraphs(e.prompt),{type:'paragraph',content:[{type:'picture',attrs:{src:d.asset?'import-picture:'+d.asset:'',alt:d.alt,size:'full',mark:''}}]}];
  else if(e.kind==='match')nodes=[...paragraphs(e.prompt),{type:'match',attrs:{...attrs,pairs:d.pairs,extras:d.extras}}];
  else if(e.kind==='order')nodes=[...paragraphs(e.prompt),{type:'order',attrs:{...attrs,sentence:d.sentence}}];
  else if(e.kind==='bank')nodes=[{type:'wordbank',attrs:{extras:d.extras}}];
  else if(e.kind==='writing')nodes=[...paragraphs(e.prompt),{type:'writing',attrs:{...attrs,model:d.model,minWords:d.minWords||null,maxWords:d.maxWords||null,genre:d.genre,rubric:d.rubric,criteria:d.criteria,rich:false,spellcheck:false,points:5}}];
  else if(e.kind.startsWith('pq-'))nodes=[...paragraphs(e.prompt),{type:'pq',attrs:{...attrs,kind:e.kind.slice(3),data:d}}];
  else if(['reflect','peer'].includes(e.kind))nodes=[...paragraphs(e.prompt),{type:'reflect',attrs:{id,about:e.kind==='peer'?'peer':'self',title:d.title,items:d.items.map((v,j)=>({...v,id:id+'_r'+j}))}}];
  else if(e.kind==='upload')nodes=[...paragraphs(e.prompt),{type:'upload',attrs:{id,...d,shrink:true}}];
  else if(['board','postits'].includes(e.kind))nodes=[{type:'board',attrs:{id,mode:e.kind,prompt:e.prompt,...d}}];
  else if(e.kind==='drawboard')nodes=[{type:'drawBoard',attrs:{id,prompt:e.prompt}}];
  else if(e.kind==='collab')nodes=[...paragraphs(e.prompt),{type:'collab',attrs:{id,docKey:id,kind:'doc',title:d.title,scope:d.scope,groupSet:'',modes:['edit','suggest','comment'],display:'expand',download:true,textSize:10.5,start:{type:'doc',content:paragraphs(d.start)}}}];
  else if(e.kind==='survey')nodes=[...paragraphs(e.prompt),{type:'survey',attrs:{id,title:d.title,anonymous:d.anonymous,questions:d.questions.map((v,j)=>({...v,id:id+'_s'+j}))}}];
  else if(e.kind==='survey-scored'){
   // A scored questionnaire (src/lib/surveyScore.ts): the survey element with points and score ranges.
   // Personal answers are never right or wrong, so nothing goes to the answer key. Anonymous, as the Add command makes it.
   const questions=d.questions.map((v,j)=>({id:id+'_s'+j,type:v.type,prompt:v.prompt,...(v.type==='scale'?{max:v.max,low:v.low,high:v.high}:{options:v.options}),...(v.points.length?{points:v.points}:{})}));
   nodes=[...paragraphs(e.prompt),{type:'survey',attrs:{id,title:d.title,anonymous:true,mode:'scored',questions,profiles:d.results.map((r,j)=>({id:id+'_p'+j,from:Math.min(r.from,r.to),to:Math.max(r.from,r.to),name:r.name,text:r.text}))}}];
  }
  else if(e.kind==='flashdeck')nodes=[...paragraphs(e.prompt),{type:'flashDeck',attrs:{id,deck:{setId:'',title:'Flashcards',cfg:{fields:[{id:'word',name:'Front',type:'text'},{id:'meaning',name:'Back',type:'text'}],front:['word'],back:['meaning'],look:{style:'classic',font:'serif',size:'m',pic:'top',align:'center'}},cards:d.cards.map((c,j)=>({id:id+'_c'+j,order:j,f:{word:c.front,meaning:c.back}})),copiedAt:0},use:{ways:['flashcards','match'],who:'individual',ask:'back'}}}];
  // The same shape as newMini() in src/minigames/model.ts; the player fills in any setting left out.
  else if(e.kind==='minigame')nodes=[...paragraphs(e.prompt),{type:'miniGame',attrs:{id,mini:{game:d.game,title:d.title,items:d.items.map(x=>({w:x.word.trim(),c:x.clue.trim()})),settings:{time:0,lives:3,shuffle:true,sound:true}},board:false}}];
  else if(['drawcard','wheel','boxes'].includes(e.kind))nodes=[...paragraphs(e.prompt),{type:'randomPick',attrs:{id,mode:e.kind==='drawcard'?'cards':e.kind,repeat:d.repeat,play:'own',whoDraws:'teacher'},content:d.cards.map(c=>({type:'pickCard',attrs:{title:c.title},content:paragraphs(c.text)}))}];
  else if(e.kind==='speaking')nodes=[...paragraphs(e.prompt),{type:'speakingPractice',attrs:{id,...d,contextSeeded:true,contextApplied:true,feedbackMode:'task',focusOptions:[d.focus],lessonId:''}}];
  else if(e.kind==='pronunciation')nodes=[...paragraphs(e.prompt),{type:'pronunciation',attrs:{id,title:d.title.slice(0,120),pairs:d.pairs.map(p=>p.split(/\s*\/\s*/)).filter(p=>p.length===2&&p[0]&&p[1]).map(([a,b])=>({a:a.slice(0,40),b:b.slice(0,40)})),text:d.text.slice(0,400),main:d.text.toLowerCase().includes(d.main.toLowerCase())?d.main.slice(0,40):'',stress:{},say:{},talk:'',questions:d.questions,language:'',level:'B1',sounds:[],feedback:{kind:'general',areas:[],guide:null}}}];
  else if(e.kind.startsWith('ca-')){
   const kind=e.kind.slice(3),settings={...(kind==='compareAccounts'?{noCorrectAnswer:true}:{})};
   for(const field of ['boardStyle','boardCentre','mover','learnerCalls','gridSize','layout','lowLabel','highLabel','seconds','timerDirection','timerFor','timerSize','colours','pinsVisible','pinMove','memoryLayout','mazeCols','mazeDiagonal','logicRows','logicColumns','logicSolution','formTitle','formColumns','budget','teamScoring','caseQuestion','caseOptions','lives','passLines','tileRows','tileCols','snapPenalty','counterCols','counterOccupied','counterWin','counterAccept','gridPattern','gridTense','gridForm'])if(d[field]!==undefined)settings[field]=d[field];
   // Three board shapes are offered; a shape from before opens as the nearest one (boardStyleOf in src/communicative/model.ts).
   if(kind==='board'&&settings.boardStyle)settings.boardStyle=({spiral:'snake',path:'snake',track:'ring',circles:'ring',border:'ring'})[settings.boardStyle]??settings.boardStyle;
   // A new ring takes 8 to 24 squares; a longer or shorter game is a winding path.
   if(kind==='board'&&settings.boardStyle==='ring'&&(d.cards.length<8||d.cards.length>24))settings.boardStyle='snake';
   if(kind==='ships')settings.gridSquares=Math.max(5,Math.min(8,...['title','match'].map(f=>d.cards.filter(card=>String(card[f]??'').trim()).length)));
   if(kind==='languageMaze')settings.mazePath=(d.mazePath??[]).map(n=>id+'_card'+n);
   if(kind==='spot')settings.differences=(d.differences??[]).map((difference,n)=>({id:id+'_difference'+n,...difference}));
   nodes=[...(FROM_RETIRED.has(e)?paragraphs(e.prompt):[]),{type:'communicativeActivity',attrs:{id,kind,instruction:d.instruction,settings},content:d.cards.map((card,n)=>communicativeCard(card,id,kind,n))}];
  }
  else if(e.kind.startsWith('tt-')){
   const kind=e.kind.slice(3);
   const data=Object.fromEntries(d.fields.map((f,j)=>[kind==='custom'?'field_'+j:f.name,f.value]));
   nodes=[...paragraphs(e.prompt),{type:'tt',attrs:{id,kind,title:d.title,mode:kind==='custom'?'complete':d.mode,data,...(kind==='custom'?{def:{id:id+'_form',name:d.title,fields:d.fields.map((f,j)=>({id:'field_'+j,label:f.label,kind:f.kind,hint:f.hint}))}}:{})}}];
  }else if(e.kind==='text')nodes=[...paragraphs(e.prompt),...paragraphs(d.text)];
  else if(e.kind==='boxedText'&&READING_LOOKS.includes(d.style))nodes=[...paragraphs(e.prompt),readingBox(d)];
  else if(e.kind==='boxedText')nodes=[...paragraphs(e.prompt),{type:'textBox',attrs:{style:d.style,tone:d.tone,label:d.label,meta:'',side:'left',symbol:'',numbering:'none',width:'full'},content:paragraphs(d.text)}];
  else if(e.kind==='dialogue'){
   const speakers=[...new Set(d.turns.map(turn=>turn.speaker.trim()))];
   nodes=[...paragraphs(e.prompt),{type:'dialogue',attrs:{speakers,layout:d.layout},content:d.turns.map((turn,turnIndex)=>{
    const pieces=turn.text.split('___');
    const content=pieces.flatMap((part,gapIndex)=>gapIndex?[{type:'gap',attrs:{id:id+'_gap'+turnIndex+'_'+(gapIndex-1),answers:[turn.answers[gapIndex-1]??''],feedback:e.feedback||''}},...textNodes(part)]:textNodes(part));
    return {type:'dialogueLine',attrs:{who:speakers.indexOf(turn.speaker.trim())},content};
   })}];
  }
  else if(e.kind==='heading')nodes=[{type:'heading',attrs:{level:3},content:textNodes(d.text)}];
  else if(e.kind==='list')nodes=[...paragraphs(e.prompt),{type:d.ordered?'orderedList':'bulletList',...(d.ordered?{attrs:{start:d.start||1}}:{}),content:d.items.map(item=>({type:'listItem',content:[p(item)]}))}];
  else if(e.kind==='quote')nodes=[...paragraphs(e.prompt),{type:'blockquote',content:paragraphs(d.text).length?paragraphs(d.text):[p('')]}];
  else if(e.kind==='reveal')nodes=[...paragraphs(e.prompt),{type:'reveal',attrs:{label:d.label},content:paragraphs(d.text).length?paragraphs(d.text):[p('')]}];
  else if(e.kind==='table'){
   // Gaps in cells, numbered in reading order with the answers given.
   let g=0;const cell=(text,header)=>{const pieces=String(text).split('___');const content=pieces.flatMap((part,k)=>k?[{type:'gap',attrs:{id:id+'_cell'+(g++),answers:[d.answers[g-1]??''],feedback:e.feedback||''}},...textNodes(part)]:textNodes(part));return {type:header?'tableHeader':'tableCell',content:[{type:'paragraph',content}]};};
   const width=Math.max(d.headers.length,...d.rows.map(r=>r.length));const pad=r=>[...r,...Array(width-r.length).fill('')];
   nodes=[...paragraphs(e.prompt),{type:'table',content:[{type:'tableRow',content:pad(d.headers).map(h=>cell(h,true))},...d.rows.map(r=>({type:'tableRow',content:pad(r).map(c=>cell(c,false))}))]}];
  }
  else if(e.kind==='ipa')nodes=[...paragraphs(e.prompt),{type:'paragraph',content:[...(d.word?[{type:'text',text:d.word+' '}]:[]),{type:'ipa',attrs:{text:d.transcription.replace(/^\/|\/$/g,''),accent:d.accent,showAccent:false}}]}];
  else if(e.kind==='stress')nodes=[...paragraphs(e.prompt),{type:'paragraph',content:[{type:'stress',attrs:{syllables:d.syllables,stressed:Math.min(d.stressed,d.syllables.length-1),style:'box'}}]}];
  else if(e.kind==='subst')nodes=[gapLine(e.prompt,{type:'subst',attrs:{options:d.options,lines:'both'}})];
  else if(e.kind==='phonchart')nodes=[...paragraphs(e.prompt),{type:'paragraph',content:[{type:'phonChart',attrs:{accent:d.accent,part:d.part,by:''}}]}];
  else if(e.kind==='phoncard')nodes=[...paragraphs(e.prompt),{type:'paragraph',content:[{type:'phonCard',attrs:{sound:d.sound.replace(/^\/|\/$/g,''),accent:d.accent,kind:d.show,by:''}}]}];
  else if(e.kind==='dictcut')nodes=[...paragraphs(e.prompt),{type:'dictCut',attrs:{word:d.word,data:Object.fromEntries(Object.entries({pos:d.pos,meaning:d.meaning,example:d.example,ipa:d.ipa}).filter(([,v])=>v))}}];
  else if(e.kind==='chart'){
   // The same chart model as the task editor; colours come from the house chart palette.
   const palette=['#443a40','#9b86b5','#6e9aa0','#d69b68','#b9c0ad','#c76d6d'];const n=d.categories.length;
   const series=d.series.map((s,k)=>({name:s.name,values:Array.from({length:n},(_,i)=>Number(s.values[i])||0),color:palette[k%palette.length]}));
   nodes=[...paragraphs(e.prompt),{type:'chart',attrs:{id:id+'_chart',figure:{kind:'chart',chart:d.chart,title:d.title,categories:d.categories,series,...(d.unit?{unit:d.unit}:{}),...(d.xLabel?{xLabel:d.xLabel}:{}),...(d.yLabel?{yLabel:d.yLabel}:{})},caption:d.caption||''}}];
  }
  else if(e.kind==='map'){
   // Drawn like an exam plan (src/figures/mapRender.ts). Lines and areas keep their points; places their box.
   const lines=new Set(['road','river','footpath','wall','fence','bridge','area']);
   const pair=(d.panels??[]).length===2;
   const extra=item=>({...(item.label?{label:item.label}:{}),...(item.style?{style:item.style}:{}),...(['hatch','cross','dots','grey'].includes(item.pattern)?{pattern:item.pattern}:{}),...(item.icon&&item.kind==='icon'?{icon:item.icon}:{}),...(item.dashed?{dashed:true}:{}),...(item.rotation?{rotation:item.rotation}:{}),...(pair?{panel:item.panel===1?1:0}:{}),...(item.kind==='key'&&item.entries?.length?{entries:item.entries}:{})});
   const items=d.items.filter(item=>lines.has(item.kind)?item.points?.length>=(item.kind==='area'?3:2):true).map((item,k)=>lines.has(item.kind)
    ?{id:`${id}_m${k}`,kind:item.kind,points:item.points.map(p=>({x:p.x,y:p.y})),...extra(item)}
    :{id:`${id}_m${k}`,kind:item.kind,x:item.x,y:item.y,w:item.w||(item.kind==='marker'?.05:item.kind==='key'?.22:.12),h:item.h||(item.kind==='marker'?.05:.1),...extra(item)});
   nodes=[...paragraphs(e.prompt),{type:'map',attrs:{id:id+'_map',figure:{kind:'map',title:d.title,items,showBorder:true,...(pair?{panels:d.panels.map(x=>({title:x.title}))}:{})},caption:d.caption||''}}];
  }
  else if(e.kind==='calendar'){
   // The calendar element (src/lib/calendar.ts). Blanks make it a question; their answers stay in the node for splitKey.
   const step=d.slots.some(x=>/:30$/.test(x.time))?30:60;const pad=n=>String(n).padStart(2,'0');
   const slots=d.slots.map((x,k)=>({id:`${id}_c${k}`,day:x.day,time:d.view==='month'?'':(/^\d{2}:\d{2}$/.test(x.time)?x.time:`${pad(d.from)}:00`),text:x.blank?'':x.text,...(x.blank?{blank:true,answers:x.answers.filter(a=>a.trim())}:{})}));
   nodes=[...paragraphs(e.prompt),{type:'calendar',attrs:{id:id+'_cal',title:d.title,view:d.view,start:'',days:d.days,weekday:0,from:d.from,to:Math.max(d.to,d.from+1),step,mode:slots.some(x=>x.blank)?'slots':'read',shared:false,review:false,slots,expect:[]}}];
  }else if(e.kind==='calendar-pair'){
   // Find a time together: a Calendar question in slots mode with each learner's free times.
   // splitKey moves the two weeks to the teacher-only activities document.
   const A=[...new Set(d.freeA)],B=[...new Set(d.freeB)],step=[...A,...B].some(x=>/:30$/.test(x))?30:60;
   nodes=[...paragraphs(e.prompt),{type:'calendar',attrs:{id:id+'_cal',title:d.title,view:'week',start:'',days:d.days,weekday:0,from:d.from,to:Math.max(d.to,d.from+1),step,mode:'slots',shared:false,review:false,slots:[],expect:[],pair:{free:{A,B}}}}];
  }
  else if(e.kind==='clock'){
   // The clock (src/lib/clock.ts). "set" is a Set the time question; its answer stays in the node for splitKey.
   const time=v=>{const m=/^\s*(\d{1,2}):(\d{2})\s*$/.exec(v??'');if(!m||Number(m[1])>24||Number(m[2])>59)return '';return `${Number(m[1])%12||12}:${m[2]}`;};
   const set=d.mode==='set',shown=time(set?d.answer:d.time);
   nodes=[...paragraphs(e.prompt),{type:'clock',attrs:{...(set?attrs:{id}),mode:set?'set':'show',time:set?'12:00':shown||'12:00',prompt:d.prompt,answer:set?shown:'',step:shown&&Number(shown.slice(-2))%5?1:5,numbers:true,digital:false}}];
  }
  else if(e.kind==='panels')nodes=[...paragraphs(e.prompt),{type:'picturePanels',attrs:{id:id+'_pp',look:d.look,cols:d.cols||Math.min(4,d.panels.length)},content:d.panels.map((x,k)=>({type:'picturePanel',attrs:{badge:x.badge||'',bubble:x.bubble||'',reply:!!x.reply},content:[...(x.alt?[{type:'paragraph',content:[{type:'text',text:'Picture: '+x.alt}]}]:[]),...(x.lines??[]).map((l,j)=>answerLine(l,`${id}_p${k}_${j}`)),...(!x.alt&&!(x.lines??[]).length?[p('')]:[])]}))}];
  else if(e.kind==='cuecards')nodes=[...paragraphs(e.prompt),{type:'cueCards',attrs:{id:id+'_cue',layout:'cards',print:'inline',cards:d.cards.map((c,k)=>({id:`${id}_k${k}`,kicker:c.kicker||'',title:c.title||'',text:c.text,points:(c.points??[]).filter(p=>p.trim()),close:c.close||'',note:c.note||''}))}}];
  else if(e.kind==='linkcard')nodes=[...paragraphs(e.prompt),{type:'linkCard',attrs:{url:d.url,title:d.title,note:d.note}}];
  else throw Error('Unsupported imported inline type: '+e.kind);
  content.push(...nodes);
 }
 if(addBank&&elements.some(e=>e.kind==='drop')&&!elements.some(e=>e.kind==='bank'))content.unshift({type:'wordbank',attrs:{extras:[]}});
 const separated=splitKey({type:'doc',content});
 return {content:separated.content.content,key:separated.key,activities:separated.activities,notes:notes.join('\n\n'),requirements:importRequirements(elements)};
}
