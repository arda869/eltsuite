import type { JSONContent } from '@tiptap/react';
import { NSelect } from '../components/Select';
import { checkedKey } from '../../functions/ai/task-keys.js';

export type ReviewedAnswer = {accept:boolean;key:Record<string,unknown>};
const valueText=(value:unknown):string=>typeof value==='string'?value:typeof value==='number'?String(value):value&&typeof value==='object'&&'text' in value?String(value.text):'';
export function questionIn(content:JSONContent,id:string):JSONContent|undefined {if(content.attrs?.id===id)return content;for(const child of content.content??[]){const found=questionIn(child,id);if(found)return found;}return undefined;}
export function answerText(key:Record<string,unknown>,node?:JSONContent):string {
  if(Array.isArray(key.answers))return key.answers.map(String).join(' / ');
  if(typeof key.model==='string')return key.model;
  if(typeof key.answer==='string')return key.answer;
  if(typeof key.correct==='number')return valueText(node?.attrs?.options?.[key.correct]) || `Option ${key.correct+1}`;
  if(Array.isArray(key.correct))return key.correct.map(index=>valueText(node?.attrs?.options?.[Number(index)]) || `Option ${Number(index)+1}`).join(' / ');
  if(Array.isArray(key.map))return key.map.map(index=>Number(index)+1).join(', ');
  if(key.k&&typeof key.k==='object')return Object.entries(key.k).map(([name,value])=>`${({answers:'Answers',fixes:'Corrections',sentence:'Sentence',odd:'Odd word',map:'Choices',order:'Order',range:'Words',groups:'Groups'} as Record<string,string>)[name]||name}: ${Array.isArray(value)?value.map(item=>typeof item==='number'?item+1:Array.isArray(item)?item.map(index=>Number(index)+1).join(', '):String(item)).join(' / '):typeof value==='number'?value+1:String(value)}`).join('; ');
  return 'No answer yet';
}
export function answerReviewError(node:JSONContent|undefined,key:Record<string,unknown>):string {if(!node)return 'Open the source activity to review this question.';try{checkedKey(node,key);return '';}catch(error){return error instanceof Error?error.message:'Check this answer.';}}

function Values({value,onChange,label}:{value:unknown;onChange:(value:unknown)=>void;label:string}) {
  if(typeof value==='string')return <label className="answer-review-field"><span>{label}</span><textarea rows={2} value={value} onChange={event=>onChange(event.target.value)}/></label>;
  if(typeof value==='number')return <label className="answer-review-field"><span>{label} (numbered from 1)</span><input type="number" min={1} value={value+1} onChange={event=>onChange(Math.max(0,Number(event.target.value)-1))}/></label>;
  if(Array.isArray(value)) {
    if(value.every(item=>typeof item==='string'))return <label className="answer-review-field"><span>{label} · one answer per line</span><textarea rows={Math.min(5,Math.max(2,value.length))} value={value.join('\n')} onChange={event=>onChange(event.target.value.split('\n'))}/></label>;
    return <fieldset className="answer-review-values"><legend>{label}</legend>{value.map((item,index)=><Values key={index} label={`${index+1}`} value={item} onChange={next=>onChange(value.map((old,i)=>i===index?next:old))}/>)}</fieldset>;
  }
  if(value&&typeof value==='object')return <>{Object.entries(value).map(([key,item])=><Values key={key} label={({answers:'Accepted answers',fixes:'Correct wording',sentence:'Correct sentence',odd:'Odd word',map:'Answer choices',order:'Correct order',range:'Words to replace',groups:'Highlight groups',feedback:'Feedback'} as Record<string,string>)[key]||key} value={item} onChange={next=>onChange({...value,[key]:next})}/>)}</>;
  return null;
}

export function AnswerReviewEditor({node,value,onChange}:{node?:JSONContent;value:Record<string,unknown>;onChange:(key:Record<string,unknown>)=>void}) {
  const options=(node?.attrs?.options??[]) as unknown[];
  if((value.kind==='mcq'||value.kind==='multi')&&options.length)return <div className="answer-review-options">{value.kind==='mcq'?<label className="answer-review-field"><span>Correct answer</span><NSelect value={Number(value.correct)} onChange={event=>onChange({...value,correct:Number(event.target.value)})}>{options.map((option,index)=><option key={index} value={index}>{index+1}. {valueText(option)}</option>)}</NSelect></label>:options.map((option,index)=><label key={index}><input type="checkbox" checked={(value.correct as number[]).includes(index)} onChange={()=>onChange({...value,correct:(value.correct as number[]).includes(index)?(value.correct as number[]).filter(item=>item!==index):[...(value.correct as number[]),index]})}/>{valueText(option)}</label>)}</div>;
  if(value.kind==='match'&&node?.attrs?.right)return <div className="answer-review-values">{(value.map as number[]).map((choice,index)=><label className="answer-review-field" key={index}><span>{valueText(node.attrs?.left?.[index])||`Item ${index+1}`}</span><NSelect value={choice} onChange={event=>onChange({...value,map:(value.map as number[]).map((item,i)=>i===index?Number(event.target.value):item)})}>{(node.attrs!.right as unknown[]).map((option,i)=><option value={i} key={i}>{valueText(option)||`Option ${i+1}`}</option>)}</NSelect></label>)}</div>;
  const editable=value.kind==='pack'?value.k:Object.fromEntries(Object.entries(value).filter(([key])=>!['kind','t'].includes(key)));
  return <Values value={editable} label="Answer" onChange={next=>onChange(value.kind==='pack'?{...value,k:next}:{...value,...next as Record<string,unknown>})}/>;
}

/** Mark altered text without changing the saved proposal or introducing any answer content. */
export function markedProposal(before:JSONContent,after:JSONContent):JSONContent {
  const texts=new Set<string>();const collect=(node:JSONContent)=>{if(node.text)texts.add(node.text);node.content?.forEach(collect);};collect(before);
  const mark=(node:JSONContent):JSONContent=>node.text&&!texts.has(node.text)?{...node,marks:[...(node.marks??[]),{type:'highlight',attrs:{color:'yellow'}}]}:node.content?{...node,content:node.content.map(mark)}:node;
  return mark(after);
}
