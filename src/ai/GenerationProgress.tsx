import { useAiActivity } from '../components/AiActivity';
import { AiSteps } from '../components/AiSteps';

// The lesson assistant's stages, in the order it works through them. Each call is one stage; the
// stages before it are already done.
const STAGES: [string, string][] = [['context', 'Reading your class details'], ['outline', 'Shaping the outline'], ['plan', 'Writing and checking the teaching plan'], ['activities', 'Making and checking the activities'], ['create', 'Saving it in Classes'], ['media', 'Preparing pictures and recordings']];

export function GenerationProgress({action,useEvidence,evidenceCount,media=[],backHref}:{action:string;useEvidence:boolean;evidenceCount:number;backHref?:string;media?:{title:string;kind:string;status:string;completedLines:number;totalLines:number}[]}) {
  useAiActivity({inWindow:true,active:true,title:"Lesson workspace",detail:action==='media'?'Preparing pictures and recordings…':'Preparing your teaching materials…'});
  const generating=['outline','plan','activities'].includes(action);
  const at=STAGES.findIndex(([id])=>id===action);
  const title=at<0?'Updating your private workspace…':STAGES[at][1]+'…';
  const detail=action==='media'?'Pictures and recordings that are ready are kept if another one needs a retry.':action==='context'?'Loading class settings, recent lessons and learning evidence.':action==='outline'?'Turning your brief into a sequence of learning stages.':action==='plan'?'Writing the materials, checking their quality and fixing problems before you see the plan.':action==='activities'?'Making the activities, solving the answer keys and fixing problems.':action==='create'?'Saving editable activities, hidden from learners until you share them.':'Your work stays on this page.';
  const time=generating?`Allow up to ${action==='outline'?'four':'nine'} minutes. Keep this page open.`:action==='media'?'This carries on on our side. You can keep working.':'Keep this page open.';
  return <aside className="ai-generation-steps" aria-label="Progress">
    <AiSteps title={title} detail={<>{detail} {time}</>} steps={at<0?undefined:STAGES.map(([,label])=>label)} step={at<0?undefined:at} slowAfter={generating?180:90}>
      {action==='media'&&media.length>0&&<ul className="ai-media-checklist">{media.map((m,i)=><li key={i}>{m.title} · {m.status==='ready'?'Saved':m.status==='failed'?'Needs another try':m.kind==='audio'&&m.completedLines?`${m.completedLines} of ${m.totalLines} takes saved`:m.status==='running'?'Making it now':'Waiting'}</li>)}</ul>}
      {generating&&<p className="ai-generation-context">{useEvidence?evidenceCount>0?`Class history on · ${evidenceCount} recent items`:'Class history on · no recent items yet':'Class history off · using your brief and class profile'}</p>}
      {backHref&&<a className="btn small-btn" href={backHref}>Back to class</a>}
    </AiSteps>
  </aside>;
}
