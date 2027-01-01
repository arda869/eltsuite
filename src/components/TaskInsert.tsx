import { useId, useRef, useState } from 'react';
import { UiIcon } from './UiIcon';
import { AddWindow, type AddSource } from './AddWindow';
import { NSelect } from './Select';
import { TaskFinder, type FoundTask } from './TaskFinder';
import './work-windows.css';

export type InsertKind = 'blank'|'import'|'ai'|'own-ai'|'section'|'lesson'|'hub';
type Source = 'new'|'ai'|'import'|'own'|'classes'|'hub'|'search';
// Between tasks it is a quiet +; at the end (text given) it is a labelled button you can always see.
// The ways have the same names here, under an empty task (editor/LessonStart.tsx) and in the Tools menu.
// Search finds a task in every lesson of the teacher's classes and in the Resource Hub; From another lesson
// lists them class by class. Both show the chosen task beside the list before it is added.
export function TaskInsert({label,text,onChoose,onFound,ai=true,ownAi=false,hub=false,classes=false,here,first='new',open,onOpenChange}:{/** The place it opens at. */ first?:Source;label:string;text?:string;onChoose:(kind:InsertKind,placement:'here'|'end')=>void;onFound?:(found:FoundTask,placement:'here'|'end')=>Promise<void>;ai?:boolean;/** They may bring an answer back from the AI chat they use. */ownAi?:boolean;hub?:boolean;classes?:boolean;here?:{classId:string;itemId:string};open:boolean;onOpenChange:(open:boolean)=>void}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const uid = useId();
  const [source,setSource] = useState<Source>(first);
  const [placement,setPlacement] = useState<'here'|'end'>('here');
  const [found,setFound] = useState<FoundTask|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const pick = (kind: InsertKind) => { onOpenChange(false); onChoose(kind,placement); };
  const canFind = !!onFound && (classes || hub);
  const sources: AddSource<Source>[] = [
    { k: 'new', label: 'Start blank', icon: 'plus', about: 'Make a task or a section for your lesson.' },
    ...(ai ? [
      { k: 'ai' as const, label: 'Make a task with AI', icon: 'ai', about: 'Describe a task. AI makes it for you to check.', act: () => pick('ai') },
      { k: 'import' as const, label: 'Import a task', icon: 'upload', about: 'From a file, a photo or text you paste.', act: () => pick('import') },
    ] : []),
    ...(ownAi ? [{ k: 'own' as const, label: 'Use your own AI', icon: 'paste', about: 'Paste an answer from the AI chat you use.' }] : []),
    ...(canFind && classes ? [{ k: 'classes' as const, label: 'From another lesson', icon: 'classes', about: 'Any task from a lesson in your classes.' }] : []),
    ...(hub ? [{ k: 'hub' as const, label: 'From the Resource Hub', icon: 'bank', about: classes ? 'Ready-made activities, chosen for this class.' : 'Ready-made activities.' }] : []),
    ...(canFind ? [{ k: 'search' as const, label: 'Search', icon: 'search', about: classes ? 'Every lesson in your classes and the Resource Hub.' : 'Activities in the Resource Hub.' }] : []),
  ];
  const add = async () => {
    if (!found || !onFound || busy) return;
    setBusy(true); setError('');
    try { await onFound(found, placement); setFound(null); onOpenChange(false); }
    catch { setError('We couldn’t add that task. Check your connection and try again. Your lesson is as it was.'); }
    finally { setBusy(false); }
  };
  const choices: { kind: InsertKind; title: string; detail: string; icon: string }[] = source === 'new' ? [
    { kind: 'blank', title: 'New task', detail: 'A blank task with its own title, instruction and items.', icon: 'plus' },
    { kind: 'section', title: 'Section', detail: 'A heading for the tasks in this part of your lesson.', icon: 'textSize' },
  ] : source === 'ai' ? [{ kind: 'ai', title: 'Make a task with AI', detail: 'Say what learners will practise. You check the task before it’s added.', icon: 'ai' }]
    : source === 'import' ? [{ kind: 'import', title: 'Import a task', detail: 'Choose a file or paste text, then pick the part you need. You check the task before it’s added.', icon: 'upload' }]
      : source === 'own' ? [{ kind: 'own-ai', title: 'Use your own AI', detail: 'Paste the answer here and we’ll make it into a task for you to check.', icon: 'paste' }]
        : source === 'hub' ? [{ kind: 'hub', title: 'From the Resource Hub', detail: 'Choose an activity and tick the parts you want.', icon: 'bank' }] : [];
  const finding = source === 'search' || source === 'classes';
  return <details ref={ref} className={'task-insert' + (text ? ' task-insert--labelled' : '')} open={open}><summary aria-label={text ? text + ' at the end' : label} title={text ? undefined : label} onClick={e => {e.preventDefault();setSource('new');setPlacement('here');setFound(null);setError('');onOpenChange(!open);}}><span className="task-insert-plus" aria-hidden="true">+</span>{text && <b>{text}</b>}</summary>{open && <AddWindow title="Add a task" wide={finding} sources={sources} source={source} onSource={k => {setSource(k);setFound(null);setError('');}} onClose={() => { if (!busy) onOpenChange(false); }} status={error ? <span role="alert">{error}</span> : finding && found ? `Chosen: ${found.title}` : undefined} options={<div className="library-options"><label className="field"><span>Position</span><NSelect aria-label="Task position" value={placement} onChange={event => setPlacement(event.target.value as 'here'|'end')}><option value="here">{label}</option>{!/end/i.test(label) && <option value="end">At the end</option>}</NSelect></label><span style={{flex:1}}/><button type="button" className="btn" onClick={() => onOpenChange(false)} disabled={busy}>Cancel</button>{finding && <button type="button" className="btn primary" disabled={!found || busy} onClick={() => void add()}>{busy ? 'Adding…' : 'Add to this lesson'}</button>}</div>}>{finding ? <TaskFinder key={source} mode={source === 'search' ? 'search' : 'browse'} classes={classes} here={here} picked={found} onPick={setFound}/> : <div className="library-task-list">{choices.map(choice => <button type="button" className="library-task-row" key={choice.kind} aria-labelledby={`${uid}-${choice.kind}-t`} aria-describedby={`${uid}-${choice.kind}-d`} onClick={() => pick(choice.kind)}><UiIcon name={choice.icon} size={24}/><span><strong id={`${uid}-${choice.kind}-t`}>{choice.title}</strong><small id={`${uid}-${choice.kind}-d`}>{choice.detail}</small></span><span aria-hidden="true">›</span></button>)}</div>}</AddWindow>}</details>;
}
