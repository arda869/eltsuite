import { PictureCredits } from '../components/PictureCredits';
import { useMemo, useState } from 'react';
import type { JSONContent } from '@tiptap/react';
import { AnswerMarkup } from '../components/AnswerMarkup';
import { openMenuAt } from '../components/ContextMenu';
import { TaskRenderer } from '../components/TaskRenderer';
import { UiIcon } from '../components/UiIcon';
import { LocalActivityMode } from '../communicative/LocalActivity';
import { PictureDialog } from '../editor/Picture';
import { FeedbackChoice } from '../feedback/FeedbackChoice';
import { FeedbackBand, TaskTip, TryNext, shortMark } from '../feedback/Given';
import { ChartEditor } from '../figures/ChartEditor';
import MapEditor from '../figures/MapEditor';
import { blankChart, blankMap, cloneFigure } from '../figures/figureTemplates';
import type { Figure } from '../figures/figures';
import { DEFAULT_CODES, type Annotation } from '../lib/annotations';
import { AREAS, ownName, writeOf, type WriteContent } from './model';
import { exampleFor } from './writeExamples';
import { figureNode, writingNode } from './nodes';
import type { HalfProps } from './TalkFile';
import { NameField } from './TalkFile';
import { SavedFigures } from './SavedFiles';
import { ToolPage } from './ToolPage';

// A writing task: what learners read, how much they write, and what they get back.

const note = (text: string, quote: string, code: string): Annotation => ({ id: quote, taskId: '', target: 'answer', start: text.indexOf(quote), end: text.indexOf(quote) + quote.length, quote, kind: 'code', code, visibility: 'private', replies: [] });

