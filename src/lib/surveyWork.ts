// A survey with names a learner has sent is work they handed in, though it is kept beside their answers and has
// no score. Reports, the Classes list and their own pages read it from here. A survey with names hidden never
// comes here: nobody is told who answered it.
import type { AnswerDoc } from './tasks';
import type { SurveyAnswer, SurveyResponse } from './survey';

const sentAt = (r: SurveyResponse) => (r.at as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;

export function withSurveyWork(answers: AnswerDoc[], sent: SurveyResponse[]): AnswerDoc[] {
  const named = sent.filter((r) => r.uid && r.itemId && r.taskId);
  if (!named.length) return answers;
  const out = [...answers];
  for (const r of named) {
    const at = out.findIndex((a) => a.taskId === r.taskId && a.learnerUid === r.uid);
    if (at >= 0 && out[at].checked) continue;
    // A task that has questions too is done when those are checked. Older answers don't say, so what the learner wrote does.
    const more = r.more ?? (at >= 0 && Object.keys(out[at].responses ?? {}).length > 0);
    const was: AnswerDoc = out[at] ?? { learnerUid: r.uid!, learnerId: r.learnerId ?? '', itemId: r.itemId!, taskId: r.taskId!, responses: {}, checked: false };
    const now: AnswerDoc = { ...was, survey: true, ...(more ? {} : { checked: true, score: 0, total: 0, submittedAt: sentAt(r) || undefined }) };
    if (at >= 0) out[at] = now;
    else out.push(now);
  }
  return out;
}

/** Answers being written and not sent yet, as the browser kept them; null when there are none. A question that has
 *  gone since is left out. */
export function readSurveyDraft(text: string, questions: { id: string }[]): Record<string, SurveyAnswer> | null {
  if (!text) return null;
  try {
    const kept = Object.entries(JSON.parse(text) as Record<string, SurveyAnswer>).filter(([id]) => questions.some((q) => q.id === id));
    return kept.length ? Object.fromEntries(kept) : null;
  } catch {
    return null;
  }
}
