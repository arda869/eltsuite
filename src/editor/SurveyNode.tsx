import { RichAttrField } from './RichAttrField';
import { NSelect } from '../components/Select';
import { ask } from '../lib/ask';
import { mergeAttributes, Node } from '@tiptap/core';
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from '@tiptap/react';
import { newId } from '../lib/tasks';
import { newQ, TEMPLATES, TYPE_LABELS, type SurveyQ, type SurveyType } from '../lib/survey';
import { cleanProfiles, isScored, isScoredType } from '../lib/surveyScore';
import { PointsInput, ScoreRanges, StepPoints } from './SurveyScoring';
import { registerElement } from './elementKinds';
import { ElementPanel, PCheck, PHint } from './ElementPanel';
import { withRest } from './AtRest';

// A survey in a task: rating scales, faces, thumbs, choices, ranking and open answers.
// With “Score the answers” on it is a scored questionnaire: answers carry points, and each score range has a
// name and a description that learners see as their result. No answer is ever marked wrong.
function SurveyView({ node, updateAttributes, selected }: NodeViewProps) {
  const qs: SurveyQ[] = node.attrs.questions ?? [];
  const setQ = (i: number, p: Partial<SurveyQ>) => updateAttributes({ questions: qs.map((q, k) => (k === i ? { ...q, ...p } : q)) });
  const stop = (e: React.KeyboardEvent) => e.stopPropagation();
  const scored = isScored(node.attrs), profiles = cleanProfiles(node.attrs.profiles);
  return (
    <NodeViewWrapper className={'block-node sv-node' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <input aria-label="Title (optional), for example: How was today’s lesson?" className="r-title" value={node.attrs.title ?? ''} placeholder="Title (optional), for example: How was today’s lesson?" onKeyDown={stop} onChange={(e) => updateAttributes({ title: e.target.value })} />
      <div className="sv-edit">
        {qs.map((q, i) => (
          <div key={q.id} className="sv-edit-q">
            <span className="sv-edit-head">
              <span className="pq-n">{i + 1}</span>
              <NSelect value={q.type} aria-label="Question type" onChange={(e) => setQ(i, { ...newQ(e.target.value as SurveyType, q.prompt), id: q.id, ...(q.options && ['single', 'multi', 'rank'].includes(e.target.value) ? { options: q.options } : {}) })}>
                {(Object.keys(TYPE_LABELS) as SurveyType[]).map((t) => (
                  <option key={t} value={t}>
                    {TYPE_LABELS[t]}
                  </option>
                ))}
              </NSelect>
              <span className="sv-edit-move">
                <button type="button" className="icon-btn" aria-label="Move up" disabled={i === 0} onClick={() => updateAttributes({ questions: swap(qs, i, i - 1) })}>
                  ↑
                </button>
                <button type="button" className="icon-btn" aria-label="Move down" disabled={i === qs.length - 1} onClick={() => updateAttributes({ questions: swap(qs, i, i + 1) })}>
                  ↓
                </button>
                <button type="button" className="icon-btn" aria-label="Remove question" onClick={() => updateAttributes({ questions: qs.filter((_, k) => k !== i) })}>
                  ×
                </button>
              </span>
            </span>
            <RichAttrField attrs={node.attrs} field={`prompt.${q.id}`} text={q.prompt} update={updateAttributes} className="el-field-box sv-edit-prompt" label="The question" placeholder="The question"
              set={(words, richWords) => updateAttributes({ questions: qs.map((x, k) => (k === i ? { ...x, prompt: words } : x)), richWords })} />
            {q.type === 'scale' && (
              <span className="pq-row">
                <NSelect value={q.max ?? 5} aria-label="Scale" onChange={(e) => setQ(i, { max: Number(e.target.value) })}>
                  <option value={5}>1 to 5</option>
                  <option value={10}>1 to 10</option>
                </NSelect>
                <input aria-label="Label for 1" value={q.low ?? ''} placeholder="Label for 1" onKeyDown={stop} onChange={(e) => setQ(i, { low: e.target.value })} />
                <input aria-label={`Label for ${q.max ?? 5}`} value={q.high ?? ''} placeholder={`Label for ${q.max ?? 5}`} onKeyDown={stop} onChange={(e) => setQ(i, { high: e.target.value })} />
              </span>
            )}
            {scored && (q.type === 'scale' || q.type === 'emoji' || q.type === 'thumbs') && <StepPoints q={q} onChange={(points) => setQ(i, { points })} />}
            {scored && !isScoredType(q.type) && <span className="hint">{q.type === 'rank' ? 'A ranking has no points. It doesn’t change the score.' : 'An open answer has no points. It doesn’t change the score.'}</span>}
            {(q.type === 'single' || q.type === 'multi' || q.type === 'rank') && (
              <div className={'pq-lines' + (scored && q.type !== 'rank' ? ' sv-with-pts' : '')}>
                {scored && q.type !== 'rank' && (
                  <span className="sv-pts-head" aria-hidden="true">
                    <span>Answer</span>
                    <span>Points</span>
                  </span>
                )}
                {(q.options ?? []).map((o, k) => (
                  <span key={k} className="pq-line">
                    <input aria-label={`Option ${k + 1}`} value={o} placeholder={`Option ${k + 1}`} onKeyDown={stop} onChange={(e) => setQ(i, { options: (q.options ?? []).map((x, j) => (j === k ? e.target.value : x)) })} />
                    {scored && q.type !== 'rank' && <PointsInput q={q} at={k} label={`Points for option ${k + 1}`} onChange={(points) => setQ(i, { points })} />}
                    <button type="button" className="icon-btn" aria-label="Remove option" disabled={(q.options ?? []).length <= 2} onClick={() => setQ(i, { options: (q.options ?? []).filter((_, j) => j !== k), ...(q.points ? { points: q.points.filter((_, j) => j !== k) } : {}) })}>
                      ×
                    </button>
                  </span>
                ))}
                <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} onClick={() => setQ(i, { options: [...(q.options ?? []), ''] })}>
                  + Option
                </button>
              </div>
            )}
          </div>
        ))}
        <span className="sv-add">
          Add a question:
          {(Object.keys(TYPE_LABELS) as SurveyType[]).map((t) => (
            <button key={t} type="button" className="btn small-btn" onClick={() => updateAttributes({ questions: [...qs, newQ(t)] })}>
              {TYPE_LABELS[t]}
            </button>
          ))}
        </span>
        {scored && <ScoreRanges questions={qs} profiles={profiles} onChange={(next) => updateAttributes({ profiles: next })} />}
      </div>
    </NodeViewWrapper>
  );
}

function swap<T>(a: T[], i: number, j: number) {
  const out = [...a];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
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
  addNodeView: () => ReactNodeViewRenderer(withRest(SurveyView, 'Survey')),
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
  name: (n) => (isScored(n.attrs) ? 'Scored questionnaire' : 'Survey'),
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
          if (t && (!qs.some((q) => q.prompt) || (await ask('Replace the questions with the template? The questions you have now go. You can’t undo this.', { ok: 'Use the template' })))) update({ title: t.title, questions: t.questions(), ...(t.profiles ? { mode: 'scored', profiles: t.profiles() } : {}) });
        },
      },
    ];
  },
  Panel: ({ node, update }) => {
    const scored = isScored(node.attrs);
    return (
      <ElementPanel
        answer={
          <>
            <PCheck on={!!node.attrs.anonymous} set={(v) => update({ anonymous: v })}>Anonymous</PCheck>
            <PHint>You see the answers but not who gave them. This can’t be changed once learners answer.</PHint>
            <PCheck on={scored} set={(v) => update({ mode: v ? 'scored' : 'survey' })}>Score the answers</PCheck>
            <PHint>Give points to answers and say what each score range means. Learners see their result. No answer is marked wrong.</PHint>
          </>
        }
      />
    );
  },
});
