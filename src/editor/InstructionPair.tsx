import { useState, type ComponentProps, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { InstrEditor } from './InstrEditor';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';

type PaperEditorProps = Omit<ComponentProps<typeof InstrEditor>, 'doc' | 'text' | 'onChange' | 'placeholder'>;

const hasText = (doc: JSONContent | null | undefined, text: string | undefined) =>
  !!text?.trim() || (!!doc && JSON.stringify(doc).includes('"text"'));

// The task's instruction, and under it (only when the teacher asks for one) a different instruction for
// the printed page. One control for every lesson editor: paper settings live with the task, not in a panel.
// Leave the paper line empty and the screen instruction prints.
export function InstructionPair({ screen, paperDoc, paperText, onPaper, editable = true, paperEditor = {} }: {
  screen: ReactNode;
  paperDoc?: JSONContent | null;
  paperText?: string;
  onPaper: (doc: JSONContent | null, text: string) => void;
  editable?: boolean;
  paperEditor?: PaperEditorProps;
}) {
  const saved = hasText(paperDoc, paperText);
  const [open, setOpen] = useState(saved);
  const split = open || saved;
  const same = async () => {
    if (hasText(paperDoc, paperText) && !(await ask('Use the screen instruction on paper too? The paper instruction goes. You can’t undo this.', { ok: 'Use the same', danger: true }))) return;
    onPaper(null, '');
    setOpen(false);
  };
  if (!editable && !saved) return <>{screen}</>;
  // Everything sits on the instruction's own line, so the task keeps its room: the button at the end of the
  // line, and when split, a small label before each line and Same on paper at the end of the paper line.
  return (
    <div className={'instr-pair' + (split ? ' is-split' : '')}>
      {split && <span className="instr-pair__label">Screen</span>}
      <div className="instr-pair__line">{screen}</div>
      {!split && editable && <button type="button" className="instr-pair__toggle" onClick={() => setOpen(true)}><UiIcon name="print" size={14} /> Differentiate instruction</button>}
      {split && <span className="instr-pair__end" />}
      {split && (
        <>
          <span className="instr-pair__label">Paper</span>
          <div className="instr-pair__line instr-pair__paper">
            {editable ? <InstrEditor {...paperEditor} doc={paperDoc ?? null} text={paperText ?? ''} onChange={onPaper} placeholder="Instruction on paper, for example: Write the answers in the gaps." /> : <span>{paperText}</span>}
          </div>
          {editable ? <button type="button" className="instr-pair__toggle" onClick={() => void same()}>Same on paper</button> : <span className="instr-pair__end" />}
        </>
      )}
    </div>
  );
}
