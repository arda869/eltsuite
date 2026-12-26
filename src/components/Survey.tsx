import { AttrWords } from '../communicative/richText';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { useDraft } from '../lib/drafts';
import { readSurveyDraft } from '../lib/surveyWork';
import { downloadCsv, FACES, optionsOf, PROFILE_KEY, shareResults, shownQuestions, shownResponses, submitSurvey, surveyAnswers, surveyCounts, summarise, summariseScored, THUMBS, toCsv, useMySurvey, useResponses, useSharedResults, type QResult, type SurveyAnswer, type SurveyQ, type Summary } from '../lib/survey';
import { cleanProfiles, isScored, profileFor, rangeText, surveyScore, type SurveyProfile } from '../lib/surveyScore';
import './survey-score.css';

// Faces and thumbs, drawn in the app's line style.
export function Face({ n, size = 30 }: { n: number; size?: number }) {
  const mouth = ['M8 17c2-3 6-3 8 0', 'M8.5 16.5c2-1.5 5-1.5 7 0', 'M8.5 15.5h7', 'M8.5 14.5c2 1.5 5 1.5 7 0', 'M8 14c2 3.5 6 3.5 8 0'][n];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" />
      <circle cx="9" cy="10" r="0.6" fill="currentColor" />
      <circle cx="15" cy="10" r="0.6" fill="currentColor" />
      <path d={mouth} />
    </svg>
  );
}
export function Thumb({ n, size = 30 }: { n: number; size?: number }) {
  const rot = [180, 90, 0][n];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transform: `rotate(${rot}deg)` }}>
      <path d="M7 11v9H4v-9zM7 11l4-7c1.5 0 2.5 1 2.2 2.6L12.6 10H18a2 2 0 0 1 2 2.3l-1 6A2 2 0 0 1 17 20H7" />
    </svg>
  );
}

// One question, as the learner answers it.
export function SurveyInput({ q, value, onChange, disabled }: { q: SurveyQ; value: SurveyAnswer | undefined; onChange: (v: SurveyAnswer) => void; disabled?: boolean }) {
  const opts = optionsOf(q);
  switch (q.type) {
    case 'scale':
      return (
        <div className="sv-scale">
          <span className="sv-end">{q.low}</span>
          <span className="sv-nums" role="radiogroup">
            {opts.map((o, i) => (
              <button key={i} type="button" role="radio" aria-checked={value === i} className={value === i ? 'on' : ''} disabled={disabled} onClick={() => onChange(value === i ? null : i)}>
                {o}
              </button>
            ))}
          </span>
          <span className="sv-end">{q.high}</span>
        </div>
      );
    case 'emoji':
    case 'thumbs':
      return (
        <span className="sv-icons" role="radiogroup">
          {opts.map((o, i) => (
            <button key={i} type="button" role="radio" aria-checked={value === i} aria-label={o} title={o} className={value === i ? 'on' : ''} disabled={disabled} onClick={() => onChange(value === i ? null : i)}>
              {q.type === 'emoji' ? <Face n={i} /> : <Thumb n={i} />}
            </button>
          ))}
        </span>
      );
    case 'single':
    case 'multi': {
      const picked = Array.isArray(value) ? value : typeof value === 'number' ? [value] : [];
      return (
        <span className="sv-choices">
          {opts.map((o, i) => {
            const on = picked.includes(i);
            return (
              <button key={i} type="button" className={'sv-choice' + (on ? ' on' : '')} aria-pressed={on} disabled={disabled} onClick={() => (q.type === 'single' ? onChange(on ? null : i) : onChange(on ? picked.filter((x) => x !== i) : [...picked, i].sort()))}>
                <span className={q.type === 'multi' ? 'radio square' : 'radio'} aria-hidden="true" />
                {o}
              </button>
            );
          })}
        </span>
      );
    }
    case 'rank': {
      const order: number[] = Array.isArray(value) && value.length === opts.length ? value : opts.map((_, i) => i);
      const move = (from: number, to: number) => {
        if (to < 0 || to >= order.length) return;
        const next = [...order];
        const [x] = next.splice(from, 1);
        next.splice(to, 0, x);
        onChange(next);
      };
      return (
        <ol className="sv-rank">
          {order.map((o, pos) => (
            <li key={o}>
              <span className="pq-sent-n">{pos + 1}</span>
              <span className="sv-rank-text">{opts[o]}</span>
              <button type="button" className="icon-btn" aria-label="Move up" disabled={disabled || pos === 0} onClick={() => move(pos, pos - 1)}>
                ↑
              </button>
              <button type="button" className="icon-btn" aria-label="Move down" disabled={disabled || pos === order.length - 1} onClick={() => move(pos, pos + 1)}>
                ↓
              </button>
            </li>
          ))}
        </ol>
      );
    }
    case 'text':
      return <textarea aria-label="Write your answer" className="sv-text" rows={3} value={typeof value === 'string' ? value : ''} disabled={disabled} placeholder="Write your answer" onChange={(e) => onChange(e.target.value)} />;
  }
}

