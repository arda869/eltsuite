import { useId, useRef, useState } from 'react';
import { UiIcon } from './UiIcon';
import { AddWindow, type AddSource } from './AddWindow';
import { NSelect } from './Select';
import './work-windows.css';

export type InsertKind = 'blank'|'import'|'ai'|'section'|'lesson'|'hub';
type Source = 'new'|'import'|'lesson'|'hub';
// Between tasks it is a quiet +; at the end (text given) it is a labelled button you can always see.
export function TaskInsert({label,text,onChoose,ai=true,hub=false,open,onOpenChange}:{label:string;text?:string;onChoose:(kind:InsertKind,placement:'here'|'end')=>void;ai?:boolean;hub?:boolean;open:boolean;onOpenChange:(open:boolean)=>void}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const uid = useId();
  const [source,setSource] = useState<Source>('new');
  const [placement,setPlacement] = useState<'here'|'end'>('here');
  const sources: AddSource<Source>[] = [{k:'new',label:'Start blank',icon:'plus',about:'Make a task or a section for your lesson.'},...(ai ? [{k:'import' as const,label:'Upload material',icon:'upload',about:'Rebuild a task from a file, picture or pasted text.'},{k:'lesson' as const,label:'Another lesson',icon:'copyall',about:'Bring in an existing task.'}] : []),...(hub ? [{k:'hub' as const,label:'Resource Hub',icon:'bank',about:'Ready-made activities, chosen for this class.'}] : [])];
  const pick = (kind: InsertKind) => { onOpenChange(false); onChoose(kind,placement); };
  const choices: {kind: InsertKind;title:string;detail:string;icon:string}[] = source === 'new' ? [{kind:'blank',title:'New task',detail:'A blank task with its own title, instructions and elements.',icon:'plus'},{kind:'section',title:'Section',detail:'Group the tasks in this part of your lesson.',icon:'textSize'}] : source === 'import' ? [{kind:'import',title:'Import a task',detail:'Choose a file or paste material, select the part you need and review before adding.',icon:'upload'}] : source === 'lesson' ? [{kind:'lesson',title:'From another lesson',detail:'Find an existing lesson and choose what to copy.',icon:'copyall'}] : source === 'hub' ? [{kind:'hub',title:'From the Resource Hub',detail:'Choose an activity and tick the parts you want.',icon:'bank'}] : [];
  return <details ref={ref} className={'task-insert' + (text ? ' task-insert--labelled' : '')} open={open}><summary aria-label={text ? text + ' at the end' : label} title={text ? undefined : label} onClick={e => {e.preventDefault();setSource('new');setPlacement('here');onOpenChange(!open);}}><span aria-hidden="true">+</span>{text && <b>{text}</b>}</summary>{open && <AddWindow title="Add a task" sources={sources} source={source} onSource={setSource} onClose={() => onOpenChange(false)} status={`Destination: ${label.toLocaleLowerCase()}`} options={<div className="library-options"><label className="field"><span>Position</span><NSelect aria-label="Task position" value={placement} onChange={event => setPlacement(event.target.value as 'here'|'end')}><option value="here">{label}</option>{!/end/i.test(label) && <option value="end">At the end</option>}</NSelect></label><span style={{flex:1}}/><button type="button" className="btn" onClick={() => onOpenChange(false)}>Cancel</button></div>}><div className="library-task-list">{choices.map(choice => <button type="button" className="library-task-row" key={choice.kind} aria-labelledby={`${uid}-${choice.kind}-t`} aria-describedby={`${uid}-${choice.kind}-d`} onClick={() => pick(choice.kind)}><UiIcon name={choice.icon} size={24}/><span><strong id={`${uid}-${choice.kind}-t`}>{choice.title}</strong><small id={`${uid}-${choice.kind}-d`}>{choice.detail}</small></span><span aria-hidden="true">›</span></button>)}</div></AddWindow>}</details>;
}
