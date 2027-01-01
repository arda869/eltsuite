import { PCheck, PField, PHint, PRich, PSeg, PSelect } from './ElementPanel';
import { moved, OptionRows, QuestionRows } from './QuestionRows';
import { NSelect } from '../components/Select';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { useEditorClass } from './context';
import { registerElement } from './elementKinds';
import { withRest } from './AtRest';

// Self-reflection or feedback for a classmate: a short set of rating questions.
// Not marked; the teacher reads the answers.

export type RItemType = 'stars' | 'scale' | 'faces' | 'choice' | 'checklist' | 'text';
export type RItem = { id: string; type: RItemType; prompt: string; options?: string[]; points?: number; low?: string; high?: string };
export type ReflectAnswer = { peer?: string; peerName?: string; ratings: Record<string, number | number[] | string> };

export const R_TYPES: { key: RItemType; label: string; hint: string }[] = [
  { key: 'stars', label: 'Stars', hint: '1 to 5 stars' },
  { key: 'faces', label: 'Faces', hint: 'From unhappy to happy' },
  { key: 'scale', label: 'Scale', hint: 'Numbers with a label at each end' },
  { key: 'choice', label: 'Choose one', hint: 'Pick one option' },
  { key: 'checklist', label: 'Checklist', hint: 'Tick everything that is true' },
  { key: 'text', label: 'Comment', hint: 'A short written answer' },
];

const newItem = (type: RItemType, prompt = ''): RItem => ({
  id: newId(),
  type,
  prompt,
  ...(type === 'scale' ? { points: 5, low: 'Not at all', high: 'Very' } : {}),
  ...(type === 'choice' ? { options: ['Yes', 'Partly', 'Not yet'] } : {}),
  ...(type === 'checklist' ? { options: ['', ''] } : {}),
});

const STARTERS: Record<'self' | 'peer', RItem[]> = {
  self: [
    newItem('stars', 'How well did you do in this activity?'),
    newItem('faces', 'How do you feel about this topic now?'),
    { ...newItem('checklist', 'I can…'), options: ['use the new words in a sentence', 'ask and answer questions about the topic'] },
    newItem('text', 'One thing I want to practise more'),
  ],
  peer: [
    newItem('stars', 'How clearly did {name} speak?'),
    { ...newItem('scale', 'How easy was it to understand {name}?'), low: 'Hard', high: 'Easy' },
    newItem('text', 'One thing {name} did really well'),
    newItem('text', 'One tip for {name} for next time'),
  ],
};