// Results for one question: bars, average places, or a list of answers.
export function QuestionResult({ q, r }: { q: SurveyQ; r?: QResult }) {
  const opts = optionsOf(q);
  if (!r || !r.n) return <span className="hint">No answers yet.</span>;
  if (q.type === 'text')
    return (
      <ul className="sv-texts">
        {(r.texts ?? []).map((t, i) => (
          <li key={i}>{t}</li>
        ))}
      </ul>
    );
  if (q.type === 'rank') {
    const order = opts.map((o, i) => ({ o, a: r.avgRank?.[i] ?? 0 })).sort((x, y) => x.a - y.a);
    return (
      <ol className="sv-rank-result">
        {order.map((x, i) => (
          <li key={x.o}>
            <span className="pq-sent-n">{i + 1}</span>
            {x.o}
            <span className="hint">average place {x.a.toFixed(1)}</span>
          </li>
        ))}
      </ol>
    );
  }
  const max = Math.max(1, ...(r.counts ?? []));
  const total = q.type === 'multi' ? r.n : (r.counts ?? []).reduce((s, x) => s + x, 0) || 1;
  return (
    <div className="sv-bars">
      {opts.map((o, i) => {
        const c = r.counts?.[i] ?? 0;
        return (
          <span key={i} className="sv-bar-row">
            <span className="sv-bar-label">{q.type === 'emoji' ? <Face n={i} size={20} /> : q.type === 'thumbs' ? <Thumb n={i} size={20} /> : o}</span>
            <span className="sv-bar">
              <span style={{ width: `${(c / max) * 100}%` }} className={c === max && c > 0 ? 'top' : ''} />
            </span>
            <span className="sv-bar-n">
              {c} <span className="hint">{Math.round((c / total) * 100)}%</span>
            </span>
          </span>
        );
      })}
      {r.mean !== undefined && <span className="hint">Average {r.mean.toFixed(1)} out of {q.max ?? 5}</span>}
    </div>
  );
}

// A learner's result in a scored questionnaire: the total, and the name and description of its score range.
// Nothing here says right or wrong: a personal answer can't be either.
export function ScoreResult({ score, profiles }: { score: number; profiles: SurveyProfile[] }) {
  const profile = profileFor(profiles, score);
  return (
    <div className="sv-result" role="status">
      <span className="sv-result-score">You scored {score}</span>
      {profile?.name.trim() && <b className="sv-result-name">{profile.name}</b>}
      {profile?.text.trim() && <p className="sv-result-text">{profile.text}</p>}
      {!profile && <p className="sv-result-text">Your teacher will tell you what your score means.</p>}
      <small className="sv-result-note">There are no right or wrong answers.</small>
    </div>
  );
}

