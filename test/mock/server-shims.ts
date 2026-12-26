// Stand-ins for the server-only Firebase modules the quiz service imports, so the real service
// (functions/quiz/service.js) runs in the browser against the mock Firestore and Realtime Database.
import { deleteField, increment, serverTimestamp } from './firestore';
export class HttpsError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
export const FieldValue = { increment, serverTimestamp, delete: deleteField };
export const ServerValue = { increment: (n: number) => ({ __inc: n }) };
// A service's own file also names these. The stand-ins call its functions directly, with their own databases.
export const onCall = (_options: unknown, handler: unknown) => handler;
export const getDatabase = () => null;
export const getDatabaseWithUrl = () => null;
export const getFirestore = () => null;
export const onDocumentWritten = (_options: unknown, handler: unknown) => handler;
