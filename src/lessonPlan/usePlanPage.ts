// Everything a lesson plan shows, in one place: what the plan keeps, the tasks' own notes, and what the lesson,
// its class and the timetable already say. The page in the editor, print, PDF and Word all start from this.
import { useEffect, useMemo, useState } from 'react';
import type { Task } from '../lib/tasks';
import type { ClassDoc, Item } from '../lib/classes';
import type { ExportTask } from '../lib/textformat';
import type { LessonStyle } from '../lib/lessonStyle';
import { occurrences, useClassSessions, zoneOf } from '../lib/sessions';
import { flattenWithSections, printedVersions } from '../lib/worksheet';
import { useLessonPlan, useTaskNotes, type Note } from '../lib/lessonPlanStore';
import { factsOf, materialsIn, minutesOf, stagesOf, type Facts, type LessonPlan, type PlanSheet, type PlanStage } from '../lib/lessonPlan';

/** The lesson a plan is for, as the editor already has it. */
export type PlanLesson = {
  classId: string; itemId: string; title: string; tasks: Task[]; item: Item; cls?: ClassDoc | null; isFile: boolean;
  teacher: string; accent: string; media: string; style: LessonStyle;
};
export type PlanPage = { title: string; plan: LessonPlan; stages: PlanStage[]; notes: Record<string, Note>; known: Partial<Facts>; facts: Facts; materials: string[] };

const DAY = 864e5;
const dateText = (t: number, tz: string) => new Date(t).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: tz });
const timeText = (t: number, tz: string) => new Date(t).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', timeZone: tz });

/** The lesson's own time in the timetable: the next one, or the last if it has been taught. */
function useWhen(l: PlanLesson) {
  const sessions = useClassSessions(l.isFile ? undefined : l.classId);
  return useMemo(() => {
    const mine = sessions.filter((s) => s.itemId === l.itemId), now = Date.now();
    const at = occurrences(mine, now, now + 400 * DAY)[0] ?? occurrences(mine, now - 400 * DAY, now).at(-1);
    if (at) return { start: at.start, mins: at.s.mins, tz: zoneOf(at.s) };
    const set = l.item.schedule?.at;
    return set ? { start: set, mins: 0, tz: Intl.DateTimeFormat().resolvedOptions().timeZone } : null;
  }, [sessions, l.itemId, l.item.schedule?.at]);
}

function useSheets(tasks: Task[], style: LessonStyle): PlanSheet[] {
  const [sheets, setSheets] = useState<PlanSheet[]>([]);
  useEffect(() => {
    let off = false;
    const t = window.setTimeout(() => void import('../lib/worksheetHtml').then(({ worksheetsOf }) => {
      // The same worksheets as in Print › Worksheet: each version is a lesson of its own there. One that every version has is
      // said once; one that only a later version has says whose it is.
      const all = tasks.filter((x) => x.kind === 'section' || x.content) as unknown as ExportTask[], seen = new Set<string>();
      const list = printedVersions(all).flatMap(({ letter, ids }) => worksheetsOf(flattenWithSections(all, ids, style)).flatMap(({ no, key, taskId, title, each }) => {
        const again = seen.has(`${no}:${key}`), first = !letter || letter === 'A';
        seen.add(`${no}:${key}`);
        return again ? [] : [{ no, taskId, title, each, ...(first ? {} : { letter }) }];
      }));
      if (!off) setSheets(list);
    }).catch(() => {}), 200);
    return () => { off = true; window.clearTimeout(t); };
  }, [tasks, style]);
  return sheets;
}

export function usePlanPage(l: PlanLesson) {
  const saved = useLessonPlan(l.classId, l.itemId, true);
  const stages = useMemo(() => stagesOf(l.tasks), [l.tasks]);
  const ids = useMemo(() => stages.flatMap((s) => s.rows.map((r) => r.id)), [stages]);
  const taskNotes = useTaskNotes(l.classId, l.itemId, ids, true);
  const when = useWhen(l), sheets = useSheets(l.tasks, l.style);
  const meta = l.item.suiteScriptMeta;
  const known: Partial<Facts> = useMemo(() => ({
    teacher: l.teacher,
    ...(when ? { date: dateText(when.start, when.tz), start: timeText(when.start, when.tz) } : {}),
    length: String(when?.mins || minutesOf(meta?.minutes) || ''),
    // On a training course the lesson is for a trainee's own learners, not for the course.
    klass: l.isFile || l.cls?.kind === 'training' ? '' : l.cls?.name ?? '',
    level: (l.isFile || l.cls?.kind === 'training' ? '' : l.cls?.level) || meta?.level || '',
    learners: l.isFile || l.cls?.kind === 'training' || !l.cls?.learnerCount ? '' : String(l.cls.learnerCount),
  }), [l.teacher, l.isFile, l.cls?.name, l.cls?.level, l.cls?.kind, l.cls?.learnerCount, when, meta?.minutes, meta?.level]);
  const materials = useMemo(() => materialsIn(l.tasks, sheets), [l.tasks, sheets]);
  const page: PlanPage = { title: l.title, plan: saved.plan, stages, notes: taskNotes.notes, known, facts: factsOf(saved.plan, known), materials };
  const notesReady = ids.every((id) => taskNotes.notes[id]);
  return { ...saved, state: saved.state === 'ready' && !notesReady ? ('loading' as const) : saved.state, page, notes: taskNotes, aimIdea: meta?.aim ?? '' };
}
