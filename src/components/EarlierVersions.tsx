import { useState, type ReactNode } from 'react';
import type { Code } from '../lib/annotations';
import { textOf } from '../lib/questions';
import type { Mark } from '../lib/tasks';
import type { ShownVersion } from '../lib/versions';
import { UploadBox, type UploadAnswer, type UploadAttrs } from '../editor/UploadNode';
import { AnswerMarkup, CodeKey } from './AnswerMarkup';
import { Chevron } from './Chevron';

const day = (at: number | null) => (at ? new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }) : '');

/** What was handed in before the answer beside it, with the notes and the mark it was given. For the learner and their
 *  teachers. `files`: the task's own settings, when it asks for files. */
export function EarlierVersions({ of, versions, codes, classId, files, mark, form }: { of: string; versions: ShownVersion[]; codes: Code[]; classId: string; files?: UploadAttrs; mark: (m: Mark) => ReactNode; /** A training form, drawn as it was. */ form?: (v: ShownVersion) => ReactNode }) {
  return <>{versions.filter((v) => !v.current || v.mark || v.correction || v.notes.length).map((v, i) => <One key={(v.current ? 'now' : 'was') + i} {...{ of: `${of}:${v.submittedAt ?? i}`, v, codes, classId, files, mark, form }} />)}</>;
}

type OneProps = Parameters<typeof One>[0];
function One({ of, v, codes, classId, files, mark, form }: { of: string; v: ShownVersion; codes: Code[]; classId: string; files?: UploadAttrs; mark: (m: Mark) => ReactNode; /** A training form, drawn as it was. */ form?: (v: ShownVersion) => ReactNode }) {
  const [open, setOpen] = useState(!!v.current), points = v.mark?.score;
  return (
    <section className="ver-old">
      <button type="button" className="ver-old-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Chevron side open={open} />
        <span>{v.current ? 'The version you handed in' : 'Earlier version'}{v.submittedAt ? ` · ${day(v.submittedAt)}` : ''}{typeof points === 'number' ? ` · ${points}${v.mark?.max ? ` / ${v.mark.max}` : ''}` : ''}</span>
      </button>
      {open && <div className="ver-old-body">
        <Body {...{ of, v, codes, classId, files, mark, form }} />
      </div>}
    </section>
  );
}

/** What was handed in, with the notes and the mark it was given. */
function Body({ of, v, codes, classId, files, mark, form }: OneProps) {
  const text = textOf(v.response), before = v.correction?.before ?? text;
  return <>
        {form ? form(v) : files && v.response ? <UploadBox classId={classId} a={{ ...files, note: '' }} value={v.response as unknown as UploadAnswer} disabled />
          : (before || v.notes.length > 0) && <><AnswerMarkup of={of} text={before} anns={v.notes} codes={codes} />{before !== text && text && <><span className="mk-k">Corrected</span><div className="am-text after">{text}</div></>}{v.notes.some((n) => n.kind === 'code') && <CodeKey codes={codes} />}</>}
        {v.response === null && <p className="hint">The text of this version wasn’t saved.</p>}
        {v.mark && mark(v.mark)}
  </>;
}

/** Whether what they wrote last time is worth opening beside the new words: there are comments from the teacher, or it says something else. */
export const lastHelps = (versions: ShownVersion[] | undefined, now: string) => {
  const v = versions?.at(-1);
  return !!v && (versions!.some(hasComments) || textOf(v.response).trim() !== now.trim());
};
export const hasComments = (v: ShownVersion | undefined) => !!v && !!(v.mark || v.correction || v.notes.length);

/** The last version a learner handed in, to read while they write the next one. Older ones are under it, closed. */
export function WroteLastTime({ versions, ...p }: { id: string; of: string; versions: ShownVersion[]; codes: Code[]; classId: string; mark: (m: Mark) => ReactNode }) {
  const v = versions.at(-1)!;
  return (
    <section id={p.id} className="wr-last" aria-label="You wrote this last time">
      <span className="wr-last-head"><b>You wrote this last time</b>{v.submittedAt ? ` · ${day(v.submittedAt)}` : ''}</span>
      <Body {...p} of={`${p.of}:last`} v={v} />
      <EarlierVersions {...p} versions={versions.slice(0, -1)} />
    </section>
  );
}
