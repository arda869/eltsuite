// What the server's rules take from the server's own kit, for the desk (scripts/device-layer.mjs). There is no server
// here: the rules run over the desk's store (admin.ts), and the functions made with onCall are never called.
export class HttpsError extends Error {
  constructor(public code: string, message: string, public details?: unknown) { super(message); }
}
export const FieldValue = {
  serverTimestamp: () => ({ __op: 'ts' }), delete: () => ({ __op: 'del' }), increment: (n: number) => ({ __op: 'inc', n }),
  arrayUnion: (...v: unknown[]) => ({ __op: 'union', v }), arrayRemove: (...v: unknown[]) => ({ __op: 'remove', v }),
};
export const ServerValue = { TIMESTAMP: { '.sv': 'timestamp' }, increment: (n: number) => ({ __inc: n }) };
export const onCall = (_how: unknown, run: unknown) => run;
export const onDocumentWritten = onCall, onDocumentUpdated = onCall, onDocumentCreated = onCall, onDocumentDeleted = onCall;
const none = () => { throw new HttpsError('unavailable', 'Not on a device.'); };
export const getFirestore = none, getDatabase = none, getDatabaseWithUrl = none, getAuth = none;
