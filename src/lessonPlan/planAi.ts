import { getFunctions, httpsCallable } from 'firebase/functions';
import { app } from '../lib/firebase';
import { gapsOf, wayOf, wordsIn, type PlanDraft } from '../lib/lessonPlan';
import type { PlanLesson, PlanPage } from './usePlanPage';

// “Fill in what’s missing with AI”: sends the lesson's tasks, its notes and what the plan already says, and which
// places are empty. The class profile stays here. Only the empty places are filled (fillEmpty in lib/lessonPlan.ts).
const call = httpsCallable<unknown, PlanDraft>(getFunctions(app, 'us-central1'), 'lessonPlanDraft', { timeout: 180000 });

export async function draftPlan(lesson: PlanLesson, page: PlanPage): Promise<PlanDraft> {
  const { plan, stages, facts } = page, short = (s: string, n: number) => s.replace(/[ \t]+/g, ' ').trim().slice(0, n);
  const contents = new Map(lesson.tasks.map((t) => [t.id, t.content]));
  const { data } = await call({
    title: short(page.title, 200), level: short(facts.level, 20), minutes: Number(facts.length) || 0, focus: plan.focus,
    has: { aim: short(plan.aim, 1000), subaims: short(plan.subaims, 1000), assumptions: short(plan.assumptions, 1000), language: plan.language.map((x) => ({ target: short(x.target, 200), sentence: short(x.sentence, 300) })).slice(0, 4) },
    want: gapsOf(plan, stages),
    stages: stages.slice(0, 40).map((s) => ({ id: s.id, name: short(s.name, 120), tasks: s.rows.map((r) => ({ id: r.id, title: short(r.title, 120), instruction: short(r.instruction, 400), text: short(wordsIn(contents.get(r.id)), 900), notes: short(page.notes[r.id]?.text ?? '', 900), interaction: wayOf(plan, r).join(', '), minutes: plan.stages[r.id]?.minutes ?? 0 })) })),
  });
  return data;
}
