// A scored questionnaire on paper (4.18), in the worksheet house style: the questions, with choices
// lettered a, b, c, then a key learners use to add up their own score, and what each score means.
// It all goes on the learners' sheet: there are no right answers, so nothing goes in the answer key.
// Pure: worksheet.ts, worksheetHtml.ts and the tests use it without React.
import type { FormItem } from './worksheet';
import type { SurveyQ } from './survey';
import { choicesOf } from '../../functions/surveys/model.js';
import { cleanProfiles, optionsOf, rangeText, scoreKey } from './surveyScore';

export type FormScore = { key: { n: number; text: string }[]; ranges: { range: string; name: string; text: string }[] };

// Faces and thumbs become worded choices on paper, so a learner can find each answer's points by its letter.
const PAPER_TYPE: Record<string, FormItem['type']> = { scale: 'scale', emoji: 'choice', thumbs: 'choice', single: 'choice', multi: 'checklist', rank: 'rank', text: 'text' };

/** The questions as they print, and the key that follows them. */
export function scoredForm(attrs: { questions?: unknown; profiles?: unknown }): { items: FormItem[]; score: FormScore } {
  const questions = (Array.isArray(attrs.questions) ? attrs.questions : []) as SurveyQ[];
  const key = scoreKey(questions);
  const items = questions.map((q, i): FormItem => {
    const byLetter = key.some((k) => k.n === i + 1 && /^a = /.test(k.text));
    return { type: PAPER_TYPE[q.type] ?? 'text', prompt: String(q.prompt ?? ''), ...(q.type === 'scale' ? {} : { options: q.type === 'rank' ? q.options : optionsOf(q) }), points: q.max, low: q.low, high: q.high, ...(byLetter ? { letters: true } : {}) };
  });
  const ranges = cleanProfiles(attrs.profiles).map((p) => ({ range: rangeText(p), name: p.name.trim(), text: p.text.trim() }));
  return { items, score: { key, ranges } };
}

const LESSON_TYPE: Record<string, FormItem['type']> = { scale: 'scale', emoji: 'faces', thumbs: 'thumbs', single: 'choice', multi: 'checklist', rank: 'rank', yesno: 'choice', nps: 'choice', picture: 'choice', grid: 'choice' };
/** A survey from the Surveys app, as it prints in a lesson: each statement of a grid is a line of its own, and a question only some people get says when. */
export function lessonSurveyForm(attrs: { form?: unknown; when?: unknown }): FormItem[] {
  const form = attrs.form as { sections?: { questions?: SurveyQ[] }[] } | null, when = (attrs.when ?? {}) as Record<string, string>;
  return (form?.sections ?? []).flatMap((s) => s.questions ?? []).flatMap((q): FormItem[] => {
    const prompt = String(q.prompt ?? '') + (when[q.id] ? ` (${when[q.id]})` : ''), one = { type: LESSON_TYPE[q.type] ?? ('text' as const), prompt, low: q.low, high: q.high };
    if (q.type === 'grid') return (q.rows ?? []).map((row) => ({ ...one, prompt: `${prompt.replace(/[:.]$/, '')}${/[?!]$/.test(prompt) ? '' : ':'} ${row}`, options: q.options ?? [], low: undefined, high: undefined }));
    if (q.type === 'scale' || q.type === 'emoji') return [{ ...one, points: q.type === 'emoji' ? 5 : q.max ?? 5 }];
    if (one.type === 'text' || q.type === 'thumbs') return [one];
    return [{ ...one, options: q.other && q.type !== 'picture' ? [...choicesOf({ ...q, other: false }), 'Other: ____________'] : choicesOf(q) }];
  });
}

