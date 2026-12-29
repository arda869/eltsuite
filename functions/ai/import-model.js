// A compact, shallow generation schema. Saved/recovered imports use the compatible
// editor-facing shape; the model never needs the unrelated lesson/version schema.
import { fixedSchema } from './cached-text.js';
import { activitySchema } from './activities.js';
import { IMPORT_TYPES } from './import-types.js';
import { compactSchema } from './compact-schema.js';
const obj=properties=>({type:'object',additionalProperties:false,properties,required:Object.keys(properties)});
const array=(items,minItems=0,maxItems=60)=>({type:'array',items,minItems,maxItems});
const text=(minLength=0,maxLength=5000)=>({type:'string',minLength,maxLength});
const ref=name=>({$ref:'#/$defs/'+name});
export function importKindSchema(training){
 const kinds=IMPORT_TYPES.filter(t=>training||!t.kind.startsWith('tt-')).map(t=>t.kind);
 return obj({kinds:array({type:'string',enum:kinds},1,20)});
}
export function importModelSchema(training,selectedKinds){
 const original=activitySchema.properties.tasks.items.properties;
 const allowed=selectedKinds?.length?new Set(selectedKinds):null;
 const trainingFields = IMPORT_TYPES.find(t=>t.kind==='tt-plan').dataSchema.properties.fields;
 const elements={anyOf:IMPORT_TYPES.filter(t=>(training||!t.kind.startsWith('tt-'))&&(!allowed||allowed.has(t.kind))).map(t=>{
  const details=Object.fromEntries(Object.entries(t.dataSchema.properties).map(([key,s])=>[key==='prompt'?'oralPrompt':key==='example'?'sampleSentence':key,t.kind==='picture'&&key==='asset'?{type:'string',enum:['']}:s===trainingFields?ref('trainingFields'):s]));
  return obj({kind:{type:'string',enum:[t.kind]},prompt:ref('t'),why:ref('r'),feedback:ref('h'),example:{type:'boolean'},needs:ref('n'),...details});
 })};
 // Repeated plain text limits point at one shared definition, so the complete schema
 // still fits the request budget with every element kind. The names are one letter
 // because every element kind refers to them several times.
 const shared={t:text(),h:text(0,1000),r:text(1,600),f:text(1),w:text(1,200)};
 const named=new Map(Object.entries(shared).map(([name,s])=>[JSON.stringify(s),name]));
 const share=node=>Array.isArray(node)?node.map(share):node&&typeof node==='object'?(named.has(JSON.stringify(node))?ref(named.get(JSON.stringify(node))):Object.fromEntries(Object.entries(node).map(([k,v])=>[k,share(v)]))):node;
 elements.anyOf=share(elements.anyOf);
 const body={instructions:text(1),input:text(),blocks:ref('blocks'),definitions:ref('definitions'),visuals:ref('visuals'),structures:ref('structures'),inlineElements:array(ref('importElement'))};
 // Card shapes and short lists that several element kinds repeat are shared the same way
 // the provider request shares them, so the complete schema stays inside the budget.
 return compactSchema({...obj({title:text(1),rationale:text(1),differentiation:text(1),recycling:text(1),warnings:array(text(1,1000),0,30),tasks:array(obj({stageId:text(1),title:text(1),minutes:{type:'integer',minimum:1,maximum:180},layout:{type:'string',enum:['stacked','columns']},...body,subTasks:array(obj(body),0,6),teacherOnlyInput:text(0,2500),teacherNotes:text(1),support:text(0,2500),challenge:text(0,2500)}),1,12)}),$defs:{trainingFields,blocks:original.blocks,definitions:original.definitions,visuals:original.visuals,structures:original.structures,...shared,n:array({type:'string',enum:['picture','recording','transcript','classroomSetup']},0,4),importElement:elements}});
}
export function fromImportModel(value){
 const element=e=>{const type=IMPORT_TYPES.find(t=>t.kind===e.kind);if(!type)throw Error('Unsupported inline task type.');const result={kind:e.kind,prompt:e.prompt,reason:e.why,feedback:e.feedback,example:e.example,needs:e.needs,data:Object.fromEntries(Object.keys(type.dataSchema.properties).map(k=>[k,e[k==='prompt'?'oralPrompt':k==='example'?'sampleSentence':k]]))};
  // A worksheet may label a teacher-reviewed response "Open answer". That label
  // is not an answer key: never turn it into a scored text gap for learners.
  if(['shortAnswer','gap'].includes(result.kind)&&result.data.answers?.length&&result.data.answers.every(answer=>/^(?:open answer|answers? (?:may )?vary|any (?:reasonable|suitable|appropriate) answer|own answer|teacher(?:'s)? (?:check|judgement))\.?$/i.test(answer.trim()))){
   return {...result,kind:'writing',reason:result.reason+' Teacher reviews this open response.',data:{model:'',minWords:0,maxWords:0,genre:'',rubric:'none',criteria:[]}};
  }
  return result;};
 const body=b=>({...b,inlineElements:b.inlineElements.map(element),questions:[]});
 return {...value,tasks:value.tasks.map(t=>({...body(t),subTasks:t.subTasks.map(body),format:'reading',imageLayout:'row',mediaPlan:[],roles:[],versions:[]}))};
}
// Our own words, that the provider may keep for a while (cached-text.js).
fixedSchema(importModelSchema(false), importModelSchema(true), importKindSchema(true));
