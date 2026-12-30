import { APP_COLOURS, TOOL_COLOURS } from '../components/suiteIcons';
import { READY_SURVEYS } from '../surveys/readyMade';
import { LESSON_TEMPLATES } from './lessons';
import { DOC_TEMPLATES } from './documents';
import { PAGE_TEMPLATES } from './pagesToWrite';
import { CARD_SETS, WORD_SETS } from './wordSets';
import { SAY_TEMPLATES, TALK_TEMPLATES, WRITE_TEMPLATES } from '../tools/templates';
import type { MakingApp, StartTemplate } from './types';

export const TEMPLATES: { [K in MakingApp]: Extract<StartTemplate, { app: K }>[] } = { lessons: LESSON_TEMPLATES, collab: DOC_TEMPLATES, pdf: PAGE_TEMPLATES, minigames: WORD_SETS, surveys: READY_SURVEYS.map((s) => ({ ...s, app: 'surveys' as const })), flashcards: CARD_SETS, talks: TALK_TEMPLATES, writing: WRITE_TEMPLATES, pronunciation: SAY_TEMPLATES };

/** Each app's colour, as in its bar. */
export const APP_COLOUR: Record<MakingApp, string> = { lessons: APP_COLOURS.lessons, collab: APP_COLOURS.collab, pdf: APP_COLOURS.pdf, minigames: APP_COLOURS.minigames, surveys: APP_COLOURS.surveys, ...TOOL_COLOURS, writing: TOOL_COLOURS.feedback, talks: TOOL_COLOURS.feedback, pronunciation: TOOL_COLOURS.feedback };

/** The groups in More templates, in the order their first template appears, each with its own templates. */
export function groupsOf<T extends { group: string }>(list: T[]): { name: string; items: T[] }[] {
  const by = new Map<string, T[]>();
  for (const t of list) by.set(t.group, [...(by.get(t.group) ?? []), t]);
  return [...by].map(([name, items]) => ({ name, items }));
}

/** How many cards of one width (200 px; 176 px on a tablet) fit in the row: whole cards only, and at least two. */
export const CARD = 200, CARD_GAP = 16;
export const cardsThatFit = (width: number, card = CARD, gap = CARD_GAP) => Math.max(2, Math.floor((width + gap) / (card + gap)));
