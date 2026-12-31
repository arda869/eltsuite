// Stand-ins for the server-only Firebase modules the quiz service imports, so the real service
// (functions/quiz/service.js) runs in the browser against the mock Firestore and Realtime Database.
import { arrayUnion, deleteField, increment, serverTimestamp, Timestamp } from './firestore';
export class HttpsError extends Error {
  code: string;
  details?: unknown;
  constructor(code: string, message: string, details?: unknown) {
    super(message);
    this.code = code;
    this.details = details;
  }
}
export { Timestamp };
export const FieldValue = { arrayUnion, increment, serverTimestamp, delete: deleteField };
export const ServerValue = { increment: (n: number) => ({ __inc: n }) };
// A service's own file also names these. The stand-ins call its functions directly, with their own databases.
export const onCall = (_options: unknown, handler: unknown) => handler;
export const getDatabase = () => null;
export const getDatabaseWithUrl = () => null;
export const getFirestore = () => null;
export const getAuth = () => null;
export const onDocumentDeleted = (_o: unknown, run: unknown) => run;
export const onDocumentWritten = (_options: unknown, handler: unknown) => handler;
export const onDocumentUpdated = onDocumentWritten;
