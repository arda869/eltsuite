import {collection,doc,getDoc,getDocs,setDoc,updateDoc} from './firestore';
import {db} from '../../src/lib/firebase';
const jobs=()=>JSON.parse(localStorage.getItem('mockLessonToolJobs')||'{}');
export async function mockLessonTools(d:any) {
 if(d.action==='taskToolsIdeas')d={...d,mode:'next',step:'ideas',requestId:d.requestId||'prepared-ideas'};
 const all=jobs(),path=['classes',d.classId,'items',d.itemId,'tasks'];
 if(d.action==='taskToolsStatus')return {data:all[d.requestId]};
 if(d.action==='taskToolsRetryMedia'){const job=all[d.requestId],a=job.media.find((x:any)=>x.id===d.assetId);localStorage.setItem('mockListeningAgain',JSON.stringify(d));Object.assign(a,{way:d.listeningWay,plain:false,round:(a.round??0)+1});localStorage.setItem('mockLessonToolJobs',JSON.stringify(all));return {data:{status:'completed'}};}
 if(d.action==='taskToolsApply') {
  const job=all[d.requestId];if(!job)throw Error('No draft');
  if(job.mode==='answers'){for(const e of job.result.entries){const ref=doc(db,...path,e.taskId,'private','key');const old=(await getDoc(ref)).data()??{};await setDoc(ref,{...old,[e.questionId]:e.key});}return {data:{applied:true,taskId:job.taskId}};}
  if(job.mode==='edit'){const {activity,native,scripted}=job.result;await updateDoc(doc(db,...path,job.taskId),{title:activity.title,...(scripted?{instructions:activity.instructions,content:native.content}:{})});if(scripted){await setDoc(doc(db,...path,job.taskId,'private','key'),native.key);if(native.notes)await setDoc(doc(db,...path,job.taskId,'private','notes'),{text:native.notes});}return {data:{applied:true,taskId:job.taskId}};}
  // Practice from mistakes: this lesson, another one of the class, or a new one that stays hidden.
  if(job.mode==='practice'){
   const itemId=d.newLesson?'tool_'+d.requestId:d.toItemId??d.itemId,to=['classes',d.classId,'items',itemId],taskId='tool_'+d.requestId,{activity,native}=job.result;
   if(d.newLesson)await setDoc(doc(db,...to),{topicId:null,type:'lesson',title:activity.title,order:99,hidden:true,locked:false,taskCount:1});
   const there=(await getDocs(collection(db,...to,'tasks'))).docs.map(x=>({id:x.id,...x.data()} as any)),after=there.find(t=>t.id===d.afterTaskId);
   await setDoc(doc(db,...to,'tasks',taskId),{kind:'task',title:activity.title,instructions:activity.instructions,content:native.content,order:after?after.order+.5:Math.max(-1,...there.map(t=>t.order??0))+1,hidden:false,locked:false});
   await setDoc(doc(db,...to,'tasks',taskId,'private','key'),native.key);return {data:{applied:true,taskId,itemId}};
  }
  if(job.mode==='next'){
   localStorage.setItem('mockLessonToolApply',JSON.stringify(d));
   const there=(await getDocs(collection(db,...path))).docs.map(x=>({id:x.id,...x.data()} as any)),after=there.find(t=>t.id===d.afterTaskId),from=after?after.order:Math.max(-1,...there.map(t=>t.order??0)),taskIds=[];
   for(const [i,made] of [job.result,...(job.result.more??[])].filter((_:any,i:number)=>!d.leaveOut?.includes(i)).entries()){const id='tool_'+d.requestId+(i?'_'+i:'');taskIds.push(id);await setDoc(doc(db,...path,id),{kind:'task',title:made.activity.title,instructions:made.activity.instructions,content:made.native.content,order:after?from+(i+1)/10:from+1+i,hidden:false,locked:false});await setDoc(doc(db,...path,id,'private','key'),made.native.key);const notes=made.native.notes||made.activity.teacherNotes;if(notes)await setDoc(doc(db,...path,id,'private','notes'),{text:notes});}
   return {data:{applied:true,taskId:taskIds[0],taskIds}};
  }
  const source=(await getDoc(doc(db,...path,job.taskId))).data()??{},id='tool_'+d.requestId;
  const native=job.result.native;
  const tasks=(await getDocs(collection(db,...path))).docs.map(x=>({id:x.id,...x.data()}));
  const order=Math.max(-1,...tasks.map((t:any)=>t.order??0))+1;
  await setDoc(doc(db,...path,id),{kind:'task',title:job.result.activity.title,instructions:job.result.activity.instructions,content:job.mode==='differentiate'?null:native.content,order:job.mode==='differentiate'?source.order:order,hidden:false,locked:false,...(job.mode==='differentiate'?{family:job.taskId,variant:'Supported',restricted:true,allowed:[]}: {})});
  if(job.mode==='differentiate'){await setDoc(doc(db,...path,id,'private','body'),{content:native.content});await updateDoc(doc(db,...path,job.taskId),{family:job.taskId,variant:'Standard',variants:[...(source.variants??[]),id]});}
  await setDoc(doc(db,...path,id,'private','key'),native.key);return {data:{applied:true,taskId:id}};
 }
 // For screenshots of the progress card: a wait, or a failure, set in the browser.
 const wait=Number(localStorage.getItem('mockLessonToolDelayMs')||0);if(wait>0)await new Promise(resolve=>setTimeout(resolve,Math.min(wait,20000)));
 if(localStorage.getItem('mockLessonToolFail'))return {data:{status:'failed',error:'We couldn’t finish this draft. Your lesson hasn’t changed. Try again.'}};
 let result:any;
 if(d.step==='ideas')result={ideas:d.mode==='differentiate'?[{title:'Add choices',reason:'Recognise the form before recalling it.',direction:'Turn each gap into a choice.',kind:'support'},{title:'Recall independently',reason:'Remove the word bank.',direction:'Keep open gaps without a word bank.',kind:'challenge'}]:[{title:'Plan a weekend',reason:'Use the language to agree on a plan.',direction:'Create a decision task.',kind:'next'},{title:'Compare two plans',reason:'Read for a purpose.',direction:'Create a short reading comparison.',kind:'next'}]};
 else if(d.mode==='edit'&&localStorage.getItem('mockLessonToolEdit')){const e=JSON.parse(localStorage.getItem('mockLessonToolEdit')!);result={edited:true,scripted:true,activity:{title:e.title,instructions:e.instructions},native:{content:e.content,key:e.key??{},notes:e.notes??''},issues:e.note?[e.note]:[]};} // a scripted reply, for the public screenshots
 else if(d.mode==='practice'){
  localStorage.setItem('mockPractice',JSON.stringify(d));
  const rows:[string,string[],string,number][]=[['Last weekend we ',['taked','took'],' the train to the sea.',1],['They ',['didn’t find','didn’t found'],' a hotel near the beach.',0],['What time did you ',['arrived','arrive'],' at the station?',1],['My sister ',['bought','buyed'],' three postcards for her friends.',0],['We ',['weren’t','wasn’t'],' hungry, so we only had coffee.',0],['Where ',['you stayed','did you stay'],' on the first night?',1]];
  result={activity:{title:'A weekend away',instructions:'Choose the correct words to complete the sentences about a trip.'},native:{content:{type:'doc',content:rows.map(([a,options,b],i)=>({type:'paragraph',content:[{type:'text',text:a},{type:'choice',attrs:{id:'pa'+i,options,correct:-1}},{type:'text',text:b}]}))},key:Object.fromEntries(rows.map(([,,,correct],i)=>['pa'+i,{kind:'mcq',correct}])),notes:'Practises irregular past forms, and the base form after “did” and “didn’t”.'}};
 }
 else if(d.mode==='next'&&localStorage.getItem('mockLessonToolNext'))result=JSON.parse(localStorage.getItem('mockLessonToolNext')!); // a scripted task, for the mock-up pictures
 else if(d.mode==='edit'){const source=(await getDoc(doc(db,...path,d.taskId))).data()??{};result={edited:true,activity:{title:'A memorable day',instructions:source.instructions},native:{content:source.content,key:(await getDoc(doc(db,...path,d.taskId,'private','key'))).data()??{},notes:''},issues:['Updated the title while preserving the activity.']};}
 else if(d.mode==='answers') {
  const tasks=(await getDocs(collection(db,...path))).docs.filter(t=>d.scope==='lesson'||t.id===d.taskId);
  const entries=[];
  for(const t of tasks){const k=(await getDoc(doc(db,...path,t.id,'private','key'))).data()??{};for(const [qid,key]of Object.entries(k))if((key as any).kind==='gap'&&!(key as any).answers?.length)entries.push({taskId:t.id,questionId:qid,key:{kind:'gap',answers:['went']},reason:'The sentence refers to yesterday.'});}
  result={entries,issues:[]};
 }else result={activity:{title:d.mode==='differentiate'?'Supported past tense':'Our next plan',instructions:'Choose the correct word.'},native:{content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Yesterday I '},{type:'choice',attrs:{id:'new-choice',options:['went','go'],correct:-1}},{type:'text',text:' to the park.'}]}]},key:{'new-choice':{kind:'mcq',correct:0}},notes:'Keep the same aim.'}};
 if(d.mode==='next'){localStorage.setItem('mockLessonToolRequest',JSON.stringify(d));if(d.howMany>1&&!result.more)result.more=Array.from({length:d.howMany-1},(_,i)=>({...result,activity:{...result.activity,title:result.activity.title+' '+(i+2)}}));}
 // A prepared recording, set by a test: it speaks the way that was asked for.
 localStorage.setItem('mockLessonToolWay',d.listeningWay??'');
 const media=d.step!=='ideas'&&localStorage.getItem('mockLessonToolMedia')?JSON.parse(localStorage.getItem('mockLessonToolMedia')!).map((a:any)=>({...a,way:d.listeningWay})):[];
 const reply={status:'completed',result,media,mode:d.mode,taskId:d.taskId};all[d.requestId]=reply;localStorage.setItem('mockLessonToolJobs',JSON.stringify(all));return {data:reply};
}
