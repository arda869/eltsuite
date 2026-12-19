import { useId, useRef, useState } from 'react';
import { UiIcon } from './UiIcon';
import { AddWindow, type AddSource } from './AddWindow';
import { NSelect } from './Select';
import { TaskFinder, type FoundTask } from './TaskFinder';
import './work-windows.css';

export type InsertKind = 'blank'|'import'|'ai'|'section'|'lesson'|'hub';
type Source = 'new'|'search'|'classes'|'import'|'hub';
// Between tasks it is a quiet +; at the end (text given) it is a labelled button you can always see.
// Search finds a task in every lesson of the teacher's classes and in the Resource Hub; From my classes
// lists them class by class. Both show the chosen task beside the list before it is added.
export function TaskInsert({label,text,onChoose,onFound,ai=true,hub=false,classes=false,here,open,onOpenChange}:{label:string;text?:string;onChoose:(kind:InsertKind,placement:'here'|'end')=>void;onFound?:(found:FoundTask,placement:'here'|'end')=>Promise<void>;ai?:boolean;hub?:boolean;classes?:boolean;here?:{classId:string;itemId:string};open:boolean;onOpenChange:(open:boolean)=>void}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const uid = useId();
  const [source,setSource] = useState<Source>('new');
  const [placement,setPlacement] = useState<'here'|'end'>('here');
  const [found,setFound] = useState<FoundTask|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const canFind = !!onFound && (classes || hub);
  const sources: AddSource<Source>[] = [{k:'new',label:'Start blank',icon:'plus',about:'Make a task or a section for your lesson.'},...(canFind ? [{k:'search' as const,label:'Search',icon:'search',about:classes ? 'Every lesson in your classes and the Resource Hub.' : 'Activities in the Resource Hub.'}] : []),...(canFind && classes ? [{k:'classes' as const,label:'From my classes',icon:'classes',about:'Any task from a lesson in your classes.'}] : []),...(hub ? [{k:'hub' as const,label:'Resource Hub',icon:'bank',about:'Ready-made activities, chosen for this class.'}] : []),...(ai ? [{k:'import' as const,label:'Upload material',icon:'upload',about:'Rebuild a task from a file, picture or pasted text.'}] : [])];
  const pick = (kind: InsertKind) => { onOpenChange(false); onChoose(kind,placement); };
  const add = async () => {
    if (!found || !onFound || busy) return;
    setBusy(true); setError('');
    try { await onFound(found, placement); setFound(null); onOpenChange(false); }
    catch { setError('We couldn’t add that task just now. Check your connection and try again. Your lesson hasn’t changed.'); }
    finally { setBusy(false); }
  };
  const choices: {kind: InsertKind;title:string;detail:string;icon:string}[] = source === 'new' ? [{kind:'blank',title:'New task',detail:'A blank task with its own title, instructions and elements.',icon:'plus'},{kind:'section',title:'Section',detail:'Group the tasks in this part of your lesson.',icon:'textSize'}] : source === 'import' ? [{kind:'import',title:'Import a task',detail:'Choose a file or paste material, select the part you need and review before adding.',icon:'upload'}] : source === 'hub' ? [{kind:'hub',title:'From the Resource Hub',detail:'Choose an activity and tick the parts you want.',icon:'bank'}] : [];
  const finding = source === 'search' || source === 'classes';
  return <details ref={ref} className={'task-insert' + (text ? ' task-insert--labelled' : '')} open={open}><summary aria-label={text ? text + ' at the end' : label} title={text ? undefined : label} onClick={e => {e.preventDefault();setSource('new');setPlacement('here');setFound(null);setError('');onOpenChange(!open);}}><span aria-hidden="true">+</span>{text && <b>{text}</b>}</summary>{open && <AddWindow title="Add a task" wide={finding} sources={sources} source={source} onSource={k => {setSource(k);setFound(null);setError('');}} onClose={() => { if (!busy) onOpenChange(false); }} status={error ? <span role="alert">{error}</span> : finding && found ? `Chosen: ${found.title}` : `Destination: ${label.toLocaleLowerCase()}`} options={<div className="library-options"><label className="field"><span>Position</span><NSelect aria-label="Task position" value={placement} onChange={event => setPlacement(event.target.value as 'here'|'end')}><option value="here">{label}</option>{!/end/i.test(label) && <option value="end">At the end</option>}</NSelect></label><span style={{flex:1}}/><button type="button" className="btn" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</button>{finding && <button type="button" className="btn primary" disabled={!found || busy} onClick={() => void add()}>{busy ? 'Adding…' : 'Add to this lesson'}</button>}</div>}>{finding ? <TaskFinder key={source} mode={source === 'search' ? 'search' : 'browse'} classes={classes} here={here} picked={found} onPick={setFound}/> : <div className="library-task-list">{choices.map(choice => <button type="button" className="library-task-row" key={choice.kind} aria-labelledby={`${uid}-${choice.kind}-t`} aria-describedby={`${uid}-${choice.kind}-d`} onClick={() => pick(choice.kind)}><UiIcon name={choice.icon} size={24}/><span><strong id={`${uid}-${choice.kind}-t`}>{choice.title}</strong><small id={`${uid}-${choice.kind}-d`}>{choice.detail}</small></span><span aria-hidden="true">›</span></button>)}</div>}</AddWindow>}</details>;
}
