import { RowRemove } from './rowKeys';
import { newId } from '../lib/tasks';
import type { SurveyQ } from '../lib/survey';
import { FACES, MAX_PROFILES, POINTS, THUMBS, isScoredType, pointAt, profileIssues, scoreBounds, spreadProfiles, type SurveyProfile } from '../lib/surveyScore';
import '../components/survey-score.css';

// The teacher's side of a scored questionnaire (4.18): points for each answer, and what each score range means.
const stop = (e: React.KeyboardEvent) => e.stopPropagation();
const clamp = (v: string, fallback: number) => { const n = Math.round(Number(v)); return v.trim() && Number.isFinite(n) ? Math.max(POINTS.min, Math.min(POINTS.max, n)) : fallback; };

/** One small number box: the points for one answer. */
export function PointsInput({ q, at, label, onChange }: { q: SurveyQ; at: number; label: string; onChange: (points: number[]) => void }) {
  const count = Math.max(at + 1, q.type === 'scale' ? q.max ?? 5 : q.type === 'emoji' ? FACES.length : q.type === 'thumbs' ? THUMBS.length : (q.options ?? []).length);
  const set = (v: string) => onChange(Array.from({ length: count }, (_, i) => (i === at ? clamp(v, pointAt(q, i)) : pointAt(q, i))));
  return <input className="sv-pts" type="number" inputMode="numeric" step={1} min={POINTS.min} max={POINTS.max} aria-label={label} value={pointAt(q, at)} onKeyDown={stop} onChange={(e) => set(e.target.value)} />;
}

/** Points for a rating scale, faces or thumbs: one box under each step, and a way to turn the scale round. */
export function StepPoints({ q, onChange, words }: { /** What the answers are called, where that isn’t the lesson’s own way. */ words?: string[]; q: SurveyQ; onChange: (points: number[]) => void }) {
  const steps = words ?? (q.type === 'scale' ? Array.from({ length: q.max ?? 5 }, (_, i) => String(i + 1)) : q.type === 'emoji' ? FACES : THUMBS);
  return (
    <div className="sv-steps" role="group" aria-label="Points for each answer">
      <span className="sv-steps-label">Points</span>
      {steps.map((step, i) => (
        <label key={i} className="sv-step">
          <span>{step}</span>
          <PointsInput q={q} at={i} label={`Points for ${step}`} onChange={onChange} />
        </label>
      ))}
      <button type="button" className="btn small-btn" onClick={() => onChange(steps.map((_, i) => pointAt(q, steps.length - 1 - i)))}>
        Reverse the points
      </button>
    </div>
  );
}

/** What each score range means: from, to, a name and a description. */
export function ScoreRanges({ questions, profiles, onChange }: { questions: SurveyQ[]; profiles: SurveyProfile[]; onChange: (profiles: SurveyProfile[]) => void }) {
  const bounds = scoreBounds(questions), issues = profileIssues(profiles, bounds);
  const set = (i: number, p: Partial<SurveyProfile>) => onChange(profiles.map((x, k) => (k === i ? { ...x, ...p } : x)));
  const scoredQuestions = questions.filter((q) => isScoredType(q.type)).length;
  const add = () => {
    const from = profiles.length ? Math.min(bounds.max, Math.max(...profiles.map((p) => p.to)) + 1) : bounds.min;
    onChange([...profiles, { id: newId(), from, to: Math.max(from, bounds.max), name: '', text: '' }]);
  };
  return (
    <section className="sv-ranges" aria-label="What the score means">
      <div className="sv-ranges-head">
        <b>What the score means</b>
        <span className="hint">{scoredQuestions ? `Scores run from ${bounds.min} to ${bounds.max}.` : 'Add a rating scale or a choice question to give points.'}</span>
        <button type="button" className="btn small-btn" disabled={profiles.length < 2 || !scoredQuestions} onClick={() => onChange(spreadProfiles(profiles, bounds))}>
          Spread the ranges evenly
        </button>
      </div>
      {!profiles.length && <p className="hint sv-ranges-empty">No score ranges yet. Add one for each result, for example 5 to 8: The free spirit. Learners see the name and description for their score.</p>}
      {profiles.map((p, i) => (
        <div key={p.id} className="sv-range" data-row>
          <div className="sv-range-row">
            <label>
              <span>From</span>
              <input type="number" inputMode="numeric" step={1} aria-label={`Range ${i + 1}: from`} value={p.from} onKeyDown={stop} onChange={(e) => set(i, { from: clamp(e.target.value, p.from) })} />
            </label>
            <label>
              <span>to</span>
              <input type="number" inputMode="numeric" step={1} aria-label={`Range ${i + 1}: to`} value={p.to} onKeyDown={stop} onChange={(e) => set(i, { to: clamp(e.target.value, p.to) })} />
            </label>
            <input className="sv-range-name" aria-label={`Range ${i + 1}: name`} value={p.name} placeholder="Name, for example: The planner" onKeyDown={stop} onChange={(e) => set(i, { name: e.target.value })} />
            <RowRemove name="range" label={`Remove range ${i + 1}`} onRemove={() => onChange(profiles.filter((_, k) => k !== i))} />
          </div>
          <textarea rows={2} aria-label={`Range ${i + 1}: description`} value={p.text} placeholder="Description learners read, for example: You like to know what’s coming." onKeyDown={stop} onChange={(e) => set(i, { text: e.target.value })} />
        </div>
      ))}
      <button type="button" className="btn link small" style={{ alignSelf: 'flex-start' }} disabled={profiles.length >= MAX_PROFILES} onClick={add}>
        Add a score range
      </button>
      {issues.length > 0 && (
        <ul className="sv-range-issues" role="status">
          {issues.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