type Setting = { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void };
function ReflectSettings({ attrs, update }: Setting) {
  const about = (attrs.about ?? 'self') as 'self' | 'peer';
  const items = (attrs.items ?? []) as RItem[];
  const pairing = attrs.pairing === 'teacher' ? 'teacher' : 'learners';
  const pairs = (attrs.pairs ?? {}) as Record<string, string>;
  const { classmates } = useEditorClass();
  const set = (next: RItem[]) => update({ items: next });
  const patch = (i: number, p: Partial<RItem>) => set(items.map((it, k) => (k === i ? { ...it, ...p } : it)));
  // Everyone gives feedback to the next person in a shuffled circle, so nobody is left out.
  const shufflePairs = () => {
    const ids = classmates.map((c) => c.id).sort(() => Math.random() - 0.5);
    update({ pairs: Object.fromEntries(ids.length > 1 ? ids.map((id, i) => [id, ids[(i + 1) % ids.length]]) : []) });
  };
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PSeg label="About" value={about} options={[['self', 'Themselves'], ['peer', 'A classmate']]} set={(v) => update({ about: v })} />
        <PField label="Title" value={String(attrs.title ?? '')} set={(v) => update({ title: v })} placeholder={about === 'self' ? 'Look back at the role play' : 'Your partner’s presentation'} />
      </div></section>
      <section className="el-sec"><div className="el-sec-body">
        {!items.length && <button type="button" className="btn small-btn el-wide" onClick={() => set(STARTERS[about].map((x) => ({ ...x, id: newId() })))}>Use four ready questions</button>}
        <QuestionRows items={items.map((it) => ({ id: it.id, words: it.prompt, kind: R_TYPES.find((t) => t.key === it.type)?.label ?? '' }))} add="Add a question"
          onAdd={() => set([...items, newItem(items.at(-1)?.type ?? 'stars')])} onRemove={(i) => set(items.filter((_, k) => k !== i))} onMove={(from, to) => set(moved(items, from, to))}>
          {(i) => {
            const it = items[i];
            return (
              <>
                <PRich label="Question" field={`prompt.${it.id}`} text={it.prompt} attrs={attrs} update={update} placeholder="How well did you do?" set={(words, richWords) => update({ items: items.map((x, k) => (k === i ? { ...x, prompt: words } : x)), richWords })} />
                <PSelect label="How learners answer" value={it.type} options={R_TYPES.map((t) => [t.key, t.label] as const)} set={(v) => patch(i, { ...newItem(v, it.prompt), id: it.id })} />
                {it.type === 'scale' && <>
                  <PSelect label="Points" value={it.points ?? 5} options={[3, 4, 5, 6, 7, 10].map((n) => [n, `1 to ${n}`] as const)} set={(n) => patch(i, { points: n })} />
                  <PField label="Low end" value={it.low ?? ''} set={(v) => patch(i, { low: v })} />
                  <PField label="High end" value={it.high ?? ''} set={(v) => patch(i, { high: v })} />
                </>}
                {(it.type === 'choice' || it.type === 'checklist') && <OptionRows label={it.type === 'checklist' ? 'Things to tick' : 'Answers'} placeholder={it.type === 'checklist' ? 'I can…' : 'Answer'} min={1} options={it.options ?? []} set={(options) => patch(i, { options })} />}
              </>
            );
          }}
        </QuestionRows>
        {about === 'peer' && <PHint>Write {'{name}'} in a question to show the classmate’s name.</PHint>}
      </div></section>
      {about === 'peer' && (
        <section className="el-sec" aria-label="Partners"><div className="el-sec-body">
          <PSeg label="Who chooses the classmate" value={pairing} options={[['learners', 'Learners'], ['teacher', 'You']]} set={(v) => update({ pairing: v })} />
          {pairing === 'teacher' && (classmates.length ? <>
            <button type="button" className="btn small-btn el-wide" disabled={classmates.length < 2} onClick={shufflePairs}>Pair everyone at random</button>
            {classmates.map((g) => (
              <span key={g.id} className="el-pairing"><span>{g.name}</span>
                <NSelect value={pairs[g.id] ?? ''} aria-label={`${g.name} gives feedback to`} onChange={(e) => { const next = { ...pairs }; if (e.target.value) next[g.id] = e.target.value; else delete next[g.id]; update({ pairs: next }); }}>
                  <option value="">Not paired</option>
                  {classmates.filter((r) => r.id !== g.id).map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </NSelect>
              </span>
            ))}
          </> : <PHint>Add learners to the class to pair them.</PHint>)}
          <PCheck on={!!attrs.share} tip="They see the feedback in this task straight away" set={(v) => update({ share: v })}>The classmate sees the feedback</PCheck>
        </div></section>
      )}
    </>
  );
}
function ReflectView({ node, updateAttributes, selected }: NodeViewProps) {
  return <NodeViewWrapper className={'block-node reflect-node' + (selected ? ' is-selected' : '')} contentEditable={false}><div className="el-panel"><ReflectSettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
}

export const Reflect = Node.create({
  name: 'reflect',
  group: 'block',
  atom: true,
  draggable: true,
  addAttributes: () => ({
    id: { default: null },
    about: { default: 'self' },
    title: { default: '' },
    items: { default: [] },
    pairing: { default: 'learners' }, // 'learners': each learner chooses · 'teacher': the teacher pairs them
    pairs: { default: {} }, // giver learnerId -> receiver learnerId
    share: { default: false }, // send the feedback to the classmate
  }),
  parseHTML: () => [{ tag: 'div[data-reflect]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-reflect': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(ReflectView, 'Reflection', { ownPanel: true, empty: (n) => (n.attrs.items?.length ? '' : 'Add questions in the settings. Learners answer them here, and only the class’s teachers see the answers.') })),
});

export const newReflect = (about: 'self' | 'peer' = 'self') => ({ type: 'reflect', attrs: { id: newId(), about, title: '', items: [] } });

registerElement('reflect', {
  // Older content may have “No correct answer” on: it shows only then, so it can be turned off.
  noAnswer: (n) => !!n.attrs.noCorrectAnswer,
  name: (n) => ((n.attrs.about ?? 'self') === 'self' ? 'Reflection' : 'Peer feedback'),
  Panel: ({ node, update }) => <ReflectSettings attrs={node.attrs} update={update} />,
  placesChoices: true,
  choices: ({ node, update }) => [
    { type: 'seg', label: 'About', value: (node.attrs.about as string) || 'self', options: [{ value: 'self', label: 'About themselves' }, { value: 'peer', label: 'About a classmate' }], set: (v) => update({ about: v }) },
  ],
});
