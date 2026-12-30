/** Rows as a file a spreadsheet opens. No cell can be read as a formula. */
export const textKey: (text: string) => string;
export function csv(rows: (string | number)[][]): string;
import type { SurveyAnswers, SurveyQ } from './model.js';
/** One answer in words. */
export function inPlainWords(q: SurveyQ, answers: SurveyAnswers): string;
