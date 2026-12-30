import { countAsk } from '../../functions/learning/ask.js';
import { clearDeletedLesson } from '../../functions/learning/lesson-deleted.js';
import { adminDb } from './quiz-admin';

// The server hears that a quick question was answered (functions/learning/ask.js), and that something was deleted from a
// class (functions/learning/lesson-deleted.js).
export const answered = (path: string, response: unknown) => countAsk(adminDb as never, path.split('/')[1], response as never);
export const itemGone = (path: string, was: unknown) => { const [, classId, , itemId] = path.split('/'); return clearDeletedLesson(adminDb as never, classId, itemId, was as never); };