export default function WriteFile({ d, title, tool, canEdit, onChange, onTitle, onRename }: HalfProps) {
  const w = writeOf(tool), set = (p: Partial<WriteContent>) => onChange({ ...tool, write: { ...w, ...p } });
  const [back, setBack] = useState(false), [picking, setPicking] = useState(false), [drawing, setDrawing] = useState(false), [mine, setMine] = useState(false), [answer, setAnswer] = useState('');
  const space = 'doc:' + d.id, f = w.feedback;
  const read = useMemo<JSONContent>(() => ({ type: 'doc', content: [
    ...w.prompt.split(/\n+/).filter((p) => p.trim()).map((p): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text: p.trim() }] })),
    ...(w.picture ? [{ type: 'paragraph', content: [{ type: 'picture', attrs: { id: 'p', src: w.picture, alt: w.pictureAlt ?? '', credit: w.pictureCredit ?? '', size: 'l' } }] }] : []),
    ...(w.figure ? [figureNode(w.figure)] : []),
  ] }), [w.prompt, w.picture, w.pictureAlt, w.pictureCredit, w.figure]);
  const writing = useMemo<JSONContent>(() => ({ type: 'doc', content: [...(read.content ?? []), { ...writingNode({ minWords: w.minWords, feedback: f }), attrs: { ...writingNode({ minWords: w.minWords, feedback: f }).attrs, id: 'w' } }] }), [read, w.minWords, f]);
  const addFigure = (e: HTMLElement) => openMenuAt(e, [
    { label: 'A new chart', icon: 'chartmaker', onClick: () => { set({ figure: blankChart() }); setDrawing(true); } },
    { label: 'A new map', icon: 'mapmaker', onClick: () => { set({ figure: blankMap() }); setDrawing(true); } },
    { label: 'One of my charts or maps…', icon: 'files', onClick: () => setMine(true) },
  ]);
  const form = !canEdit ? null : <>
    <NameField {...{ title, onTitle, onRename }} own={() => ownName('write', tool)} />
    <label className="field"><span>What learners read</span><textarea rows={4} value={w.prompt} maxLength={4000} placeholder="Write the task here." onChange={(e) => set({ prompt: e.target.value })} /></label>
    <div className="xt-adds">
      {w.picture ? <><button type="button" className="btn" onClick={() => setPicking(true)}><UiIcon name="picture" size={16} /> Change the picture</button><button type="button" className="btn" onClick={() => set({ picture: '', pictureAlt: '', pictureCredit: '' })}>Remove the picture</button></> : <button type="button" className="btn" onClick={() => setPicking(true)}><UiIcon name="picture" size={16} /> Add a picture</button>}
      {w.figure ? <><button type="button" className="btn" onClick={() => setDrawing(true)}>Edit the {w.figure.kind}</button><button type="button" className="btn" onClick={() => onChange({ ...tool, write: { ...w, figure: undefined } })}>Remove the {w.figure.kind}</button></> : <button type="button" className="btn" aria-haspopup="menu" onClick={(e) => addFigure(e.currentTarget)}>Add a chart or a map</button>}
    </div>
    <label className="field xt-short"><span>Minimum number of words</span><input type="number" min={0} max={2000} value={w.minWords ?? ''} placeholder="No limit" onChange={(e) => { const n = Math.round(Number(e.target.value)); set({ minWords: n > 0 ? Math.min(2000, n) : null }); }} /></label>
  </>;
  const feedback = <><FeedbackChoice headed kind="write" areas={AREAS.write} value={f} onChange={(next) => { set({ feedback: next }); setBack(true); }} /><p className="xt-say">AI suggests the feedback. You check each text before learners see anything.</p></>;
  const crit = Object.fromEntries((f.guide?.criteria ?? []).map((c) => [c.name, Math.round(c.max * 0.6)]));
  const eg = exampleFor(w), one = f.kind === 'areas' ? eg.areas[f.areas[0]] ?? eg.areas[''] : null, [good, best] = eg.good, slips = [note(eg.text, eg.slips[0], 'Agr'), note(eg.text, eg.slips[1], 'Gr')];
  const anns = one ? one.good.map((q) => note(eg.text, q, '✓')) : f.kind === 'mark' ? [...slips, note(eg.text, best, '✓')] : [note(eg.text, good, '✓'), note(eg.text, best, '✓'), ...slips];
  return (
    <>
      <ToolPage app="write" d={d} task={form} feedback={feedback} back={back} setBack={setBack}>
        <article className="xt-task"><h3>{title}</h3>
          {back ? <><TaskRenderer content={read} responses={{}} disabled classId={space} />
            <div className="gfb"><p className="xt-eg">An example, not a real learner’s text.</p>
              <FeedbackBand areas={f.kind === 'areas' ? f.areas : []} mark={f.kind === 'mark' ? shortMark(f.guide, crit) : ''}>{(one ?? eg).well}</FeedbackBand>
              <TaskTip>{eg.tip}</TaskTip>
              <AnswerMarkup text={eg.text} anns={anns} codes={DEFAULT_CODES} />
              <TryNext>{(one ?? eg).next}</TryNext>
            </div></>
            : <LocalActivityMode.Provider value={true}><TaskRenderer content={writing} responses={{ w: answer }} onChange={(_, v) => setAnswer(String(v ?? ''))} classId={space} /></LocalActivityMode.Provider>}
          <PictureCredits contents={[back ? read : writing]} />
        </article>
      </ToolPage>
      {picking && <PictureDialog classId={space} onClose={() => setPicking(false)} pick={{ title: 'A picture for this task', options: null, task: true, onPick: (src, about) => { set({ picture: src, pictureAlt: about.alt, pictureCredit: about.credit }); setPicking(false); } }} />}
      {drawing && w.figure?.kind === 'chart' && <ChartEditor figure={w.figure} onSave={(figure) => set({ figure })} onClose={() => setDrawing(false)} />}
      {drawing && w.figure?.kind === 'map' && <MapEditor figure={w.figure} onSave={(figure) => set({ figure })} onClose={() => setDrawing(false)} />}
      {mine && <SavedFigures onPick={(figure: Figure) => { set({ figure: cloneFigure(figure) }); setMine(false); }} onClose={() => setMine(false)} />}
    </>
  );
}
