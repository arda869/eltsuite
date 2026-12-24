// Each AI feature on its own, for test/live-ai-ui.mjs: the real component, with stand-ins for Firebase and a
// scene played through the server’s own code (test/mock/live-scenes.ts). Open /dev.html?seed&as=teacher first.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider } from '../src/lib/auth';
import { LessonAssistant } from '../src/ai/LessonAssistant';
import { AskAi } from '../src/flash/AiCards';
import { QuizDraft } from '../src/quiz/QuizDraft';
import { DefinitionAI } from '../src/editor/DefinitionAI';
import { MakePicture } from '../src/editor/MakePicture';
import { SuiteScriptRepair } from '../src/editor/SuiteScriptRepair';
import { SongComposer } from '../src/media/SongComposer';
import { SpeechComposer } from '../src/media/SpeechComposer';
import { MaterialImport } from '../src/materials/MaterialImport';
import { AnalysisReview } from '../src/linguistics/AnalysisReview';
import { VideoBrief } from '../src/video/VideoBrief';
import { SpeakingActivity } from '../src/speaking/SpeakingActivity';
import '../src/communicative/activities.css';
import '../src/communicative/pieces.css';
import '../src/styles.css';
import '../src/friday-ui.css';
import '../src/cohesion.css';
import '../src/visual-system.css';
import '../src/ui-polish.css';
import '../src/controls.css';
import '../src/windows.css';
import '../src/frame.css';
import '../src/components/page-frame.css';
import '../src/identity.css';
import '../src/dark.css';

const job = new URLSearchParams(location.search).get('job') ?? '';
const { classId } = JSON.parse(localStorage.getItem('mockdemo') || '{}');
const nothing = () => {};
const SCRIPT = 'SuiteScript v1\n@task(title: "Past simple", hidden: no)\n@gap("went"\nYesterday I went to the market.\n@end';
function Job() {
  const [open, setOpen] = useState(true);
  const close = () => setOpen(false);
  if (!open) return <p>Closed</p>;
  if (job === 'lesson') return <LessonAssistant />;
  if (job === 'cards') return <AskAi onClose={close} />;
  if (job === 'game') return <main style={{ maxWidth: 900, margin: '32px auto' }}><QuizDraft gameId="quiz" onApply={nothing} /></main>;
  if (job === 'definition') return <main style={{ maxWidth: 640, margin: '32px auto' }}><DefinitionAI word="bank" context="We sat on the river bank and watched the boats." onUse={nothing} /></main>;
  if (job === 'picture') return <main style={{ maxWidth: 640, margin: '32px auto' }}><MakePicture onUse={async () => {}} /></main>;
  if (job === 'script') return <SuiteScriptRepair source={SCRIPT} problems={['Line 3: this command is still open.', 'Line 2: “no” isn’t a value SuiteScript knows.']} scope="task" destination={{ classId } as never} validate={nothing} onApply={nothing} onClose={close} />;
  if (job === 'song') return <SongComposer open head={0} onClose={close} onInsert={nothing} />;
  if (job === 'dialogue') return <SpeechComposer open head={0} onClose={close} onInsert={nothing} />;
  if (job === 'import') return <MaterialImport classId={classId} onClose={close} onDone={close} />;
  if (job === 'analysis') return <main style={{ maxWidth: 900, margin: '32px auto' }}><AnalysisReview dirty={false} onApply={nothing} value={{ id: 'i1', schemaVersion: 1, type: 'discourse', title: 'Repair', fields: {}, version: 1, annotations: [], evidence: [{ id: 'e1', text: 'Sorry, could you say that again?', kind: 'transcript' }] } as never} /></main>;
  if (job === 'video') return <main style={{ maxWidth: 1000, margin: '32px auto' }}><VideoBrief uid="teacher1" ownerName="Teacher" assets={[]} enabled plannerEnabled onError={nothing} onAssemble={nothing} /></main>;
  if (job === 'speaking') return <main style={{ maxWidth: 760, margin: '32px auto' }}><SpeakingActivity classId={classId} preview teacher config={{ focus: 'Give reasons', seconds: 60 } as never} /></main>;
  return <p>Choose a job.</p>;
}
createRoot(document.getElementById('root')!).render(<MemoryRouter initialEntries={[`/class/${classId}/assistant`]}><AuthProvider><Routes><Route path="/class/:classId/assistant" element={<Job />} /></Routes></AuthProvider></MemoryRouter>);