/** The number each question starts at on that paper: every statement of a grid has its own. */
export function paperNumbers(form: { sections?: { questions?: unknown[] }[] }): Record<string, number> {
  const out: Record<string, number> = {}; let n = 1;
  for (const q of (form.sections ?? []).flatMap((s) => s.questions ?? []) as SurveyQ[]) { out[q.id] = n; n += lessonSurveyForm({ form: { sections: [{ questions: [q] }] } }).length; }
  return out;
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The key under the questions: points for each answer, a box for the total, and what each score means. */
export function scorePaperHtml(score: FormScore): string {
  if (!score.key.length && !score.ranges.length) return '';
  const key = score.key.length ? `<p class="fs-h">Your score</p><p class="fs-how">Add up the points for your answers.</p><div class="fs-key">${score.key.map((k) => `<p><b class="qn">${k.n}</b>${esc(k.text)}</p>`).join('')}</div><p class="fs-total">My score<span class="fs-box"></span></p>` : '';
  const ranges = score.ranges.length ? `<p class="fs-h">What your score means</p><div class="fs-ranges">${score.ranges.map((r) => `<div class="fs-range"><b class="fs-r">${esc(r.range)}</b><p>${r.name ? `<strong>${esc(r.name)}</strong>` : ''}${r.name && r.text ? ' ' : ''}${esc(r.text)}</p></div>`).join('')}</div>` : '';
  return `<div class="fs">${key}${ranges}<p class="fs-note">There are no right or wrong answers.</p></div>`;
}

/** The same key as plain lines, for the Word download. */
export function scorePaperLines(score: FormScore): { heading?: boolean; text: string }[] {
  const out: { heading?: boolean; text: string }[] = [];
  if (score.key.length) {
    out.push({ heading: true, text: 'Your score' }, { text: 'Add up the points for your answers.' });
    for (const k of score.key) out.push({ text: `${k.n}   ${k.text}` });
    out.push({ text: 'My score: ______' });
  }
  if (score.ranges.length) {
    out.push({ heading: true, text: 'What your score means' });
    for (const r of score.ranges) out.push({ text: `${r.range}   ${[r.name, r.text].filter(Boolean).join(': ')}` });
  }
  if (out.length) out.push({ text: 'There are no right or wrong answers.' });
  return out;
}

/** Paper CSS, in mm and pt: labels in the label face, what learners read in the serif, hairlines in warm grey. */
export const SCORE_PAPER_CSS = `.fs { margin: calc(3mm * var(--dn-space, 1)) 0 1mm; padding: calc(2.6mm * var(--dn-space, 1)) 3.2mm calc(2.2mm * var(--dn-space, 1)); border: .6pt solid #d6d3cd; border-radius: 1.6mm; break-inside: avoid; } .fs-h { margin: 0 0 1mm; font: 800 7pt/1.2 Karla, sans-serif; letter-spacing: .09em; text-transform: uppercase; color: #66615b; } .fs-h:not(:first-child) { margin-top: calc(2.6mm * var(--dn-space, 1)); padding-top: calc(2.4mm * var(--dn-space, 1)); border-top: .55pt solid #d6d3cd; } .fs-how { margin: 0 0 calc(1.2mm * var(--dn-space, 1)); } .fs-key { columns: 2; column-gap: 8mm; } .fs-key p { margin: 0 0 .8mm; break-inside: avoid; font: 500 8.4pt/1.4 Karla, sans-serif; color: #262420; } .fs-total { display: flex; align-items: center; gap: calc(2.4mm * var(--dn-space, 1)) 2.4mm; margin: calc(1.6mm * var(--dn-space, 1)) 0 0; font: 700 8.4pt/1.2 Karla, sans-serif; color: #262420; } .fs-box { display: inline-block; width: 13mm; height: 8mm; border: .8pt solid var(--accent-ink); border-radius: 1.2mm; } .fs-range { display: grid; grid-template-columns: 13mm 1fr; column-gap: 2.4mm; align-items: baseline; margin: 0 0 1mm; break-inside: avoid; } .fs-range p { margin: 0; } .fs-r { font: 700 8.4pt/1.4 Karla, sans-serif; color: var(--accent-ink); font-variant-numeric: tabular-nums; } .fs-note { margin: calc(1.6mm * var(--dn-space, 1)) 0 0; font: 500 7.4pt/1.3 Karla, sans-serif; color: #66615b; } .fi-opts .ml { min-width: 3mm; margin-right: 0; }`;
