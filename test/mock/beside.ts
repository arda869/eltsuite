import { countAsk } from '../../functions/learning/ask.js';
import { deletedLessonFor, keepDeletedLesson } from '../../functions/learning/lesson-bin.js';
import { adminDb } from './quiz-admin';

// The server hears that a quick question was answered (functions/learning/ask.js), and that something was deleted from a
// class (functions/learning/lesson-bin.js).
export const answered = (path: string, response: unknown) => countAsk(adminDb as never, path.split('/')[1], response as never);
export const itemGone = (path: string, was: unknown) => { const [, classId, , itemId] = path.split('/'); return keepDeletedLesson(adminDb as never, classId, itemId, was as never); };
export const deletedLesson = (uid: string | undefined, data: unknown) => deletedLessonFor(adminDb as never, uid ? { uid, token: {} } : null, data as never);
