import {IMPORT_TYPE_BY_KIND} from '../../functions/ai/import-types.js';
type Json=string|number|boolean|null|undefined|Json[]|{[key:string]:Json};
export type ImportChange={where:string;was:string;now:string};
/** What the teacher calls each part of a task that is still being checked. */
export const PART_NAMES:Record<string,string>={title:'Title',minutes:'Minutes',instructions:'Instruction',input:'Text for learners',teacherOnlyInput:'Only for you',teacherNotes:'Teacher’s notes',support:'Help for learners who need it',challenge:'Extra challenge',visuals:'Tables',definitions:'Word help',structures:'Layout',blocks:'Text',subTasks:'Parts',inlineElements:'Questions',prompt:'Question',data:'Answer and settings',feedback:'Feedback, for you only',kind:'Kind of question',example:'Example',needs:'Missing pictures or sounds',items:'Lines',term:'Word',headers:'Column headings',rows:'Rows',options:'Choices',acceptedAnswers:'Other right answers'};
// Kept with the task for the computer: nothing a teacher reads.
const OURS=new Set(['stageId','asset','reason','layout','format','versions','roles','mediaPlan']);
const listed=(v:Json):v is Json[]=>Array.isArray(v),group=(v:Json):v is {[key:string]:Json}=>!!v&&typeof v==='object'&&!Array.isArray(v);
const words=(v:Json):string=>v===undefined||v===null?'':typeof v==='boolean'?(v?'Yes':'No'):listed(v)?v.map(words).filter(Boolean).join(', '):group(v)?Object.entries(v).filter(([k])=>!OURS.has(k)).map(([,x])=>words(x)).filter(Boolean).join(' · '):String(v).trim();
const said=(key:string,v:Json)=>key==='kind'?IMPORT_TYPE_BY_KIND.get(String(v))?.label??words(v):words(v);
const same=(a:Json,b:Json):boolean=>listed(a)&&listed(b)?a.length===b.length&&a.every((x,i)=>same(x,b[i])):group(a)&&group(b)?[...new Set([...Object.keys(a),...Object.keys(b)])].every(k=>same(a[k],b[k])):a===b||(a??null)===(b??null);
/** What the second check changed in the tasks, each with where it is, as a teacher would say it. None: the tasks are as they were sent. */
export function importChanges(before:{[key:string]:Json}[],after:{[key:string]:Json}[]):ImportChange[]{
 const out:ImportChange[]=[],add=(where:string[],key:string,was:Json,now:Json)=>out.push({where:where.filter(Boolean).join(', '),was:said(key,was),now:said(key,now)});
 const look=(was:Json,now:Json,key:string,where:string[])=>{
  if(OURS.has(key)||same(was,now))return;
  if(key==='subTasks'||key==='inlineElements'){
   const a=listed(was)?was:[],b=listed(now)?now:[];
   for(let i=0;i<Math.max(a.length,b.length);i++){const name=[...where,key==='subTasks'?`part ${String.fromCharCode(97+i)}`:`question ${i+1}`];if(group(a[i])&&group(b[i]))look(a[i],b[i],'',name);else if(!same(a[i],b[i]))add(name,'',a[i],b[i]);}
   return;
  }
  if(group(was)&&group(now)){for(const k of new Set([...Object.keys(was),...Object.keys(now)]))look(was[k],now[k],k,key==='data'&&!['answer','answers','options'].includes(k)||k==='data'||['subTasks','inlineElements'].includes(k)?where:[...where,(PART_NAMES[k]??k.replace(/^pq-/,'').replace(/([A-Z])/g,' $1')).toLowerCase()]);return;}
  add(where,key,was,now);
 };
 for(let i=0;i<Math.max(before.length,after.length);i++){const name=Math.max(before.length,after.length)>1?[`Task ${i+1}`]:[];if(before[i]&&after[i])look(before[i],after[i],'',name);else add(name.length?name:['Task 1'],'',before[i]?.title,after[i]?.title);}
 return out.map(c=>({...c,where:c.where.replace(/^./,x=>x.toUpperCase())}));
}
