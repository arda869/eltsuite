import { createContext, useEffect, useState } from 'react';
import type { Node as PMNode } from '@tiptap/pm/model';
import { Paper, paperSheet, putSheet, type Sheet } from '../editor/AtRest';

// A box with a question in it, as learners get it: drawn by the print engine, so its answers aren't there.
// Learners see it in the file, and it is what goes into a learner's copy.

/** Whether the person looking may see answers. */
export const SeesAnswers = createContext(true);

const QUESTIONS = new Set(['gap', 'choice', 'dropgap', 'wordbank', 'match', 'order', 'writing', 'mcq', 'pq', 'packGap']);
export function hasQuestion(box: PMNode): boolean {
  let yes = false;
  box.descendants((n) => { if (QUESTIONS.has(n.type.name)) yes = true; return !yes; });
  return yes;
}
const sheetOf = (box: PMNode) => paperSheet((box.toJSON() as { content?: Parameters<typeof paperSheet>[0] }).content ?? []);

export function LearnerBox({ box }: { box: PMNode }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let live = true;
    void sheetOf(box).then((s) => live && setSheet(s)).catch((e) => { console.warn('box', e); if (live) setSheet({ css: '', html: '<p>We couldn’t show this question.</p>' }); });
    return () => { live = false; };
  }, [box]);
  return <div className="pdf-box-body" contentEditable={false}>{sheet && <Paper sheet={sheet} />}</div>;
}

/** The box as a learner gets it, put on the page out of sight for as long as `use` needs it. */
export async function asLearnerBox<T>(shown: HTMLElement, box: PMNode, use: (el: HTMLElement, words: Node) => Promise<T>): Promise<T> {
  const el = shown.cloneNode(false) as HTMLElement, body = document.createElement('div'), paper = document.createElement('div');
  body.className = 'pdf-box-body';
  body.append(paper);
  el.append(body);
  putSheet(paper, await sheetOf(box));
  Object.assign(el.style, { left: '0', top: '0', zIndex: '-1', pointerEvents: 'none' });
  el.setAttribute('aria-hidden', 'true');
  (shown.closest('.pds') ?? document.body).append(el);
  try { return await use(el, paper.shadowRoot!); } finally { el.remove(); }
}