// How many learners are in each score range. Counts only, so it can be shown to the class.
export function ProfileBars({ profiles, r }: { profiles: SurveyProfile[]; r?: QResult }) {
  if (!r || !r.n) return <span className="hint">No results yet. They appear here when learners have answered every question.</span>;
  const counts = r.counts ?? [], max = Math.max(1, ...counts), none = counts[profiles.length] ?? 0;
  const rows = [...profiles.map((p, i) => ({ key: p.id, label: p.name.trim() || `Range ${i + 1}`, range: rangeText(p), c: counts[i] ?? 0 })), ...(none ? [{ key: 'none', label: 'No range', range: '', c: none }] : [])];
  return (
    <div className="sv-bars sv-profile-bars">
      {rows.map((row) => (
        <span key={row.key} className="sv-bar-row">
          <span className="sv-bar-label" title={row.label}>
            {row.label}
            {row.range && <small> {row.range}</small>}
          </span>
          <span className="sv-bar">
            <span style={{ width: `${(row.c / max) * 100}%` }} className={row.c === max && row.c > 0 ? 'top' : ''} />
          </span>
          <span className="sv-bar-n">
            {row.c} <span className="hint">{Math.round((row.c / r.n) * 100)}%</span>
          </span>
        </span>
      ))}
      {r.mean !== undefined && <span className="hint">Average score {r.mean.toFixed(1)}</span>}
    </div>
  );
}

// who: for the teacher of a questionnaire that keeps names, each learner's result, under the ranges.
export function ResultsView({ questions, summary, profiles, who }: { questions: SurveyQ[]; summary: Summary; profiles?: SurveyProfile[]; who?: ReactNode }) {
  return (
    <div className="sv-results">
      {profiles && summary[PROFILE_KEY] && (
        <div className="sv-res-q">
          <span className="sv-q-prompt">Results</span>
          <ProfileBars profiles={profiles} r={summary[PROFILE_KEY]} />
          {who}
        </div>
      )}
      {questions.map((q, i) => (
        <div key={q.id} className="sv-res-q">
          <span className="sv-q-prompt">
            {questions.length > 1 && <span className="pq-n">{i + 1}</span>}
            {q.prompt}
          </span>
          <QuestionResult q={q} r={summary[q.id]} />
        </div>
      ))}
    </div>
  );
}

type Me = { uid: string; learnerId: string; name: string };

// The survey in a task. Learners answer and submit; the teacher sees results live and can share them.
export function SurveyBlock({ attrs, classId, me, teacher, itemId, taskId, more }: { /** The task has questions too. */ more?: boolean; attrs: { id: string; title?: string; anonymous?: boolean; questions?: SurveyQ[]; mode?: string; profiles?: unknown }; classId?: string; me?: Me; teacher?: boolean; itemId?: string; taskId?: string }) {
  const questions = (attrs.questions ?? []).filter((q) => q.prompt?.trim() || q.type);
  const anonymous = !!attrs.anonymous;
  // A scored questionnaire: answers carry points and the total has a description.
  const profiles = isScored(attrs) ? cleanProfiles(attrs.profiles) : undefined;
  // Each part turns the saved places of the choices into the ones shown, and back when it saves (lib/keptPlaces.ts).
  return (
    <section className="sv-block" data-point-own data-survey-id={attrs.id}>
      <span className="sv-head">
        <span className="eyebrow">{profiles ? 'Questionnaire' : 'Survey'}</span>
        <span className="sv-anon">{anonymous ? 'Anonymous' : 'Your name is shown to your teacher'}</span>
      </span>
      {attrs.title && <h3 className="sv-title">{attrs.title}</h3>}
      {teacher && classId ? <TeacherResults classId={classId} surveyId={attrs.id} questions={questions} anonymous={anonymous} title={attrs.title || (profiles ? 'Questionnaire' : 'Survey')} profiles={profiles} /> : me && classId ? <LearnerSurvey rich={attrs as Record<string, unknown>} classId={classId} surveyId={attrs.id} questions={questions} anonymous={anonymous} me={me} itemId={itemId} taskId={taskId} more={more} profiles={profiles} /> : <PreviewSurvey rich={attrs as Record<string, unknown>} questions={questions} profiles={profiles} />}
    </section>
  );
}

