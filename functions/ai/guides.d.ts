export type GuideCriterion = { name: string; max: number; looks: string; marks: { at: number; says: string }[]; /** Only a teacher can mark it: it has to be heard. */ teacher?: true };
/** What a guide is for. */
export type GuideKind = 'write' | 'talk' | 'pronunciation';
export type Guide = { id: string; kind: GuideKind; name: string; scale: 'bands' | 'points'; criteria: GuideCriterion[] };
export type TaskGuide = { id: string; name: string; scale: 'bands' | 'points'; criteria: { name: string; max: number; teacher?: true }[] };
export const READY_GUIDES: (Omit<Guide, 'criteria'> & { about: string; criteria: (Omit<GuideCriterion, 'marks'> & { marks: [number, string][]; task?: true })[] })[];
export function readyGuide(id: string): (typeof READY_GUIDES)[number] | null;
export function cleanGuide(g: unknown): Guide;
export function isHeard(name: unknown): boolean;
export function guideForTask(g: Pick<Guide, 'id' | 'name' | 'scale'> & { criteria: { name: string; max: number; teacher?: boolean }[] }): TaskGuide;
export function cleanTaskGuide(g: unknown): TaskGuide | null;
export function isPoint(v: unknown, max: number): v is number;
export function wholeMark(guide: Pick<TaskGuide, 'scale' | 'criteria'> | null | undefined, crit: Record<string, number | null> | null | undefined): number | null;
export function markOutOf(guide: Pick<TaskGuide, 'scale' | 'criteria'>): number;
export function sayMark(guide: Pick<TaskGuide, 'scale' | 'criteria'>, mark: number): string;
