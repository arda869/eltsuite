import { AiMark } from '../components/AiMark';
import type { AiDraft } from '../lessons/FileLessonAi';
import './draft-line.css';

const SAYS: Record<AiDraft['state'], string> = {
  making: 'Your task is being made. It takes a few minutes.',
  ready: 'Your task is ready to check.',
  failed: 'We couldn’t finish your task. Your lesson hasn’t changed.',
};
/** Where a new task from AI will appear, while its window is closed: how it is going, and the way back to it. */
export function DraftLine({ draft }: { draft: AiDraft }) {
  return <p className="ai-draft-line" data-state={draft.state}>
    <AiMark size={14} /><span role="status">{SAYS[draft.state]}</span>
    <button type="button" onClick={draft.open}>Open</button>
  </p>;
}
