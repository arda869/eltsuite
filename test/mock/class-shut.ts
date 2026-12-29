import { classChatFor } from '../../functions/messaging/class-chat.js';
import { chatsFollowClass } from '../../functions/messaging/class-shut.js';
import { deleteField } from './firestore';
import { adminDb } from './quiz-admin';

// Our server's own code for the chats of a class that was archived, deleted or restored, or whose name or teachers changed, a
// moment after the class changed.
export const classChanged = (classId: string, teachers: string[]) => void setTimeout(() => void chatsFollowClass(adminDb as never, classId, deleteField() as never, teachers).then(() => classChatFor(adminDb as never, classId)).catch((e) => console.error(e)), 300);
