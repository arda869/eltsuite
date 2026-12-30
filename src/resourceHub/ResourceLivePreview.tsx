import { useState } from 'react';
import { TaskRenderer } from '../components/TaskRenderer';
import { IdentityMark } from '../components/Identity';
import { InstrView } from '../editor/InstrEditor';
import { LocalActivityMode, LocalLearnerPreviewMode } from '../communicative/LocalActivity';
import { splitKey, type Response, type Responses } from '../lib/questions';
import type { HubEditorSection } from './hubEditorData';
import './resource-live-preview.css';

/** One learner task as learners see it on screen, with the answer key and teacher's parts left out. Answers here are not saved. */
function LearnerTaskCard({ title, section, responses, onAnswer, versionPosition = 0 }: { title: string; section: HubEditorSection; responses: Responses; onAnswer: (id: string, value: Response) => void; versionPosition?: number }) {
  // The learner view excludes teacher sections and splits the answer key before rendering.
  const safeContent = splitKey(section.content, true).content;
  const safeInstruction = section.instrDoc ? splitKey(section.instrDoc).content : null;
  return <article className="rhe-preview-task rhe-preview-learner"><div className="rhe-preview-task-top"><span>{title || 'Untitled activity'}</span><span>AS A LEARNER</span></div><header className="rhe-preview-task-head"><div className="rhe-preview-task-heading">{section.identity && <IdentityMark identity={section.identity} />}{section.versionLabel && <small className="rhe-preview-version-name">{section.versionLabel}</small>}<h4>{section.title || 'Untitled section'}</h4></div><InstrView doc={safeInstruction} text={section.instructions} /></header><div className="rhe-preview-task-body"><LocalLearnerPreviewMode.Provider value={versionPosition}><LocalActivityMode.Provider value={true}><TaskRenderer content={safeContent} responses={responses} onChange={onAnswer} classId="" gaps={section.suiteScriptTaskMeta?.paper?.gap} hideAnswers /></LocalActivityMode.Provider></LocalLearnerPreviewMode.Provider></div></article>;
}

/** An activity's learner tasks, on the Hub and on its public page: every learner's part, each with its name (Learner A,
 * Learner B), one under the other. Nobody chooses whose to see. */
export function LearnerTaskCards({ title, sections }: { title: string; sections: HubEditorSection[] }) {
  const [responses, setResponses] = useState<Responses>({});
  return <>{sections.map((section) => <LearnerTaskCard key={section.id} title={title} section={section} responses={responses} onAnswer={(id, value) => setResponses((now) => ({ ...now, [id]: value }))}
    versionPosition={section.versionGroup ? sections.filter((other) => other.versionGroup === section.versionGroup).indexOf(section) : 0} />)}</>;
}
