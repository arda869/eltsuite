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
import { figureNode, writingNode } from './nodes';
import type { HalfProps } from './TalkFile';
import { NameField } from './TalkFile';
import { SavedFigures } from './SavedFiles';
import { TwoHalves } from './TwoHalves';

// A writing task: what learners read, how much they write, and what they get back.

const PART = 'On the one hand, a shopping centre bring jobs. In my city, for example, the last one gave work to three hundred people. However, we already have three shopping centres and two of them are half empty.\n\nOn the other hand, a park is free, so every family can to use it. In addition, trees make the air cleaner, which is important in a city with a lot of traffic.';
const note = (quote: string, code: string): Annotation => ({ id: quote, taskId: '', target: 'answer', start: PART.indexOf(quote), end: PART.indexOf(quote) + quote.length, quote, kind: 'code', code, visibility: 'private', replies: [] });

const TRAFFIC = 'which is important in a city with a lot of traffic';
/** What an example says about each area we offer. '' is for a teacher's own words. */
const AREA: Record<string, { good: string[]; well: string; next: string }> = {
  '': { good: [TRAFFIC], well: 'You do this clearly in your text.', next: 'Do it again in your last paragraph.' },
  'Linking words': { good: ['On the one hand', 'However', 'On the other hand', 'In addition'], well: 'Your linking words show where each idea starts.', next: 'Start your last paragraph with “In my view”.' },
  Paragraphs: { good: [], well: 'Each side has a paragraph of its own.', next: 'Add a last paragraph with your own opinion.' },
  'Past tenses': { good: ['gave'], well: 'You use the past to tell us what happened in your city.', next: 'Tell us what happened after the shopping centre opened.' },
  Articles: { good: ['a park', 'the air'], well: 'You choose “a” for something new and “the” for something we know.', next: 'Read your text again and look at the word before each noun.' },
  'Giving reasons': { good: [TRAFFIC], well: 'You say why trees matter in your city.', next: 'Say why you agree with one side.' },
};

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
      {w.picture ? <><button type="button" className="btn" onClick={() => setPicking(true)}><UiIcon name="picture" size={16} /> Change the picture</button><button type="button" className="btn" onClick={() => set({ picture: '', pictureAlt: '', pictureCredit: '' })}>Take the picture out</button></> : <button type="button" className="btn" onClick={() => setPicking(true)}><UiIcon name="picture" size={16} /> Add a picture</button>}
      {w.figure ? <><button type="button" className="btn" onClick={() => setDrawing(true)}>Edit the {w.figure.kind}</button><button type="button" className="btn" onClick={() => onChange({ ...tool, write: { ...w, figure: undefined } })}>Take the {w.figure.kind} out</button></> : <button type="button" className="btn" aria-haspopup="menu" onClick={(e) => addFigure(e.currentTarget)}>Add a chart or a map</button>}
    </div>
    <label className="field xt-short"><span>At least how many words</span><input type="number" min={0} max={2000} value={w.minWords ?? ''} placeholder="No limit" onChange={(e) => { const n = Math.round(Number(e.target.value)); set({ minWords: n > 0 ? Math.min(2000, n) : null }); }} /></label>
    <FeedbackChoice kind="write" areas={AREAS.write} value={f} onChange={(feedback) => { set({ feedback }); setBack(true); }} />
  </>;
  const crit = Object.fromEntries((f.guide?.criteria ?? []).map((c) => [c.name, Math.round(c.max * 0.6)]));
  const one = f.kind === 'areas' ? AREA[f.areas[0]] ?? AREA[''] : null;
  const anns = one ? one.good.map((q) => note(q, '✓')) : f.kind === 'mark' ? [note('bring', 'Agr'), note('to use', 'Gr'), note(TRAFFIC, '✓')] : [note('On the one hand', '✓'), note(TRAFFIC, '✓'), note('bring', 'Agr'), note('to use', 'Gr')];
  return (
    <>
      <TwoHalves title="The task" form={form} modes={['They write', 'They get back']} back={back} setBack={setBack}>
        <article className="xt-task"><h3>{title}</h3>
          {back ? <><TaskRenderer content={read} responses={{}} disabled classId={space} />
            <div className="gfb"><p className="xt-eg">An example, not a real learner’s text.</p>
              <FeedbackBand areas={f.kind === 'areas' ? f.areas : []} mark={f.kind === 'mark' ? shortMark(f.guide, crit) : ''}>{one ? one.well : 'You explain both sides, and it is easy to see where each one starts.'}</FeedbackBand>
              <TaskTip>Say which side you agree with, and why.</TaskTip>
              <AnswerMarkup text={PART} anns={anns} codes={DEFAULT_CODES} />
              <TryNext>{one ? one.next : 'Look at the verb after one person or thing: “a shopping centre brings”.'}</TryNext>
            </div></>
            : <LocalActivityMode.Provider value={true}><TaskRenderer content={writing} responses={{ w: answer }} onChange={(_, v) => setAnswer(String(v ?? ''))} classId={space} /></LocalActivityMode.Provider>}
        </article>
      </TwoHalves>
      {picking && <PictureDialog classId={space} onClose={() => setPicking(false)} pick={{ title: 'A picture for this task', options: null, task: true, onPick: (src, about) => { set({ picture: src, pictureAlt: about.alt, pictureCredit: about.credit }); setPicking(false); } }} />}
      {drawing && w.figure?.kind === 'chart' && <ChartEditor figure={w.figure} onSave={(figure) => set({ figure })} onClose={() => setDrawing(false)} />}
      {drawing && w.figure?.kind === 'map' && <MapEditor figure={w.figure} onSave={(figure) => set({ figure })} onClose={() => setDrawing(false)} />}
      {mine && <SavedFigures onPick={(figure: Figure) => { set({ figure: cloneFigure(figure) }); setMine(false); }} onClose={() => setMine(false)} />}
    </>
  );
}
