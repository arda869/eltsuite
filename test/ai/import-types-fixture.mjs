import { newImportElement } from '../../functions/ai/import-types.js';
import { rebuilt } from './material-fixture.mjs';
const data={
 chart:{...newImportElement('chart').data,title:'Weekly travel',categories:['Walking','Cycling'],series:[{name:'Journeys',values:[6,3]}]},
 map:{...newImportElement('map').data,title:'The town',items:[{...newImportElement('map').data.items[0],kind:'building',label:'Library',x:0.3,y:0.5,w:0.1,h:0.2,rotation:0}]},
 calendar:{...newImportElement('calendar').data,title:'Weekly plans',view:'week',from:9,to:17},
 'calendar-pair':{title:'Find a time together',days:5,from:14,to:18,freeA:['0@14:00','2@16:00','4@15:00'],freeB:['1@15:00','2@16:00','3@14:00']},
 clock:{mode:'set',time:'',prompt:'Show half past three.',answer:'3:30'},
 'survey-scored':{title:'Are you a planner?',questions:[{type:'single',prompt:'You have a free Saturday. What do you do?',options:['I see what happens.','I have a plan.'],points:[1,2],max:2,low:'',high:''},{type:'scale',prompt:'How often do you arrive early?',options:[],points:[1,2,3,4,5],max:5,low:'Never',high:'Always'}],results:[{from:2,to:4,name:'The free spirit',text:'You decide on the day.'},{from:5,to:7,name:'The planner',text:'You like to know what’s coming.'}]},
 cuecards:{cards:[{kicker:'Learner A',title:'The walk',text:'Agree on a meeting place.',points:['Where?'],close:'Explain why.',note:''}]},
 panels:{look:'panels',cols:1,panels:[{alt:'A café',badge:'09:00',bubble:'',reply:false,lines:['Alex: I [[work/study]] here.']}]},
 'pq-snake':{words:[{word:'river',clue:'Water'},{word:'forest',clue:'Trees'}],decoys:'door',from:''},
 picture:{ref:'source_illustration',sourceImage:1,x:10,y:10,width:80,height:60,alt:'A cat beside a car.',recreationPrompt:'Retain exactly one cat on the left and one car on the right.',asset:''},
 text:{text:'Read the source passage. Keep every instruction.'},boxedText:{style:'box',tone:'sky',label:'Writing task',text:'Write to a friend. Give two reasons for your choice.'},dialogue:{layout:'stacked',turns:[{speaker:'Student',text:'Where ___ we go?',answers:['should']},{speaker:'Friend',text:'Let us go camping.',answers:[]}]},gap:{answers:['went']},shortAnswer:{answers:['Saturday']},lettergap:{answers:['elephant'],firstLetter:false},wordform:{stem:'SUCCESS',answers:['successful']},
 radio:{options:['went','goes','gone'],answer:'went'},dropdown:{options:['went','goes','gone'],answer:'went'},multi:{options:['red','blue','dog'],answers:['red','blue']},truefalse:{answer:'True'},notgiven:{answer:'Not given'},
 match:{pairs:[{left:'cat',right:'an animal'},{left:'car',right:'a vehicle'}],extras:['a colour']},drop:{answer:'went'},bank:{extras:['going']},order:{sentence:'We went to school yesterday.'},
 writing:{model:'A model letter.',minWords:100,maxWords:140,genre:'letter',rubric:'none',criteria:[]},
 reflect:{title:'How did I do?',items:[{type:'scale',prompt:'I can give reasons.',options:[],points:5,low:'Not yet',high:'Confident'}]},peer:{title:'Peer feedback',items:[{type:'text',prompt:'Give one useful suggestion.',options:[],points:5,low:'',high:''}]},
 upload:{kinds:['documents','pictures'],maxFiles:1,maxMB:5,note:'Upload your poster.'},board:{replies:true,reactions:true,anonymous:false},postits:{replies:false,reactions:true,anonymous:false},drawboard:{},collab:{title:'Our story',start:'Write a story together.',scope:'class'},
 'pq-fix':{sentence:'She go to school.',wrong:'go',fixes:['goes']},'pq-categorise':{cats:[{name:'Animals',items:['cat','dog']},{name:'Transport',items:['car','bus']}]},
 'pq-transform':{first:'I last saw her in May.',keyWord:'SINCE',before:'I have not seen her',after:'May.',answers:['since'],min:1,max:3},
 'pq-highlight':{instruction:'Select the adjectives.',text:'The {{red}} bus is {{big}}.',penalty:true},'pq-sentences':{items:['First, wake up.','Next, eat breakfast.','Finally, go to school.']},
 'pq-label':{image:'https://example.com/picture.jpg',points:[{x:25,y:50,label:'window'},{x:70,y:65,label:'door'}],extras:[]},
 'pq-odd':{words:['cat','dog','horse','bus'],odd:3,reason:false},'pq-gapped':{text:'We arrived. {{1}} Then we went home. {{2}}',removed:['It was sunny.','We were tired.'],extras:['She bought a car.']},
 'pq-matching':{options:['A','B'],names:['Alex','Sam'],statements:[{text:'Who likes swimming?',answer:0},{text:'Who prefers cycling?',answer:1}]},
 'pq-speaking':{prompt:'Compare the two travel plans.',images:[],questions:['Which would you choose?'],timer:60,pairs:true},'pq-dictation':{sentence:'The red bus is late.',replays:2,accent:'RP'},
 'pq-pairs':{items:[{say:'ship',options:['ship','sheep']},{say:'live',options:['live','leave']}],accent:'RP'},
 'pq-crossword':{words:[{word:'CAT',clue:'A small pet that says meow.'},{word:'CAR',clue:'A vehicle with four wheels.'},{word:'TRAIN',clue:'It travels on rails.'}],from:''},
 'pq-wordsearch':{words:[{word:'ELEPHANT',clue:'A large animal with a trunk.'},{word:'CROCODILE',clue:'An animal with sharp teeth.'},{word:'BUTTERFLY',clue:'An insect with colourful wings.'}],from:''},
 survey:{title:'Class feedback',anonymous:true,questions:[{type:'single',prompt:'Choose a topic.',options:['Travel','Food'],max:5,low:'',high:''}]},
 minigame:{game:'bridge',title:'',items:[{word:'airport',clue:'A place where planes land.'},{word:'ticket',clue:'You need it to travel.'}]},
 flashdeck:{cards:[{front:'take off',back:'leave the ground'},{front:'look after',back:'take care of'}]},
 drawcard:{repeat:false,cards:[{title:'A',text:'Describe a favourite place.'},{title:'B',text:'Describe a favourite meal.'}]},wheel:{repeat:false,cards:[{title:'A',text:'Talk about travel.'},{title:'B',text:'Talk about food.'}]},boxes:{repeat:false,cards:[{title:'A',text:'Describe a friend.'},{title:'B',text:'Describe a pet.'}]},
 pronunciation:{title:'Live or leave?',pairs:[{a:'live',b:'leave'}],text:'They live near the station.',main:'live',talk:'Talk about your week.',questions:['When do you leave home?']},
 speaking:{title:'Make a plan',scenario:'You and a friend choose an afternoon activity.',focus:'Ask for clarification.',learnerRole:'A friend making plans',partnerRole:'A friend with another idea',level:'A2',seconds:120},
 heading:{text:'Part A'},list:{ordered:true,start:1,items:['Read the text.','Answer the questions.']},quote:{text:'A short quotation.'},reveal:{label:'Hint',text:'Read the first sentence again.'},
 table:{headers:['Question','Answer'],rows:[['Where?','___']],answers:['At school']},
 ipa:{word:'cat',transcription:'kæt',accent:'RP'},stress:{syllables:['ta','ble'],stressed:0},subst:{options:['can','could']},
 phonchart:{accent:'RP',part:'vowels'},phoncard:{sound:'iː',accent:'RP',show:'sound'},
 dictcut:{word:'camping',pos:'noun',meaning:'staying in a tent for a holiday',example:'We went camping.',ipa:'ˈkæmpɪŋ'},
 linkcard:{url:'https://example.com/resource',title:'Source resource',note:'Open the resource.'},
 'tt-custom':{title:'Observation notes',fields:[{label:'Evidence observed',kind:'long',hint:'Record what happened, not an interpretation.',value:''}]}
};
for(const kind of ['analysis','plan','observe','loop','rehearsal','exam','reflection'])data['tt-'+kind]={title:'Teacher development',mode:'complete',fields:[]};
for(const kind of ['board','bingo','dominoes','memory','strips','cue','survey','findSomeone','ranking','opinion','spot','taboo','speaking','guessChart','languageMaze','logicGrid','formFill','sealedBids','compareAccounts','findPartner','backToBoard','pairedCrossword','passWrite','tiles','snap','counters','goFish','ships','secretPicture']){
 const value=newImportElement('ca-'+kind).data;
 value.cards=value.cards.map((card,n)=>({...card,title:'Card '+(n+1),text:'Discuss this place.',...('match'in card?{match:'Matching place '+(n+1)}:{}),...('options'in card?{options:['Yes','No']}:{}),...('picture'in card&&kind==='spot'?{picture:'https://example.com/spot-'+n+'.png',alt:'Version '+(n+1)}:{})}));
 if(kind==='spot')value.differences=[{x:35,y:45,radius:5,label:'Changed sign'}];
 if(['ships','secretPicture'].includes(kind))value.cards.forEach((card,n)=>{card.match='verb '+(n+1);});
 if(kind==='goFish')value.cards.forEach((card,n)=>{card.match='Family '+(Math.floor(n/4)+1);});
 if(kind==='languageMaze')value.mazePath=[0,1,3];
 if(kind==='logicGrid')Object.assign(value,{logicRows:['Anna','Ben'],logicColumns:['Tea','Coffee'],logicSolution:[0,1]});
 if(kind==='formFill')value.formTitle='Hotel booking';
 if(kind==='sealedBids')value.budget=300;
 if(kind==='sealedBids')value.cards=value.cards.map((card,n)=>n%2?{...card,verdict:'incorrect',correction:'Corrected place '+(n+1)}:{...card,verdict:'correct',correction:''});
 if(kind==='pairedCrossword')value.cards=value.cards.map((card,n)=>({...card,title:['airport','train','port','taxi','rail','bike'][n%6]+(n>5?String.fromCharCode(97+n):''),clue:'A word about travel.'}));
 if(kind==='counters'){value.cards[0].special='start';value.cards.at(-1).special='finish';}
 data['ca-'+kind]=value;
}
export const importElements=Object.fromEntries(Object.entries(data).map(([kind,value])=>[kind,{...newImportElement(kind),prompt:['gap','lettergap','wordform','drop','dropdown','subst'].includes(kind)?'Yesterday, we ___ to school.':'Complete the source activity.',reason:'Matches the response requested in the source.',data:value}]));
export function importTask(elements=Object.values(importElements)){
 return {...structuredClone(rebuilt.tasks[0]),title:'Native task types',input:'',blocks:[],definitions:[],visuals:[],questions:[],inlineElements:structuredClone(elements),subTasks:[]};
}
export function importLesson(elements=Object.values(importElements)){
 const task=importTask(elements.slice(0,60));
 if(elements.length>60)task.subTasks=[{instructions:'Complete the remaining source items.',input:'',blocks:[],definitions:[],visuals:[],structures:[],inlineElements:structuredClone(elements.slice(60))}];
 return {...structuredClone(rebuilt),title:'Native import verification',warnings:[],tasks:[task]};
}
// Test provider responses obey the compact model schema, not the saved compatibility shape.
export function asImportModel(value){
 const convert=e=>({kind:e.kind,prompt:e.prompt,why:e.reason,feedback:e.feedback,example:e.example,needs:e.needs??[],...Object.fromEntries(Object.entries(e.data).map(([k,v])=>[k==='prompt'?'oralPrompt':k==='example'?'sampleSentence':k,v]))});
 const body=b=>({instructions:b.instructions,input:b.input,blocks:b.blocks??[],definitions:b.definitions??[],visuals:b.visuals??[],structures:b.structures??[],inlineElements:(b.inlineElements?.length?b.inlineElements:(b.questions??[]).map(q=>({...newImportElement('shortAnswer'),prompt:q.prompt,reason:'A short source answer.',feedback:q.explanation,data:{answers:[q.answer,...q.acceptedAnswers]}}))).map(convert)});
 return {title:value.title,rationale:value.rationale,differentiation:value.differentiation,recycling:value.recycling,warnings:value.warnings,tasks:value.tasks.map(t=>({stageId:t.stageId,title:t.title,minutes:t.minutes,layout:t.layout,...body(t),subTasks:(t.subTasks??[]).map(body),teacherOnlyInput:t.teacherOnlyInput,teacherNotes:t.teacherNotes,support:t.support,challenge:t.challenge}))};
}