function PreviewSurvey({ questions: saved, profiles, rich }: { questions: SurveyQ[]; profiles?: SurveyProfile[]; rich?: Record<string, unknown> }) {
  const questions = useMemo(() => shownQuestions(saved), [saved]);
  const [a, setA] = useState<Record<string, SurveyAnswer>>({});
  const total = profiles ? surveyScore(questions, a) : null;
  return (
    <div className="sv-form">
      {questions.map((q, i) => (
        <div key={q.id} className="sv-q">
          <span className="sv-q-prompt">
            {questions.length > 1 && <span className="pq-n">{i + 1}</span>}
            <AttrWords attrs={rich} field={`prompt.${q.id}`} text={q.prompt} />
          </span>
          <SurveyInput q={q} value={a[q.id]} onChange={(v) => setA((x) => ({ ...x, [q.id]: v }))} />
        </div>
      ))}
      {profiles && total && (total.complete ? <ScoreResult score={total.score} profiles={profiles} /> : <p className="hint">Answer every question to see the result.</p>)}
    </div>
  );
}

export function LearnerSurvey({ classId, surveyId, questions: saved, anonymous, me, itemId, taskId, more, onDone, profiles, rich }: { more?: boolean; /** The survey's own attributes, for questions with their marks. */ rich?: Record<string, unknown>; classId: string; surveyId: string; questions: SurveyQ[]; anonymous: boolean; me: Me; itemId?: string; taskId?: string; onDone?: () => void; profiles?: SurveyProfile[] }) {
  const { done, mine, score: savedScore } = useMySurvey(classId, surveyId, me.uid, anonymous);
  const questions = shownQuestions(saved);
  // What is being answered stays until it is sent, also when the learner leaves the task or the page.
  const [draft, setDraft] = useDraft(`survey:${classId}:${surveyId}:${me.uid}`);
  const [sent, setSent] = useState<Record<string, SurveyAnswer> | null>(null);
  const a = useMemo(() => surveyAnswers(saved, readSurveyDraft(draft, saved) ?? sent ?? mine ?? {}, 'shown'), [draft, sent, mine, saved]); // eslint-disable-line react-hooks/exhaustive-deps
  const answer = (id: string, v: SurveyAnswer) => setDraft(JSON.stringify(surveyAnswers(saved, { ...a, [id]: v }, 'stored')));
  const [editing, setEditing] = useState(!!draft && !anonymous);
  const [busy, setBusy] = useState(false);
  const [sendError, setSendError] = useState('');
  const shared = useSharedResults(classId, surveyId);
  const answered = questions.filter((q) => a[q.id] !== undefined && a[q.id] !== null && a[q.id] !== '').length;
  // A scored questionnaire: the total of this learner's own answers. It needs every question with points.
  const total = profiles ? surveyScore(questions, a) : null;
  // After sending: from the answers still on this screen, or the learner's own saved total (anonymous answers aren't kept with a name).
  const myScore = total?.complete ? total.score : profiles ? savedScore : null;
  async function send() {
    setBusy(true);
    setSendError('');
    try {
      const answers = surveyAnswers(saved, a, 'stored');
      await submitSurvey(classId, { surveyId, itemId, taskId, anonymous, uid: me.uid, learnerId: me.learnerId, name: me.name, answers, more, ...(total?.complete ? { score: total.score } : {}) });
      setSent(answers);
      setDraft('');
      setEditing(false);
      onDone?.();
    } catch (error) {
      const code = typeof error === 'object' && error && 'code' in error ? String(error.code) : '';
      setSendError(code.includes('failed-precondition') || code.includes('permission-denied') ? 'We couldn’t send your answers. This lesson may be closed for now. Your answers are kept on this device, so you can send them when your teacher opens it again.' : 'Your answers weren’t sent. Please check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }
  if (done && !editing)
    return (
      <div className="sv-thanks">
        {profiles && myScore !== null && <ScoreResult score={myScore} profiles={profiles} />}
        <span className="sv-check" aria-hidden="true">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 12.5l4.5 4.5L19 7" />
          </svg>
        </span>
        <span>Thank you. Your answers have been sent.</span>
        {!anonymous && (
          <button type="button" className="btn link small" onClick={() => setEditing(true)}>
            Change my answers
          </button>
        )}
        {shared && <ResultsView questions={questions} summary={surveyCounts(saved, shared, 'shown')} profiles={profiles} />}
      </div>
    );
  return (
    <div className="sv-form">
      {questions.map((q, i) => (
        <div key={q.id} className="sv-q">
          <span className="sv-q-prompt">
            {questions.length > 1 && <span className="pq-n">{i + 1}</span>}
            <AttrWords attrs={rich} field={`prompt.${q.id}`} text={q.prompt} />
          </span>
          <SurveyInput q={q} value={a[q.id]} onChange={(v) => answer(q.id, v)} />
        </div>
      ))}
      <span className="sv-send">
        <button type="button" className="btn primary" disabled={busy || answered === 0 || done === null || (!!total && !total.complete)} onClick={send}>
          {busy ? 'Sending…' : profiles ? 'Send and see my result' : 'Send'}
        </button>
        {anonymous && <span className="hint">Your teacher sees the answers, but not your name.</span>}
      </span>
      {sendError && <p role="alert" className="error">{sendError}</p>}
      {/* Its room stays when it goes, so the answers and Send never move under a tap. */}
      {!sendError && !profiles && <p className="hint" style={answered ? { visibility: 'hidden' } : undefined}>{questions.length === 1 ? 'Choose or write an answer. Then press Send.' : 'Answer at least one question. Then press Send.'}</p>}
      {!sendError && total && !total.complete && <p className="hint">Answer every question to see your result. There are no right or wrong answers.</p>}
    </div>
  );
}

export function TeacherResults({ classId, surveyId, questions: saved, anonymous, title, profiles }: { classId: string; surveyId: string; questions: SurveyQ[]; anonymous: boolean; title: string; profiles?: SurveyProfile[] }) {
  const questions = shownQuestions(saved), responses = shownResponses(saved, useResponses(classId, surveyId));
  const shared = useSharedResults(classId, surveyId);
  const summary = profiles ? summariseScored(questions, responses, profiles) : summarise(questions, responses);
  // Keep shared results up to date while they are shown to the class.
  const toShare = surveyCounts(saved, summary, 'stored'), sig = JSON.stringify(toShare);
  useEffect(() => {
    if (shared) shareResults(classId, surveyId, toShare).catch(() => {});
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="sv-teacher">
      <span className="sv-t-bar">
        <span className="hint">
          {responses.length} {responses.length === 1 ? 'answer' : 'answers'}
          {anonymous ? ' · anonymous' : ''}
        </span>
        <button type="button" className={'btn small-btn' + (shared ? ' on-accent' : '')} onClick={() => shareResults(classId, surveyId, shared ? null : toShare)}>
          {shared ? 'Shown to the class · hide' : 'Show results to the class'}
        </button>
        <button type="button" className="btn small-btn" disabled={!responses.length} onClick={() => downloadCsv(title, toCsv(questions, responses, anonymous, profiles))} data-tip="Opens in a spreadsheet">
          Download the results
        </button>
      </span>
      <ResultsView
        questions={questions}
        summary={summary}
        profiles={profiles}
        who={
          profiles && !anonymous && responses.length > 0 ? (
            <ul className="sv-scores" aria-label="Each learner’s result">
              {responses.map((r) => {
                const t = surveyScore(questions, r.answers), p = t.complete ? profileFor(profiles, t.score) : null;
                return (
                  <li key={r.id}>
                    <span>{r.name || 'A learner'}</span>
                    <b>{t.complete ? t.score : '–'}</b>
                    <span>{t.complete ? p?.name.trim() || 'No range' : 'Not finished'}</span>
                  </li>
                );
              })}
            </ul>
          ) : undefined
        }
      />
      {profiles && anonymous && <span className="hint">Anonymous: you see how many learners are in each range, not who.</span>}
      {!profiles && !anonymous && responses.length > 0 && <span className="hint sv-who">From {responses.map((r) => (r.name ?? '').split(' ')[0]).filter(Boolean).join(', ')}</span>}
    </div>
  );
}

export { THUMBS, FACES };
