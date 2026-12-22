import { LESSON_TEMPLATES } from './lessons';
import { DOC_TEMPLATES } from './documents';
import { PAGE_TEMPLATES } from './pagesToWrite';
import type { MakingApp, StartTemplate } from './types';

export const TEMPLATES: { [K in MakingApp]: Extract<StartTemplate, { app: K }>[] } = { lessons: LESSON_TEMPLATES, collab: DOC_TEMPLATES, pdf: PAGE_TEMPLATES };

/** The groups in More templates, in the order their first template appears, each with its own templates. */
export function groupsOf<T extends { group: string }>(list: T[]): { name: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const t of list) by.set(t.group, [...(by.get(t.group) ?? []), t]);
  return [...by].map(([name, items]) => ({ name, items }));
}

/** How many cards of one width fit in the row: whole cards only, and at least two. */
export const CARD = 176, CARD_GAP = 16;
export const cardsThatFit = (width: number, card = CARD, gap = CARD_GAP) => Math.max(2, Math.floor((width + gap) / (card + gap)));
