import { ask } from '../lib/ask';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { LESSON_LABELS, newQ, TEMPLATES, TYPE_LABELS, type SurveyQ, type SurveyType } from '../lib/survey';
import { cleanProfiles, isScored, isScoredType } from '../lib/surveyScore';
import { PointsInput, ScoreRanges, StepPoints } from './SurveyScoring';
import { registerElement } from './elementKinds';
import { PCheck, PField, PHint, PRich, PSeg, PSelect } from './ElementPanel';
import { moved, OptionRows, QuestionRows } from './QuestionRows';
import { withRest } from './AtRest';

// A survey in a task: rating scales, faces, thumbs, choices, ranking and open answers.
// With “Score the answers” on it is a scored questionnaire: answers carry points, and each score range has a
// name and a description that learners see as their result. No answer is ever marked wrong.
function SurveySettings({ attrs, update }: { attrs: Record<string, unknown>; update: (p: Record<string, unknown>) => void }) {
  const qs = (attrs.questions ?? []) as SurveyQ[];
  const setQ = (i: number, p: Partial<SurveyQ>) => update({ questions: qs.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  const scored = isScored(attrs), profiles = cleanProfiles(attrs.profiles);
  return (
    <>
      <section className="el-sec"><div className="el-sec-body">
        <PField label="Title" value={String(attrs.title ?? '')} set={(v) => update({ title: v })} placeholder="How was today’s lesson?" />
        <QuestionRows items={qs.map((q) => ({ id: q.id, words: q.prompt, kind: TYPE_LABELS[q.type] }))} add="Add a question"
          onAdd={() => update({ questions: [...qs, newQ(qs.at(-1)?.type ?? 'scale')] })} onRemove={(i) => update({ questions: qs.filter((_, k) => k !== i) })} onMove={(from, to) => update({ questions: moved(qs, from, to) })}>
          {(i) => {
            const q = qs[i];
            return (
              <>
                <PRich label="Question" field={`prompt.${q.id}`} text={q.prompt} attrs={attrs} update={update} placeholder="How useful was it for you?" set={(words, richWords) => update({ questions: qs.map((x, k) => (k === i ? { ...x, prompt: words } : x)), richWords })} />
                <PSelect label="How learners answer" value={q.type} options={(Object.keys(LESSON_LABELS) as SurveyType[]).map((t) => [t, TYPE_LABELS[t]] as const)} set={(t) => setQ(i, { ...newQ(t, q.prompt), id: q.id, ...(q.options && ['single', 'multi', 'rank'].includes(t) ? { options: q.options } : {}) })} />
                {q.type === 'scale' && <>
                  <PSeg label="From" value={String(q.max ?? 5)} options={[['5', '1 to 5'], ['10', '1 to 10']]} set={(v) => setQ(i, { max: Number(v) })} />
                  <PField label="1 means" value={q.low ?? ''} set={(v) => setQ(i, { low: v })} />
                  <PField label={`${q.max ?? 5} means`} value={q.high ?? ''} set={(v) => setQ(i, { high: v })} />
                </>}
                {scored && (q.type === 'scale' || q.type === 'emoji' || q.type === 'thumbs') && <StepPoints q={q} onChange={(points) => setQ(i, { points })} />}
                {scored && !isScoredType(q.type) && <PHint>{q.type === 'rank' ? 'A ranking has no points.' : 'An open answer has no points.'}</PHint>}
                {(q.type === 'single' || q.type === 'multi' || q.type === 'rank') && (
                  <OptionRows label={scored && q.type !== 'rank' ? 'Answers and their points' : 'Answers'} options={q.options ?? []} set={(options) => setQ(i, { options })}
                    onRemoved={(k, options) => setQ(i, { options, ...(q.points ? { points: q.points.filter((_, j) => j !== k) } : {}) })}
                    beside={scored && q.type !== 'rank' ? (k) => <PointsInput q={q} at={k} label={`Points for answer ${k + 1}`} onChange={(points) => setQ(i, { points })} /> : undefined} />
                )}
              </>
            );
          }}
        </QuestionRows>
      </div></section>
      <section className="el-sec"><div className="el-sec-body">
        <PSeg label="Their names" value={attrs.anonymous ? 'hidden' : 'shown'} options={[['shown', 'You see them'], ['hidden', 'Hidden']]} set={(v) => update({ anonymous: v === 'hidden' })} />
        {!!attrs.anonymous && <PHint>You see the answers, but not who gave them. You can’t change this setting once someone has answered.</PHint>}
        <PCheck on={scored} set={(v) => update({ mode: v ? 'scored' : 'survey' })}>Add up a score and say what it means</PCheck>
        {scored && <ScoreRanges questions={qs} profiles={profiles} onChange={(next) => update({ profiles: next })} />}
      </div></section>
    </>
  );
}
function SurveyView({ node, updateAttributes, selected }: NodeViewProps) {
  return <NodeViewWrapper className={'block-node sv-node' + (selected ? ' is-selected' : '')} contentEditable={false}><div className="el-panel"><SurveySettings attrs={node.attrs} update={updateAttributes} /></div></NodeViewWrapper>;
}

export const SurveyNode = Node.create({
  name: 'survey',
  group: 'block',
  atom: true,
  draggable: true,
  // mode "scored": answers carry points (questions[].points) and profiles holds what each score range means.
  addAttributes: () => ({ id: { default: null }, title: { default: '' }, anonymous: { default: false }, questions: { default: [] }, mode: { default: 'survey' }, profiles: { default: [] } }),
  parseHTML: () => [{ tag: 'div[data-survey]' }],
  renderHTML: ({ HTMLAttributes }) => ['div', mergeAttributes(HTMLAttributes, { 'data-survey': '' })],
  addNodeView: () => ReactNodeViewRenderer(withRest(SurveyView, 'Questionnaire', { ownPanel: true, empty: (n) => ((n.attrs.questions ?? []).some((q: SurveyQ) => q.prompt.trim()) ? '' : 'Write the questions in the settings. Learners answer them here. No answer is right or wrong.') })),
});

export const newSurvey = () => ({ type: 'survey', attrs: { id: 's' + newId(), title: '', anonymous: true, questions: [newQ('scale', '')] } });
// A scored questionnaire to start from: two choice questions, with points, and three score ranges to name.
export const newScoredSurvey = () => ({
  type: 'survey',
  attrs: {
    id: 's' + newId(), title: '', anonymous: true, mode: 'scored',
    questions: [0, 1].map(() => ({ ...newQ('single', ''), options: ['', '', ''], points: [1, 2, 3] })),
    profiles: [[2, 3], [4, 4], [5, 6]].map(([from, to]) => ({ id: newId(), from, to, name: '', text: '' })),
  },
});

registerElement('survey', {
  name: (n) => (isScored(n.attrs) ? 'Scored questionnaire' : 'Questionnaire'),
  choices: ({ node, update }) => {
    const qs: SurveyQ[] = node.attrs.questions ?? [];
    return [
      {
        type: 'select',
        label: 'Start from a template',
        value: '',
        options: [{ value: '', label: 'Templates…' }, ...TEMPLATES.map((t) => ({ value: t.key, label: t.label }))],
        set: async (v) => {
          const t = TEMPLATES.find((x) => x.key === v);
          if (t && (!qs.some((q) => q.prompt) || (await ask('Replace the questions with the template? Your questions will be deleted. You can’t undo this.', { ok: 'Use the template' })))) update({ title: t.title, questions: t.questions(), ...(t.profiles ? { mode: 'scored', profiles: t.profiles() } : {}) });
        },
      },
    ];
  },
  Panel: ({ node, update }) => <SurveySettings attrs={node.attrs} update={update} />,
});
