// Stands in for src/lib/firebase.ts. The release's own database (firestore.cjs) needs nothing here. The test
// that compares it with the app gives the real one, before the bundle loads, as globalThis.hubPublishDb.
export const auth: { currentUser: { uid: string } | null } = { currentUser: null };
export const db: unknown = (globalThis as { hubPublishDb?: unknown }).hubPublishDb ?? {};
export const rtdb = null, app = null, googleProvider = null;
export function signIn(uid: string) { auth.currentUser = { uid }; }
