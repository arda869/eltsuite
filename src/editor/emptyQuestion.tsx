import { useContext, type ReactNode } from 'react';
import { EditorRestMode } from '../communicative/LocalActivity';

// A question with nothing in it yet would be nothing at all on the page: where the teacher writes, it says how to fill it.
export const WRITE_FIRST = {
  match: 'Write the first pair. Click here, then write it in the settings.',
  order: 'Write the sentence. Click here, then write it in the settings.',
};
/** The same on a task at rest. Learners never see it. */
export function EmptyQuestion({ kind, children = null }: { kind: keyof typeof WRITE_FIRST; children?: ReactNode }) {
  return useContext(EditorRestMode) ? <p className="ar-empty">{WRITE_FIRST[kind]}</p> : <>{children}</>;
}
