import { useState } from 'react';
import { FileToClass, type ToClass } from './FileToClass';
import { FEEDBACK_WORD, sayIn, talkOf, TOOL, toolMissing, writeOf, type FeedbackKind } from './model';
import { useSavedFiles } from './SavedFiles';
import { useSchoolFiles } from '../lib/schoolFiles';
import { addToLesson } from './toLesson';

// Add → AI Language Feedback in a class: one of the teacher's own tasks, or a new one.

const KINDS: FeedbackKind[] = ['write', 'talk', 'say'];

export function FeedbackToClass(p: ToClass) {
  const [kind, setKind] = useState<FeedbackKind>('write'), all = useSavedFiles(KINDS), ofSchool = useSchoolFiles([kind]), { c } = p;
  return <FileToClass key={kind} {...p} what={{
    title: 'AI Language Feedback', thing: TOOL[kind].thing, kind,
    files: Array.isArray(all) ? all.filter((d) => d.kind === kind) : all,
    school: ofSchool,
    off: (d) => toolMissing(kind, d.tool),
    line: (d) => (kind === 'talk' ? talkOf(d.tool).scenario : kind === 'write' ? writeOf(d.tool).prompt : sayIn(d.tool).text),
    add: async (d, alone) => (await addToLesson(d, kind, d.tool, { classId: c.id, className: c.name, item: null, alone }, 'look')).itemId,
    first: (busy) => (
      <div className="seg xt-where" role="radiogroup" aria-label="What learners do">
        {KINDS.map((k) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} disabled={busy} onClick={() => setKind(k)}>{FEEDBACK_WORD[k].split(' · ').at(-1)}</button>)}
      </div>
    ),
  }} />;
}
