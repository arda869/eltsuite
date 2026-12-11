import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { InstrEditor } from './InstrEditor';
import { UiIcon } from '../components/UiIcon';
import { ask } from '../lib/ask';
import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { useAiPilot } from '../ai/pilot';
import { AiButton } from '../components/AiMark';
import { paperKinds } from './paperKinds';

const writeForPaper = () => httpsCallable<{ instruction: string; kinds: string[]; level: string }, { paper: string; same: boolean }>(getFunctions(app, 'us-central1'), 'paperInstruction', { timeout: 120000 });

type PaperEditorProps = Omit<ComponentProps<typeof InstrEditor>, 'doc' | 'text' | 'onChange' | 'placeholder'>;

const hasText = (doc: JSONContent | null | undefined, text: string | undefined) =>
  !!text?.trim() || (!!doc && JSON.stringify(doc).includes('"text"'));

// The task's instruction, and under it (only when the teacher asks for one) a different instruction for
// the printed page. One control for every lesson editor: paper settings live with the task, not in a panel.
// Leave the paper line empty and the screen instruction prints.
export function InstructionPair({ screen, paperDoc, paperText, onPaper, editable = true, paperEditor = {}, forPaper }: {
  screen: ReactNode;
  // What “Write it for paper” may send: the screen instruction, the task (only its kinds of element
  // are read) and the level. Leave it out where AI isn't offered.
  forPaper?: { instruction: string; content?: JSONContent | null; level?: string };
  paperDoc?: JSONContent | null;
  paperText?: string;
  onPaper: (doc: JSONContent | null, text: string) => void;
  editable?: boolean;
  paperEditor?: PaperEditorProps;
}) {
  const saved = hasText(paperDoc, paperText);
  const [open, setOpen] = useState(saved);
  const split = open || saved;
  const aiOn = useAiPilot();
  // A suggestion waits here until the teacher keeps it. Nothing changes before that.
  const [draft, setDraft] = useState<{ paper: string; same: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canWrite = editable && aiOn && !!forPaper?.instruction.trim();
  const suggest = async () => {
    if (!forPaper) return;
    setBusy(true);
    setError('');
    setDraft(null);
    try {
      const r = await writeForPaper()({ instruction: forPaper.instruction.trim(), kinds: paperKinds(forPaper.content), level: forPaper.level || 'B1' });
      setDraft(r.data);
    } catch (e) {
      setError((e as Error).message || 'We couldn’t write the paper instruction just now. Try again in a moment.');
    } finally {
      setBusy(false);
    }
  };
  const keep = () => {
    if (!draft) return;
    onPaper({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: draft.paper }] }] }, draft.paper);
    kept.current = draft.paper;
    setDraft(null);
  };
  // The paper line shows the kept words once they are saved.
  const kept = useRef('');
  const [paperNonce, setPaperNonce] = useState(0);
  useEffect(() => {
    if (kept.current && paperText === kept.current) {
      kept.current = '';
      setPaperNonce((n) => n + 1);
    }
  }, [paperText]);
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
            {editable ? <InstrEditor {...paperEditor} key={paperNonce} doc={paperDoc ?? null} text={paperText ?? ''} onChange={onPaper} placeholder="For example: Write the answers in the gaps." /> : <span>{paperText}</span>}
          </div>
          {editable ? (
            <span className="instr-pair__actions">
              {canWrite && <AiButton type="button" className="instr-pair__toggle" working={busy} credits={1} disabled={busy} onClick={() => void suggest()}>{busy ? 'Writing…' : 'Write it for paper'}</AiButton>}
              <button type="button" className="instr-pair__toggle" onClick={() => void same()}>Same on paper</button>
            </span>
          ) : <span className="instr-pair__end" />}
          {(draft || error) && (
            <div className="instr-pair__suggest" role="status">
              {error ? <span className="error">{error}</span> : draft!.same ? (
                <><span>The screen instruction already works on paper.</span><button type="button" className="btn small-btn" onClick={() => setDraft(null)}>Close</button></>
              ) : (
                <>
                  <span className="instr-pair__suggest-text"><span className="hint">For paper</span> {draft!.paper}</span>
                  <button type="button" className="btn small-btn primary" onClick={keep}>Keep it</button>
                  <button type="button" className="btn small-btn" onClick={() => setDraft(null)}>Discard</button>
                </>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
